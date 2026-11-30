/* ZamMove API client, shared by the customer app and the Admin Panel.
   The browser never changes data itself: it calls the backend, and the backend answers with the
   logged-in user's view of the data (role-scoped), which replaces the local copy in S. */
const ZAPI = (() => {
  const BASE = window.ZM_API_BASE || '/api',
    TK = window.ZM_TOKEN_KEY || 'zm_token';
  let token = null;
  try {
    token = sessionStorage.getItem(TK);
  } catch (e) {}
  const setToken = t => {
    token = t || null;
    try {
      t ? sessionStorage.setItem(TK, t) : sessionStorage.removeItem(TK);
    } catch (e) {}
  };
  let lastVersion = -1;
  /* a thin progress bar at the top of the page while something the person asked for (a save, a send) is in flight.
     Background refreshes are not counted. It appears only if the wait lasts more than 250 ms, so quick answers never flash. */
  let inflight = 0,
    showT = 0,
    bar = null;
  const busy = d => {
    inflight = Math.max(0, inflight + d);
    if (typeof document == 'undefined') return;
    if (inflight && !showT && !(bar && bar.dataset.on)) {
      showT = setTimeout(() => {
        showT = 0;
        if (!inflight) return;
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'zprog';
          bar.setAttribute('aria-hidden', 'true'); // visual only; the buttons that were pressed already show their own busy state
          bar.style.cssText = 'position:fixed;top:0;left:0;height:3px;width:100%;z-index:99999;background:var(--ac,#0f766e);transform-origin:left;pointer-events:none;transition:opacity .2s';
          bar.innerHTML = '<span style="display:block;height:100%;width:35%;background:rgba(255,255,255,.55);animation:zprog 1s ease-in-out infinite"></span>';
          const st = document.createElement('style');
          st.textContent = '@keyframes zprog{0%{transform:translateX(-100%)}100%{transform:translateX(290%)}}@media (prefers-reduced-motion:reduce){#zprog span{animation:none!important;width:100%!important}}';
          document.head.appendChild(st);
          document.body.appendChild(bar);
        }
        bar.dataset.on = '1';
        bar.style.opacity = '1';
      }, 250);
    }
    if (!inflight) {
      if (showT) (clearTimeout(showT), (showT = 0));
      if (bar) (delete bar.dataset.on, (bar.style.opacity = '0'));
    }
  };
  /* actions that create a record or move money carry a key made from what is sent, so the server can recognise
     the same request sent twice (a double tap, a retry) and answer it once */
  const IDEMP = ['createBooking', 'createRental', 'createIncident', 'submitProof', 'payCancelFee', 'driverPay', 'rentalPay', 'ownerRemitSend', 'ownerHelper', 'ownerPayDriver'];
  const keyOf = (name, payload) => {
    const t = name + JSON.stringify(payload);
    let h1 = 5381, h2 = 52711;
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i);
      h1 = ((h1 * 33) ^ c) >>> 0;
      h2 = ((h2 * 31) ^ c) >>> 0;
    }
    return 'k' + h1.toString(36) + h2.toString(36) + t.length.toString(36);
  };
  const api = {
    onState: null, // called with the new view after every response that carries one
    onLogout: null, // called when the server says the session is no longer valid
    token: () => token,
    setToken,
    version: () => lastVersion,
    async req(method, path, body) {
      let r;
      const track = method == 'POST';
      if (track) busy(1);
      /* never wait forever: a request that hangs is stopped and the user is told (photos get longer) */
      const data = body ? JSON.stringify(body) : undefined,
        ctl = typeof AbortController != 'undefined' ? new AbortController() : null,
        limit = data && data.length > 200000 ? 60000 : 25000,
        timer = ctl && setTimeout(() => ctl.abort(), limit);
      try {
        r = await fetch(BASE + path, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
          },
          body: data,
          ...(ctl ? { signal: ctl.signal } : {}),
        });
      } catch (e) {
        return {
          ok: false,
          net: true,
          err:
            e && e.name == 'AbortError'
              ? 'The server is taking too long to answer. Check your connection, then check whether it went through before trying again.'
              : 'Cannot reach the ZamMove server. Check your connection and try again.',
        };
      } finally {
        if (timer) clearTimeout(timer);
        if (track) busy(-1);
      }
      let j = {};
      try {
        j = await r.json();
      } catch (e) {
        j = { ok: false, err: 'Unexpected server response (' + r.status + ').' };
      }
      if (r.status == 401 && token) {
        setToken(null);
        if (api.onLogout) api.onLogout(j.err || 'Your session ended. Please log in again.');
      }
      /* a background refresh that started before an action can finish after it: never let older data
         replace newer data (the version only goes up) */
      if (j.state && !(typeof j.state.version == 'number' && j.state.version < lastVersion && !path.startsWith('/auth/'))) {
        lastVersion = j.state.version;
        if (api.onState) api.onState(j.state);
      }
      return j;
    },
    /* run a server-side action as the logged-in user */
    act: (name, payload) => {
      const p = payload || {};
      return api.req('POST', '/act/' + name, IDEMP.includes(name) && !p.idk ? { ...p, idk: keyOf(name, p) } : p);
    },
    inflight: () => inflight,
    /* signup | login | forgot | reset | owner-setup */
    async auth(op, payload) {
      const j = await api.req('POST', '/auth/' + op, payload || {});
      if (j.ok && j.token) setToken(j.token);
      return j;
    },
    refresh: () => api.req('GET', '/state'),
    publicTrack: ref => api.req('POST', '/public/track', { ref }),
    logout() {
      setToken(null);
      lastVersion = -1;
    },
  };
  /* Idle sign-out: after ZM_IDLE_MIN minutes with no tap, click or key the session is ended on this device (the
     Admin Panel sets 20; the customer app 120 so a driver on a long trip is not signed out). Background refreshes
     and GPS sharing do not count as activity. */
  if (typeof document != 'undefined') {
    let last = Date.now();
    const touch = () => (last = Date.now());
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => document.addEventListener(ev, touch, { passive: true, capture: true }));
    setInterval(() => {
      const min = +window.ZM_IDLE_MIN || 0;
      if (min && token && Date.now() - last > min * 60000) {
        const m = 'You were signed out after ' + (min >= 60 ? min / 60 + ' hour' + (min >= 120 ? 's' : '') : min + (min == 1 ? ' minute' : ' minutes')) + ' without activity. Please log in again.';
        setToken(null);
        lastVersion = -1;
        last = Date.now();
        if (api.onLogout) api.onLogout(m);
      }
    }, 15000);
    window.ZAPI_IDLE_CHECK = () => ((last = 0), void 0); // for tests: makes the next check see the session as idle
  }
  return api;
})();
