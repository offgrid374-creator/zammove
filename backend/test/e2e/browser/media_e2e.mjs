import { chromium } from 'playwright-core';
import { as, photo } from './_api.mjs';
/* an application with document photos for the admin to open (the demo customer applies to be an owner) */
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);
const pv = photo();
await (await as('customer@zammove.test'))('apply', { roles: ['owner'], phone: '09171234567', address: 'Tetuan, Zamboanga City', tin: '123456789', terms: true, privacy: true, docs: { owner: [photo(), photo(), photo()] }, veh: { type: 'sd', brand: 'Toyota', model: 'Vios', plate: 'MED 1234', color: 'White', year: 2022, regExp: day(300), doc: pv, ins: 'CTPL-1', insExp: day(300), insDoc: pv, seats: 5, trans: 'Automatic', fuel: 'Gasoline', crName: 'Carla Mendoza', vph: { front: pv, back: pv, left: pv, right: pv } } });
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
let fails=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++;};
const p = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
const errs=[]; p.on('pageerror', e => errs.push(e.message));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await p.goto('http://localhost:3100/admin/'); await sleep(1000);
await p.fill('input >> nth=0','admin@zammove.test'); await p.fill('input[type=password]','TestPass1'); await p.keyboard.press('Enter'); await sleep(2500);
const info = await p.evaluate(async () => {
  const out = { tried: 0, good: 0, srcs: 0 };
  for (const a of S.apps || []) for (let j = 0; j < (a.docs || []).length; j++) {
    if (!a.docs[j].file) continue; out.tried++;
    showDoc('app', a.id, j);
    const im = document.querySelector('#mod img'); if (!im) continue;
    if (im.getAttribute('src').startsWith('/api/media/')) out.srcs++;
    await new Promise(r => (im.complete ? r() : ((im.onload = r), (im.onerror = r))));
    if (im.naturalWidth > 0) out.good++;
    if (out.tried >= 6) return out;
  }
  return out;
});
console.log(JSON.stringify(info));
let seen = info.srcs, good = info.good;
ok(seen > 0, 'documents open from media addresses: ' + seen);
ok(good == seen, 'each one loaded as a real image: ' + good + '/' + seen);
ok(!errs.length, 'no page errors ' + errs.join('|'));
await br.close(); console.log(fails ? fails+' FAILED' : 'ALL PASSED');
