'use strict';
/* HTTP API. Every change goes through POST /api/act/:name, which runs a server-side rule as the logged-in user. */
const express = require('express');
const compression = require('compression');
const fs = require('fs');
const geo = require('./geo');
const C = require('./domain/constants');
const path = require('path');
const { signToken, readToken, hashPassword } = require('./util');
const { emptyState } = require('./state');
const { createMedia } = require('./media');
const { fieldFor } = require('./domain/fields');
const { createLimiter } = require('./ratelimit');

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://cdnjs.cloudflare.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'report-uri /api/csp-report',
].join('; ');

function createApp({ state, domain, cfg }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      /* other sites see only our origin (e.g. http://localhost:3000), never the page path. OpenStreetMap's tile
         servers require a Referer and block map tiles without one ('same-origin' sent none). */
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      /* report-only for now: browsers tell /api/csp-report what the policy would have blocked, nothing is blocked yet.
         script-src needs 'unsafe-inline' because index.html has inline scripts; remove it once those move to files. */
      'Content-Security-Policy-Report-Only': CSP,
    });
    next();
  });
  app.use(compression()); // JSON and scripts are sent compressed
  app.use(express.json({ limit: '8mb' }));

  const api = express.Router();
  /* what the API returns is private to the person who asked: never kept by a browser or a proxy */
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const tokenOf = req => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  /* resolve the user from the token against the CURRENT state (tokens die on password reset or suspension) */
  const userOf = token => {
    const p = readToken(token, cfg.tokenSecret);
    if (!p) return null;
    const u = state.S.users.find(x => x.em == p.em);
    return u && (u.tv || 0) === p.tv && u.status != 'suspended' ? u : null;
  };
  const media = createMedia(cfg.tokenSecret);
  /* big photos leave as short signed addresses (see media.js), not as inline base64 */
  const view = me => ({ ...media.slim(domain.view(me)), version: state.version });
  const fail = (res, e) => {
    console.error('[zammove]', e);
    res.status(500).json({ ok: false, err: 'Could not save. Nothing was changed. Please try again.' });
  };

  /* timed rules (timeouts, expiries, reminders) scan everything: at most every 30 seconds, not on every request */
  let lastSweep = 0;
  const sweepNow = () => {
    if (Date.now() - lastSweep < 30e3) return 0;
    lastSweep = Date.now();
    return domain.h.sweep();
  };
  api.get('/media/:hash', media.serve);
  /* the version of the web pages: the newest change to any page file (built copies excluded). An open page asks now
     and then; when it differs from what it loaded with, it offers to reload (shared/update.js). Cached 10 s. */
  let verAt = 0,
    ver = '';
  const newest = dir => {
    let m = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name == 'dist' || e.name == 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      m = Math.max(m, e.isDirectory() ? newest(p) : fs.statSync(p).mtimeMs);
    }
    return m;
  };
  api.get('/version', (req, res) => {
    if (Date.now() - verAt > 10000) {
      verAt = Date.now();
      try {
        ver = String(Math.round(Math.max(...['customer', 'admin', 'shared'].map(d => newest(path.join(cfg.frontendDir, d))))));
      } catch (e) {
        ver = ver || 'unknown';
      }
    }
    res.json({ ok: true, v: ver });
  });
  /* what the report-only policy would have blocked: counted and the first few kept in the server log */
  let cspSeen = 0;
  api.post('/csp-report', express.json({ type: ['application/csp-report', 'application/reports+json', 'application/json'], limit: '20kb' }), (req, res) => {
    if (cspSeen++ < 20) {
      const r = (req.body && (req.body['csp-report'] || (Array.isArray(req.body) ? (req.body[0] || {}).body : req.body))) || {};
      console.warn('[csp-report]', r['violated-directive'] || r.effectiveDirective || '?', String(r['blocked-uri'] || r.blockedURL || '').slice(0, 120));
    }
    res.status(204).end();
  });
  api.get('/health', (req, res) => res.json({ ok: true, store: state.store.kind, version: state.version }));

  api.get('/state', async (req, res) => {
    const token = tokenOf(req);
    try {
      await state.run(() => sweepNow());
      const me = token ? userOf(token) : null;
      if (token && !me)
        return res.status(401).json({ ok: false, err: 'Your session ended. Please log in again.' });
      res.json({ ok: true, state: view(me) });
    } catch (e) {
      fail(res, e);
    }
  });

  const AUTH = {
    signup: 'signup',
    login: 'login',
    forgot: 'forgot',
    reset: 'resetPassword',
    'owner-setup': 'ownerSetup',
  };
  /* per address: sign-in tries and new accounts / reset requests (the account lockout still applies on top) */
  const authLimit = {
    login: createLimiter('login', 100, 10 * 60e3),
    signup: createLimiter('signup', 20, 60 * 60e3),
    forgot: createLimiter('forgot', 20, 60 * 60e3),
    reset: createLimiter('reset', 20, 60 * 60e3),
    'owner-setup': createLimiter('owner-setup', 20, 60 * 60e3),
  };
  api.post('/auth/:op', async (req, res) => {
    const fn = AUTH[req.params.op];
    if (!fn) return res.status(404).json({ ok: false, err: 'Unknown request.' });
    const lim = authLimit[req.params.op](req.ip);
    if (lim.limited) {
      res.set('Retry-After', String(lim.retry));
      return res.status(429).json({ ok: false, err: `Too many attempts from this device. Try again in ${Math.ceil(lim.retry / 60)} minute${lim.retry > 90 ? 's' : ''}.` });
    }
    try {
      const r = await state.run(() => domain.auth[fn](req.body || {}, cfg.ownerSetupCode));
      const { user, ...rest } = r;
      if (r.ok && user)
        return res.json({
          ...rest,
          token: signToken({ em: user.em, tv: user.tv || 0 }, cfg.tokenSecret),
          state: view(user),
        });
      res.json(rest);
    } catch (e) {
      fail(res, e);
    }
  });

  /* ---- OpenStreetMap: address search, reverse lookup and road routes (proxied, cached, rate-limited) ---- */
  const hits = new Map();
  const limited = req => {
    const k = req.ip || 'x',
      now = Date.now(),
      e = hits.get(k) || { n: 0, t: now + 6e4 };
    if (now > e.t) Object.assign(e, { n: 0, t: now + 6e4 });
    e.n++;
    hits.set(k, e);
    if (hits.size > 5000) hits.clear();
    return e.n > 90; // per minute and address
  };
  const geoRoute = fn => async (req, res) => {
    if (limited(req))
      return res.status(429).json({ ok: false, err: 'Too many map requests. Wait a minute.' });
    try {
      res.json({ ok: true, ...(await fn(req.query)) });
    } catch (e) {
      res.status(503).json({
        ok: false,
        err: 'The map service is not reachable right now. Pick a place from the list instead.',
      });
    }
  };
  const pt = s => {
    const m = String(s || '').match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    return m ? [+m[1], +m[2]] : null;
  };
  api.get(
    '/geo/search',
    geoRoute(async q => ({ results: await geo.search(q.q, q.svc, state.S.cfg.rentAreas && state.S.cfg.rentAreas.length ? state.S.cfg.rentAreas : C.DEFAULT_RENT_AREAS) }))
  );
  api.get(
    '/geo/reverse',
    geoRoute(async q => ({ place: await geo.reverse(q.lat, q.lng, q.svc, state.S.cfg.rentAreas && state.S.cfg.rentAreas.length ? state.S.cfg.rentAreas : C.DEFAULT_RENT_AREAS) }))
  );
  api.get(
    '/geo/route',
    geoRoute(async q => ({ route: await geo.route(pt(q.a), pt(q.b), pt(q.c), pt(q.d)) }))
  );

  /* actions that price a trip get the road distance from OSRM first (computed here, never trusted from the browser) */
  const ROAD = new Set(['quote', 'createBooking', 'requote']);

  /* Idempotency: for actions that create a record or move money the browser sends a key (idk) made from what it sends.
     The same person sending the same key again within 2 minutes (a double tap, a retry after a dropped connection)
     gets the first answer back instead of running the rule a second time. Only successes are remembered, so a
     refused attempt can always be corrected and sent again. */
  const IDEMP = new Set(['createBooking', 'createRental', 'submitProof', 'payCancelFee', 'driverPay', 'rentalPay', 'ownerRemitSend', 'ownerHelper', 'ownerPayDriver']);
  const idem = new Map(); // "email|action|key" -> promise of the first answer
  const IDEM_MS = 2 * 60e3;

  api.post('/act/:name', async (req, res) => {
    const fn =
      Object.prototype.hasOwnProperty.call(domain.actions, req.params.name) &&
      domain.actions[req.params.name];
    if (!fn) return res.status(404).json({ ok: false, err: 'Unknown action.' });
    const token = tokenOf(req);
    const body = media.restore({ ...(req.body || {}) }); // a photo address sent back becomes the stored picture again
    delete body.__road;
    const idk = typeof body.idk == 'string' && /^[\w-]{8,64}$/.test(body.idk) ? body.idk : '';
    delete body.idk;
    const who = (readToken(token, cfg.tokenSecret) || {}).em,
      ikey = idk && who && IDEMP.has(req.params.name) ? who + '|' + req.params.name + '|' + idk : '';
    let settle = null;
    if (ikey) {
      if (idem.has(ikey)) {
        const first = await idem.get(ikey);
        if (first && first.ok) return res.json({ ...first, dup: true, state: view(userOf(token)) });
      }
      /* claim the key now, before any waiting, so a second copy that arrives meanwhile waits for this one */
      idem.set(ikey, new Promise(r => (settle = r)));
    }
    if (ROAD.has(req.params.name)) {
      /* the road distance comes from an outside service: wait at most 3 s, then price by the straight-line estimate */
      const rk = await Promise.race([
        geo.roadKm(String(body.pu || '').slice(0, 200), String(body.dr || '').slice(0, 200)),
        new Promise(r => setTimeout(() => r(null), 3000)),
      ]);
      if (rk) body.__road = rk;
    }
    try {
      let me = null;
      const job = state.run(() => {
        me = userOf(token);
        if (!me) return { ok: false, err: 'Please log in again.', auth: true };
        sweepNow();
        return fn(me, body);
      });
      if (ikey) {
        const mine = idem.get(ikey),
          drop = () => idem.get(ikey) === mine && idem.delete(ikey);
        job.then(
          x => {
            settle(x);
            x && x.ok ? setTimeout(drop, IDEM_MS).unref() : drop();
          },
          () => (settle(null), drop())
        );
        if (idem.size > 2000) for (const k of idem.keys()) { idem.delete(k); if (idem.size < 1000) break; }
      }
      const r = await job;
      if (r.auth) return res.status(401).json(r);
      /* say which form field a refusal is about, so the browser can mark it (the rules only return a message) */
      if (r.ok === false && !r.field) {
        const f = fieldFor(req.params.name, r.err);
        if (f) r.field = f;
      }
      res.json({ ...r, state: view(userOf(token)) });
    } catch (e) {
      fail(res, e);
    }
  });

  /* chat messages for one trip or rental, after the first `since` (members and staff only); read-only, so no queue */
  api.get('/chat/:k/:id', (req, res) => {
    const me = userOf(tokenOf(req));
    if (!me) return res.status(401).json({ ok: false, err: 'Please log in again.' });
    const r = domain.h.chatRead(me, req.params.k == 'r' ? 'r' : 'b', String(req.params.id).slice(0, 20), req.query.since);
    if (!r) return res.status(403).json({ ok: false, err: 'You are not part of this conversation.' });
    res.json(r);
  });
  api.post('/public/track', (req, res) => res.json(domain.publicTrack(req.body || {})));

  /* PROTOTYPE ONLY: no SMS/email provider is connected, so messages a provider would deliver (verification and
     reset codes, a recipient's Delivery PIN) are kept here, looked up by phone number or email. Disabled in production;
     replace with a real provider (e.g. Semaphore for SMS) before going live. */
  if (!cfg.production)
    api.get('/dev/inbox', (req, res) => {
      const to = String(req.query.to || '').trim().toLowerCase();
      if (to.length < 5) return res.json({ ok: false, err: 'Enter a phone number or email.' });
      res.json({ ok: true, messages: state.S.nt.filter(n => n.sim && n.addr == to).slice(0, 20).map(n => ({ ch: n.sim, t: n.t, b: n.b })) });
    });

  /* test-only: replace all data (never enabled in production) */
  if (cfg.allowTestSeed) {
    api.post('/test/seed', async (req, res) => {
      const { data = {}, passwords = {} } = req.body || {};
      await state.run(S => {
        const next = { ...emptyState(), ...data, cfg: { ...emptyState().cfg, ...(data.cfg || {}) } };
        next.users = (next.users || []).map(u => ({
          tv: 0,
          roles: [],
          ...u,
          pw: passwords[u.em] ? hashPassword(passwords[u.em]) : u.pw || '',
        }));
        state.replace(next);
      });
      res.json({ ok: true });
    });
  }

  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ ok: false, err: 'Not found.' }));
  app.get('/', (req, res) => res.redirect('/customer/'));
  /* the production build (npm run build:web) is used only while it is newer than every source file, so
     an edited source file is always what the browser gets and a stale build is never served */
  const distState = {};
  const distFresh = name => {
    const c = distState[name] || (distState[name] = { t: 0, ok: false });
    if (Date.now() - c.t < 3000) return c.ok;
    c.t = Date.now();
    try {
      const dir = path.join(cfg.frontendDir, name, 'dist'),
        meta = JSON.parse(fs.readFileSync(path.join(dir, '.build.json'), 'utf8'));
      c.ok = process.env.NO_DIST != '1' && meta.sources.every(f => fs.statSync(path.join(cfg.frontendDir, f)).mtimeMs <= meta.t);
    } catch (e) {
      c.ok = false;
    }
    return c.ok;
  };
  for (const name of ['customer', 'admin']) {
    const serve = express.static(path.join(cfg.frontendDir, name, 'dist'), {
      index: 'index.html',
      setHeaders: (res, f) => res.set('Cache-Control', /app\.[0-9a-f]{8}\.(js|css)$/.test(f) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    });
    app.use('/' + name, (req, res, next) => (distFresh(name) ? serve(req, res, next) : next()));
  }
  app.use(express.static(cfg.frontendDir, { extensions: ['html'], index: 'index.html' }));
  return app;
}

module.exports = { createApp };
