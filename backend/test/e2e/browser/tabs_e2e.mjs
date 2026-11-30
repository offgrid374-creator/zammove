/* Two layout changes (2026-11-30):
 *   1. a driver with two accepted bookings sees them one at a time, chosen from tabs (sorted by pickup time, "Next"
 *      on the one to do first), each with its own trip tools;
 *   2. rentals are split into tabs: the renter has Rent a vehicle / My rentals / History, the owner has
 *      Current / History / Vehicles for rent. */
import { chromium } from 'playwright-core';
import { as, day, approvedRental, photo } from './_api.mjs';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const page = async (w = 1366) => { const p = await br.newPage({ viewport: { width: w, height: 900 } }); p.on('pageerror', e => errs.push(e.message)); return p; };
const login = async (p, em, ws, wp) => {
  await p.goto(B + '/customer/'); await sleep(800);
  const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em);
  await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = S.wp || {}; if (wp) S.wp[ws] = wp; save(); }, [r.me, ws, wp]);
  await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1500);
};

/* ---- 1. driver: two trips ---- */
const C = await as('customer@zammove.test'), D = await as('driver2@zammove.test');
await D('setAvail', { s: 'Available' });
const late = (await C('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(4), tm: '15:00', vid: 'l3', mv: 0, it: 'Sofa x1, boxes x3, refrigerator x1', sz: 'M' })).id;
const early = (await C('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(4), tm: '08:30', vid: 'l3', mv: 0, it: 'Table x1, chairs x4, boxes x2', sz: 'S' })).id;
await D('accept', { id: late }); await D('accept', { id: early });
for (const w of [1366, 390]) {
  const P = await page(w); await login(P, 'driver2@zammove.test', 'driver', 'trip');
  const tabs = await P.locator('.ztd-tab').evaluateAll(l => l.map(t => t.dataset.ztd));
  ok(tabs.length == 2, `[${w}] two trips give two tabs`);
  ok(tabs[0] == early && tabs[1] == late, `[${w}] the tabs are in pickup order (8:30 before 15:00): ${tabs.join(', ')}`);
  ok(/Next/.test(await P.locator(`.ztd-tab[data-ztd="${early}"]`).innerText()), `[${w}] the earlier trip is marked Next`);
  ok((await P.locator('.ztd:visible').count()) == 1 && (await P.locator(`.ztd[data-id="${early}"]`).isVisible()), `[${w}] only the selected trip is shown`);
  ok((await P.locator('#app h1').count()) == 1 && /Active trips \(2\)/.test(await P.locator('#app h1').innerText()), `[${w}] one page title: Active trips (2)`);
  const toolsOf = id => P.locator(`.ztd[data-id="${id}"] .ztd-tools h2 .n`).allInnerTexts();
  ok((await toolsOf(early)).join() == early && (await toolsOf(late)).join() == late, `[${w}] each trip has only its own Trip tools`);
  ok((await P.locator('#app > .z7-box .z7-card', { hasText: 'Trip tools' }).count()) == 0, `[${w}] no Trip tools outside the trips`);
  await P.click(`.ztd-tab[data-ztd="${late}"]`); await sleep(500);
  ok((await P.locator(`.ztd[data-id="${late}"]`).isVisible()) && !(await P.locator(`.ztd[data-id="${early}"]`).isVisible()), `[${w}] choosing the other tab shows that trip only`);
  ok((await P.getAttribute(`.ztd-tab[data-ztd="${late}"]`, 'aria-selected')) == 'true', `[${w}] the chosen tab is marked selected`);
  await P.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
  ok(await P.locator(`.ztd[data-id="${late}"]`).isVisible(), `[${w}] the choice is kept when the page redraws`);
  await P.focus(`.ztd-tab[data-ztd="${late}"]`); await P.keyboard.press('ArrowLeft'); await sleep(400);
  ok(await P.locator(`.ztd[data-id="${early}"]`).isVisible(), `[${w}] arrow keys move between trips`);
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${w}] no sideways scroll`);
  if (w == 390) await P.screenshot({ path: 'tabs-driver-390.png' });
  await P.close();
}
/* one trip: no tabs, as before */
await D('step', { id: late, to: 'On the Way to Pickup' }).catch(() => {});
{
  const P = await page(); await login(P, 'driver3@zammove.test', 'driver', 'trip');
  ok((await P.locator('.ztd-tab').count()) == 0, 'a driver with one trip (or none) sees no tabs');
  await P.close();
}

/* ---- 2. rentals ---- */
const R0 = await page(); await login(R0, 'customer@zammove.test', 'customer');
await R0.evaluate(() => { location.hash = '#rent'; view = 'rent'; render(); }); await sleep(1000);
ok((await R0.locator('.fx-tab').allInnerTexts()).map(t => t.replace(/\s*\d+$/, '').trim()).join('|') == 'Rent a vehicle|My rentals|History', 'renter: three tabs');
ok((await R0.getAttribute('#fx-tab-renter-new', 'aria-selected')) == 'true' && (await R0.locator('#fx-s').count()) == 1, 'renter with nothing going on: opens on Rent a vehicle with the form');
await R0.close();
const { id: rid, owner } = await approvedRental({ soon: false }); // two weeks ahead: not cancelled as unpaid while the test runs
/* a second request that the owner declines: it belongs to History */
const O = await as(owner), CA = await as('customer@zammove.test');
const view0 = (await (await fetch(B + '/api/state', { headers: { Authorization: 'Bearer ' + (await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ em: owner, pw: 'Demo1234' }) })).json()).token } })).json()).state;
const v2 = view0.vh.find(x => x.owner == owner && x.approval == 'Approved' && x.id != view0.rn.find(r => r.id == rid).veh);
await O('vehRent', { id: v2.id, on: true, day: 1900 });
const rej = (await CA('createRental', { veh: v2.id, s: day(20), e: day(21), pu: 'Tetuan, Zamboanga City', rt: 'Tetuan, Zamboanga City', lic: 'N01-23-456789', exp: day(900), ip: photo(), lp: photo() })).id;
await O('rentalDecision', { id: rej, act: 'reject', note: 'The vehicle is booked for a family trip.' });

const R = await page(390); await login(R, 'customer@zammove.test', 'customer');
await R.evaluate(() => { location.hash = '#rent'; view = 'rent'; render(); }); await sleep(1000);
ok((await R.getAttribute('#fx-tab-renter-cur', 'aria-selected')) == 'true', 'renter with an approved rental: opens on My rentals');
ok((await R.locator('#fx-tab-renter-cur .fx-dot').count()) == 1, 'My rentals carries a red dot: the approved rental needs signing and paying');
const curTxt = await R.locator('#fx-pan-renter').innerText();
ok(curTxt.includes(rid) && !curTxt.includes(rej), 'My rentals shows the approved rental, not the declined one');
ok((await R.locator('#fx-s').count()) == 0, 'the request form is not mixed into My rentals');
await R.click('#fx-tab-renter-past'); await sleep(600);
const pastTxt = await R.locator('#fx-pan-renter').innerText();
ok(pastTxt.includes(rej) && !pastTxt.includes(rid), 'History shows the declined rental only');
await R.click('#fx-tab-renter-new'); await sleep(600);
ok((await R.locator('#fx-s').count()) == 1, 'Rent a vehicle shows the form');
await R.reload(); await sleep(1500); await R.evaluate(() => { location.hash = '#rent'; view = 'rent'; render(); }); await sleep(800);
ok((await R.getAttribute('#fx-tab-renter-new', 'aria-selected')) == 'true', 'the chosen tab is kept after a reload');
ok(await R.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'renter at 390 px: no sideways scroll');
await R.screenshot({ path: 'tabs-renter-390.png' });

const OP = await page(); await login(OP, owner, 'owner', 'rent');
ok((await OP.locator('.fx-tab').allInnerTexts()).map(t => t.replace(/\s*\d+$/, '').trim()).join('|') == 'Current|History|Vehicles for rent', 'owner: three tabs');
const ocur = await OP.locator('#fx-pan-owner').innerText();
ok(ocur.includes(rid) && !ocur.includes(rej) && (await OP.locator('[id^="fx-day-"]').count()) == 0, 'owner Current: the rental going on, no history, no vehicle settings');
await OP.click('#fx-tab-owner-past'); await sleep(600);
ok((await OP.locator('#fx-pan-owner').innerText()).includes(rej), 'owner History: the declined request');
await OP.click('#fx-tab-owner-veh'); await sleep(600);
ok((await OP.locator('[id^="fx-day-"]').count()) >= 1 && !(await OP.locator('#fx-pan-owner').innerText()).includes(rid), 'owner Vehicles for rent: the rate settings, no rentals');
await OP.screenshot({ path: 'tabs-owner.png', fullPage: true });

ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
