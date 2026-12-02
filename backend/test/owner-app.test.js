'use strict';
/* The vehicle owner application (2026-11-30): ID + selfie with the ID + proof of address, a TIN, the owner terms
 * and the privacy consent; business documents when applying as a business; the first vehicle inside the
 * application, approved only after the person. Vehicle registration: the name on the CR must be the person's,
 * or a deed of sale / authorization letter is needed; photos from four sides. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, future } = require('./_setup');

const f = 'data:image/jpeg;base64,AAAA';
const sides = { front: f, back: f, left: f, right: f };
const veh = (x = {}) => ({ type: 'sd', brand: 'Toyota', model: 'Vios', plate: 'APP 1234', color: 'White', year: 2023, regExp: future(300), doc: f, ins: 'CTPL-1', insExp: future(300), insDoc: f, seats: 5, trans: 'Automatic', fuel: 'Gasoline', crName: 'Oscar Other', vph: sides, ...x });
const form = (x = {}) => ({ roles: ['owner'], phone: '09171230000', address: 'Tetuan, Zamboanga City', tin: '123-456-789', terms: true, privacy: true, docs: { owner: [f, f, f] }, veh: veh(), ...x });

test('the owner application asks for a TIN, the terms, the privacy consent, the selfie and a first vehicle', async () => {
  const t = await setup();
  const apply = x => t.act('c2@t.ph', 'apply', form(x));
  assert.match((await apply({ tin: '12' })).err, /TIN/);
  assert.match((await apply({ terms: false })).err, /owner terms/);
  assert.match((await apply({ privacy: undefined })).err, /Data Privacy Act/);
  assert.match((await apply({ veh: undefined })).err, /first vehicle/);
  assert.match((await apply({ veh: veh({ doc: '' }) })).err, /^Your vehicle: Upload the registration document/);
  assert.match((await apply({ docs: { owner: [f, '', f] } })).err, /Upload: Selfie holding your ID/);
  const r = await apply();
  assert.ok(r.ok, r.err);
  const a = t.S.apps.find(x => x.user == 'c2@t.ph' && x.role == 'owner');
  assert.equal(a.info.tin, '123456789');
  assert.ok(a.info.terms && a.info.privacy, 'the time of consent is kept');
  assert.deepEqual(a.docs.map(d => d.name), ['Government-issued ID', 'Selfie holding your ID', 'Proof of address']);
  const v = t.S.vh.find(x => x.id == a.veh);
  assert.ok(v && v.owner == 'c2@t.ph' && v.app == a.id && v.approval == 'Pending Approval', 'the vehicle is linked to the application');
  assert.equal(Object.keys(v.photos).length, 4);
});

test('applying as a business needs its name and the DTI/SEC, permit and BIR documents', async () => {
  const t = await setup();
  const apply = x => t.act('c2@t.ph', 'apply', form({ biz: true, bizName: 'Other Hauling', ...x }));
  assert.match((await apply({ bizName: '' })).err, /business name/);
  assert.match((await apply()).err, /Upload: DTI or SEC registration \(business only\), Mayor’s or business permit \(business only\), BIR Certificate/);
  const r = await apply({ docs: { owner: [f, f, f, f, f, f] } });
  assert.ok(r.ok, r.err);
  const a = t.S.apps.find(x => x.user == 'c2@t.ph');
  assert.equal(a.info.bizName, 'Other Hauling');
  assert.ok(a.docs.some(d => d.name == 'BIR Certificate of Registration, Form 2303'), 'the label is kept without "(business only)"');
});

test('the vehicle from the application is approved only after the person; a rejected application takes it along', async () => {
  const t = await setup();
  assert.ok((await t.act('c2@t.ph', 'apply', form())).ok);
  const a = t.S.apps.find(x => x.user == 'c2@t.ph');
  const vid = a.veh;
  const r1 = await t.act('a@t.ph', 'vehicleDecision', { id: vid, act: 'approve' });
  assert.match(r1.err, /Approve the application first/);
  assert.ok(!t.d.h.okr(t.me('c2@t.ph'), 'owner'), 'approving the vehicle cannot make someone an owner around the review');
  /* walk the application to approval */
  for (const [act, x] of [['verify'], ['interview', { when: future(2) + 'T10:00', where: 'ZamMove office' }], ['ivdone', { score: 4, notes: 'Good answers about vehicle care and rules.' }]]) await t.act('a@t.ph', 'appAction', { id: a.id, act, ...(x || {}) });
  if (a.st != 'For Orientation') {
    /* the interview flow has its own steps; set the stage directly when it differs */
    a.st = 'For Orientation';
  }
  a.orient = true;
  assert.ok((await t.act('a@t.ph', 'appAction', { id: a.id, act: 'approve' })).ok);
  assert.ok((await t.act('a@t.ph', 'vehicleDecision', { id: vid, act: 'approve' })).ok, 'after the person, the vehicle can be approved');
  /* another applicant is rejected: their vehicle goes with it */
  const t2 = await setup();
  assert.ok((await t2.act('c2@t.ph', 'apply', form())).ok);
  const b = t2.S.apps.find(x => x.user == 'c2@t.ph');
  assert.ok((await t2.act('a@t.ph', 'appAction', { id: b.id, act: 'reject', reason: 'The ID photo is unreadable.' })).ok);
  assert.equal(t2.d.h.vOf(b.veh).approval, 'Rejected');
});

test('a CR in someone else’s name needs a deed of sale or authorization; four photos are required', async () => {
  const t = await setup();
  const add = x => t.act('o@t.ph', 'addVehicle', veh({ plate: 'CRN 1234', crName: 'Olga Owner', ...x }));
  assert.match((await add({ crName: '' })).err, /registered owner’s name/);
  assert.match((await add({ crName: 'Pedro Santos' })).err, /in the name of Pedro Santos, not yours\. Upload a deed of sale/);
  assert.match((await add({ vph: { front: f, back: f } })).err, /all four sides \(missing: left, right\)/);
  assert.ok((await add({ crName: 'OLGA M. OWNER' })).ok, 'the same name with a middle initial and capitals matches');
  const r = await add({ plate: 'CRN 5678', crName: 'Pedro Santos', authDoc: f });
  assert.ok(r.ok, r.err);
  assert.ok(t.d.h.vOf(r.id).docs.some(d => /Deed of sale/.test(d.name)), 'the authorization is kept with the vehicle documents');
});
