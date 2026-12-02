import { chromium } from 'playwright-core';
import fs from 'fs';
fs.mkdirSync('mv', { recursive: true });
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const mk = async (w = 1366, h = 900) => { const c = await br.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); return p; };
const login = async (p, em, ws, wp) => { await p.goto(B + '/customer/'); await sleep(900); const r = await p.evaluate(em => ZAPI.auth('login', { em, pw: 'Demo1234' }), em); await p.evaluate(([me, ws, wp]) => { S.me = me; S.ws = ws; S.wp = S.wp || {}; if (wp) S.wp[ws] = wp; save(); }, [r.me, ws, wp]); await p.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1000); };
const act = (p, n, x) => p.evaluate(([n, x]) => ZAPI.act(n, x), [n, x]);
const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);
const png = async (p, color) => Buffer.from(await p.evaluate(c => { const k = document.createElement('canvas'); k.width = 300; k.height = 300; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 300, 300); x.fillStyle = '#fff'; x.beginPath(); x.arc(150, 120, 60, 0, 7); x.fill(); return k.toDataURL('image/png').split(',')[1]; }, color), 'base64');

/* ---- 1. the customer adds a profile photo (everyone can now) ---- */
const C = await mk(); await login(C, 'customer@zammove.test', 'customer');
await C.evaluate(() => { location.hash = '#settings'; view = 'settings'; render(); }); await sleep(1500);
ok(await C.locator('#fx-pf').count() == 1, 'the Profile page has the photo upload for a customer too');
await C.locator('#fx-pf').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await png(C, '#2b5c94') });
await C.locator('[data-a="fx-pfs"]').click(); await C.waitForFunction(() => { try { return !!(S.users.find(u => u.em == S.me.em) || {}).photo; } catch (e) { return false; } }, null, { timeout: 15000 }).catch(() => {}); await C.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
ok(await C.evaluate(() => !!(S.users.find(u => u.em == S.me.em) || {}).photo), 'the customer’s photo is saved');
ok(await C.locator('#hs .zav img').count() == 1, 'the header avatar shows the photo');

/* ---- 2. the owner registers a mover ---- */
const O = await mk(); await login(O, 'owner1@zammove.test', 'owner', 'drv');
await O.locator('summary:has-text("Register a mover")').click(); await sleep(300);
ok(await O.locator('#zp-hb').count() == 1 && await O.locator('#zp-hf').count() == 1 && await O.locator('#zp-hc').count() == 1, 'the form asks for birth date, face photo and consent');
await O.fill('#zp-hn', 'Pedro Cruz'); await O.fill('#zp-hp', '09171112222'); await O.fill('#zp-hb', '1995-05-05'); await O.fill('#zp-hx', '3');
await O.locator('#zp-hf').setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: await png(O, '#0f766e') });
await O.locator('#zp-hi').setInputFiles({ name: 'id.png', mimeType: 'image/png', buffer: await png(O, '#b45309') });
ok(await O.locator('#zp-ht').count() == 1 && await O.locator('#zp-hno').count() == 1 && await O.locator('#zp-hg').count() == 1 && await O.locator('#zp-hgd').count() == 1, 'the form asks for the ID type and number and the barangay clearance with its date');
await O.selectOption('#zp-ht', 'PhilSys National ID'); await O.fill('#zp-hno', '1234-5678-9012');
await O.locator('#zp-hg').setInputFiles({ name: 'brgy.png', mimeType: 'image/png', buffer: await png(O, '#2b5c94') });
await O.fill('#zp-hgd', new Date(Date.now() + 8 * 36e5 - 5 * 864e5).toISOString().slice(0, 10));
await O.locator('[data-a="zp-help"][data-x="add"]').click(); await sleep(1200);
ok(/Agreed|agreed/.test(await O.innerText('.toast, #toast').catch(() => '')) || (await O.evaluate(() => ((S.users.find(u => u.em == S.me.em) || {}).helpers || []).length)) == 0, 'without the consent box ticked the server refuses');
await O.locator('label.p-ck:has(#zp-hc)').click(); ok(await O.locator('#zp-hc').isChecked(), 'the consent box is ticked by tapping its text');
await O.locator('[data-a="zp-help"][data-x="add"]').click(); await sleep(1500);
const myMovers = () => O.evaluate(() => ((S.users.find(u => u.em == S.me.em) || {}).helpers || []));
let L = await myMovers();
ok(L.length == 1 && L[0].st == 'Pending' && L[0].name == 'Pedro Cruz', 'the mover is registered and waits for ZamMove');
ok(/Waiting for ZamMove/.test(await O.innerText('#app')), 'the owner’s list shows “Waiting for ZamMove”');
await O.screenshot({ path: 'mv/owner-pending.png', fullPage: true });
/* a child cannot be registered */
const kid = await act(O, 'ownerHelper', { act: 'add', name: 'Too Young', ph: '09170001111', dob: day(-3650), idType: 'Postal ID', idNo: 'PID-445566', idph: L[0].idph, photo: L[0].photo, brgy: L[0].brgy, brgyDate: L[0].brgyDate, consent: true });
ok(!kid.ok && /at least 18/.test(kid.err), 'a 10-year-old is refused: ' + kid.err);

