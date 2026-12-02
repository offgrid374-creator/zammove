'use strict';
/* Shared business constants. The frontend keeps display copies; the backend values are the ones that count. */
/* hauling vehicle types; 'tw' = 3-wheeler cargo (Bajaj RE / Piaggio Ape class). Prices are placeholders for the company to confirm. */
const HV = [
  { id: 'tw', n: '3-Wheeler', fr: 'mtop', cap: 'Bajaj / Piaggio type · 500 kg · 5 ft bed', base: 600, km: 15, kg: 500, bed: [5, 4, 0], fits: 'A few boxes, one appliance or a small cabinet' },
  { id: 'pk', n: 'Pickup Truck', cap: '1,000 kg · 8 ft open bed', base: 1200, km: 25, kg: 1000, bed: [8, 5, 0], fits: 'One room: a bed, a ref, a sofa and about 10 boxes' },
  { id: 'l3', n: 'L300 Van', cap: '1,500 kg · 10 ft covered', base: 1800, km: 30, kg: 1500, bed: [10, 5.5, 5.5], fits: 'A studio or two rooms, kept dry under a cover' },
  { id: 'cv', n: 'Closed Van', cap: '3,000 kg · 14 ft closed', base: 2500, km: 35, kg: 3000, bed: [14, 6.5, 6.5], fits: 'A two-to-three-bedroom house, fully enclosed' },
  { id: 'w6', n: '6-Wheeler', cap: '6,000 kg · 20 ft', base: 4000, km: 50, kg: 6000, bed: [20, 7.5, 7], fits: 'A whole house, an office, or construction materials' },
];
/* self-drive fleet with the details a customer should see before renting */
const RV = [
  {
    id: 'r1',
    n: 'Toyota Vios',
    sp: '5 seats · Automatic',
    day: 1800,
    color: 'Silver Metallic',
    year: 2022,
    trans: 'Automatic',
    fuel: 'Gasoline',
    seats: 5,
    bags: '2 large bags',
    aircon: true,
    features: ['Air conditioning', 'Bluetooth audio', 'Rear parking camera', 'Dual front airbags'],
    notes: 'Best for city driving and airport runs.',
  },
  {
    id: 'r2',
    n: 'Toyota Hiace',
    sp: '15 seats · Manual',
    day: 3500,
    color: 'White Pearl',
    year: 2021,
    trans: 'Manual',
    fuel: 'Diesel',
    seats: 15,
    bags: 'Rear cargo area for 10+ bags',
    aircon: true,
    features: ['Rear air conditioning', 'Sliding side door', 'USB charging'],
    notes: 'Group trips and family outings; long body, park with care.',
  },
  {
    id: 'r3',
    n: 'Isuzu D-Max',
    sp: '5 seats · 4x4',
    day: 3000,
    color: 'Obsidian Gray',
    year: 2023,
    trans: 'Automatic',
    fuel: 'Diesel',
    seats: 5,
    bags: 'Open cargo bed (no cover)',
    aircon: true,
    features: ['4x4 drive', 'Hill descent control', 'Tow hitch'],
    notes: 'Rough roads and light cargo; the bed is open to rain.',
  },
];
/* rental-only types (passenger vehicles). They can be rented out but never take hauling bookings. */
const RT = [
  { id: 'sd', n: 'Sedan', cap: '4–5 passengers · trunk for 2–3 bags', rentOnly: true },
  { id: 'su', n: 'SUV / AUV', cap: '7 passengers · 3 rows', rentOnly: true },
  { id: 'mv', n: 'Passenger Van', cap: '10–15 passengers', rentOnly: true },
];
/* what each type is good for and the usual seat count; shown on the rental model page */
const TYPE_INFO = {
  tw: { use: 'Small deliveries, a few boxes, market and store runs', seats: 2 },
  pk: { use: 'Furniture pieces, appliances, construction materials', seats: 5 },
  l3: { use: 'Small house or room moves, appliances, store deliveries', seats: 3 },
  cv: { use: 'Full apartment moves, goods that must stay dry', seats: 3 },
  w6: { use: 'Large house moves, bulk goods, business deliveries', seats: 3 },
  sd: { use: 'City driving, airport runs, small families', seats: 5 },
  su: { use: 'Family trips, rough roads, extra luggage', seats: 7 },
  mv: { use: 'Group trips, outings, events', seats: 15 },
};
const VT = [...HV, ...RT]; // every type a vehicle can be registered as
/* rental statuses that hold the vehicle for their dates */
const RBUSY = ['Pending', 'Approved', 'Active'];
const DC = { ZAM10: 0.1, WELCOME: 0.05 },
  /* helpers (movers) the driver brings, at most this many per vehicle type; the mover fee goes to the driver */
  MOV_MAX = { tw: 1, pk: 2, l3: 3, cv: 4, w6: 6 },
  MOVER_MIN_AGE = 18, // a mover must be at least this old to be registered
  /* movers enter customers' homes: a barangay clearance issued within this many days, and a valid ID by type and number */
  MOVER_CLEAR_DAYS = 180,
  ID_TYPES = ['PhilSys National ID', 'Driver’s license', 'UMID', 'Passport', 'Postal ID', 'Voter’s ID', 'PRC ID', 'SSS ID', 'Other government ID'],
  /* how much is being moved: the smallest vehicle type that fits (types in HV are ordered small to large) */
  SIZES = [
    { id: 'S', n: 'A few items (boxes, one appliance)', min: 'tw' },
    { id: 'M', n: 'Studio or one room', min: 'pk' },
    { id: 'L', n: 'Two to three rooms', min: 'l3' },
    { id: 'XL', n: 'Whole house or office', min: 'cv' },
  ],
  LATE_MIN = 30, // a driver this many minutes past the pickup time (not yet at pickup) counts as late
  OPEN_UNTIL_H = 2, // a scheduled booking waits for a driver until this many hours before pickup
  CHANGE_H = 24, // hours after a cash payment in which a customer can report wrong change
  STRIKES_REVIEW = 3, // late/no-show strikes in 90 days that send a driver to admin review
  DEP = 5000, // minimum refundable rental deposit; owners may ask more per vehicle
  DEP_MAX = 100000,
  MOVER_FEE = 500,
  SERVICE_FEE = 0.05;

