'use strict';
/* A refusal names the form field it is about (src/domain/fields.js), so the browser can mark that field. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { fieldFor } = require('../src/domain/fields');
const { setup, future } = require('./_setup');

test('booking refusals name the right field, using the real messages of the rules', async () => {
  const t = await setup();
  const cases = [
    [{ pu: '', dr: 'Putik, Zamboanga City' }, 'pu'],
    [{ pu: 'Tetuan, Zamboanga City', dr: 'Tetuan, Zamboanga City' }, 'dr'],
    [{ dt: '' }, 'dt'],
    [{ it: 'x' }, 'it'],
    [{ pu: 'Pagadian City (7.82570, 123.43700)' }, 'pu'],
  ];
  for (const [x, field] of cases) {
    const r = await t.booking('c1@t.ph', { dt: future(), ...x });
    assert.equal(r.ok, false, JSON.stringify(x));
    assert.equal(fieldFor('createBooking', r.err), field, `${r.err} → ${field}`);
  }
});

test('rental and helper refusals name the right field; unknown messages name none', async () => {
  const t = await setup();
  await t.act('o@t.ph', 'vehRent', { id: 'V2', on: true, day: 1800 });
  const base = { veh: 'V2', s: future(10), e: future(11), pu: 'Tetuan, Zamboanga City', rt: 'Tetuan, Zamboanga City', lic: 'N01-23-456789', exp: future(400), ip: 'data:image/jpeg;base64,AAAA', lp: 'data:image/jpeg;base64,AAAA' };
  for (const [x, field] of [[{ lic: '1' }, 'lic'], [{ exp: future(2) }, 'exp'], [{ ip: '' }, 'ip'], [{ lp: '' }, 'lp'], [{ pu: 'Manila (14.55470, 121.02440)' }, 'pu']]) {
    const r = await t.act('c1@t.ph', 'createRental', { ...base, ...x });
    assert.equal(r.ok, false, JSON.stringify(x));
    assert.equal(fieldFor('createRental', r.err), field, `${r.err} → ${field}`);
  }
  const h = await t.act('o@t.ph', 'ownerHelper', { act: 'add', name: 'Jo', ph: '09171234567', dob: '1995-01-01' });
  assert.equal(fieldFor('ownerHelper', h.err), 'name');
  assert.equal(fieldFor('createBooking', 'Something nobody mapped.'), '');
  assert.equal(fieldFor('noSuchAction', 'Enter a name'), '');
});
