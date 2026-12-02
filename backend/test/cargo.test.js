'use strict';
/* Loading is one tap (2026-12-02): no typed cargo note; what was loaded is checked item by item in the
 * pre-departure checklist, where the driver notes anything already damaged and the customer's confirmation
 * records that note. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./_setup');

test('"Done loading" needs no note; the damage note goes with the checklist and the customer confirms it', async () => {
  const t = await setup();
  const id = (await t.booking('c1@t.ph', { it: 'Dining table x1, Chair x4', items: [{ n: 'Dining table', q: 1 }, { n: 'Chair', q: 4 }] })).id;
  assert.ok((await t.act('d1@t.ph', 'accept', { id })).ok);
  await t.act('d1@t.ph', 'step', { id, to: 'On the Way to Pickup' });
  await t.act('d1@t.ph', 'step', { id, to: 'Awaiting Down Payment' });
  await t.act('d1@t.ph', 'driverPay', { id, kind: 'down', g: 0, c: t.d.h.due(t.bk(id), 'down') });
  const loaded = await t.act('d1@t.ph', 'step', { id, to: 'Items Loaded' });
  assert.ok(loaded.ok, 'loading is one tap, no note needed: ' + (loaded.err || ''));
  const pin = await t.act('c1@t.ph', 'vNewPin', { id });
  assert.ok((await t.act('d1@t.ph', 'vVerify', { id, input: pin.pin, kind: 'pin' })).ok);
  assert.ok((await t.act('c1@t.ph', 'vPlate', { id, input: 'AAA 1111' })).ok);
  const sv = await t.act('d1@t.ph', 'vSave', { id, count: 5, items: [true, true], frag: [{}, {}], note: 'Scratch on the dining table top, already there' });
  assert.ok(sv.ok, sv.err);
  assert.equal(t.bk(id).ver.chk.note, 'Scratch on the dining table top, already there');
  assert.ok((await t.act('c1@t.ph', 'vCustomerConfirm', { id, reviewed: true })).ok);
  assert.equal(t.bk(id).ver.cconf.noted, 'Scratch on the dining table top, already there', 'the customer confirmed with the note in front of them');
});
