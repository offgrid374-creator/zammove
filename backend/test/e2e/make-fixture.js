'use strict';
/* Builds backend/test/e2e/fixture.json, the starting data for the browser tests, from a ZamMove data file
 * (default backend/.data/zammove.json): node backend/test/e2e/make-fixture.js [data-file]
 *
 * Only the demo accounts (@zammove.test) and what belongs to them are kept: their vehicles, assignments between
 * demo accounts, driver status, their applications, and the settings. Every booking, rental, payment, notification,
 * review, incident and audit entry is dropped, so no real person's data can end up in the fixture. Passwords are
 * reset to the demo ones (Demo1234; admin@zammove.test gets TestPass1). The script refuses to write a fixture that
 * still contains an email address outside @zammove.test.
 * The file has the format of the file store: { table: { id: row } }. */
const fs = require('fs');
const path = require('path');
const { hashPassword } = require('../../src/util');

const src = process.argv[2] || path.join(__dirname, '..', '..', '.data', 'zammove.json');
const out = path.join(__dirname, 'fixture.json');
const d = JSON.parse(fs.readFileSync(src, 'utf8'));
const T = e => /@zammove\.test$/i.test(String(e || ''));
const pick = (k, f) => Object.fromEntries(Object.entries(d[k] || {}).filter(([id, r]) => f(r, id)));

const users = pick('users', u => T(u.em));
for (const [id, u] of Object.entries(users))
  users[id] = { ...u, pw: hashPassword(u.em == 'admin@zammove.test' ? 'TestPass1' : 'Demo1234'), tv: 0, nt: [], lock: undefined, fails: undefined };
const vehicles = pick('vehicles', v => T(v.owner));
for (const [id, v] of Object.entries(vehicles)) vehicles[id] = { ...v, hist: (v.hist || []).filter(h => !h.by || T(h.by)) };
const fx = {};
for (const k of Object.keys(d)) fx[k] = {};
Object.assign(fx, {
  users,
  vehicles,
  assignments: pick('assignments', a => vehicles[a.vehicle] && T(a.driver)),
  driver_status: pick('driver_status', (r, id) => T(id)),
  applications: pick('applications', a => T(a.user)),
  settings: d.settings || {},
});
const text = JSON.stringify(fx);
const foreign = [...new Set(text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [])].filter(e => !T(e));
if (foreign.length) {
  console.error('Refusing to write the fixture: it still mentions ' + foreign.length + ' address(es) outside @zammove.test.');
  process.exit(1);
}
fs.writeFileSync(out, text);
console.log(`fixture.json: ${Object.keys(users).length} users, ${Object.keys(vehicles).length} vehicles, ${Object.keys(fx.assignments).length} assignments, ${Object.keys(fx.driver_status).length} driver statuses, ${Object.keys(fx.applications).length} applications, ${Math.round(text.length / 1024)} KB`);
