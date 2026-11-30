'use strict';
/* A small per-address limiter: at most `max` hits per `windowMs` for one name (for example "login") and one address.
 * In memory, so it resets when the server restarts; it slows down guessing and mass sign-ups, nothing more.
 * (Each account also has its own lockout after 5 wrong passwords; this is the second layer, per address.) */
function createLimiter(name, max, windowMs, now = Date.now) {
  const hits = new Map();
  return key => {
    const t = now(),
      k = String(key || 'x');
    let e = hits.get(k);
    if (!e || t > e.until) hits.set(k, (e = { n: 0, until: t + windowMs }));
    e.n++;
    if (hits.size > 5000) for (const [kk, v] of hits) if (t > v.until) hits.delete(kk);
    return e.n > max ? { limited: true, retry: Math.max(1, Math.ceil((e.until - t) / 1000)), name } : { limited: false };
  };
}
module.exports = { createLimiter };