/* Self-drive rental agreement. The clauses are copied into each rental's contract when the owner approves it,
   so later edits here never change a contract that was already issued. Bump CONTRACT_V when you change them. */
const CONTRACT_V = 6; // 6: chosen pickup and return times, handover check with a code
/* photos taken at release and at return (all required) */
const HANDOVER_PH = [
  ['front', 'Front'],
  ['back', 'Back'],
  ['left', 'Left side'],
  ['right', 'Right side'],
  ['odo', 'Odometer'],
  ['fuel', 'Fuel gauge'],
];
const CLAIM_DAYS = 3; // the owner may claim against the deposit up to 3 days after the return
/* rental time rules */
const RN_PICKUP_TM = '08:00'; // pickup time of rentals made before renters chose their own (Manila)
const RN_RETURN_TM = '18:00'; // return time of those older rentals
const RN_TM_MIN = '06:00', // renters pick pickup and return times in this window, every 30 minutes
  RN_TM_MAX = '20:00';
const HO_FAR_KM = 0.3; // at handover or return, a phone farther than this from the agreed place needs the owner's reason
const HO_EARLY_H = 12; // the handover check can start this many hours before the pickup time
const RN_PENDING_H = 24; // an unanswered request expires after 24 hours (or at pickup, if sooner)
const RN_UNPAID_H = 12; // an approved rental not fully paid 12 hours before pickup is cancelled
const RN_FREE_CXL_H = 48; // cancelling at least 48 hours before pickup is free; later, the owner keeps one day's fee
const REFUND_REMIND_H = 24; // an owner who has not sent a refund is reminded after 24 hours
const REFUND_ALERT_H = 48; // and ZamMove is alerted after 48 hours
const REMIT_PAUSE_D = 14; // an owner who owes ZamMove for 14 days has their rental listings paused
const NOSHOW_MIN = 15;
const GHOST_MIN = 90; // a driver who accepted and has not set off this long after the pickup time loses the job
const NOSHOW_FAR_KM = 1; // a no-show fee is refused when the driver's phone is farther than this from the pickup
const OPEN_MAX = 5; // bookings one customer can have waiting for a driver at the same time
const HOLD_FEE = 500; // ₱ per day a reserved vehicle is held between drop-off and pick-up (admin can change cfg.holdFee) // a driver may mark a no-show after waiting this long at the pickup
const RET_CHECK_H = 24; // the owner checks a return within 24 hours, or it is accepted as the renter submitted it
const RET_FAR_KM = 1; // a return submitted farther than this from the agreed return point is flagged to the owner
const RET_PHOTO_MIN = 120; // a return photo whose file is older than this is flagged (it may not be from the return)
const CONTRACT = [
  [
    'Parties and vehicle',
    'The Owner rents the vehicle described above to the Renter for self-drive use, without a driver, for the rental period stated above. ZamMove only connects the parties, records payments and keeps this agreement.',
  ],
  [
    'Rental fee and deposit',
    'The Renter pays the full rental fee and the refundable security deposit stated above to the Owner before pickup, by GCash to the Owner’s GCash number shown in ZamMove or in cash, and the Owner confirms each payment in ZamMove. The vehicle is released only after both are confirmed. The Owner keeps the deposit and returns it to the Renter when the rental is completed, less any amount kept under the Deposit claims clause, and records the refund in ZamMove; the Renter confirms receiving it. ZamMove’s commission is a matter between the Owner and ZamMove and is not charged to the Renter.',
  ],
  [
    'Authorized driver',
    'Only the Renter may drive the vehicle, using the driver’s license stated above, which must stay valid for the whole rental period. The Renter may not lend, sub-rent or hand over the vehicle to anyone else.',
  ],
  [
    'Permitted use',
    'The vehicle stays within the rental areas that ZamMove approves (Zamboanga City and the other approved Zamboanga areas) unless the Owner agrees in writing. It may not be used for hauling or transport for hire, racing, towing, driving under the influence, carrying more passengers than its seats, or any unlawful purpose.',
  ],
  [
    'Location sharing',
    'For the safety of the vehicle, the Renter keeps location sharing switched on in ZamMove (My rentals → Share location) while driving during the rental period. The Owner and ZamMove staff may see the vehicle’s location only from release until the vehicle is returned. Leaving Zamboanga City alerts the Owner.',
  ],
  [
    'Condition, fuel and odometer',
    'At release the Owner records the odometer, fuel level and condition in ZamMove with photos of the front, back, both sides, odometer and fuel gauge, and the Renter confirms them or reports a difference. At return the Renter submits the same readings and photos in ZamMove at the return location, which records the time and the phone’s location. The Owner checks the vehicle against them within 24 hours: if it matches, the Owner marks it returned; if not, the Owner records the difference and the Renter confirms or disputes it. If the Owner does not respond within 24 hours, the return is accepted as the Renter submitted it. The Renter returns the vehicle with the same fuel level, clean, with all keys, documents and accessories received.',
  ],
  [
    'Responsibility until return',
    'The Renter is responsible for the vehicle, its keys and documents from release until the Owner confirms the return, or until the return is accepted after 24 hours. Keys may be left with someone else only if the Owner agrees; the Renter writes who has them in the return form.',
  ],
  [
    'Accidents, damage and loss',
    'The Renter reports any accident, damage, breakdown or loss to the Owner and through ZamMove immediately, and to the police when required. The Renter pays for damage, loss and towing caused by the Renter’s fault or by use not allowed in this agreement, after the Owner shows the repair cost.',
  ],
  [
    'Deposit claims',
    'Within 3 days after the return, the Owner may claim part or all of the deposit for damage, missing items, fuel or late return, with photos and the amount. The Renter may accept or dispute the claim in ZamMove; a ZamMove administrator decides disputes from the handover photos and evidence. If no claim is made within 3 days after the return, the rental is completed automatically. The rest of the deposit is refunded when the rental is completed.',
  ],
  [
    'Traffic violations',
    'Fines, tolls, parking fees and violations incurred during the rental period are the Renter’s responsibility.',
  ],
  [
    'Late return',
    'The vehicle is returned at the return location by the return time on the end date. After a 2-hour grace period, every late day or part of a day is charged at the daily rate. The Renter may ask for an extension in ZamMove (My rentals → Change dates) before the end date; it applies only once the Owner accepts it, and the added days are paid at the daily rate.',
  ],
  [
    'Owner’s obligations',
    'The Owner hands over a roadworthy, clean vehicle with a valid registration (OR/CR) and compulsory third-party liability insurance (CTPL), and tells the Renter about any known defect before release.',
  ],
  [
    'Cancellation',
    'The Renter may cancel in ZamMove before the vehicle is released. Cancelling at least 48 hours before the pickup time on the pickup date is free; within 48 hours the Owner keeps one day’s rental fee from what was paid and refunds the rest, including the deposit. A request the Owner does not answer within 24 hours, or an approved rental that is not fully paid 12 hours before pickup, is cancelled automatically and anything paid is refunded in full. The Owner sends refunds within 48 hours and records them in ZamMove; the Renter confirms receiving them.',
  ],
  [
    'Personal data',
    'The parties’ personal data, license and ID photos and location are used only for this rental, safety and legal claims, in line with the Data Privacy Act of 2012 (RA 10173).',
  ],
  [
    'Signatures',
    'This agreement may be signed electronically in ZamMove or on a printed copy. Electronic signatures are valid under the Electronic Commerce Act (RA 8792). Each party can read and print the signed agreement in ZamMove at any time.',
  ],
];

