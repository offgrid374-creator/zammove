/* The vehicle owner application on screen (2026-11-30): TIN, business option, selfie with the ID, the first vehicle
 * (CR name, deed of sale / authorization when it differs, photos from four sides), the owner terms and privacy
 * consent; the admin sees all of it, and the vehicle waits for the person to be approved. */
import { chromium } from 'playwright-core';
import { as } from './_api.mjs';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);

for (const w of [390, 1366]) { // phone first: the desktop pass sends the application
  const P = await br.newPage({ viewport: { width: w, height: 900 } }); P.on('pageerror', e => errs.push(e.message));
  await P.goto(B + '/customer/'); await sleep(800);
  const r = await P.evaluate(() => ZAPI.auth('login', { em: 'customer@zammove.test', pw: 'Demo1234' }));
  await P.evaluate(([me]) => { S.me = me; S.ws = 'account'; S.wp = { account: 'apply' }; save(); }, [r.me]);
  await P.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
  await P.check('#w-r-owner'); await sleep(300);
  const vis = id => P.locator('#' + id).isVisible();
  ok(await vis('w-tin') && await vis('w-terms') && await vis('w-priv'), `[${w}] owner: TIN, terms and privacy consent are asked`);
  ok(await vis('w-d-owner1'), `[${w}] owner: the selfie holding the ID is asked`);
  ok(!(await vis('w-bzn')) && !(await vis('w-d-owner3')), `[${w}] business fields stay hidden for an individual`);
  await P.check('#w-biz'); await sleep(200);
  ok(await vis('w-bzn') && await vis('w-d-owner3') && await vis('w-d-owner4') && await vis('w-d-owner5'), `[${w}] applying as a business shows the name, DTI/SEC, permit and BIR fields`);
  await P.uncheck('#w-biz'); await sleep(200);
  ok(await vis('w-vt') && await vis('w-vph-front') && await vis('w-vph-right'), `[${w}] the first vehicle with photos from four sides is part of the application`);
  ok((await P.inputValue('#w-vcr')) == 'Carla Mendoza', `[${w}] the CR name starts as the applicant's name`);
  ok(!(await P.locator('[data-crauth]').isVisible()), `[${w}] no authorization needed while the CR name is theirs`);
  await P.fill('#w-vcr', 'Pedro Santos'); await sleep(200);
  ok(await P.locator('[data-crauth]').isVisible(), `[${w}] a different CR name asks for a deed of sale or authorization`);
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${w}] no sideways scroll`);
  if (w == 390) { await P.close(); continue; }

  /* fill it in and send (desktop) */
  await P.fill('#w-tin', '123-456-789-000');
  for (const i of [0, 1, 2]) await P.setInputFiles('#w-d-owner' + i, 'car.png');
  await P.selectOption('#w-vt', 'sd');
  await P.fill('#w-vs', '5');
  const pick = async (sel, label) => { const o = await P.locator(sel + ' option').allInnerTexts(); const v = o.find(x => x.trim() == label) || o.find(x => x.trim() && !/choose|select|other/i.test(x)); await P.selectOption(sel, { label: v }); await sleep(150); };
  await pick('#w-vb', 'Toyota'); await pick('#w-vm', 'Vios'); await pick('#w-vc', 'White');
  await P.fill('#w-vp', 'OWN 4321'); await P.fill('#w-vx', day(300)); await P.fill('#w-vy', '2022');
  await P.setInputFiles('#w-vf', 'car.png');
  await P.fill('#w-vcr', 'Carla Mendoza');
  for (const k of ['front', 'back', 'left', 'right']) await P.setInputFiles('#w-vph-' + k, 'car.png');
  await P.fill('#w-lins', 'CTPL-2026-7788'); await P.fill('#w-linx', day(300)); await P.setInputFiles('#w-lind', 'car.png');
  /* without the consents: refused, and the form is kept */
  await P.click('[data-a="w-apply"]'); await sleep(1500);
  ok(/owner terms/.test(await P.innerText('#app')) && (await P.inputValue('#w-tin')) == '123-456-789-000', 'without the terms: refused with a clear message, the form is kept');
  await P.check('#w-terms'); await P.check('#w-priv');
  await P.click('[data-a="w-apply"]'); await sleep(2000);
  const app = await P.evaluate(() => ZAPI.refresh().then(() => S.apps.find(a => a.user == S.me.em && a.role == 'owner')));
  ok(!!app, 'the owner application was sent');
  ok(app && app.veh && app.info && app.info.tin == '123456789000', 'it carries the TIN and the first vehicle');
  const v = await P.evaluate(id => S.vh.find(x => x.id == id), app && app.veh);
  ok(v && v.crName == 'Carla Mendoza' && v.photos && Object.values(v.photos).filter(Boolean).length == 4, 'the vehicle has the CR name and four photos');

  /* admin: sees the details; the vehicle waits for the application */
  const A = await br.newPage({ viewport: { width: 1366, height: 900 } }); A.on('pageerror', e => errs.push(e.message));
  await A.goto(B + '/admin/'); await sleep(900);
  await A.locator('input').nth(0).fill('admin@zammove.test'); await A.locator('input').nth(1).fill('TestPass1');
  await A.keyboard.press('Enter'); await sleep(2500);
  await A.evaluate(id => { if (typeof go == 'function') go('apps'); }, app.id).catch(() => {});
  while (await A.locator('.zad-grp[aria-expanded="false"]').count()) { await A.locator('.zad-grp[aria-expanded="false"]').first().click(); await sleep(120); }
  await A.locator('#nav a[data-p="apps"]').click(); await sleep(900);
  await A.locator(`[data-a="zad-aps"][data-id="${app.id}"]`).click().catch(() => {}); await sleep(800);
  const det = await A.innerText('#app');
  ok(/TIN/.test(det) && /123456789000/.test(det) && /individual/.test(det), 'admin sees the TIN and that it is an individual');
  ok(/terms and privacy consent given/.test(det), 'admin sees the consent');
  ok(/First vehicle: Toyota Vios/.test(det) && /OWN 4321/.test(det) && /CR in the name of Carla Mendoza/.test(det), 'admin sees the first vehicle and the CR name');
  const AD = await as('admin@zammove.test');
  const early = await AD('vehicleDecision', { id: app.veh, act: 'approve' }).catch(e => ({ err: e.message }));
  ok(/Approve the application first/.test(early.err || ''), 'the vehicle cannot be approved before the application: ' + (early.err || '').slice(0, 90));
  await A.locator('#nav a[data-p="veh"]').click(); await sleep(900);
  const vt = await A.innerText('#app');
  ok(/Sent with owner application/.test(vt) && /CR in the name of Carla Mendoza/.test(vt), 'the Vehicles page says it came with the application');
  ok((await A.locator(`[data-a="doc"][data-k="vside"][data-id="${app.veh}"]`).count()) == 4, 'the four photos open from the vehicle card');
  await A.locator(`[data-a="doc"][data-k="vside"][data-id="${app.veh}"][data-j="front"]`).click(); await sleep(600);
  ok(await A.locator('#mod img').count() == 1, 'a photo opens');
  await A.screenshot({ path: 'ownerapp-admin-veh.png', fullPage: true });
  await P.close(); await A.close();
}

/* an approved owner registering another vehicle sees the same new fields */
{
  const O = await br.newPage({ viewport: { width: 1366, height: 900 } }); O.on('pageerror', e => errs.push(e.message));
  await O.goto(B + '/customer/'); await sleep(800);
  const r = await O.evaluate(() => ZAPI.auth('login', { em: 'owner1@zammove.test', pw: 'Demo1234' }));
  await O.evaluate(([me]) => { S.me = me; S.ws = 'owner'; S.wp = { owner: 'veh' }; save(); }, [r.me]);
  await O.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
  await O.locator('details:has([data-a="w-vadd"]) summary').click().catch(() => {}); await sleep(300);
  ok((await O.locator('#w-vcr').count()) == 1 && (await O.locator('#w-vph-left').count()) == 1, 'Register a vehicle: CR name and the four photos are asked');
  await O.close();
}
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
