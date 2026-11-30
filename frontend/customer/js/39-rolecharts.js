/**
 * 39-rolecharts.js — charts on the owner, driver and cashier first pages, from the records the server already sends
 * (the same bookings, payments and remittances the tables show; nothing is estimated). Charts come from shared/charts.js.
 * With no records yet a chart says so instead of drawing an empty frame.
 *
 *   Owner    trips per week and collected per week on their vehicles; status of their vehicles.
 *            (Owner compensation is not configured, so "collected" is money paid for trips on their vehicles, not earnings.)
 *   Driver   completed trips per week, collected per week, and the driver's share per week.
 *   Cashier  Cash or GCash collected in the last 30 days; where the drivers' remittances stand.
 * Colours are from the validated set used on the Admin overview: blue #2b5c94, green #15803d, amber #b45309, rose #9f1239.
 */
(function () {
  'use strict';
  if (!window.ZCH || !window.ZW || !ZW.PG) return;
  const BLUE = '#2b5c94', GREEN = '#15803d', AMBER = '#b45309', ROSE = '#9f1239';
  const peso0 = v => (v >= 1000 ? '₱' + (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : '₱' + Math.round(v));
  const mon = t => {
    const d = new Date(t),
      x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
    return x.toISOString().slice(0, 10);
  };
  const weeks = n => {
    const m = new Date(mon(Date.now()) + 'T00:00:00Z');
    return Array.from({ length: n }, (_, i) => {
      const x = new Date(m);
      x.setUTCDate(x.getUTCDate() - 7 * (n - 1 - i));
      return x.toISOString().slice(0, 10);
    });
  };
  const lab = k => new Date(k + 'T00:00:00Z').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const rows = (ws, f) => ws.map(k => ({ l: 'Week of ' + lab(k), s: lab(k).replace(/^\w+ /, ''), v: f(k) }));
  const gross = b => ZPAY.r2(S.pay.filter(p => p.bid == b.id && p.by && ZPAY.counted(p)).reduce((s, p) => s + p.amount, 0));
  const card = (t, sub, body) => `<section class="card zad-chart"><h2>${t}</h2><p class="mu">${sub}</p>${body}</section>`;
  const wrap = h => `<div class="zad-charts" style="margin-top:12px">${h}</div>`;
  const W = 8;
  const bars = (title, sub, data, o) =>
    data.some(r => r.v) ? card(title, sub, ZCH.barChart(data, { title, per: 'weeks', col: 'Week', ...o })) : card(title, sub, ZCH.empty(o.none));
  const noteTrips = 'Completed trips in the last 8 weeks';

  const driver = () => {
    const em = (S.me || {}).em,
      ws = weeks(W),
      done = S.bk.filter(b => b.drvUser == em && b.st == 'Completed' && b.cd),
      rate = +(S.cfg || {}).coShare || 0,
      inW = (k, fn) => done.filter(b => mon(b.cd) == k).reduce((s, b) => s + fn(b), 0);
    return wrap(
      bars('Trips per week', noteTrips, rows(ws, k => inW(k, () => 1)), { unit: 'Trips', color: BLUE, fmt: v => String(Math.round(v)), left: 28, none: 'No completed trips yet. They appear here after your first delivery.' }) +
        bars('Your share per week', 'After the ' + rate + '% ZamMove due, last 8 weeks', rows(ws, k => inW(k, b => gross(b) - Math.round((gross(b) * rate) / 100))), { unit: 'Pesos', color: GREEN, fmt: peso0, left: 44, none: 'Nothing collected yet.' })
    );
  };
  const owner = () => {
    const em = (S.me || {}).em,
      mine = S.vh.filter(v => v.owner == em),
      ids = mine.map(v => v.id),
      ws = weeks(W),
      done = S.bk.filter(b => ids.includes(b.veh) && b.st == 'Completed' && b.cd),
      inW = (k, fn) => done.filter(b => mon(b.cd) == k).reduce((s, b) => s + fn(b), 0);
    const by = { Available: GREEN, Maintenance: AMBER };
    const st = {};
    mine.forEach(v => (st[v.status || 'Available'] = (st[v.status || 'Available'] || 0) + 1));
    const parts = Object.keys(st).map((k, i) => ({ l: k, v: st[k], c: by[k] || [BLUE, ROSE, '#6b7280'][i % 3] }));
    return wrap(
      bars('Trips per week', noteTrips + ' on your vehicles', rows(ws, k => inW(k, () => 1)), { unit: 'Trips', color: BLUE, fmt: v => String(Math.round(v)), left: 28, none: 'No completed trips on your vehicles yet.' }) +
        bars('Collected per week', 'Paid for trips on your vehicles, not your earnings', rows(ws, k => inW(k, gross)), { unit: 'Pesos', color: GREEN, fmt: peso0, left: 44, none: 'Nothing collected on your vehicles yet.' }) +
        card('Vehicle status', 'Your vehicles by current status', parts.length ? ZCH.donut(parts, { title: 'Vehicle status', unit: 'Vehicles', center: 'vehicles', fmt: v => String(Math.round(v)) }) : ZCH.empty('No vehicles registered yet.'))
    );
  };
  const cashier = () => {
    const since = Date.now() - 30 * 864e5,
      pays = S.pay.filter(p => ZPAY.counted(p) && p.t && new Date(p.t) >= since && !/refund|payout/.test(p.kind || '')),
      sum = m => ZPAY.r2(pays.filter(p => p.method == m).reduce((s, p) => s + p.amount, 0)),
      meth = [{ l: 'Cash', v: sum('Cash'), c: GREEN }, { l: 'GCash', v: sum('GCash'), c: BLUE }],
      rs = {};
    (S.rem || []).forEach(r => (rs[r.st] = (rs[r.st] || 0) + 1));
    const tone = { Verified: GREEN, Resolved: GREEN, Pending: AMBER, Submitted: AMBER, Disputed: ROSE, Rejected: ROSE };
    const rp = Object.keys(rs).map((k, i) => ({ l: k, v: rs[k], c: tone[k] || BLUE }));
    return wrap(
      card('Cash or GCash', 'Collected in the last 30 days', meth.some(m => m.v) ? ZCH.donut(meth, { title: 'Cash or GCash', unit: 'Method', center: 'collected', fmt: v => '₱' + Math.round(v).toLocaleString('en-PH'), cfmt: peso0 }) : ZCH.empty('Nothing collected in the last 30 days.')) +
        card('Driver remittances', 'Where they stand', rp.length ? ZCH.donut(rp, { title: 'Remittance status', unit: 'Remittances', center: 'remittances', fmt: v => String(Math.round(v)) }) : ZCH.empty('No remittances yet.'))
    );
  };
  const add = (w, p, f) => {
    const o = ZW.PG[w] && ZW.PG[w][p];
    if (o) ZW.PG[w][p] = (...a) => o(...a) + f();
  };
  add('driver', 'dash', driver);
  add('owner', 'dash', owner);
  add('cashier', 'queue', cashier);
  render();
})();
