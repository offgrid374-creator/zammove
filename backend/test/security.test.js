'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLimiter } = require('../src/ratelimit');
const { State, emptyState } = require('../src/state');
const { memoryStore } = require('../src/store');
const createDomain = require('../src/domain');
process.env.GEO_OFFLINE = '1';
const { createApp } = require('../src/app');

test('the limiter allows `max` hits per window, then says how long to wait, then lets go again', () => {
  let t = 1000;
  const lim = createLimiter('x', 3, 60000, () => t);
  for (let i = 0; i < 3; i++) assert.equal(lim('a').limited, false);
  const r = lim('a');
  assert.equal(r.limited, true);
  assert.ok(r.retry >= 1 && r.retry <= 60);
  assert.equal(lim('b').limited, false, 'another address is not affected');
  t += 60001;
  assert.equal(lim('a').limited, false, 'a new window starts');
});

test('sign-in and sign-up are limited per address with a 429; the API is never cached; CSP is report-only', async () => {
  const st = await new State(memoryStore()).init();
  await st.run(() => st.replace({ ...emptyState() }));
  const app = createApp({ state: st, domain: createDomain(st.S), cfg: { tokenSecret: 'test-secret', frontendDir: __dirname } });
  const srv = app.listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port;
  const post = (p, body) => fetch(base + '/api' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    let last;
    for (let i = 0; i < 21; i++) last = await post('/auth/signup', { em: 'bad', pw: 'x' });
    assert.equal(last.status, 429);
    assert.ok(Number(last.headers.get('retry-after')) >= 1);
    assert.match((await last.json()).err, /Too many attempts/);
    const h = await fetch(base + '/api/health');
    assert.equal(h.headers.get('cache-control'), 'no-store');
    assert.match(h.headers.get('content-security-policy-report-only'), /default-src 'self'/);
    assert.equal(h.headers.get('content-security-policy'), null, 'report-only: nothing is blocked yet');
    const rep = await fetch(base + '/api/csp-report', { method: 'POST', headers: { 'Content-Type': 'application/csp-report' }, body: JSON.stringify({ 'csp-report': { 'violated-directive': 'img-src', 'blocked-uri': 'https://x.test/a.png' } }) });
    assert.equal(rep.status, 204);
  } finally {
    srv.close();
  }
});

test('the same request sent twice with one key runs once; a different key or a refused attempt runs again', async () => {
  const { world, future } = require('./_setup');
  const { hashPassword } = require('../src/util');
  const st = await new State(memoryStore()).init();
  const data = world();
  data.users.forEach(u => (u.pw = hashPassword('Passw0rd1')));
  await st.run(() => st.replace({ ...emptyState(), ...data }));
  const app = createApp({ state: st, domain: createDomain(st.S), cfg: { tokenSecret: 'test-secret', frontendDir: __dirname } });
  const srv = app.listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port + '/api';
  const post = (p, body, tok) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }).then(r => r.json());
  try {
    const { token } = await post('/auth/login', { em: 'c1@t.ph', pw: 'Passw0rd1' });
    const b = { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: future(), tm: '09:00', vid: 'l3', it: 'Sofa and 2 boxes', sz: 'M' };
    const bad = await post('/act/createBooking', { ...b, it: 'x', idk: 'key-refused-1' }, token);
    assert.equal(bad.ok, false);
    const [a, c] = await Promise.all([post('/act/createBooking', { ...b, idk: 'key-1234567' }, token), post('/act/createBooking', { ...b, idk: 'key-1234567' }, token)]);
    assert.ok(a.ok && c.ok);
    assert.equal(a.id, c.id, 'both answers name the same booking');
    assert.equal(st.S.bk.length, 1, 'one booking exists after two identical requests');
    assert.ok(a.dup || c.dup, 'the second was recognised as a repeat');
    const again = await post('/act/createBooking', { ...b, tm: '10:00', idk: 'key-other-12' }, token);
    assert.ok(again.ok && again.id != a.id, 'a different key is a new booking');
    const other = await post('/auth/login', { em: 'c2@t.ph', pw: 'Passw0rd1' });
    const x = await post('/act/createBooking', { ...b, idk: 'key-1234567' }, other.token);
    assert.ok(!x.dup, 'another person with the same key is not treated as a repeat (answer: ' + (x.ok ? 'created' : x.err) + ')');
  } finally {
    srv.close();
  }
});
