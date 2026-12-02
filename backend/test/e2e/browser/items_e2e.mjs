/* The item picker (step "What are you moving") on the booking form (2026-12-02). Search and pick, quick buttons,
 * quantities, "Other"; it writes the usual text, suggests the load size and weight (never over a choice made by
 * hand), sends the list with the booking, and the driver's checklist shows the picked items. */
import { chromium } from 'playwright-core';
import { as } from './_api.mjs';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);
const open = async w => {
  const P = await br.newPage({ viewport: { width: w, height: 900 } }); P.on('pageerror', e => errs.push(e.message));
  await P.goto(B + '/customer/'); await sleep(800);
  const r = await P.evaluate(() => ZAPI.auth('login', { em: 'customer@zammove.test', pw: 'Demo1234' }));
  await P.evaluate(([me]) => { S.me = me; S.ws = 'customer'; save(); }, [r.me]);
  await P.evaluate(() => ZAPI.refresh().then(() => { location.hash = '#book'; view = 'book'; render(); })); await sleep(1500);
  return P;
};
for (const w of [390, 1366]) {
  const P = await open(w);
  ok(await P.locator('#zit-search').isVisible() && !(await P.locator('#it').isVisible()), `[${w}] the picker replaces the typing box`);
  ok((await P.locator('label[for="zit-search"]').innerText()).trim() == 'Your items', `[${w}] the picker is labelled Your items`);
  await P.fill('#zit-search', 'tab'); await sleep(300);
  const sug = await P.locator('#zit-sug [data-zit="pick"]').allInnerTexts();
  ok(sug.some(s => /Dining table/.test(s)) && sug.some(s => /Coffee table/.test(s)), `[${w}] typing "tab" suggests tables: ` + sug.slice(0, 3).join(' | '));
  await P.locator('#zit-sug [data-zit="pick"]', { hasText: 'Dining table' }).click(); await sleep(200);
  await P.fill('#zit-search', 'chair'); await sleep(200); await P.keyboard.press('Enter'); await sleep(200);
  for (let i = 0; i < 5; i++) await P.locator('[data-zit="inc"][data-i="1"]').click();
  await P.locator('.zit-chip', { hasText: /^Box$/ }).click(); await P.locator('.zit-chip', { hasText: /^Box$/ }).click(); await P.locator('.zit-chip', { hasText: /^Refrigerator$/ }).click(); await sleep(200);
  await P.fill('#zit-other', 'Rice cooker stand'); await P.click('[data-zit="addother"]'); await sleep(300);
  const txt = await P.inputValue('#it');
  ok(txt == 'Dining table x1, Chair x6, Box (medium) x2, Refrigerator x1, Rice cooker stand x1', `[${w}] it writes the usual description: ` + txt);
  ok(/handle with care/.test(await P.locator('#zit-rows').innerText()) && /other/.test(await P.locator('#zit-rows').innerText()), `[${w}] the refrigerator is marked handle with care, the own item as other`);
  ok((await P.inputValue('#z7-sz')) == 'M' && +(await P.inputValue('#z7-wt')) > 100, `[${w}] load size and weight are suggested: ${await P.inputValue('#z7-sz')}, ${await P.inputValue('#z7-wt')} kg`);
  /* a size picked by hand stays */
  await P.selectOption('#z7-sz', 'L'); await sleep(200);
  await P.locator('[data-zit="inc"][data-i="0"]').click(); await sleep(300);
  ok((await P.inputValue('#z7-sz')) == 'L', `[${w}] a load size chosen by hand is not overwritten`);
  await P.locator('[data-zit="del"][data-i="0"]').click(); await sleep(200);
  ok(!/Dining table/.test(await P.inputValue('#it')), `[${w}] × removes an item`);
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${w}] no sideways scroll`);
  if (w == 390) { await P.screenshot({ path: 'items-390.png', fullPage: true }); await P.close(); continue; }

  /* send it (desktop): the list goes with the booking */
  await P.evaluate(d => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; set('pu', 'Tetuan, Zamboanga City'); set('dr', 'Putik, Zamboanga City'); set('dt', d); set('tm', '10:00'); }, day(5));
  await sleep(600);
  await P.locator('[data-a="pick"][data-id="l3"]').first().click(); await sleep(500); // an L300 van fits a large load
  if (await P.locator('#lc').count()) await P.check('#lc');
  await P.locator('[data-a="submitbk"]').click(); await sleep(2500);
  const b = await P.evaluate(() => ZAPI.refresh().then(() => S.bk.filter(x => x.cu == S.me.em).pop()));
  ok(b && Array.isArray(b.items) && b.items.length == 4 && b.items.some(x => x.n == 'Chair' && x.q == 6), 'the booking carries the picked list: ' + JSON.stringify(b && b.items && b.items.map(x => x.n + ':' + x.q)));
  /* the next booking starts with an empty list */
  await P.evaluate(() => { location.hash = '#book'; view = 'book'; render(); }); await sleep(1200);
  ok((await P.locator('#zit-rows li').count()) == 0, 'after a booking went through, the list starts empty');
  /* the driver's checklist shows the picked items */
  const D = await as('driver2@zammove.test');
  await D('setAvail', { s: 'Available' }); await D('accept', { id: b.id });
  let st;
  for (const to of ['On the Way to Pickup', 'Awaiting Down Payment']) st = (await D('step', { id: b.id, to })).state;
  const bb = st.bk.find(x => x.id == b.id), half = Math.round(Math.round((+bb.tot || 0) * 100) / 2) / 100;
  await D('driverPay', { id: b.id, kind: 'down', g: 0, c: half, rcv: half });
  await D('step', { id: b.id, to: 'Items Loaded', note: 'loaded' });
  const v = await (await as('customer@zammove.test'))('vNewPin', { id: b.id }); // the pre-departure check starts
  const ver = v.state.bk.find(x => x.id == b.id).ver || {};
  const names = (ver.items || []).map(x => x.n + ':' + x.q + (x.fr ? ':fr' : ''));
  ok(names.includes('Chair:6') && names.includes('Refrigerator:1:fr'), 'the driver’s checklist lists the picked items with the fragile mark: ' + names.join(', '));
  await P.close();
}
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
