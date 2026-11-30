'use strict';
/* Photos leave the server as short signed addresses, not inline base64 (see src/media.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMedia } = require('../src/media');

const big = 'data:image/jpeg;base64,' + Buffer.alloc(3000, 7).toString('base64');
const tiny = 'data:image/png;base64,AAAA';
const fakeRes = () => {
  const r = { code: 200, headers: {}, body: null };
  r.status = c => ((r.code = c), r);
  r.set = h => (Object.assign(r.headers, h), r);
  r.end = b => ((r.body = b), r);
  return r;
};
const get = (m, url) => {
  const u = new URL(url, 'http://x'),
    res = fakeRes();
  m.serve({ params: { hash: u.pathname.split('/').pop() }, query: Object.fromEntries(u.searchParams) }, res);
  return res;
};

test('big images become addresses, small ones and everything else stay, and unchanged parts are shared', () => {
  const m = createMedia('secret');
  const keep = { id: 1, list: [1, 2, 3] };
  const v = { vh: [{ id: 'V1', ph: big, ic: tiny }], other: keep, note: 'hello' };
  const s = m.slim(v);
  assert.match(s.vh[0].ph, /^\/api\/media\/[0-9a-f]{40}\?b=\d+&s=[0-9a-f]{20}$/);
  assert.equal(s.vh[0].ic, tiny);
  assert.equal(s.other, keep, 'a part with no image is not copied');
  assert.equal(v.vh[0].ph, big, 'the original is not changed');
  assert.equal(m.slim(v).vh[0].ph, s.vh[0].ph, 'the same photo always has the same address (browsers keep it)');
});

test('the address serves the picture with private caching; a forged or changed one does not', () => {
  const m = createMedia('secret');
  const url = m.slim({ p: big }).p;
  const ok = get(m, url);
  assert.equal(ok.code, 200);
  assert.equal(ok.headers['Content-Type'], 'image/jpeg');
  assert.match(ok.headers['Cache-Control'], /^private/);
  assert.equal(ok.body.length, 3000);
  assert.equal(get(m, url.replace(/s=[0-9a-f]{20}/, 's=' + '0'.repeat(20))).code, 404, 'wrong signature');
  assert.equal(get(m, url.replace(/b=\d+/, 'b=1')).code, 404, 'expired bucket');
  const other = createMedia('another-secret');
  assert.equal(get(other, url).code, 404, 'another server secret does not accept it');
  assert.equal(get(m, '/api/media/' + 'a'.repeat(40) + '?b=1&s=x').code, 404);
});

test('an address sent back by the browser turns into the stored picture again, and strangers stay text', () => {
  const m = createMedia('secret');
  const url = m.slim({ p: big }).p;
  assert.deepEqual(m.restore({ ph: url, list: [url], t: 'text' }), { ph: big, list: [big], t: 'text' });
  const fake = '/api/media/' + 'b'.repeat(40) + '?b=1&s=' + 'c'.repeat(20);
  assert.equal(m.restore({ ph: fake }).ph, fake, 'an unknown address is not turned into anything');
});
