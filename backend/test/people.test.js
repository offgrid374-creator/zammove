'use strict';
/* Owners manage their own people: drivers apply to an owner (who approves before ZamMove reviews), drivers work
   for one owner only, owners register helpers, and a booking with helpers names them before departure. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, future } = require('./_setup');
const views = require('../src/views');

const pic = 'data:image/jpeg;base64,AAAA';
const form = x => ({ roles: ['driver'], phone: '0917', address: 'Tetuan', license: 'N01-99-123456', licExp: future(500), clrExp: future(300), docs: { driver: [pic, pic, pic, pic] }, ...x });

test('a driver applies to an owner; the owner approves before ZamMove reviews; the driver then works for that owner', async () => {
  const t = await setup();
  assert.match((await t.act('c2@t.ph', 'apply', form())).err, /Choose the vehicle owner/);
  assert.ok((await t.act('c2@t.ph', 'apply', form({ employer: t.d.h.pkey('o@t.ph') }))).ok);
  const a = t.S.apps.find(x => x.user == 'c2@t.ph');
  assert.equal(a.st, 'Waiting for Owner');
  assert.ok(t.S.nt.some(n => n.to == 'o@t.ph' && n.h == 'Driver application'));
  assert.match((await t.act('a@t.ph', 'appAction', { id: a.id, act: 'verify' })).err, /Waiting for the vehicle owner/);
  assert.ok(t.d.view(t.me('o@t.ph')).apps.some(x => x.id == a.id), 'the owner sees the application');
  assert.match((await t.act('c1@t.ph', 'ownerAppDecide', { id: a.id, ok: true })).err, /no driver application/);
  assert.ok((await t.act('o@t.ph', 'ownerAppDecide', { id: a.id, ok: true })).ok);
  assert.equal(a.st, 'Pending Review');
  const ans = Object.fromEntries(require('../src/domain/constants').IVQ.driver.map(q => [q.id, { r: 'pass', n: '' }]));
  for (const act of ['verify', 'interview', 'ivsave', 'orient', 'orientdone']) assert.ok((await t.act('a@t.ph', 'appAction', { id: a.id, act, ans, when: '2026-12-01T10:00', where: 'Office' })).ok, act);
  assert.match((await t.act('a@t.ph', 'appAction', { id: a.id, act: 'approve' })).err, /no profile photo/, 'a driver needs a face photo first');
  assert.ok((await t.act('c2@t.ph', 'setPhoto', { photo: pic })).ok);
  assert.ok((await t.act('a@t.ph', 'appAction', { id: a.id, act: 'approve' })).ok, 'approve');
  assert.equal(t.d.h.U('c2@t.ph').employer, 'o@t.ph');
  assert.equal(t.d.h.driverOwner('c2@t.ph'), 'o@t.ph');
});

test('an owner can decline; an owner applying to drive their own vehicles skips the owner step', async () => {
  const t = await setup();
  await t.act('c2@t.ph', 'apply', form({ employer: t.d.h.pkey('o@t.ph') }));
  const a = t.S.apps.find(x => x.user == 'c2@t.ph');
  assert.match((await t.act('o@t.ph', 'ownerAppDecide', { id: a.id, ok: false })).err, /why/);
  assert.ok((await t.act('o@t.ph', 'ownerAppDecide', { id: a.id, ok: false, note: 'No vehicle free for now' })).ok);
  assert.equal(a.st, 'Rejected');
  t.S.apps = t.S.apps.filter(x => x.user != 'o@t.ph');
  assert.ok((await t.act('o@t.ph', 'apply', form())).ok);
  assert.equal(t.S.apps.find(x => x.user == 'o@t.ph' && x.role == 'driver').st, 'Pending Review');
});

test('owners see only their own drivers and cannot assign another owner’s driver', async () => {
  const t = await setup();
  t.S.users.push({ name: 'Xavier Other', em: 'x@t.ph', pw: '', ph: '09170000009', roles: [{ t: 'driver', st: 'approved' }], ver: true, tv: 0, employer: 'zz@t.ph' });
  const v = t.d.view(t.me('o@t.ph'));
  assert.ok(!v.users.some(u => u.em == 'x@t.ph'), 'another owner’s driver is not visible');
  assert.match((await t.act('o@t.ph', 'reqAssign', { vehicle: 'V1', driver: 'x@t.ph', mode: 'assign' })).err, /another vehicle owner/);
  assert.ok(v.myDrivers.includes('d1@t.ph'), 'the driver of the owner’s van is theirs');
});

const recent = n => new Date(Date.now() + 8 * 36e5 - n * 864e5).toISOString().slice(0, 10);
const mover = x => ({ act: 'add', name: 'Pedro Cruz', ph: '09171112222', idType: 'PhilSys National ID', idNo: '1234-5678-9012', idph: pic, photo: pic, brgy: pic, brgyDate: recent(10), dob: '1995-05-05', exp: 3, consent: true, ...x });
test('owners register movers; staff approve them; only approved movers can be named on a booking; the customer sees name, age and photo', async () => {
  const t = await setup();
  assert.match((await t.act('c1@t.ph', 'ownerHelper', mover())).err, /vehicle owner/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ ph: '0917' }))).err, /mobile/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ idph: '' }))).err, /ID/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ photo: '' }))).err, /photo of the mover/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ dob: '' }))).err, /birth date/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ dob: '2015-01-01' }))).err, /at least 18/);
  assert.match((await t.act('o@t.ph', 'ownerHelper', mover({ consent: false }))).err, /agreed/);
  assert.ok((await t.act('o@t.ph', 'ownerHelper', mover())).ok);
  assert.ok((await t.act('o@t.ph', 'ownerHelper', mover({ name: 'Jose Ramos', ph: '09173334444', dob: '1990-02-02' }))).ok);
  const mine = t.d.h.U('o@t.ph').helpers;
  assert.deepEqual(mine.map(x => x.st), ['Pending', 'Pending'], 'new movers wait for review');
  assert.ok(t.S.nt.some(n => n.h == 'Mover to review'), 'staff are told');
  /* pending movers are not in the pool; the owner's drivers are */
  assert.ok(!t.d.h.crewOf('o@t.ph').some(c => c.kind == 'Helper'));
  assert.match((await t.act('o@t.ph', 'moverReview', { owner: 'o@t.ph', id: mine[0].id, act: 'approve' })).err, /Only ZamMove administrators/);
  assert.match((await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: mine[0].id, act: 'reject' })).err, /why/);
  for (const m of mine) assert.ok((await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'approve' })).ok);
  assert.ok(t.S.nt.some(n => n.to == 'o@t.ph' && n.h == 'Mover approved'));
  const crew = t.d.h.crewOf('o@t.ph');
  assert.ok(crew.some(c => c.name == 'Pedro Cruz' && c.age >= 30) && crew.some(c => c.kind == 'Driver'), 'approved movers and the owner’s drivers');
  const id = (await t.booking('c1@t.ph', { mv: 2 })).id;
  await t.act('d1@t.ph', 'accept', { id });
  const hp = crew.filter(c => c.kind == 'Helper').map(c => c.id);
  assert.match((await t.act('d1@t.ph', 'bookHelpers', { id, ids: [hp[0]] })).err, /needs 2 helpers/);
  assert.match((await t.act('c1@t.ph', 'bookHelpers', { id, ids: hp })).err, /Only the driver/);
  assert.ok((await t.act('d1@t.ph', 'bookHelpers', { id, ids: hp })).ok);
  assert.deepEqual(t.bk(id).helpers.map(x => x.name), ['Pedro Cruz', 'Jose Ramos']);
  assert.ok(t.S.nt.some(n => n.to == 'c1@t.ph' && /Pedro Cruz and Jose Ramos/.test(n.b)));
  /* what the customer receives about them */
  const seen = views(t.S, t.d.h)(t.me('c1@t.ph')).bk.find(x => x.id == id).helpers;
  assert.equal(seen.length, 2);
  assert.ok(seen[0].photo && seen[0].age >= 30 && seen[0].exp === 3, 'name, age, photo, experience');
  assert.ok(seen.every(x => x.ph === undefined && x.dob === undefined && x.idph === undefined), 'no phone, birth date or ID photo');
  assert.match((await t.act('o@t.ph', 'ownerHelper', { act: 'del', id: hp[0] })).err, /not finished/);
});
test('changing who a mover is sends them back for review; rejecting takes them off a booking before departure', async () => {
  const t = await setup();
  await t.act('o@t.ph', 'ownerHelper', mover());
  const m = t.d.h.U('o@t.ph').helpers[0];
  await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'approve' });
  assert.equal(m.st, 'Approved');
  assert.ok((await t.act('o@t.ph', 'ownerHelper', { act: 'edit', id: m.id, name: 'Pedro Cruz', ph: '09175556666', dob: '1995-05-05', exp: 5 })).ok);
  assert.equal(m.st, 'Approved', 'a new phone number or experience does not need a new review');
  assert.ok((await t.act('o@t.ph', 'ownerHelper', { act: 'edit', id: m.id, name: 'Pedro A. Cruz', ph: '09175556666', dob: '1995-05-05' })).ok);
  assert.equal(m.st, 'Pending', 'a different name goes back for review');
  await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'approve' });
  const id = (await t.booking('c1@t.ph', { mv: 1 })).id;
  await t.act('d1@t.ph', 'accept', { id });
  assert.ok((await t.act('d1@t.ph', 'bookHelpers', { id, ids: [m.id] })).ok);
  assert.ok((await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'reject', note: 'The photo is blurry' })).ok);
  assert.equal(m.st, 'Rejected');
  assert.equal((t.bk(id).helpers || []).length, 0, 'removed from the booking that has not left yet');
  assert.ok(t.S.nt.some(n => n.to == 'd1@t.ph' && n.h == 'Name another mover'));
  assert.ok(!t.d.h.crewOf('o@t.ph').some(c => c.id == m.id));
});
test('the profile photo is saved, shown on the driver’s public card, and can be removed', async () => {
  const t = await setup();
  assert.ok((await t.act('d1@t.ph', 'setPhoto', { photo: pic })).ok);
  assert.equal(t.d.h.U('d1@t.ph').photo, pic);
  const id = (await t.booking('c1@t.ph')).id;
  await t.act('d1@t.ph', 'accept', { id });
  const card = views(t.S, t.d.h)(t.me('c1@t.ph')).users.find(u => u.em == 'd1@t.ph');
  assert.equal(card.photo, pic, 'the customer sees the driver’s photo');
  assert.ok((await t.act('d1@t.ph', 'setPhoto', { photo: '' })).ok);
  assert.equal(t.d.h.U('d1@t.ph').photo, undefined);
});

