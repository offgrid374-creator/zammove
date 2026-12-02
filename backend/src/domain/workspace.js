'use strict';
/* Role applications (driver / vehicle owner), vehicle registration and approval, driver assignments. */
const C = require('./constants');
const { now, rid, norm, str, img, ok, no, todayPH } = require('../util');

module.exports = (S, h) => {
  /* does the registered owner on the CR look like this person? every name part of one appears in the other
     (so a middle name or initial on either side still matches) */
  const nameParts = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(x => x.length > 1);
  const sameName = (a, b) => {
    const A = nameParts(a),
      B = nameParts(b);
    return !!A.length && !!B.length && (A.every(x => B.includes(x)) || B.every(x => A.includes(x)));
  };
  const SIDES = ['front', 'back', 'left', 'right'];
  /* everything a vehicle registration needs, checked; returns { err } or { v, ck } and changes nothing */
  const buildVehicle = (me, p, { isOwn, isDrv, app }) => {
    const ty = C.VT.find(x => x.id == p.type);
    if (!ty) return { err: 'Choose a vehicle type.' };
    const brand = str(p.brand, 40),
      model = str(p.model, 40),
      plate = str(p.plate, 12).toUpperCase(),
      regExp = str(p.regExp, 10),
      color = str(p.color, 30),
      year = Math.round(+p.year);
    if (!brand || !model) return { err: 'Enter the brand and model.' };
    if (color.length < 3) return { err: 'Enter the vehicle color as shown on the registration.' };
    if (!(year >= 1990 && year <= new Date().getFullYear() + 1)) return { err: 'Enter the model year (1990 or later).' };
    if (norm(plate).length < 5) return { err: 'Enter a valid plate number.' };
    if (S.vh.some(v => norm(v.plate) == norm(plate) && v.approval != 'Rejected')) return { err: 'This plate number is already registered.' };
    if (!regExp || new Date(regExp) < new Date()) return { err: 'The registration must not be expired.' };
    if (!img(p.doc)) return { err: 'Upload the registration document (OR/CR).' };
    /* legal documents: hauling for hire needs a franchise (LTFRB CPC; city MTOP for 3-wheelers); every vehicle needs CTPL insurance */
    const legal = h.legalOf(ty, p);
    if (legal.err) return { err: legal.err };
    const spec = h.vSpec(ty, p);
    if (spec.err) return { err: spec.err };
    const load = h.loadSpec(ty, p);
    if (load.err) return { err: load.err };
    const ck = h.catCheck ? h.catCheck(brand, model, !!p.catReq) : {};
    if (ck.err) return { err: ck.err };
    /* whose name is on the CR: someone else's vehicle needs a deed of sale or their notarized authorization */
    const crName = str(p.crName, 80);
    if (crName.length < 3) return { err: 'Enter the registered owner’s name exactly as it appears on the CR.' };
    const own = sameName(me.name, crName),
      auth = img(p.authDoc);
    if (!own && !auth)
      return { err: `The CR is in the name of ${crName}, not yours. Upload a deed of sale or a notarized authorization letter from the registered owner.` };
    /* photos of the vehicle from four sides */
    const ph = p.vph || {},
      noPh = SIDES.filter(k => !img(ph[k]));
    if (noPh.length) return { err: 'Add photos of the vehicle from all four sides (missing: ' + noPh.join(', ') + ').' };
    const v = {
      id: rid('VH'),
      owner: me.em,
      type: ty.id,
      brand,
      model,
      plate,
      color,
      year,
      cap: load.cap || ty.cap,
      ...(load.kg ? { kg: load.kg } : {}),
      ...(load.bed ? { bed: load.bed } : {}),
      desc: str(p.desc, 200),
      regExp,
      crName,
      docs: [{ name: 'OR/CR', file: img(p.doc) }, ...(own ? [] : [{ name: 'Deed of sale / authorization letter', file: auth }])],
      photo: img(p.photo) || img(ph.front),
      photos: Object.fromEntries(SIDES.map(k => [k, img(ph[k])])),
      seats: spec.seats,
      trans: spec.trans,
      fuel: spec.fuel,
      approval: 'Pending Approval',
      status: 'Unavailable',
      selfReq: !!isDrv && !!p.self && !ty.rentOnly, // "I will drive it myself": set as its driver on approval
      legal: legal.rec,
      ...(app ? { app } : {}), // registered inside an owner application: approved only after the person is
      ...(ck.req ? { catReq: { brand, model } } : {}), // not in the catalog yet: the admin adds it when approving
      hist: [{ e: app ? 'Registered with the owner application ' + app : 'Registered' + (isOwn ? '' : ' by a driver'), t: now(), by: me.em }],
    };
    return { v, ck };
  };
  const vehicleAdded = (me, v, ck) => {
    h.au(me.em, 'vehicle registered', { vehicle: v.id, self: v.selfReq, app: v.app || null });
    h.staffEms().forEach(em =>
      h.ntf(em, 'Vehicle to verify', `${me.name} registered ${v.brand} ${v.model} (${v.plate})${v.app ? ' with their owner application' : ''}.` + (ck && ck.req ? ' This brand/model is not in the catalog yet: add it under Catalog & fuel.' : ''))
    );
  };
  return {
  apply(me, p) {
    const rs = (p.roles || []).filter(r => C.DOCS[r]);
    if (!rs.length) return no('Choose at least one role to apply for.');
    const phone = str(p.phone, 20),
      address = str(p.address, 200),
      license = str(p.license, 30),
      licExp = str(p.licExp, 10),
      clrExp = str(p.clrExp, 10);
    if (!phone || !address) return no('Phone number and address are required.');
    /* vehicle owner: TIN, the owner terms and data privacy consent; a business also registers its name;
       the first vehicle comes with the application */
    const asOwner = rs.includes('owner'),
      biz = asOwner && !!p.biz,
      tin = String(p.tin || '').replace(/\D/g, ''),
      bizName = str(p.bizName, 120);
    let firstVeh = null;
    if (asOwner) {
      if (!(tin.length >= 9 && tin.length <= 12)) return no('Enter your TIN (9 to 12 digits, e.g. 123-456-789-000).');
      if (biz && bizName.length < 3) return no('Enter the registered business name.');
      if (p.terms !== true) return no('Read and accept the vehicle owner terms.');
      if (p.privacy !== true) return no('Give your consent to how ZamMove keeps your documents (Data Privacy Act).');
      if (!S.vh.some(v => v.owner == me.em && v.approval != 'Rejected')) {
        if (!p.veh || typeof p.veh != 'object') return no('Add your first vehicle to the application.');
        const b = buildVehicle(me, p.veh, { isOwn: false, isDrv: h.okr(me, 'driver'), app: 'pending' });
        if (b.err) return no('Your vehicle: ' + b.err);
        firstVeh = b;
      }
    }
    /* applying for both roles: a document both roles ask for (ID, proof of address) is uploaded once */
    const fileFor = (r, i) => {
      const own = ((p.docs && p.docs[r]) || [])[i];
      if (img(own)) return own;
      for (const o of rs) {
        const j = o == r ? -1 : C.DOCS[o].indexOf(C.DOCS[r][i]),
          f = j > -1 ? ((p.docs && p.docs[o]) || [])[j] : '';
        if (img(f)) return f;
      }
      return '';
    };
    for (const r of rs) {
      const ex = h.rl(me, r);
      if (ex && (ex.st == 'approved' || ex.st == 'pending'))
        return no(
          'You already have an ' +
            (ex.st == 'approved' ? 'approved' : 'open application for the') +
            ' ' +
            r +
            ' role.'
        );
      if (r == 'driver' && license.length < 5) return no('Enter your driver’s license number.');
      if (r == 'driver' && !(/^\d{4}-\d{2}-\d{2}$/.test(licExp) && licExp > todayPH()))
        return no('Enter your driver’s license expiry date (it must not be expired).');
      if (r == 'driver' && !(/^\d{4}-\d{2}-\d{2}$/.test(clrExp) && clrExp > todayPH()))
        return no('Enter the validity date of your NBI or police clearance (it must not be expired).');
      const miss = C.DOCS[r].filter((n, i) => !n.includes('(if any)') && !(n.includes('(business only)') && !biz) && !fileFor(r, i));
      if (miss.length) return no('Upload: ' + miss.join(', ') + '.');
    }
    /* drivers join through a vehicle owner: the owner they apply to approves before ZamMove reviews.
       Skipped when that owner already recommended them, or when they are (or are becoming) an owner themselves. */
    let employer = '',
      needOwner = false;
    if (rs.includes('driver')) {
      const rec = S.asg.find(x => x.driver == me.em && x.st == 'Waiting for Application'),
        recOwner = rec ? (h.vOf(rec.vehicle) || {}).owner : '';
      const self = rs.includes('owner') || h.okr(me, 'owner');
      employer = recOwner || (p.selfDrive && self ? me.em : h.fromKey ? h.fromKey(str(p.employer, 20)) : '');
      if (!employer && self) employer = me.em;
      if (!employer) return no('Choose the vehicle owner you will drive for.');
      const eo = h.U(employer);
      if (employer != me.em && !(eo && h.okr(eo, 'owner') && h.acct(eo))) return no('Choose an active vehicle owner from the list.');
      needOwner = employer != me.em && !recOwner;
    }
    me.roles = me.roles || [];
    for (const r of rs) {
      me.roles = me.roles.filter(x => x.t != r);
      me.roles.push({ t: r, st: 'pending' });
      S.apps.push({
        id: rid('AP'),
        user: me.em,
        role: r,
        st: r == 'driver' && needOwner ? 'Waiting for Owner' : 'Pending Review',
        ...(r == 'driver' ? { employer } : {}),
        info: {
          phone,
          address,
          license: r == 'driver' ? license : '',
          licExp: r == 'driver' ? licExp : '',
          clrExp: r == 'driver' ? clrExp : '',
          note: str(p.note, 300),
          ...(r == 'owner' ? { tin, biz, bizName: biz ? bizName : '', terms: now(), privacy: now() } : {}),
        },
        /* owner recommendations waiting for this application */
        rec:
          r == 'driver'
            ? S.asg.filter(x => x.driver == me.em && x.st == 'Waiting for Application').map(x => x.id)
            : [],
        docs: C.DOCS[r].map((n, i) => ({ name: n.replace(' (business only)', ''), file: fileFor(r, i) })).filter(x => x.file),
        req: '',
        iv: null,
        orient: false,
        hist: [{ st: r == 'driver' && needOwner ? 'Waiting for Owner' : 'Pending Review', t: now(), by: me.em }],
      });
    }
    if (firstVeh) {
      const a = S.apps.filter(x => x.user == me.em && x.role == 'owner').pop();
      firstVeh.v.app = a.id;
      firstVeh.v.hist[0].e = 'Registered with the owner application ' + a.id;
      a.veh = firstVeh.v.id;
      S.vh.push(firstVeh.v);
      vehicleAdded(me, firstVeh.v, firstVeh.ck);
    }
    if (needOwner) h.ntf(employer, 'Driver application', `${me.name} wants to drive for you. Approve or decline under Drivers.`);
    h.au(me.em, 'application submitted', { roles: rs, employer: employer || null });
    return ok();
  },
  uploadDoc(me, p) {
    const a = S.apps.find(x => x.id == p.id);
    if (!a || a.user != me.em) return no('Application not found.');
    if (a.st != 'Awaiting Additional Documents')
      return no('No additional documents are requested right now.');
    const f = (p.docs || []).filter(x => img(x.file));
    if (!f.length) return no('Choose at least one file.');
    a.docs.push(
      ...f.map(x => ({ name: str(x.name, 80) || 'Additional document', file: img(x.file), extra: true }))
    );
    a.st = 'Under Verification';
    a.hist.push({ st: a.st, t: now(), by: me.em });
    h.au(me.em, 'additional documents submitted', { app: a.id });
    return ok();
  },
  appAction(me, p) {
    if (!h.isAdmin(me)) return no('Administrator access required.');
    const a = S.apps.find(x => x.id == p.id);
    if (!a) return no('Application not found.');
    const s = a.st,
      act = p.act,
      note = str(p.note, 300),
      reason = str(p.reason, 300);
    const go = n => {
      a.st = n;
      a.hist.push({ st: n, t: now(), by: me.em, note: note || reason });
    };
    if (['Approved', 'Rejected'].includes(s)) return no('This application is already closed.');
    if (a.user == me.em) return no('You cannot decide your own application. Another administrator must do it.');
    if (s == 'Waiting for Owner' && act != 'reject') return no('Waiting for the vehicle owner to approve this driver first.');
    if (act == 'verify') {
      if (s != 'Pending Review') return no('Only new applications can start verification.');
      go('Under Verification');
    } else if (act == 'interview') {
      if (!['Under Verification', 'Awaiting Additional Documents'].includes(s))
        return no('Verify the documents before scheduling an interview.');
      if (!p.when || !str(p.where, 200)) return no('Enter the interview date/time and place.');
      a.iv = { when: str(p.when, 20), where: str(p.where, 200) };
      go('Interview Scheduled');
    } else if (act == 'request') {
      if (!['Under Verification', 'Interview Scheduled'].includes(s))
        return no('Nothing to request at this stage.');
      if (note.length < 5) return no('Describe what is needed.');
      a.req = note;
      go('Awaiting Additional Documents');
    } else if (act == 'ivsave') {
      if (s != 'Interview Scheduled') return no('Interview notes can only be recorded while the interview is scheduled.');
      const Q = C.IVQ[a.role] || [],
        inp = p.ans && typeof p.ans == 'object' ? p.ans : {},
        ans = {};
      for (const q of Q) {
        const x = inp[q.id] || {},
          o = (q.opts || []).find(o => o.id == x.a),
          r = ['pass', 'concern', 'fail'].includes(x.r) ? x.r : o ? o.r : '',
          n = str(x.n, 400);
        if (r || n || o) ans[q.id] = { r, n, ...(o ? { a: o.id } : {}) };
      }
      a.ivr = { ans, sum: str(p.sum, 600), by: me.em, t: now() };
      h.au(me.em, 'interview notes saved', { app: a.id, answered: Object.values(ans).filter(x => x.r).length, of: Q.length });
      return ok({ ivr: a.ivr });
    } else if (act == 'orient') {
      if (s != 'Interview Scheduled') return no('Schedule and hold the interview first.');
      const Q = C.IVQ[a.role] || [],
        ans = (a.ivr && a.ivr.ans) || {},
        open = Q.filter(q => !(ans[q.id] && ans[q.id].r));
      if (open.length)
        return no(`Record the interview first: ${open.length} of ${Q.length} questions have no result yet. Save the interview notes.`);
      /* a Concern or Fail is explained by a picked answer or by a note */
      const why = Q.find(q => ['fail', 'concern'].includes(ans[q.id].r) && !ans[q.id].a && ans[q.id].n.length < 5);
      if (why) return no(`Pick the applicant\u2019s answer or write a note for "${why.short}" to explain the ${ans[why.id].r == 'fail' ? 'Fail' : 'Concern'}.`);
      const failed = Q.filter(q => ans[q.id].r == 'fail');
      if (failed.length)
        return no(
          `The applicant failed ${failed.length} question${failed.length > 1 ? 's' : ''} (${failed.map(q => q.short).join(', ')}). Reject the application, or change the result if it was a mistake.`
        );
      go('For Orientation');
    } else if (act == 'orientdone') {
      if (s != 'For Orientation') return no('The applicant is not at the orientation stage.');
      a.orient = true;
      a.hist.push({ st: 'Orientation completed', t: now(), by: me.em });
    } else if (act == 'approve') {
      if (s != 'For Orientation' || !a.orient) return no('Approval requires a completed orientation.');
      const u = h.U(a.user),
        r = u && (u.roles || []).find(x => x.t == a.role);
      if (!r) return no('Applicant role record is missing.');
      if (a.role == 'driver' && !u.photo) return no('This driver has no profile photo yet. Ask them to add one under Profile before approval, so customers can recognise them.');
      go('Approved');
      Object.assign(r, { st: 'approved', by: me.em, at: now() });
      if (a.role == 'driver') {
        if (a.employer) u.employer = a.employer; // works for this owner only
        u.dx = { lic: a.info.licExp || '', clr: a.info.clrExp || '' };
        u.lic = a.info.license || u.lic;
        /* linked owner recommendations go straight to the driver for an answer */
        S.asg
          .filter(x => x.driver == u.em && x.st == 'Waiting for Application')
          .forEach(x => {
            const v = h.vOf(x.vehicle);
            if (!v || v.approval != 'Approved') return;
            x.st = 'Awaiting Driver';
            x.hist.push({
              st: 'Awaiting Driver',
              t: now(),
              by: me.em,
              note: 'Approved together with the driver application',
            });
            h.ntf(
              u.em,
              'Vehicle offered to you',
              `${v.brand} ${v.model} (${v.plate}) is offered to you. Accept or decline it on your Driver dashboard.`
            );
          });
      }
    } else if (act == 'reject') {
      if (reason.length < 5) return no('Write the reason.');
      go('Rejected');
      const u = h.U(a.user),
        r = u && (u.roles || []).find(x => x.t == a.role);
      if (r) r.st = 'rejected';
      const av = a.role == 'owner' && a.veh && h.vOf(a.veh);
      if (av && av.approval == 'Pending Approval') {
        av.approval = 'Rejected';
        av.hist.push({ e: 'Rejected', t: now(), by: me.em, note: 'Owner application rejected: ' + reason });
      }
      S.asg
        .filter(x => x.driver == a.user && x.st == 'Waiting for Application' && a.role == 'driver')
        .forEach(x => {
          x.st = 'Cancelled';
          x.hist.push({ st: 'Cancelled', t: now(), by: me.em, note: 'Driver application rejected' });
        });
    } else return no('Unknown action.');
    h.au(me.em, 'application ' + act, { app: a.id, role: a.role, user: a.user });
    h.ntf(
      a.user,
      'Application update',
      'Your ' + (a.role == 'owner' ? 'vehicle owner' : a.role) + ' application is now: ' + a.st + '.'
    );
    return ok();
  },
  /* approved owners and approved drivers can register vehicles; a driver becomes an owner when an
     administrator approves the vehicle (the OR/CR and the driver application already prove who they are).
     A person applying to be an owner registers their first vehicle inside the application (apply). */
  addVehicle(me, p) {
    const isOwn = h.okr(me, 'owner'),
      isDrv = h.okr(me, 'driver');
    if (!(isOwn || isDrv) || !h.acct(me))
      return no('Only approved vehicle owners and drivers can register vehicles.');
    const b = buildVehicle(me, p, { isOwn, isDrv });
    if (b.err) return no(b.err);
    S.vh.push(b.v);
    vehicleAdded(me, b.v, b.ck);
    return ok({ id: b.v.id, ownerOnApproval: !isOwn });
  },
  /* owner: correct a hauling vehicle's max load and bed size (never above its type's rating) */
  vehSpecs(me, p) {
    const v = h.vOf(p.id);
    if (!v || v.owner != me.em || !h.acct(me)) return no('Vehicle not found.');
    const ty = C.VT.find(x => x.id == v.type) || {};
    if (ty.rentOnly || !ty.kg) return no('Rental vehicles do not carry cargo loads.');
    const load = h.loadSpec(ty, p);
    if (load.err) return no(load.err);
    const heavy = S.bk.find(b => b.veh == v.id && !h.done(b) && b.wt > load.kg);
    if (heavy) return no(`Booking ${heavy.id} needs about ${(+heavy.wt).toLocaleString('en-PH')} kg. Lower the limit after that trip.`);
    Object.assign(v, { kg: load.kg, cap: load.cap });
    if (load.bed) v.bed = load.bed;
    else delete v.bed;
    v.hist.push({ e: 'Load specs: ' + load.cap, t: now(), by: me.em });
    h.au(me.em, 'vehicle specs', { vehicle: v.id, kg: load.kg });
    return ok();
  },
  /* owner: renew the franchise or insurance (new number, expiry and photo) */
  vehLegal(me, p) {
    const v = h.vOf(p.id);
    if (!v || v.owner != me.em || !h.acct(me)) return no('Vehicle not found.');
    const ty = C.VT.find(x => x.id == v.type) || {};
    const legal = h.legalOf(ty, p, v.legal);
    if (legal.err) return no(legal.err);
    v.legal = legal.rec;
    v.hist.push({ e: 'Legal documents updated', t: now(), by: me.em });
    h.au(me.em, 'vehicle legal documents updated', { vehicle: v.id });
    h.staffEms().forEach(em => h.ntf(em, 'Vehicle documents renewed', `${me.name} updated the franchise/insurance of ${v.plate}.`));
    return ok();
  },
  vehStatus(me, p) {
    const v = h.vOf(p.id);
    if (!v || v.owner != me.em) return no('Vehicle not found.');
    if (v.approval != 'Approved') return no('Only approved vehicles can change availability.');
    if (!['Available', 'Unavailable', 'Maintenance'].includes(p.s)) return no('Invalid status.');
    if (S.bk.some(b => b.veh == v.id && !h.done(b))) return no('The vehicle has an active booking.');
    v.status = p.s;
    v.hist.push({ e: 'Status: ' + p.s, t: now(), by: me.em });
    h.au(me.em, 'vehicle status', { vehicle: v.id, status: p.s });
    return ok();
  },
  /* owner: offer an approved vehicle for self-drive rental, with its daily rate and specs */
  vehRent(me, p) {
    const v = h.vOf(p.id);
    if (!v || v.owner != me.em || !h.acct(me)) return no('Vehicle not found.');
    if (v.approval != 'Approved') return no('The vehicle must be approved before it can be rented out.');
    const on = !!p.on;
    if (!on) {
      v.rent = { ...(v.rent || {}), on: false };
    } else {
      const day = Math.round(+p.day);
      if (!(day >= 300 && day <= 50000)) return no('Set a daily rate between ₱300 and ₱50,000.');
      const spec = h.vSpec(C.VT.find(x => x.id == v.type) || {}, p);
      if (spec.err) return no(spec.err);
      Object.assign(v, { seats: spec.seats, trans: spec.trans, fuel: spec.fuel });
      const dep =
        p.dep === undefined || p.dep === '' || p.dep === null
          ? +(v.rent || {}).dep || C.DEP
          : Math.round(+p.dep);
      if (!(dep >= C.DEP && dep <= C.DEP_MAX))
        return no(
          'Set a refundable deposit between ₱' +
            C.DEP.toLocaleString() +
            ' and ₱' +
            C.DEP_MAX.toLocaleString() +
            '.'
        );
      /* optional: also offered with one of the owner's drivers, at this extra rate per day */
      const drv = p.drv === undefined || p.drv === '' || p.drv === null ? +(v.rent || {}).drv || 0 : Math.round(+p.drv);
      if (!(drv == 0 || (drv >= 300 && drv <= 20000))) return no('Set the driver rate between ₱300 and ₱20,000 a day, or 0 for self-drive only.');
      const ids = Array.isArray(p.areas) ? [...new Set(p.areas.map(String))].filter(x => h.rentAreas().some(a => a.id == x)) : [];
      v.rent = { on: true, day, dep, ...(drv ? { drv } : {}), ...(ids.length ? { areas: ids } : {}) };
    }
    v.hist.push({
      e: on
        ? 'Offered for rental at ₱' + v.rent.day + '/day, deposit ₱' + v.rent.dep
        : 'Removed from rentals',
      t: now(),
      by: me.em,
    });
    h.au(me.em, 'vehicle rental settings', { vehicle: v.id, on, day: v.rent.day });
    return ok();
  },
  /* owner: replace the vehicle photo customers see */
  vehPhoto(me, p) {
    const v = h.vOf(p.id);
    if (!v || v.owner != me.em || !h.acct(me)) return no('Vehicle not found.');
    if (!img(p.photo)) return no('Choose a photo (JPG or PNG).');
    v.photo = img(p.photo);
    v.hist.push({ e: 'Photo updated', t: now(), by: me.em });
    h.au(me.em, 'vehicle photo updated', { vehicle: v.id });
    return ok();
  },
  /* reqAssign / assignDecision moved to drivers.js */
  vehicleDecision(me, p) {
    if (!h.isAdmin(me)) return no('Administrator access required.');
    const v = h.vOf(p.id);
    if (!v || v.approval != 'Pending Approval') return no('Vehicle not found or already decided.');
    if (v.owner == me.em) return no('You cannot approve your own vehicle. Another administrator must do it.');
    if (p.act == 'approve' && v.app) {
      const ap = S.apps.find(x => x.id == v.app);
      if (ap && ap.st != 'Approved') return no(`This vehicle came with owner application ${ap.id}. Approve the application first (it is ${ap.st}).`);
    }
    const reason = str(p.reason, 300);
    const o = h.U(v.owner);
    let extra = '';
    if (p.act == 'approve') {
      const ty = C.VT.find(x => x.id == v.type) || {},
        miss = h.legalIssues(v, ty, true);
      if (miss.length) return no('Cannot approve: ' + miss.join('; ') + '. Ask the owner to add them.');
      v.approval = 'Approved';
      v.status = 'Available';
      /* a driver who registered a vehicle becomes its owner */
      if (o && !h.okr(o, 'owner')) {
        o.roles = (o.roles || []).filter(r => r.t != 'owner');
        o.roles.push({ t: 'owner', st: 'approved', by: me.em, at: now(), via: 'vehicle ' + v.id });
        h.au(me.em, 'owner role granted with vehicle', { user: o.em, vehicle: v.id });
        extra += ' You are now also a vehicle owner: open Workspace → Vehicle Owner.';
      }
      if (v.selfReq && o) {
        const r = h.selfDrive(o, v, me.em);
        extra += typeof r == 'string' ? ' You were not set as its driver yet: ' + r : ' You are set as its driver.';
      }
    } else {
      if (reason.length < 5) return no('Write the reason.');
      v.approval = 'Rejected';
    }
    v.hist.push({ e: v.approval, t: now(), by: me.em, note: reason });
    h.au(me.em, 'vehicle ' + p.act, { vehicle: v.id });
    h.ntf(
      v.owner,
      'Vehicle ' + v.approval.toLowerCase(),
      `${v.brand} ${v.model} (${v.plate}) was ${v.approval.toLowerCase()}.${p.act != 'approve' ? ' Reason: ' + reason : ''}${extra}`
    );
    return ok({ ownerGranted: extra.includes('vehicle owner') });
  },
};
};
