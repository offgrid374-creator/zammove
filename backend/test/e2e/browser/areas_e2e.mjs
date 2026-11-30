import { chromium } from 'playwright-core';
import fs from 'fs';
fs.mkdirSync('ar', { recursive: true });
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const mk = async (extra = {}) => { const c = await br.newContext({ viewport: { width: 1366, height: 900 }, ...extra }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); return p; };
const login = async (p, em, ws, wp) => { await p.goto(B + '/customer/'); await sleep(900); const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em); await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = S.wp || {}; if (wp) S.wp[ws] = wp; save(); }, [r.me, ws, wp]); await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1000); };
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);

/* ---- 1. the administrator sees the rental areas page and sets a fee ---- */
const A = await mk();
await A.goto(B + '/admin/'); await sleep(900);
await A.locator('input').nth(0).fill('admin@zammove.test'); await A.locator('input').nth(1).fill('TestPass1');
await A.locator('button:has-text("Sign in")').click(); await sleep(2500);
await A.locator('.zad-grp[data-g="Fleet & rentals"]').click().catch(() => {}); await sleep(200);
await A.locator('#nav a[data-p="rar"]').click(); await sleep(1000);
const t = await A.innerText('#app');
ok(/Rental areas/.test(t) && /Zamboanga City/.test(t) && /Zamboanga del Sur/.test(t) && /Hauling and moving are not affected/.test(t), 'the admin page lists the areas and says hauling is not affected');
await A.fill('#ra-zds-fee', '1500'); await A.locator('[data-a="zad-ra-save"][data-id="zds"]').click(); await sleep(1200);
ok(/Rental area saved/.test(await A.innerText('#app')), 'the fee for Zamboanga del Sur is saved');
await A.fill('#ra-new-nm', 'Basilan'); await A.fill('#ra-new-lat', '6.4296'); await A.fill('#ra-new-lng', '121.9872'); await A.fill('#ra-new-r', '40'); await A.fill('#ra-new-fee', '800');
await A.locator('[data-a="zad-ra-add"]').click(); await sleep(1200);
ok(/Basilan/.test(await A.innerText('#app')), 'a new area can be added');
await A.screenshot({ path: 'ar/admin-areas.png', fullPage: true });
await A.fill('#ra-zdn-fee', '0'); await A.locator('#ra-zdn-on').evaluate(e => e.click()); await A.locator('[data-a="zad-ra-save"][data-id="zdn"]').click(); await sleep(1200);
ok(/Off/.test(await A.locator('.zad-ra').nth(3).innerText()), 'an area can be switched off');

/* ---- 2. the customer: the rental form follows the approved areas ---- */
const C = await mk({ geolocation: { latitude: 7.8257, longitude: 123.437, accuracy: 20 }, permissions: ['geolocation'] });
await login(C, 'customer@zammove.test', 'customer');
await C.evaluate(() => { location.hash = '#rent'; view = 'rent'; render(); }); await sleep(1500);
/* open a vehicle's request form: dates, a model, a unit (the real Rent page controls) */
await C.fill('#fx-s', day(12)); await C.locator('#fx-s').dispatchEvent('change'); await sleep(500);
await C.fill('#fx-e', day(13)); await C.locator('#fx-e').dispatchEvent('change'); await sleep(900);
const m0 = C.locator('[data-a="fx-model"]').first(); if (await m0.count()) { await m0.click(); await sleep(700); }
const u0 = C.locator('[data-a="fx-unit"]').first(); if (await u0.count()) { await u0.click(); await sleep(900); }
let hasForm = await C.locator('#rp').count();
console.log('  rental pickup box present:', hasForm);
if (hasForm) {
  await C.fill('#rp', 'pag'); await sleep(900);
  const sug = await C.locator('#s-rp [data-a="sg"]').allInnerTexts();
  ok(sug.some(x => /Pagadian, Zamboanga del Sur/.test(x)), 'typing “pag” suggests Pagadian (rental areas): ' + sug.slice(0, 3).join(' | '));
  await C.locator('#s-rp [data-a="sg"]', { hasText: 'Pagadian, Zamboanga del Sur' }).first().click(); await sleep(400);
  ok(/Pickup in Zamboanga del Sur/.test(await C.locator('#zar-line').innerText()), 'the line under the boxes names the pickup area: ' + (await C.locator('#zar-line').innerText()));
  await C.fill('#rr', 'Tetuan, Zamboanga City'); await C.locator('#rr').dispatchEvent('change'); await sleep(300);
  const line = await C.locator('#zar-line').innerText();
  ok(/return in Zamboanga City/.test(line) && /₱1,500/.test(line), 'return in the city, with the ₱1,500 location fee: ' + line);
  await C.fill('#rr', 'Makati, Metro Manila (14.55470, 121.02440)'); await C.locator('#rr').dispatchEvent('change'); await sleep(300);
  ok(/outside our rental coverage/.test(await C.locator('#zar-line').innerText()), 'a place outside every area is flagged');
  await C.locator('[data-a="loc"][data-f="rp"]').click(); await sleep(2500);
  ok(/Zamboanga del Sur/.test(await C.locator('#lm2').innerText().catch(() => '')) && /\(7\.8/.test(await C.inputValue('#rp')), 'my current location (Pagadian) is accepted for a rental');
  await C.screenshot({ path: 'ar/customer-rent.png', fullPage: true });
}

/* ---- 3. hauling: the form says why, and the server refuses ---- */
await C.evaluate(() => { location.hash = '#book'; view = 'book'; render(); }); await sleep(1500);
await C.fill('#pu', 'Pagadian City, Zamboanga del Sur'); await C.locator('#pu').dispatchEvent('input'); await sleep(900);
const hm = await C.locator('#zar-h-pu').innerText().catch(() => '');
ok(/only within Zamboanga City/.test(hm), 'hauling pickup in Pagadian shows: ' + hm.slice(0, 90));
const sugH = await C.locator('#s-pu [data-a="sg"]').allInnerTexts();
ok(!sugH.some(x => /Pagadian|Sibugay|Dipolog/i.test(x)), 'hauling suggestions never include another province');
const srv = await C.evaluate(d => ZAPI.act('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Pagadian City, Zamboanga del Sur (7.82570, 123.43700)', dt: d, tm: '10:00', vid: 'l3', mv: 0, it: 'boxes x3, small table', sz: 'S' }), day(3));
ok(!srv.ok && /only within Zamboanga City/.test(srv.err), 'the server refuses it too: ' + srv.err.slice(0, 80));
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