/* Driver service agreement between a vehicle owner and a driver, issued when the driver accepts an assignment. */
const DRIVER_AGREEMENT_V = 1;
const DRIVER_AGREEMENT = [
  [
    'Parties and vehicle',
    'The Owner entrusts the vehicle described above to the Driver to carry out hauling bookings accepted through ZamMove. ZamMove provides the platform, verifies documents and keeps this agreement; it is not the employer of the Driver.',
  ],
  [
    'Earnings',
    'Customers pay through ZamMove. Trip earnings are remitted weekly through the ZamMove cashier. The Driver receives the driver’s share stated above of each trip’s earnings after ZamMove’s service share; the rest belongs to the Owner. Every amount is visible in ZamMove.',
  ],
  [
    'Fuel, maintenance and costs',
    'Fuel is paid by the party stated above. The Owner pays maintenance, repairs from normal wear, registration and insurance. The Driver reports any defect immediately and does not drive an unsafe vehicle.',
  ],
  [
    'Use of the vehicle',
    'The vehicle is used only for bookings accepted in ZamMove, only by the Driver, within Zamboanga City, following traffic laws. No personal use, passengers for hire, other drivers or unlawful use.',
  ],
  [
    'Documents',
    'The Driver keeps the driver’s license and NBI or police clearance valid; the Owner keeps the registration (OR/CR) and compulsory third-party liability insurance (CTPL) valid. Expired documents stop new bookings until they are renewed in ZamMove.',
  ],
  [
    'Trip rules',
    'The Driver follows ZamMove’s trip process: Start PIN, cargo checklist, live location during trips, Delivery PIN and payment recording.',
  ],
  [
    'Care and condition',
    'The Driver keeps the vehicle clean, parks it safely and returns it with its keys, documents and tools when this agreement ends.',
  ],
  [
    'Accidents, damage and violations',
    'Accidents and damage are reported at once through ZamMove and to the Owner. Fines and violations caused by the Driver are the Driver’s responsibility. Damage caused by the Driver’s negligence is settled through ZamMove’s incident process.',
  ],
  [
    'Ending the agreement',
    'Either party may end this agreement in ZamMove, giving the notice period stated above. It may be ended at once for a serious breach such as driving under the influence, unlawful use or fraud. ZamMove may suspend the assignment while a serious incident is investigated.',
  ],
  [
    'Personal data',
    'The parties’ personal data, documents and trip locations are used only for this agreement, safety and legal claims, in line with the Data Privacy Act of 2012 (RA 10173).',
  ],
  [
    'Signatures',
    'This agreement may be signed electronically in ZamMove or on a printed copy. Electronic signatures are valid under the Electronic Commerce Act (RA 8792). An administrator activates the assignment after both parties sign.',
  ],
];

