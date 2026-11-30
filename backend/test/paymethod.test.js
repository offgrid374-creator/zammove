'use strict';
/* Preferred payment method: chosen when booking, shown to the driver, confirmed at pickup; a change is flagged. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./_setup');
const views = require('../src/views');

test('the booking keeps a preferred payment method; anything else is ignored', async () => {
  const t = await setup();
  const a = await t.booking('c1@t.ph', { pm: 'cash' });
  assert.equal(t.bk(a.id).pmPref, 'cash');
  const b = await t.booking('c1@t.ph', { pm: 'bitcoin', dt: undefined });
  if (b && b.id) assert.equal(t.bk(b.id).pmPref, undefined);
});

test('the driver sees the preference on the open request and on the accepted trip', async () => {
  const t = await setup();
  const id = (await t.booking('c1@t.ph', { pm: 'gcash' })).id;
  const open = views(t.S, t.d.h)(t.me('d1@t.ph')).bk.find(x => x.id == id);
  assert.equal(open.pmPref, 'gcash');
  assert.ok((await t.act('d1@t.ph', 'accept', { id })).ok);
  assert.equal(views(t.S, t.d.h)(t.me('d1@t.ph')).bk.find(x => x.id == id).pmPref, 'gcash');
});

test('declaring a different method at pickup tells the driver what changed', async () => {
  const t = await setup();
  const id = (await t.booking('c1@t.ph', { pm: 'gcash' })).id;
  await t.act('d1@t.ph', 'accept', { id });
  for (const to of ['On the Way to Pickup', 'Awaiting Down Payment']) await t.act('d1@t.ph', 'step', { id, to });
  const due = t.d.h.due(t.bk(id), 'down');
  const r = await t.act('c1@t.ph', 'payDeclare', { id, kind: 'down', g: 0, c: due, cg: due });
  assert.ok(r.ok, r.err);
  const n = t.S.nt.filter(x => x.to == 'd1@t.ph' && x.h == 'How the customer pays').pop();
  assert.match(n.b, /made for GCash, but they now pay by cash/);
});

test('declaring the preferred method adds no warning', async () => {
  const t = await setup();
  const id = (await t.booking('c1@t.ph', { pm: 'cash' })).id;
  await t.act('d1@t.ph', 'accept', { id });
  for (const to of ['On the Way to Pickup', 'Awaiting Down Payment']) await t.act('d1@t.ph', 'step', { id, to });
  const due = t.d.h.due(t.bk(id), 'down');
  await t.act('c1@t.ph', 'payDeclare', { id, kind: 'down', g: 0, c: due, cg: due });
  const n = t.S.nt.filter(x => x.to == 'd1@t.ph' && x.h == 'How the customer pays').pop();
  assert.doesNotMatch(n.b, /Note:/);
});