test('movers need an ID type and number, and a barangay clearance from the last 6 months; an expired one pauses them', async () => {
  const t = await setup();
  const add = x => t.act('o@t.ph', 'ownerHelper', mover(x));
  assert.match((await add({ idType: '' })).err, /type of ID/);
  assert.match((await add({ idNo: '12' })).err, /ID number/);
  assert.match((await add({ brgy: '' })).err, /barangay clearance/);
  assert.match((await add({ brgyDate: '' })).err, /clearance was issued/);
  assert.match((await add({ brgyDate: recent(-3) })).err, /future/);
  assert.match((await add({ brgyDate: recent(200) })).err, /within the last 6 months/);
  assert.ok((await add()).ok);
  const m = t.me('o@t.ph').helpers.slice(-1)[0];
  assert.equal(m.idNo, '1234-5678-9012');
  assert.ok((await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'approve' })).ok);
  assert.ok(t.d.h.crewOf('o@t.ph').some(x => x.id == m.id), 'approved with a valid clearance: can be named');
  m.brgyDate = recent(190); // six months later
  assert.ok(!t.d.h.crewOf('o@t.ph').some(x => x.id == m.id), 'an expired clearance pauses the mover');
  /* a new clearance goes back to ZamMove for review */
  assert.ok((await t.act('o@t.ph', 'ownerHelper', { act: 'edit', id: m.id, name: m.name, ph: m.ph, dob: m.dob, brgy: pic + 'B', brgyDate: recent(1) })).ok);
  assert.equal(m.st, 'Pending');
  m.brgyDate = recent(190);
  assert.match((await t.act('a@t.ph', 'moverReview', { owner: 'o@t.ph', id: m.id, act: 'approve' })).err, /older than 6 months/);
});