/* the ONE booking status order (+ terminal 'Cancelled', 'Rejected', and 'No driver found') */
const FLOW = [
  'Pending',
  'Accepted',
  'On the Way to Pickup',
  'Awaiting Down Payment',
  'Down Payment Confirmed',
  'Items Loaded',
  'In Transit',
  'Arrived at Destination',
  'Delivery Confirmation',
  'Awaiting Final Payment',
  'Completed',
];
const DRIVER_STEPS = [
  'On the Way to Pickup',
  'Awaiting Down Payment',
  'Items Loaded',
  'Arrived at Destination',
  'Awaiting Final Payment',
];
/* statuses during which the driver's live location is shared with the customer */
const TRACK_ST = [
  'On the Way to Pickup',
  'Awaiting Down Payment',
  'Down Payment Confirmed',
  'Items Loaded',
  'In Transit',
  'Arrived at Destination',
];
const ROAD = ['Items Loaded', 'In Transit', 'Arrived at Destination', 'Delivery Confirmation'];
const CANCEL_OK = ['Pending', 'No driver found', 'Accepted', 'On the Way to Pickup', 'Awaiting Down Payment'],
  CANCEL_FREE = ['Pending', 'No driver found', 'Accepted']; // free until the driver heads to the pickup
const RENTAL_FLOW = ['Pending', 'Approved', 'Active', 'Returned', 'Completed'];

const APP_ST = [
  'Waiting for Owner', // a driver applies to a vehicle owner, who approves first
  'Pending Review',
  'Under Verification',
  'Interview Scheduled',
  'Awaiting Additional Documents',
  'For Orientation',
  'Approved',
  'Rejected',
];
/* interview guide shown to the interviewer, per role. Each answer is Pass / Concern / Fail with a note;
   every question needs a result, and a Concern or Fail needs a note, before orientation. Any Fail blocks it. */
