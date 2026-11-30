import { chromium } from 'playwright-core';
import fs from 'fs';
fs.mkdirSync('ar', { recursive: true });
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const mk = async () => { const c = await br.newContext({ viewport: { width: 1366, height: 900 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); return p; };
const login = async (p, em, ws, wp) => { await p.goto(B + '/customer/'); await sleep(900); const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em); await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = S.wp || {}; if (wp) S.wp[ws] = wp; save(); }, [r.me, ws, wp]); await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200); };
const act = (p, n, x) => p.evaluate(([n, x]) => ZAPI.act(n, x), [n, x]);
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);
const png = async p => 'x';

const O = await mk(); await login(O, 'owner1@zammove.test', 'owner', 'rent');
await O.click('#fx-tab-owner-veh'); await sleep(600); // the rate and area settings are under Vehicles for rent
const first = O.locator('.card:has([data-a="fx-vr"])').first();
ok(await first.locator('.fx-ar').count() >= 4, 'each vehicle card lists the approved areas: ' + (await first.locator('.fx-ar').count()) + ' checkboxes');
ok((await first.locator('.fx-ar:checked').count()) == (await first.locator('.fx-ar').count()), 'by default every area is ticked (offered everywhere)');
const vid = await first.locator('[data-a="fx-vr"]').first().getAttribute('data-id');
/* untick everything: refused */
for (const b of await first.locator('.fx-ar').all()) await b.evaluate(e => (e.checked = false));
await first.locator('[data-a="fx-vr"][data-on="1"]').click(); await sleep(800);
ok(!(await O.evaluate(id => (S.vh.find(v => v.id == id).rent || {}).areas, vid)), 'with nothing ticked the save is refused (nothing stored)');
/* keep only the city (a daily rate is needed to offer it) */
await first.locator('input[id^="fx-day-"]').fill('2500');
const boxes = first.locator('.fx-ar'); const n = await boxes.count();
for (let i = 0; i < n; i++) { const v = await boxes.nth(i).getAttribute('value'); await boxes.nth(i).evaluate((e, keep) => (e.checked = keep), v == 'zc'); }
await first.locator('[data-a="fx-vr"][data-on="1"]').click(); await sleep(1500);
const stored = await O.evaluate(id => ZAPI.refresh().then(() => (S.vh.find(v => v.id == id).rent || {}).areas), vid);
ok(JSON.stringify(stored) == '["zc"]', 'only Zamboanga City is saved for the vehicle: ' + JSON.stringify(stored));
await O.screenshot({ path: 'ar/owner-areas.png', fullPage: true });
/* a renter cannot take it to Pagadian, but can in the city */
const C = await mk(); await login(C, 'customer@zammove.test', 'customer');
const base = { veh: vid, s: day(12), e: day(13), lic: 'N01-23-456789', exp: day(900), ip: 'data:image/jpeg;base64,AAAA', lp: 'data:image/jpeg;base64,AAAA' };
const bad = await act(C, 'createRental', { ...base, pu: 'Pagadian City, Zamboanga del Sur (7.82570, 123.43700)', rt: 'Tetuan, Zamboanga City' });
ok(!bad.ok && /offered only in: Zamboanga City/.test(bad.err), 'a Pagadian pickup is refused for it: ' + (bad.err || '').slice(0, 80));
const good = await act(C, 'createRental', { ...base, pu: 'Tetuan, Zamboanga City', rt: 'Tetuan, Zamboanga City' });
ok(good.ok, 'a city rental is accepted: ' + (good.err || ''));
/* tick everything again: back to "everywhere" */
await O.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1000);
const f2 = O.locator('.card:has([data-a="fx-vr"])').first(); await f2.locator('input[id^="fx-day-"]').fill('2500');
const c2 = await f2.locator('.fx-ar').count();
for (let i = 0; i < c2; i++) await f2.locator('.fx-ar').nth(i).evaluate(e => (e.checked = true));
await f2.locator('[data-a="fx-vr"][data-on="1"]').click(); await sleep(1500);
ok(await O.evaluate(id => ZAPI.refresh().then(() => !(S.vh.find(v => v.id == id).rent || {}).areas), vid), 'ticking every area stores "everywhere" (no limit)');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
