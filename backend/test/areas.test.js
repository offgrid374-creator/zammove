'use strict';
/* Two separate geographic rules:
   - hauling and moving: Zamboanga City only (pickup AND drop-off, checked by the server);
   - vehicle rental: any approved rental area (an administrator manages the list), with a fee per area. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/domain/constants');
const views = require('../src/views');
const { setup, future } = require('./_setup');

const pic = 'data:image/jpeg;base64,AAAA';
const PAGADIAN = 'Pagadian City, Zamboanga del Sur (7.82570, 123.43700)';
const IPIL = 'Ipil, Zamboanga Sibugay';
const CITY = 'Tetuan, Zamboanga City';
const MANILA = 'Makati, Metro Manila (14.55470, 121.02440)';
async function rentable() {
  const t = await setup();
  await t.act('o@t.ph', 'vehRent', { id: 'V2', on: true, day: 1800 });
  const rent = (x = {}) => t.act('c1@t.ph', 'createRental', { veh: 'V2', s: future(10), e: future(11), pu: CITY, rt: CITY, lic: 'N01-23-456789', exp: future(400), ip: pic, lp: pic, ...x });
  return { t, rent };
}

test('hauling and moving stay inside Zamboanga City, whatever the rental coverage is', async () => {
  const t = await setup();
  for (const [pu, dr] of [[CITY, PAGADIAN], [PAGADIAN, CITY], [CITY, 'Ipil, Zamboanga Sibugay'], [MANILA, CITY]]) {
    const r = await t.booking('c1@t.ph', { pu, dr, dt: future() });
    assert.equal(r.ok, false, pu + ' → ' + dr);
    assert.match(r.err, /only within Zamboanga City/);
  }
  assert.ok((await t.booking('c1@t.ph', { pu: CITY, dr: 'Putik, Zamboanga City' })).ok, 'inside the city is fine');
});

test('the rental coverage is wider than the city: pickup and return may be in an approved area', async () => {
  const { t, rent } = await rentable();
  const a = await rent({ pu: PAGADIAN, rt: PAGADIAN });
  assert.ok(a.ok, a.err);
  assert.equal(t.S.rn.find(x => x.id == a.id).puA, 'zds');
  const b = await rent({ s: future(30), e: future(31), pu: CITY, rt: IPIL });
  assert.ok(b.ok, 'a different pickup and return area is allowed: ' + b.err);
  const r = t.S.rn.find(x => x.id == b.id);
  assert.deepEqual([r.puA, r.rtA], ['zc', 'zsb']);
  assert.match((await rent({ s: future(40), e: future(41), pu: MANILA })).err, /outside our rental coverage/);
  assert.match((await rent({ s: future(40), e: future(41), rt: MANILA })).err, /return location is outside/);
});

test('the area decides from coordinates first, then from the name', () => {
  const L = C.DEFAULT_RENT_AREAS;
  assert.equal(C.rentAreaOf(L, PAGADIAN).id, 'zds');
  assert.equal(C.rentAreaOf(L, 'Pagadian').id, 'zds');
  assert.equal(C.rentAreaOf(L, 'Dipolog City, Zamboanga del Norte').id, 'zdn');
  assert.equal(C.rentAreaOf(L, 'KCC Mall, Zamboanga City (6.91800, 122.07500)').id, 'zc');
  assert.equal(C.rentAreaOf(L, 'Somewhere, Zamboanga City (7.82570, 123.43700)').id, 'zds', 'the coordinates win over the words');
  assert.equal(C.rentAreaOf(L, MANILA), null);
  assert.equal(C.rentAreaOf(L, 'Cebu City'), null);
});

test('an administrator manages the areas: a fee per area, on/off, add and remove', async () => {
  const { t, rent } = await rentable();
  assert.match((await t.act('c1@t.ph', 'rentAreaSave', { id: 'zds', name: 'x', fee: 100 })).err, /Only ZamMove administrators/);
  assert.ok((await t.act('a@t.ph', 'rentAreaSave', { id: 'zds', name: 'Zamboanga del Sur', lat: 7.8257, lng: 123.437, r: 75, fee: 1500, on: true })).ok);
  const r1 = await rent({ pu: PAGADIAN, rt: PAGADIAN });
  const base = 2 * 1800;
  assert.equal(t.S.rn.find(x => x.id == r1.id).locFee, 1500);
  assert.equal(t.S.rn.find(x => x.id == r1.id).tot, base + 1500, 'the fee is part of the rental total');
  /* the city is free; a rental from the city to Pagadian pays the Pagadian fee once */
  const r2 = await rent({ s: future(30), e: future(31), pu: CITY, rt: PAGADIAN });
  assert.equal(t.S.rn.find(x => x.id == r2.id).locFee, 1500);
  assert.equal(t.S.rn.find(x => x.id == r2.id).tot, base + 1500);
  /* switch an area off */
  assert.ok((await t.act('a@t.ph', 'rentAreaSave', { id: 'zds', name: 'Zamboanga del Sur', lat: 7.8257, lng: 123.437, r: 75, fee: 1500, on: false })).ok);
  assert.match((await rent({ s: future(50), e: future(51), pu: PAGADIAN })).err, /outside our rental coverage/);
  /* add an area, then remove it */
  const add = await t.act('a@t.ph', 'rentAreaSave', { name: 'Basilan', lat: 6.4296, lng: 121.9872, r: 40, fee: 800, on: true });
  assert.ok(add.ok, add.err);
  const ba = t.S.cfg.rentAreas.find(a => a.name == 'Basilan');
  assert.ok(ba);
  assert.match((await t.act('a@t.ph', 'rentAreaSave', { name: 'Basilan', lat: 6.4, lng: 121.9, r: 10, fee: 0 })).err, /already an area/);
  assert.match((await t.act('a@t.ph', 'rentAreaSave', { name: 'Nowhere', lat: 0, lng: 0, r: 10, fee: 0 })).err, /inside the Philippines/);
  assert.match((await t.act('a@t.ph', 'rentAreaSave', { name: 'Huge', lat: 7, lng: 122, r: 900, fee: 0 })).err, /radius/);
  assert.ok((await t.act('a@t.ph', 'rentAreaDel', { id: ba.id })).ok);
  assert.match((await t.act('a@t.ph', 'rentAreaDel', { id: 'zc' })).err, /cannot be removed/);
  /* the last area cannot be switched off */
  for (const a of t.S.cfg.rentAreas.filter(x => !x.city)) await t.act('a@t.ph', 'rentAreaSave', { id: a.id, name: a.name, lat: a.lat, lng: a.lng, r: a.r, fee: a.fee, on: false });
  assert.match((await t.act('a@t.ph', 'rentAreaSave', { id: 'zc', on: false, fee: 0 })).err, /at least one/);
});

test('an owner can limit a vehicle to some areas', async () => {
  const { t, rent } = await rentable();
  assert.ok((await t.act('o@t.ph', 'vehRent', { id: 'V2', on: true, day: 1800, areas: ['zc'] })).ok);
  assert.equal(t.S.vh.find(v => v.id == 'V2').rent.areas.join(), 'zc');
  assert.match((await rent({ pu: PAGADIAN, rt: PAGADIAN })).err, /offered only in: Zamboanga City/);
  assert.ok((await rent({})).ok);
});

test('the list of areas is in the public state so the forms can suggest and price by area', async () => {
  const t = await setup();
  const v = views(t.S, t.d.h)(null);
  assert.ok(Array.isArray(v.rentAreas) && v.rentAreas.some(a => a.city) && v.rentAreas.some(a => a.id == 'zds' && a.r > 0));
});
