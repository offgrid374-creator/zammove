/* The driver agreement's notice period (2026-12-01): ending an active assignment gives notice; the driver keeps
 * driving until the end date; the giver can withdraw it; the other side can agree to end at once. */
import { chromium } from 'playwright-core';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const open = async (em, ws, wp, w = 1366) => {
  const p = await br.newPage({ viewport: { width: w, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(B + '/customer/'); await sleep(800);
  const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em);
  await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = { [ws]: wp }; save(); }, [r.me, ws, wp]);
  await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1300);
  return p;
};
const O = await open('owner1@zammove.test', 'owner', 'drv');
const asg = await O.evaluate(() => S.asg.find(a => a.st == 'Active' && a.driver == 'driver2@zammove.test'));
ok(!!asg, 'owner1 has an active assignment with driver2');
const id = asg.id;
const card = O.locator('article', { has: O.locator(`#zdr-end-${id}`) });
await O.locator(`details:has(#zdr-end-${id}) summary`).click(); await sleep(300);
const expl = await O.locator(`details:has(#zdr-end-${id})`).innerText();
ok(/7-day notice period/.test(expl) && /ends on/.test(expl) && /keeps driving/.test(expl), 'End this assignment explains the notice period and the end date');
ok((await O.locator(`[data-a="zdr-endnow"][data-id="${id}"]`).count()) == 0, 'an owner has no "End now" button (that is for ZamMove)');
await O.fill(`#zdr-end-${id}`, 'Selling the vehicle at the end of the month');
await O.click(`[data-a="zdr-end"][data-id="${id}"]`); await sleep(1500);
const a1 = await O.evaluate(id => ZAPI.refresh().then(() => S.asg.find(a => a.id == id)), id);
ok(a1.st == 'Active' && a1.end && a1.end.at, 'notice given: still active, with an end date ' + (a1.end || {}).at);
await O.evaluate(() => render()); await sleep(600);
ok(/Ending on/.test(await O.innerText('#app')) && (await O.locator(`[data-a="zdr-endx"][data-id="${id}"]`).count()) == 1, 'the owner sees "Ending on …" and can withdraw');

const D = await open('driver2@zammove.test', 'driver', 'asg');
let dt = await D.innerText('#app');
ok(/Ending on/.test(dt) && /keeps driving/.test(dt), 'the driver sees the notice and the end date');
ok((await D.locator(`[data-a="zdr-agree"][data-id="${id}"]`).count()) == 1 && (await D.locator(`[data-a="zdr-endx"][data-id="${id}"]`).count()) == 0, 'the driver can agree to end now, not withdraw the owner’s notice');

/* the owner withdraws, then gives notice again; the driver agrees to end now */
await O.click(`[data-a="zdr-endx"][data-id="${id}"]`); await sleep(1300);
ok(await O.evaluate(id => ZAPI.refresh().then(() => !S.asg.find(a => a.id == id).end), id), 'notice withdrawn: the assignment simply continues');
await O.evaluate(() => render()); await sleep(500);
await O.locator(`details:has(#zdr-end-${id}) summary`).click(); await sleep(200);
await O.fill(`#zdr-end-${id}`, 'Selling the vehicle at the end of the month');
await O.click(`[data-a="zdr-end"][data-id="${id}"]`); await sleep(1300);
await D.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1000);
await D.click(`[data-a="zdr-agree"][data-id="${id}"]`); await sleep(400);
ok(await D.locator('dialog.zcf[open]').count() == 1, 'agreeing asks for confirmation');
await D.click('.zcf-ok'); await sleep(1400);
ok(await D.evaluate(id => ZAPI.refresh().then(() => S.asg.find(a => a.id == id).st), id) == 'Ended', 'both agreed: the assignment ended at once');

/* the offer form uses the clearer label */
await O.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(800);
ok(/Notice period before ending \(days\)/.test(await O.content()), 'the offer form says "Notice period before ending (days)"');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