const IVQ = {
  driver: [
    { id: 'exp', short: 'driving experience', q: 'How many years have you driven professionally, and in what vehicles (pickup, L300, closed van, 6-wheeler)?', hint: 'Look for at least 2 years with a vehicle like the ones on ZamMove.' },
    { id: 'lic', short: 'license codes', q: 'Which restriction codes are on your license? Show the card.', hint: 'The codes must cover the vehicle class. Compare with the uploaded license.' },
    { id: 'route', short: 'local routes', q: 'How well do you know Zamboanga City routes, truck-ban hours and loading areas?', hint: 'Ask how they would get from Tetuan to Putik at 5 PM.' },
    { id: 'rec', short: 'driving record', q: 'Have you had accidents, traffic violations or a suspended license in the last 3 years?', hint: 'Compare with the NBI or police clearance.' },
    { id: 'load', short: 'cargo handling', q: 'How do you load and tie down a ref, a sofa and fragile boxes? What do you do when it rains?', hint: 'Heavy items first, against the cab; straps; a tarp on open beds.' },
    { id: 'conf', short: 'handling problems', q: 'The customer refuses to pay the balance, or the drop-off address is wrong. What do you do?', hint: 'Stay calm, do not unload in a dispute, report it in the app, call ZamMove.' },
    { id: 'app', short: 'using the app', q: 'Can you use a smartphone app with GPS, PIN codes and payment recording? Show your phone.', hint: 'They should share location and record a payment in a quick practice run.' },
    { id: 'avail', short: 'availability', q: 'Which days and hours can you work? Early mornings or weekends?', hint: 'Note it for scheduling.' },
  ],
  owner: [
    { id: 'units', short: 'vehicles and franchise', q: 'How many vehicles do you own, and which are franchised for hire?', hint: 'Vans and trucks need an LTFRB franchise (CPC); 3-wheelers need the city tricycle franchise (MTOP). Each is checked again when registered.' },
    { id: 'maint', short: 'maintenance', q: 'Who maintains the vehicles and how often? When was each last serviced?', hint: 'Ask for service records or receipts.' },
    { id: 'drv', short: 'drivers', q: 'Will you drive yourself, or assign drivers? How do you choose them?', hint: 'Assigned drivers must also apply and be approved.' },
    { id: 'docs', short: 'registration and insurance', q: 'Are the registration (OR/CR) and CTPL insurance current for every unit?', hint: 'Expired documents stop a vehicle from taking jobs.' },
    { id: 'exp', short: 'hauling experience', q: 'Have you hauled for hire before, on another platform or on your own?', hint: 'Experience helps, but is not required.' },
    { id: 'rules', short: 'money rules', q: 'Can you explain back how the fare is split, how cash is remitted, and how rental deposits work?', hint: 'Correct anything they get wrong, then mark it.' },
  ],
};
/* preset answers the interviewer taps instead of typing: [id, answer, suggested result].
   Anything else the applicant says goes in the question's short "other answer" note. */
