'use strict';
/* The booking form's item picker (2026-12-02): the picked list is kept with the booking (b.items) next to the
 * usual text (b.it); the driver's pre-departure checklist uses the list; editing the text alone drops it. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/domain/constants');
const { setup } = require('./_setup');

test('the picked list is cleaned and kept with the booking', async () => {
  const t = await setup();
  const items = [{ n: 'Dining table', q: 1 }, { n: 'Chair', q: 6 }, { n: 'Refrigerator', q: 1, fr: true }, { n: 'Rice cooker stand', q: 1, other: true }, { n: 'x', q: 3 }, { n: 'Box (medium)', q: 500 }];
  const r = await t.booking('c1@t.ph', { it: 'Dining table x1, Chair x6, Refrigerator x1, Rice cooker stand x1', items });
  assert.ok(r.ok, r.err);
  const b = t.bk(r.id);
  assert.deepEqual(b.items.map(x => x.n + ':' + x.q), ['Dining table:1', 'Chair:6', 'Refrigerator:1', 'Rice cooker stand:1', 'Box (medium):99'], 'too-short names go, quantities are capped at 99');
  assert.ok(b.items[2].fr && b.items[3].other);
  assert.equal(b.it, 'Dining table x1, Chair x6, Refrigerator x1, Rice cooker stand x1', 'the text stays the description');
  /* a booking without a list (typed, or made before the picker) keeps working from the text */
  const r2 = await t.booking('c1@t.ph', { it: 'Sofa x1, boxes x3' });
  assert.ok(r2.ok && !t.bk(r2.id).items);
});

test('the driver checklist uses the list (exact names, counts, fragile marks); a text edit drops the list', async () => {
  const t = await setup();
  const b = { it: '2 tables & some chairs', items: [{ n: 'Dining table', q: 2 }, { n: 'Chair', q: 8 }, { n: 'Aircon (window type)', q: 1, fr: true }] };
  const m = C.itemsOfBooking(b);
  assert.deepEqual(m.map(x => x.n + ':' + x.q + (x.fr ? ':fr' : '')), ['Dining table:2', 'Chair:8', 'Aircon (window type):1:fr']);
  assert.equal(C.itemsOfBooking({ it: 'Sofa x1, 3 boxes' }).length, 2, 'without a list: parsed from the text as before');
  const r = await t.booking('c1@t.ph', { it: 'Dining table x1, Chair x6', items: [{ n: 'Dining table', q: 1 }, { n: 'Chair', q: 6 }] });
  assert.ok((await t.act('c1@t.ph', 'editBooking', { id: r.id, it: 'One dining table and six chairs' })).ok);
  assert.ok(!t.bk(r.id).items, 'the text was edited without a list: the text is the description now');
});
