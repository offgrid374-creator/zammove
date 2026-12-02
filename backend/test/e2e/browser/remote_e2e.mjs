/* A customer who is not there (2026-12-02): in the trip chat they authorize departure (instead of the Start PIN in
 * person) and confirm delivery from the driver's drop-off photo (instead of the Delivery PIN). */
import { chromium } from 'playwright-core';
import { as, day } from './_api.mjs';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const open = async (em, ws, wp, w) => {
  const p = await br.newPage({ viewport: { width: w, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(B + '/customer/'); await sleep(800);
  const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em);
  await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = wp ? { [ws]: wp } : {}; save(); }, [r.me, ws, wp]);
  await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
  return p;
};
/* open the chat, then that trip's conversation (clicked in the page: the trip button can sit behind the panel) */
const chat = async (p, id) => {
  await p.evaluate(() => document.querySelector('#zc-fab') && document.querySelector('#zc-fab').click()); await sleep(600);
  await p.evaluate(id => { const el = [...document.querySelectorAll('[data-zc="th"]')].find(e => e.dataset.id == id); if (el) el.click(); }, id);
  await sleep(1200);
};

/* a trip at "Items Loaded" */
const C = await as('customer@zammove.test'), D = await as('driver2@zammove.test');
const { id } = await C('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(4), tm: '09:00', vid: 'l3', mv: 0, it: 'Sofa (3-seater) x1, Box (medium) x4', sz: 'M' });
await D('setAvail', { s: 'Available' }); await D('accept', { id });
let st;
for (const to of ['On the Way to Pickup', 'Awaiting Down Payment']) st = (await D('step', { id, to })).state;
const b0 = st.bk.find(x => x.id == id), half = Math.round(Math.round((+b0.tot || 0) * 100) / 2) / 100;
await D('driverPay', { id, kind: 'down', g: 0, c: half, rcv: half });
await D('step', { id, to: 'Items Loaded' });

for (const w of [390, 1366]) {
  const P = await open('customer@zammove.test', 'customer', '', w);
  await chat(P, id);
  const card = P.locator('.zc-card');
  ok(await card.isVisible() && /ready to leave/.test(await card.innerText()), `[${w}] the chat offers "Authorize departure" at the Start PIN step`);
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${w}] no sideways scroll`);
  ok(await P.evaluate(() => { const h = document.querySelector('#zc-panel .zc-h').getBoundingClientRect(), c = document.querySelector('#zc-panel .zc-card').getBoundingClientRect(); return h.height < 120 && c.top - h.bottom < 40; }), `[${w}] the chat keeps its layout: the card sits right under the header`);
  if (w == 390) { await P.screenshot({ path: 'remote-390.png' }); await P.close(); continue; }
  await card.locator('[data-zc="remote-start"]').click(); await sleep(400);
  ok(await P.locator('dialog.zcf[open]').count() == 1 && /someone you trust/.test(await P.locator('dialog.zcf').innerText()), 'it asks for confirmation and says when to use it');
  await P.click('.zcf-ok'); await sleep(1800);
  const v = await P.evaluate(id => ZAPI.refresh().then(() => S.bk.find(x => x.id == id).ver), id);
  ok(v && v.pinOk && v.pinOk.via == 'remote', 'departure is authorized, recorded as remote');
  ok(/authorized departure remotely/.test(await P.locator('#zc-msgs').innerText()), 'a note from ZamMove appears in the chat');
  ok(!(await P.locator('.zc-card [data-zc="remote-start"]').count()), 'the button is gone once it is done');
  await P.close();
}

/* the driver goes on: plate, checklist, confirmations, departure, arrival */
const bv = (await (await fetch(B + '/api/state', { headers: { Authorization: 'Bearer ' + (await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ em: 'driver2@zammove.test', pw: 'Demo1234' }) })).json()).token } })).json()).state;
const bk = bv.bk.find(x => x.id == id), veh = bv.vh.find(x => x.id == bk.veh);
/* the customer is not there: the driver sends a photo of the vehicle from the chat, the customer confirms from it */
{
  const Dv = await open('driver2@zammove.test', 'driver', 'trip', 1366);
  await chat(Dv, id);
  ok(/The customer checks the plate/.test(await Dv.locator('.zc-card').innerText()), 'the driver’s chat offers to send a photo of the vehicle');
  await Dv.setInputFiles('#vz-pph', 'car.png'); await Dv.click('[data-a="vz-pph"]'); await sleep(1800);
  await Dv.close();
  const Cv = await open('customer@zammove.test', 'customer', '', 1366);
  await chat(Cv, id);
  ok(await Cv.locator('.zc-card img.zc-ph').count() == 1 && /Check the vehicle/.test(await Cv.locator('.zc-card').innerText()), 'the customer sees the vehicle photo next to the booked plate');
  await Cv.click('.zc-card [data-a="vz-cplph"]'); await sleep(300); await Cv.click('.zcf-ok'); await sleep(1600);
  const pl = await Cv.evaluate(id => ZAPI.refresh().then(() => S.bk.find(x => x.id == id).ver.plate), id);
  ok(pl && pl.match && pl.via == 'photo', 'the customer confirmed the vehicle from the photo');
  await Cv.close();
}
const items = bk.ver.items;
await D('vSave', { id, count: items.reduce((s, x) => s + (x.q || 1), 0), items: items.map(() => true), frag: items.map(x => (x.fr ? { pad: true, strap: true } : {})) });
await D('vDriverConfirm', { id }); await C('vCustomerConfirm', { id, reviewed: true }); await D('vAuthorize', { id });
await D('step', { id, to: 'Arrived at Destination' });

/* delivery: the driver sends a photo from the chat; the customer confirms from it */
const Dp = await open('driver2@zammove.test', 'driver', 'trip', 1366);
await chat(Dp, id);
ok(/Customer not at the drop-off/.test(await Dp.locator('.zc-card').innerText()), 'the driver’s chat offers to send a drop-off photo');
await Dp.setInputFiles('#zc-dph', 'car.png'); await Dp.click('[data-zc="dphoto"]'); await sleep(1800);
ok(await Dp.evaluate(id => ZAPI.refresh().then(() => !!(S.bk.find(x => x.id == id).dver || {}).ph), id), 'the photo is sent');
const Cp = await open('customer@zammove.test', 'customer', '', 1366);
await chat(Cp, id);
ok(await Cp.locator('.zc-card img.zc-ph').count() == 1, 'the customer sees the drop-off photo in the chat');
await Cp.click('[data-zc="remote-deliver"]'); await sleep(300); await Cp.click('.zcf-ok'); await sleep(1800);
const fin = await Cp.evaluate(id => ZAPI.refresh().then(() => S.bk.find(x => x.id == id)), id);
ok(fin.st == 'Delivery Confirmation' && fin.dver.ok.via == 'remote', 'the delivery is confirmed remotely: ' + fin.st);
ok(/confirmed the delivery remotely/.test(await Cp.locator('#zc-msgs').innerText()), 'and noted in the chat');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
