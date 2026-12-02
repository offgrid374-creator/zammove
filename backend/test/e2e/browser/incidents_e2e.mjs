/* Admin Panel → Incidents (2026-12-02): each case shows its progress, the next step, and clearly separated
 * sections; a missing note is caught next to the buttons (not at the top of the page); Needs action / Closed tabs. */
import { chromium } from 'playwright-core';
import { as, day } from './_api.mjs';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
/* a confirmed report on a trip in progress */
const C = await as('customer@zammove.test'), D = await as('driver3@zammove.test');
const { id: bid } = await C('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(6), tm: '09:00', vid: 'w6', mv: 0, it: 'Box (medium) x6, Dining table x1', sz: 'M' });
await D('setAvail', { s: 'Available' }); await D('accept', { id: bid }); await D('step', { id: bid, to: 'On the Way to Pickup' });
const { id: cid } = await C('createIncident', { bid, cat: 'Missing items', sev: 'Medium', w: new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 16), d: 'One of my boxes was damaged and the frames inside are missing.' });
await C('caseConfirm', { id: cid });

for (const w of [1366, 390]) { // desktop moves the case on; the phone pass checks the layout at the next stage
  const A = await br.newPage({ viewport: { width: w, height: 900 } }); A.on('pageerror', e => errs.push(e.message));
  await A.goto(B + '/admin/'); await sleep(900);
  await A.locator('input').nth(0).fill('admin@zammove.test'); await A.locator('input').nth(1).fill('TestPass1');
  await A.keyboard.press('Enter'); await sleep(2500);
  if (w > 900) { while (await A.locator('.zad-grp[aria-expanded="false"]').count()) { await A.locator('.zad-grp[aria-expanded="false"]').first().click(); await sleep(100); } }
  await A.locator('#nav a[data-p="inc"]').click(); await sleep(1000);
  const card = A.locator('#case-' + cid);
  ok(await card.count() == 1, `[${w}] the case is under Needs action`);
  const heads = await card.locator('.ic-h').allInnerTexts();
  ok(['The report', 'People involved', 'Statements and evidence', 'Take the next step'].every(h => heads.some(x => x.includes(h))), `[${w}] the case is split into clear sections: ` + heads.map(h => h.replace(/\s+/g, ' ')).join(' | '));
  ok(await card.locator('.ic-steps li.now').innerText().then(t => (w > 900 ? /Submitted/ : /Evidence and statements/).test(t)), `[${w}] the progress shows where the case is`); // the phone pass runs after the desktop one moved the case on
  ok((w > 900 ? /Start the review/ : /Waiting for evidence/).test(await card.locator('.ic-next').innerText()), `[${w}] the next step is spelled out`);
  ok(await A.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${w}] no sideways scroll`);
  if (w == 390) { await A.screenshot({ path: 'incidents-390.png', fullPage: true }); await A.close(); break; }

  /* start the review (no note needed), then try a step without a note */
  await card.locator('[data-a="inc"][data-x="start"]').click(); await sleep(1300);
  ok(await A.locator('#case-' + cid + ' .ic-steps li.now').innerText().then(t => /Under review/.test(t)), 'after "Start review" the progress moves to Under review');
  await A.locator(`#case-${cid} [data-a="inc"][data-x="evidence"]`).click(); await sleep(500);
  const err = A.locator(`#case-${cid} .ic-err`);
  ok(await err.isVisible() && /Write a note/.test(await err.innerText()), 'a step without its note: the message appears inside the case, next to the buttons');
  ok(await A.evaluate(id => document.activeElement && document.activeElement.id == 'f-' + id + '-n', cid), 'and the note box gets the focus');
  ok(!(await A.locator('.vz-m.bad').count()), 'no error at the top of the page');
  await A.fill(`#f-${cid}-n`, 'Please send photos of the damaged box and the receipt for the frames.');
  await A.locator(`#case-${cid} [data-a="inc"][data-x="evidence"]`).click(); await sleep(1300);
  const st = await A.evaluate(id => S.inc.find(c => c.id == id).st, cid);
  ok(st == 'Evidence requested', 'with the note the evidence request goes through: ' + st);
  ok(/Waiting for evidence from/.test(await A.locator(`#case-${cid} .ic-next`).innerText()), 'the next step now says whose evidence is awaited');
  /* tabs */
  await A.click('[data-a="ic-tab"][data-x="closed"]'); await sleep(500);
  ok((await A.locator('#case-' + cid).count()) == 0 && /No closed cases yet/.test(await A.innerText('#app')), 'the Closed tab lists only closed cases');
  await A.click('[data-a="ic-tab"][data-x="open"]'); await sleep(500);
  ok((await A.locator('#case-' + cid).count()) == 1, 'back on Needs action');
  await A.screenshot({ path: 'incidents-1366.png', fullPage: true });
  await A.close();
}
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
