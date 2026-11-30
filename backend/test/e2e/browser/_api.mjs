/* Set-up through the API for browser tests that need a record in a given state before the screens are checked.
 * Not a test itself (the runner only runs *_e2e.mjs). */
export const B = 'http://localhost:3100';
export const day = d => new Date(Date.now() + d * 864e5 + 8 * 36e5).toISOString().slice(0, 10);
const tokens = {};
export async function as(em, pw = em == 'admin@zammove.test' ? 'TestPass1' : 'Demo1234') {
  if (!tokens[em]) {
    const r = await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ em, pw }) })).json();
    if (!r.ok) throw new Error('login ' + em + ': ' + r.err);
    tokens[em] = r.token;
  }
  return async (name, body = {}) => {
    const r = await (await fetch(B + '/api/act/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[em] }, body: JSON.stringify(body) })).json();
    if (!r.ok) throw new Error(`${name} as ${em}: ${r.err}`);
    return r;
  };
}

/* a booking by the demo customer, accepted by driver2, down payment collected and items loaded (ready for the Start PIN) */
export async function loadedBooking() {
  const C = await as('customer@zammove.test'),
    D = await as('driver2@zammove.test');
  const { id } = await C('createBooking', { pu: 'Tetuan, Zamboanga City', dr: 'Putik, Zamboanga City', dt: day(24), tm: '09:30', vid: 'l3', mv: 0, it: 'Sofa x1, boxes x3, refrigerator x1', sz: 'M' });
  await D('setAvail', { s: 'Available' });
  await D('accept', { id });
  let st;
  for (const to of ['On the Way to Pickup', 'Awaiting Down Payment']) st = (await D('step', { id, to })).state;
  const b = st.bk.find(x => x.id == id),
    half = Math.round(Math.round((+b.tot || 0) * 100) / 2) / 100;
  await D('driverPay', { id, kind: 'down', g: 0, c: half, rcv: half });
  await D('step', { id, to: 'Items Loaded', note: 'Sofa, 3 boxes, refrigerator' });
  return id;
}

/* a self-drive rental by the demo customer on one of owner1's vehicles, approved by the owner (contract not signed yet) */
export async function approvedRental({ soon = true } = {}) {
  const owner = 'owner1@zammove.test',
    O = await as(owner),
    C = await as('customer@zammove.test');
  const view = (await (await fetch(B + '/api/state', { headers: { Authorization: 'Bearer ' + tokens[owner] } })).json()).state;
  const v = view.vh.find(x => x.owner == owner && x.approval == 'Approved');
  if (!v) throw new Error('owner1 has no approved vehicle in the fixture');
  await O('vehRent', { id: v.id, on: true, day: 2500 });
  await O('ownerGcash', { no: '09171234567', name: 'Maria Alvarez' }); // renters pay the owner; GCash needs the owner's number
  const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  /* soon: within 12 hours, so the handover check is open (the server cancels it if it is not paid in time);
     otherwise two weeks ahead, for tests that only look at it */
  const { day: sd, hh, next } = soon ? slot() : { day: day(14), hh: '09:00', next: day(15) };
  const { id } = await C('createRental', { veh: v.id, s: sd, e: next, pt: hh, rtm: '17:00', pu: 'Tetuan, Zamboanga City', rt: 'Tetuan, Zamboanga City', lic: 'N01-23-456789', exp: day(900), ip: img, lp: img });
  await O('rentalDecision', { id, act: 'approve' });
  return { id, owner };
}

/* a PNG data URL with random pixels (does not compress, so it is a few KB like a real photo) */
import zlib from 'zlib';
export function photo(w = 48, h = 48) {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  const crc = b => {
    let c = 0xffffffff;
    for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (ty, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(ty), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let i = 0; i < raw.length; i++) raw[i] = i % (w * 3 + 1) ? Math.floor(Math.random() * 256) : 0;
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return 'data:image/png;base64,' + png.toString('base64');
}

/* everything the release of a rental needs before the owner records it: the renter's Release code checked by the owner,
   the plate confirmed by the renter, and both at the pickup point */
export async function handoverReady(id, owner) {
  const C = await as('customer@zammove.test'),
    O = await as(owner),
    at = { lat: 6.9194, lng: 122.084, acc: 20 };
  /* the contract must be signed by both; if a test has not signed it on screen, the owner records a signed paper copy */
  await O('rentalSign', { id, how: 'paper', photo: photo() }).catch(() => {});
  const { pin } = await C('hoIssue', { id });
  const st = (await O('hoVerify', { id, input: pin })).state;
  const r = st.rn.find(x => x.id == id),
    v = st.vh.find(x => x.id == r.veh);
  await C('hoPlate', { id, plate: v.plate });
  await C('hoLoc', { id, loc: at });
  await O('hoLoc', { id, loc: at });
}

/* the next pickup slot the rules accept (06:00-20:00 Manila, every 30 min, at least 1.5 h ahead) that is less than
   12 hours away, so the handover check is already open; there is always one */
export const slot = () => {
  const now = Date.now();
  for (let d = 0; d < 2; d++)
    for (let m = 6 * 60; m <= 20 * 60; m += 30) {
      const day = new Date(now + 8 * 36e5 + d * 864e5).toISOString().slice(0, 10),
        hh = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'),
        t = new Date(`${day}T${hh}:00+08:00`).getTime();
      if (t > now + 1.5 * 36e5 && t < now + 11.9 * 36e5) return { day, hh, next: new Date(t + 864e5 + 8 * 36e5).toISOString().slice(0, 10) };
    }
};

/* what the owner needs before recording a return: the renter's Return code scanned, and both at the return point */
export async function returnReady(id, owner, at = { lat: 6.9413, lng: 122.0958, acc: 20 }) { // default: Putik (constants.js)
  const C = await as('customer@zammove.test'),
    O = await as(owner);
  const { pin } = await C('hoIssue', { id, stage: 'back' });
  await O('hoVerify', { id, input: pin, stage: 'back' });
  await C('hoLoc', { id, loc: at, stage: 'back' });
  await O('hoLoc', { id, loc: at, stage: 'back' });
}