const IVO = {
  driver: {
    exp: [['lt1', 'Less than 1 year', 'fail'], ['y12', '1 to 2 years', 'concern'], ['y35', '3 to 5 years', 'pass'], ['y5', 'More than 5 years', 'pass']],
    lic: [['ok', 'Codes cover vans and trucks', 'pass'], ['light', 'Light vehicles only', 'concern'], ['nonpro', 'Non-professional or student permit', 'fail'], ['none', 'Could not show the license', 'fail']],
    route: [['well', 'Knows the routes, truck-ban hours and loading areas', 'pass'], ['main', 'Knows the main roads only', 'concern'], ['new', 'New to Zamboanga City', 'concern']],
    rec: [['clean', 'Clean record', 'pass'], ['minor', 'Minor violation, explained', 'concern'], ['acc', 'An accident in the last 3 years', 'concern'], ['susp', 'Suspended license or serious case', 'fail']],
    load: [['good', 'Heavy items first, straps, tarp for rain', 'pass'], ['part', 'Partly correct, needs training', 'concern'], ['no', 'Does not know how to secure a load', 'fail']],
    conf: [['calm', 'Stays calm, reports in the app, calls ZamMove', 'pass'], ['argue', 'Would argue or unload anyway', 'concern'], ['bad', 'Would keep the cargo or leave', 'fail']],
    app: [['done', 'Shared location and recorded a payment', 'pass'], ['help', 'Needed help with the app', 'concern'], ['cant', 'Cannot use a smartphone app', 'fail']],
    avail: [['full', 'Full-time, weekdays and weekends', 'pass'], ['wkday', 'Weekdays only', 'pass'], ['wkend', 'Weekends only', 'pass'], ['few', 'A few hours a week', 'concern']],
  },
  owner: {
    units: [['all', 'All hauling units have a franchise', 'pass'], ['some', 'Some units are still applying', 'concern'], ['rent', 'Rental vehicles only, no hauling', 'pass'], ['none', 'Hauling units without a franchise', 'fail']],
    maint: [['reg', 'Regular service with records', 'pass'], ['broken', 'Serviced only when something breaks', 'concern'], ['none', 'No maintenance plan', 'fail']],
    drv: [['self', 'Will drive themself', 'pass'], ['assign', 'Will assign approved drivers', 'pass'], ['nodrv', 'Has no driver yet', 'concern']],
    docs: [['ok', 'All OR/CR and CTPL are current', 'pass'], ['near', 'Some are near expiry', 'concern'], ['exp', 'Some are expired', 'fail']],
    exp: [['hire', 'Hauled for hire before', 'pass'], ['biz', 'Other business experience', 'pass'], ['new', 'No experience yet', 'pass']],
    rules: [['ok', 'Explained it correctly', 'pass'], ['fix', 'Needed corrections', 'concern'], ['no', 'Did not understand', 'fail']],
  },
};
Object.entries(IVO).forEach(([role, qs]) =>
  IVQ[role].forEach(q => (q.opts = (qs[q.id] || []).map(([id, t, r]) => ({ id, t, r }))))
);
const DOCS = {
  driver: [
    'Professional driver’s license',
    'Government-issued ID',
    'NBI or police clearance',
    'Proof of address',
  ],
  /* a person: ID, a selfie holding that ID (proves the uploader is the person on the ID), proof of address.
     Applying as a business adds the business registration, the city permit and the BIR registration. */
  owner: [
    'Government-issued ID',
    'Selfie holding your ID',
    'Proof of address',
    'DTI or SEC registration (business only)',
    'Mayor’s or business permit (business only)',
    'BIR Certificate of Registration, Form 2303 (business only)',
  ],
};
const ICT = {
  start: ['Submitted'],
  evidence: ['Under review', 'Statement recorded'],
  statement: ['Under review', 'Evidence requested'],
  decide: ['Under review', 'Evidence requested', 'Statement recorded'],
  close: ['Decision recorded'],
};
const ICTo = {
  start: 'Under review',
  evidence: 'Evidence requested',
  statement: 'Statement recorded',
  decide: 'Decision recorded',
  close: 'Closed',
};

const PIN_TTL = 30 * 6e4,
  MAX_TRY = 5,
  LOCK = 5 * 6e4;
const PAY_OK = ['Recorded by driver', 'Verified'];

