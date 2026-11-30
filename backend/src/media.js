'use strict';
/* Photos and documents are stored as data URLs (a long base64 string). Sending them inside every state refresh
 * made the Admin Panel download about 2 MB every 10 seconds. Here every big image in what the server sends is
 * replaced by a short address, /api/media/<hash>?b=<bucket>&s=<signature>:
 *
 *   - <hash> is the SHA-1 of the data URL, so the same photo always has the same address and a browser keeps it.
 *   - The address carries a signature (HMAC with the server secret, over the hash and a 30-minute bucket), so only
 *     a signed-in session that was handed the address can fetch the picture. An <img> tag cannot send a login
 *     header, which is why the address itself is the permission. The current and the previous bucket are accepted.
 *   - Incoming data goes the other way: if the browser sends one of these addresses back (for example when a form
 *     saves a record that already has a photo), it is turned back into the stored data URL before any rule sees it.
 * The storage format does not change. Small images (icons, signatures under 1 KB) stay inline. */
const crypto = require('crypto');

const BUCKET_MS = 30 * 60 * 1000;
const DATA_RE = /^data:image\/(jpeg|png|webp|gif);base64,/;
const URL_RE = /^\/api\/media\/([0-9a-f]{40})\?b=(\d+)&s=([0-9a-f]{20})$/;
const MIN_LEN = 1000;
const CAP = 4000; // pictures remembered for serving; the oldest are dropped first

function createMedia(secret) {
  const byHash = new Map(); // hash -> data URL
  const hashOf = new Map(); // data URL -> hash (so the SHA-1 of a long string is computed once)
  const sig = (hash, b) => crypto.createHmac('sha256', String(secret)).update(hash + '|' + b).digest('hex').slice(0, 20);
  const bucket = () => Math.floor(Date.now() / BUCKET_MS);

  const remember = dataUrl => {
    let h = hashOf.get(dataUrl);
    if (!h) {
      h = crypto.createHash('sha1').update(dataUrl).digest('hex');
      hashOf.set(dataUrl, h);
      byHash.set(h, dataUrl);
      while (byHash.size > CAP) {
        const old = byHash.keys().next().value;
        hashOf.delete(byHash.get(old));
        byHash.delete(old);
      }
    }
    return h;
  };
  const urlFor = dataUrl => {
    const h = remember(dataUrl),
      b = bucket();
    return `/api/media/${h}?b=${b}&s=${sig(h, b)}`;
  };

  /* a copy of `x` with every big image replaced by its address; parts that hold no image are shared, not copied */
  const slim = x => {
    if (typeof x == 'string') return x.length >= MIN_LEN && DATA_RE.test(x) ? urlFor(x) : x;
    if (!x || typeof x != 'object') return x;
    if (Array.isArray(x)) {
      let out = null;
      for (let i = 0; i < x.length; i++) {
        const v = slim(x[i]);
        if (v !== x[i]) (out = out || x.slice())[i] = v;
      }
      return out || x;
    }
    let out = null;
    for (const k of Object.keys(x)) {
      const v = slim(x[k]);
      if (v !== x[k]) (out = out || { ...x })[k] = v;
    }
    return out || x;
  };

  /* the other direction, for what the browser sends */
  const restore = x => {
    if (typeof x == 'string') {
      const m = x.length < 120 && URL_RE.exec(x);
      return m && byHash.has(m[1]) ? byHash.get(m[1]) : x;
    }
    if (!x || typeof x != 'object') return x;
    if (Array.isArray(x)) return x.map(restore);
    const out = {};
    for (const k of Object.keys(x)) out[k] = restore(x[k]);
    return out;
  };

  /* Express handler for GET /api/media/:hash */
  const serve = (req, res) => {
    const h = String(req.params.hash || ''),
      b = Number(req.query.b),
      s = String(req.query.s || ''),
      now = bucket();
    const good = /^[0-9a-f]{40}$/.test(h) && (b === now || b === now - 1) && /^[0-9a-f]{20}$/.test(s) && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sig(h, b)));
    const data = good && byHash.get(h);
    if (!data) return res.status(404).end();
    const comma = data.indexOf(','),
      type = data.slice(5, data.indexOf(';'));
    res.set({
      'Content-Type': type,
      /* private: only this browser keeps it. The address changes every 30 minutes, so a leaked link also expires. */
      'Cache-Control': 'private, max-age=1800',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(Buffer.from(data.slice(comma + 1), 'base64'));
  };
  return { slim, restore, serve, urlFor };
}

module.exports = { createMedia };