/* ---- 3. a booking with one mover: pending movers cannot be named ---- */
const D = await mk(); await login(D, 'driver2@zammove.test', 'driver', 'trip');
const id = (await act(C, 'createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(3), tm: '10:00', vid: 'l3', mv: 1, it: 'Sofa x1, boxes x3, refrigerator x1', sz: 'M' })).id;
await act(D, 'setAvail', { s: 'Available' }); ok((await act(D, 'accept', { id })).ok, 'driver accepts the booking');
const early = await act(D, 'bookHelpers', { id, ids: [L[0].id] });
ok(!early.ok && /approved list/.test(early.err), 'a mover who is still pending cannot be named: ' + early.err);

/* ---- 4. the administrator reviews it in the Admin Panel ---- */
const A = await mk(1366, 900);
await A.goto(B + '/admin/'); await sleep(900);
await A.locator('input').nth(0).fill('admin@zammove.test'); await A.locator('input').nth(1).fill('TestPass1');
await A.locator('button:has-text("Sign in")').click(); await sleep(2500);
ok(/Overview/.test(await A.title()), 'the browser tab names the page: ' + (await A.title()));
ok(await A.locator('.zad-bc b').first().innerText() == 'Overview' && await A.locator('.zad-bc span').first().innerText() == 'Operations', 'a breadcrumb shows Operations › Overview');
ok(await A.locator('#nav a.on').count() == 1, 'exactly one menu item is marked as the current page');
ok(await A.locator('#nav a[data-p="mov"] .nb').first().innerText().catch(() => '') == '1', 'the Movers menu item shows 1 waiting');
await A.locator('#nav a[data-p="mov"]').click(); await sleep(1000);
ok(/Pedro Cruz/.test(await A.innerText('#app')) && /30 years old|31 years old/.test(await A.innerText('#app')) && /3 years of experience/.test(await A.innerText('#app')), 'the admin sees name, age and experience');
await A.locator('[data-a="zad-mvimg"][data-k="idph"]').click(); await sleep(400);
ok(await A.locator('#mod img').count() == 1, 'the ID photo opens in a viewer');
await A.keyboard.press('Escape');
await A.screenshot({ path: 'mv/admin-movers.png' });
await A.locator('[data-a="zad-mvno"]').click(); await sleep(800);
ok(/at least 5 characters/.test(await A.innerText('#app')), 'rejecting without a reason is refused');
await A.locator('[data-a="zad-mvok"]').click(); await sleep(1200);
ok((await myMovers.call(null) , true), 'approve clicked');
L = await O.evaluate(() => ZAPI.refresh().then(() => ((S.users.find(u => u.em == S.me.em) || {}).helpers || [])));
ok(L[0].st == 'Approved', 'the mover is now Approved');

/* ---- 5. the driver names the approved mover; the customer sees a face, a name and an age ---- */
await D.evaluate(() => ZAPI.refresh().then(() => render())); await sleep(1200);
ok(/Pedro Cruz/.test(await D.innerText('#app')) && await D.locator('.zp-pick .zp-face').count() >= 1, 'the driver’s list now has Pedro Cruz with a face');
await D.screenshot({ path: 'mv/driver-pick.png', fullPage: true });
ok((await act(D, 'bookHelpers', { id, ids: [L[0].id] })).ok, 'the driver names the mover');
await C.evaluate(() => ZAPI.refresh().then(() => { location.hash = '#track'; view = 'track'; render(); })); await sleep(1500);
const ct = await C.innerText('#app');
ok(/Your mover/.test(ct) && /Pedro Cruz/.test(ct) && /\d\d years old/.test(ct) && /3 years of experience/.test(ct), 'the customer sees “Your mover: Pedro Cruz · 30 years old · 3 years of experience”');
ok(await C.locator('.zb-mv img').count() == 1, 'with his photo');
ok(!/0917111/.test(ct) && !(await C.evaluate(() => JSON.stringify(S.bk).includes('09171112222'))), 'and without his phone number anywhere in the customer’s data');
await C.screenshot({ path: 'mv/customer-mover.png', fullPage: true });
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