/* Zamboanga City places with coordinates (service area), checked against OpenStreetMap (Nominatim) */
const PL = [
  ['Tetuan, Zamboanga City', 6.9194, 122.084],
  ['Sta. Maria, Zamboanga City', 6.9312, 122.0749],
  ['Putik, Zamboanga City', 6.9413, 122.0958],
  ['Tumaga, Zamboanga City', 6.9394, 122.0796],
  ['Guiwan, Zamboanga City', 6.929, 122.0923],
  ['Canelar, Zamboanga City', 6.9163, 122.0703],
  ['Pasonanca, Zamboanga City', 6.9478, 122.0727],
  ['Baliwasan, Zamboanga City', 6.9159, 122.0598],
  ['Ayala, Zamboanga City', 6.965, 121.9477],
  ['Mercedes, Zamboanga City', 6.9586, 122.1476],
  ['Zone I (Downtown), Zamboanga City', 6.9062, 122.0718],
  ['Zone IV, Zamboanga City', 6.9053, 122.0758],
  ['Sta. Catalina, Zamboanga City', 6.9091, 122.0868],
  ['Divisoria, Zamboanga City', 6.9461, 122.1028],
  ['Lunzuran, Zamboanga City', 6.9589, 122.0909],
  ['Sinunuc, Zamboanga City', 6.9337, 122.0015],
  ['Talon-Talon, Zamboanga City', 6.9098, 122.1113],
  ['Recodo, Zamboanga City', 6.9544, 121.9598],
  ['Mampang, Zamboanga City', 6.9157, 122.134],
  ['Pasobolong, Zamboanga City', 6.968, 122.1304],
  ['Maasin, Zamboanga City', 6.9712, 122.0062],
  ['Taluksangay, Zamboanga City', 6.951, 122.1821],
  ['Cabatangan, Zamboanga City', 6.9422, 122.0547],
  ['San Roque, Zamboanga City', 6.9306, 122.0463],
  ['Bunguiao, Zamboanga City', 7.1044, 122.1951],
  ['Vitali, Zamboanga City', 7.3704, 122.2879],
  ['Cawit, Zamboanga City', 6.9557, 121.9739],
  ['Zamboanga City Hall', 6.9039, 122.0765],
  ['Fort Pilar Shrine, Zamboanga City', 6.9013, 122.0827],
  ['Paseo del Mar, Zamboanga City', 6.9003, 122.0812],
  ['Zamboanga International Airport', 6.9222, 122.0598],
  ['KCC Mall de Zamboanga', 6.9198, 122.0735],
  ['Ateneo de Zamboanga University', 6.9104, 122.0761],
  ['Western Mindanao State University, Zamboanga City', 6.9135, 122.0615],
  ['Zamboanga City Port', 6.9032, 122.0728],
  ['Pasonanca Park, Zamboanga City', 6.953, 122.073],
  ['Zamboanga City Public Market', 6.9041, 122.0744],
];
const zcBox = (la, lo) => la >= 6.85 && la <= 7.5 && lo >= 121.9 && lo <= 122.4;
/* outside the city even though the name contains "Zamboanga": the provinces and their towns */
const OUTSIDE_ZC = /zamboanga\s+(del\s+sur|del\s+norte|sibugay)|\b(pagadian|dipolog|dapitan|ipil|isabela\s+city|basilan|sulu|jolo|tawi-tawi|molave|tukuran|dumingag|sindangan|liloy|kabasalan|diplahan|labason)\b/;
const inZC = t => {
  t = String(t || '').toLowerCase();
  /* a picked or pinned place carries coordinates: they decide */
  const c = t.match(/\((-?\d+\.\d+), (-?\d+\.\d+)\)/);
  if (c) return zcBox(+c[1], +c[2]);
  if (OUTSIDE_ZC.test(t) && !/zamboanga\s+city/.test(t)) return false;
  if (/zamboanga\s+city/.test(t)) return true;
  if (t.includes('zamboanga') && !OUTSIDE_ZC.test(t)) return true;
  return PL.some(x => t.includes(x[0].split(',')[0].toLowerCase()));
};
const coord = t => {
  const x = PL.find(p => p[0] == t);
  if (x) return [x[1], x[2]];
  const m = String(t || '').match(/\((-?\d+\.\d+), (-?\d+\.\d+)\)/);
  return m && zcBox(+m[1], +m[2]) ? [+m[1], +m[2]] : null;
};
const hv = (a, b) => {
  const r = Math.PI / 180,
    x = (b[0] - a[0]) * r,
    y = (b[1] - a[1]) * r,
    h = Math.sin(x / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(y / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
/* straight-line km from a known place (or a "(lat, lng)" text) to a point; null when the place has no coordinates */
const kmFrom = (t, la, lo) => {
  const A = coord(t);
  return A ? hv(A, [la, lo]) : null;
};
/* ---- Rental coverage (vehicle rentals only). Hauling and moving stay inside Zamboanga City (inZC above);
   the two rules are kept apart. An administrator manages the list in the settings (S.cfg.rentAreas):
   each area is a circle (centre + radius in km) with an on/off switch and a fee added to a rental that
   starts or ends there. The city is matched by its own boundary. ---- */
const HAUL_ONLY_MSG = 'Hauling and moving services are currently available only within Zamboanga City. Choose a pickup and a drop-off inside Zamboanga City.';
const DEFAULT_RENT_AREAS = [
  { id: 'zc', name: 'Zamboanga City', city: true, on: true, fee: 0 },
  { id: 'zds', name: 'Zamboanga del Sur', lat: 7.8257, lng: 123.437, r: 75, on: true, fee: 0, alias: ['pagadian'] },
  { id: 'zsb', name: 'Zamboanga Sibugay', lat: 7.7835, lng: 122.5864, r: 60, on: true, fee: 0, alias: ['ipil'] },
  { id: 'zdn', name: 'Zamboanga del Norte', lat: 8.5886, lng: 123.3409, r: 80, on: true, fee: 0, alias: ['dipolog', 'dapitan'] },
];
/* "(lat, lng)" in a place text, whatever the city; null when the place has none */
const anyCoord = t => {
  const m = String(t || '').match(/\((-?\d+\.\d+), (-?\d+\.\d+)\)/);
  return m ? [+m[1], +m[2]] : null;
};
/* the enabled rental area a place belongs to, or null: coordinates decide; without them the name does */
const rentAreaOf = (areas, t) => {
  const L = (areas && areas.length ? areas : DEFAULT_RENT_AREAS).filter(a => a.on),
    city = L.find(a => a.city) || null,
    c = anyCoord(t);
  if (c) {
    if (zcBox(c[0], c[1])) return city;
    const hit = L.filter(a => !a.city && hv([a.lat, a.lng], c) <= a.r).sort((a, b) => hv([a.lat, a.lng], c) - hv([b.lat, b.lng], c));
    return hit[0] || null;
  }
  if (inZC(t)) return city;
  const s = String(t || '').toLowerCase();
  return L.find(a => !a.city && [a.name, ...(a.alias || [])].some(k => s.includes(String(k).toLowerCase()))) || null;
};
const kmBetween = (a, b) => {
  const A = coord(a),
    B = coord(b);
  return A && B ? Math.max(1, Math.ceil(hv(A, B) * 1.3)) : 0;
};

/* the items picked from the booking form's list (frontend/shared/items.js): at most 60 rows, a name, a quantity,
   fragile and "other" marks. The text in b.it stays the description everyone else reads. */
const cleanItems = a =>
  Array.isArray(a)
    ? a
        .slice(0, 60)
        .map(x => ({ n: String((x && x.n) || '').trim().slice(0, 60), q: Math.max(1, Math.min(99, Math.round(+(x && x.q) || 1))), ...(x && x.fr ? { fr: true } : {}), ...(x && x.other ? { other: true } : {}) }))
        .filter(x => x.n.length >= 2)
    : [];
/* cargo manifest parsing (pre-departure checklist) */
const FR =
    /fragile|glass|mirror|\btv\b|television|fridge|refrigerator|aircon|appliance|ceramic|lamp|monitor|piano|artwork|china|vase|chandelier/i,
  HVR = /jewel|cash|laptop|\bsafe\b|vault|gold|camera|valuable|computer/i;
const parseItems = t =>
  String(t || '')
    .split(/[\n,;]+|\s+and\s+/i)
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => {
      let q = 1,
        n = x,
        m;
      if ((m = n.match(/^(\d+)\s*(?:x|pcs?|pieces?)?\s+(.+)/i))) {
        q = +m[1];
        n = m[2];
      } else if ((m = n.match(/^(.+?)\s*x\s*(\d+)$/i))) {
        q = +m[2];
        n = m[1];
      }
      const d = n.match(
        /(\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?(?:\s*[x×]\s*\d+(?:\.\d+)?)?\s*(?:cm|in|ft|m)\b)/i
      );
      return {
        n: n.slice(0, 80),
        q: Math.max(1, Math.min(999, q)),
        dim: d ? d[1] : '',
        fr: FR.test(n),
        hv: HVR.test(n),
      };
    });

module.exports = {
  MOVER_CLEAR_DAYS,
  ID_TYPES,
  RT,
  TYPE_INFO,
  VT,
  RBUSY,
  HV,
  RV,
  DC,
  DEP,
  DEP_MAX,
  MOV_MAX,
  MOVER_MIN_AGE,
  SIZES,
  LATE_MIN,
  GHOST_MIN,
  NOSHOW_FAR_KM,
  OPEN_MAX,
  OPEN_UNTIL_H,
  STRIKES_REVIEW,
  CHANGE_H,
  coord,
  HANDOVER_PH,
  CLAIM_DAYS,
  RET_CHECK_H,
  RN_PICKUP_TM,
  RN_RETURN_TM,
  RN_TM_MIN,
  RN_TM_MAX,
  HO_FAR_KM,
  HO_EARLY_H,
  RN_PENDING_H,
  RN_UNPAID_H,
  RN_FREE_CXL_H,
  REFUND_REMIND_H,
  REFUND_ALERT_H,
  REMIT_PAUSE_D,
  NOSHOW_MIN,
  HOLD_FEE,
  RET_FAR_KM,
  RET_PHOTO_MIN,
  kmFrom,
  HAUL_ONLY_MSG,
  DEFAULT_RENT_AREAS,
  anyCoord,
  rentAreaOf,
  hv,
  CONTRACT_V,
  DRIVER_AGREEMENT_V,
  DRIVER_AGREEMENT,
  CONTRACT,
  MOVER_FEE,
  SERVICE_FEE,
  FLOW,
  DRIVER_STEPS,
  ROAD,
  TRACK_ST,
  CANCEL_OK,
  CANCEL_FREE,
  RENTAL_FLOW,
  APP_ST,
  DOCS,
  IVQ,
  ICT,
  ICTo,
  PIN_TTL,
  MAX_TRY,
  LOCK,
  PAY_OK,
  PL,
  zcBox,
  inZC,
  coord,
  hv,
  kmBetween,
  parseItems,
  cleanItems,
  /* the manifest of a booking: the picked list when there is one (exact names, counts, fragile marks), else the text */
  itemsOfBooking: b =>
    b && Array.isArray(b.items) && b.items.length
      ? b.items.map(x => ({ n: x.n, q: x.q, dim: '', fr: !!x.fr || FR.test(x.n), hv: HVR.test(x.n) }))
      : parseItems(b && b.it),
};
