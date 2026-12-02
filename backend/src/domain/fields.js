'use strict';
/* Which form field a refusal is about. The rules in the other files stay the only judges; they return a message,
 * and this table names the field it is about so the browser can mark that field and put the message beside it
 * (the field names are the names of the values the browser sends: pu, dr, dt, ...). A message that matches nothing
 * here simply has no field and shows as before. */
const MAP = {
  createBooking: [
    [/^Choose a vehicle/, 'vid'],
    [/Pickup and drop-off addresses are required/, 'pu'],
    [/Pickup and drop-off must be different/, 'dr'],
    [/pickup (date|time)|Pickup time|pickup time at least|90 days ahead/i, 'dt'],
    [/Hauling and moving services/, 'pu'],
    [/List the items/, 'it'],
    [/takes at most \d+ helper/, 'hp'],
    [/Choose how much you are moving/, 'sz'],
    [/different recipient|full name and PH mobile/, 'rcn'],
    [/estimated weight/, 'wt'],
    [/Invalid discount code/, 'dc'],
    [/pick-up date and time|pick-up must be at least/, 'rdt'],
    [/final drop-off/, 'rdr'],
  ],
  createRental: [
    [/Select an available vehicle/, 'veh'],
    [/valid start and end dates/, 's'],
    [/pickup and return times|return time must be after/i, 'pt'],
    [/pickup time must be at least/, 'pt'],
    [/not offered with a driver/, 'wd'],
    [/pickup location is outside|offered only in/, 'pu'],
    [/return location is outside/, 'rt'],
    [/license number/, 'lic'],
    [/license must be valid/, 'exp'],
    [/photo of your valid ID/, 'ip'],
    [/photo of your driver/, 'lp'],
  ],
  ownerHelper: [
    [/full name/, 'name'],
    [/PH mobile number/, 'ph'],
    [/birth date|years old|over 80/, 'dob'],
    [/type of ID/, 'idType'],
    [/ID number/, 'idNo'],
    [/whole ID/, 'idph'],
    [/barangay clearance was issued|clearance date|clearance must be issued/, 'brgyDate'],
    [/barangay clearance/, 'brgy'],
    [/valid ID/, 'idph'],
    [/face/, 'photo'],
    [/agreed to show/, 'consent'],
  ],
  ownerGcash: [
    [/GCash mobile number/, 'no'],
    [/name on the GCash account/, 'name'],
  ],
  rentalPay: [
    [/Enter an amount|Enter the amount/, 'amt'],
    [/GCash reference/, 'ref'],
  ],
};

/* the field a failed action's message is about, or '' */
function fieldFor(action, msg) {
  const list = MAP[action];
  if (!list || !msg) return '';
  for (const [re, f] of list) if (re.test(msg)) return f;
  return '';
}

module.exports = { fieldFor, MAP };
