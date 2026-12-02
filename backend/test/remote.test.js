'use strict';
/* A customer who is not there (2026-12-02): authorize departure from their account instead of giving the Start
 * PIN in person; confirm delivery from the driver's drop-off photo instead of the Delivery PIN. Both are recorded
 * as remote and posted in the trip chat; delivery needs the photo and is not allowed when a recipient was named. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./_setup');
const pic = 'data:image/jpeg;base64,AAAA';

async function loaded(t, x = {}) {
  const id = (await t.booking('c1@t.ph', x)).id;
  assert.ok((await t.act('d1@t.ph', 'accept', { id })).ok);
  await t.act('d1@t.ph', 'step', { id, to: 'On the Way to Pickup' });
  await t.act('d1@t.ph', 'step', { id, to: 'Awaiting Down Payment' });
  await t.act('d1@t.ph', 'driverPay', { id, kind: 'down', g: 0, c: t.d.h.due(t.bk(id), 'down') });
  assert.ok((await t.act('d1@t.ph', 'step', { id, to: 'Items Loaded' })).ok);
  return id;
}

test('departure authorized remotely: only by the customer, recorded as remote, posted in the chat; the checks still follow', async () => {
  const t = await setup();
  const id = await loaded(t);
  assert.match((await t.act('d1@t.ph', 'vRemoteStart', { id })).err, /Only the customer/);
  assert.ok((await t.act('c1@t.ph', 'vRemoteStart', { id })).ok);
  const v = t.bk(id).ver;
  assert.equal(v.pinOk.via, 'remote');
  assert.ok(v.log.some(l => /authorized remotely/.test(l.e || l.ev || l.what || JSON.stringify(l))), 'in the verification log');
  assert.ok(t.bk(id).chat.m.some(m => m.sys && /authorized departure remotely/.test(m.x)), 'a line from ZamMove in the chat');
  assert.match((await t.act('c1@t.ph', 'vRemoteStart', { id })).err, /already authorized/);
  /* the departure still needs the plate and the checklist */
  assert.equal(t.bk(id).st, 'Items Loaded');
  assert.ok((await t.act('c1@t.ph', 'vPlate', { id, input: 'AAA 1111' })).ok, 'the plate check follows (by the customer)');
});

test('delivery confirmed remotely: only after the driver’s drop-off photo, not when a recipient was named', async () => {
  const t = await setup();
  const id = await loaded(t);
  const b = t.bk(id);
  b.st = 'Arrived at Destination'; // the trip part is covered elsewhere; here only the drop-off
  assert.match((await t.act('c1@t.ph', 'dRemote', { id })).err, /photo of your items/);
  assert.match((await t.act('c1@t.ph', 'dPhoto', { id, photo: pic })).err, /Only the driver/);
  assert.match((await t.act('d1@t.ph', 'dPhoto', { id, photo: '' })).err, /clear photo/);
  assert.ok((await t.act('d1@t.ph', 'dPhoto', { id, photo: pic })).ok);
  assert.ok(b.chat.m.some(m => m.sys && /photo of your items/.test(m.x)));
  assert.ok((await t.act('c1@t.ph', 'dRemote', { id })).ok);
  assert.equal(b.st, 'Delivery Confirmation');
  assert.equal(b.dver.ok.via, 'remote');
  assert.equal(b.pod.photo, pic, 'the photo is the proof of delivery');
  assert.match((await t.act('c1@t.ph', 'dRemote', { id })).err, /./);
  /* a booking with a named recipient: they confirm with the Delivery PIN */
  const t2 = await setup();
  const id2 = await loaded(t2, { rn: 'Lola Remedios', rph: '09171234567' });
  t2.bk(id2).st = 'Arrived at Destination';
  await t2.act('d1@t.ph', 'dPhoto', { id: id2, photo: pic });
  assert.match((await t2.act('c1@t.ph', 'dRemote', { id: id2 })).err, /Lola Remedios receives the items/);
});

test('the plate is checked by the customer (in person, or from the driver’s photo); the driver cannot check it', async () => {
  const t = await setup();
  const id = await loaded(t);
  const pin = await t.act('c1@t.ph', 'vNewPin', { id });
  assert.ok((await t.act('d1@t.ph', 'vVerify', { id, input: pin.pin, kind: 'pin' })).ok);
  assert.match((await t.act('d1@t.ph', 'vPlate', { id, input: 'AAA 1111' })).err, /Only the customer checks the plate/);
  assert.match((await t.act('d1@t.ph', 'vSave', { id, count: 4, items: [true, true], frag: [] })).err, /plate first|PIN and the vehicle plate/);
  /* from a photo: only after the driver sent one */
  assert.match((await t.act('c1@t.ph', 'vPlate', { id, fromPhoto: true })).err, /not sent a photo/);
  assert.match((await t.act('c1@t.ph', 'vPlatePhoto', { id, photo: pic })).err, /Only the driver/);
  assert.ok((await t.act('d1@t.ph', 'vPlatePhoto', { id, photo: pic })).ok);
  assert.ok(t.bk(id).chat.m.some(m => m.sys && /photo of the vehicle/.test(m.x)));
  assert.ok((await t.act('c1@t.ph', 'vPlate', { id, fromPhoto: true })).ok);
  assert.equal(t.bk(id).ver.plate.via, 'photo');
  assert.equal(t.bk(id).ver.plate.by, 'c1@t.ph');
  assert.ok((await t.act('d1@t.ph', 'vSave', { id, count: 4, items: [true, true], frag: [] })).ok, 'then the driver goes on with the checklist');
});
