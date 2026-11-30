/**
 * shared/charts.js — small SVG charts used by the Admin Panel and by the owner, driver and cashier dashboards.
 * No library. Every chart has a text alternative (aria-label) and a "View as table" list, uses one colour per series
 * (colours chosen by the caller from a validated palette), and a 2 px gap between marks.
 *
 *   ZCH.barChart(rows, { title, unit, color, fmt, left, per, col })   rows: [{ l: label, s: short label, v: value }]
 *   ZCH.donut(parts, { title, unit, center, fmt, cfmt })               parts: [{ l, v, c: colour }]
 *   ZCH.empty(text)                                                    the card body when there is nothing to draw yet
 * Styles are in shared/charts.css.
 */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const niceMax = m => {
    const e = Math.pow(10, Math.floor(Math.log10(Math.max(1, m)))),
      f = m / e;
    return (f <= 2 ? 2 : f <= 4 ? 4 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * e; // even steps so the middle tick is a whole number
  };
  const tableView = (head, rows) => `<details class="zad-tv"><summary>View as table</summary><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
  const barChart = (rows, o) => {
    const W = 460, H = 180, L = o.left || 36, R = 6, T = 10, Bt = 24,
      max = niceMax(Math.max(0, ...rows.map(r => r.v))), n = rows.length,
      bw = (W - L - R) / n, w = Math.max(6, bw * 0.62), y = v => T + (H - T - Bt) * (1 - v / max);
    const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}" class="zad-gl"/><text x="${L - 6}" y="${y(max * f) + 4}" text-anchor="end" class="zad-ax">${o.fmt(max * f)}</text>`).join('');
    const bars = rows.map((r, i) => {
      const x = L + i * bw + (bw - w) / 2, h = Math.max(r.v ? 2 : 0, (H - T - Bt) * (r.v / max));
      return `<rect x="${x}" y="${y(r.v)}" width="${w}" height="${h}" rx="3" fill="${o.color}"><title>${esc(r.l)}: ${o.fmt(r.v)}</title></rect>${i % (n > 8 ? 2 : 1) == 0 ? `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" class="zad-ax">${esc(r.s)}</text>` : ''}`;
    }).join('');
    const tot = rows.reduce((s, r) => s + r.v, 0);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)}: ${o.fmt(tot)} in total over ${n} ${o.per||'days'}" class="zad-svg">${grid}${bars}</svg>${tableView([o.col||'Day', o.unit], rows.map(r => [esc(r.l), o.fmt(r.v)]))}`;
  };
  const donut = (parts, o) => {
    const tot = parts.reduce((s, p) => s + p.v, 0), R = 46, C = 2 * Math.PI * R;
    let off = 0;
    const segs = tot
      ? parts.filter(p => p.v).map(p => { const len = (p.v / tot) * C, d = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${p.c}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(p.l)}: ${o.fmt(p.v)}</title></circle>`; off += len; return d; }).join('')
      : `<circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--bd)" stroke-width="22"/>`;
    const legend = parts.map(p => `<li><i style="background:${p.c}"></i><span>${esc(p.l)}</span><b>${o.fmt(p.v)}</b><small>${tot ? Math.round((p.v / tot) * 100) : 0}%</small></li>`).join('');
    return `<div class="zad-dn"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(o.title)}: ${parts.map(p => p.l + ' ' + o.fmt(p.v)).join(', ')}" class="zad-svg dn">${segs}<text x="70" y="68" text-anchor="middle" class="zad-ctr">${tot ? (o.cfmt || o.fmt)(tot) : '—'}</text><text x="70" y="84" text-anchor="middle" class="zad-ax">${esc(o.center || '')}</text></svg><ul class="zad-lg">${legend}</ul></div>${tableView([esc(o.unit || 'Item'), 'Amount'], parts.map(p => [esc(p.l), o.fmt(p.v)]))}`;
  };
  const empty = text => '<p class="zad-empty">' + esc(text) + '</p>';
  window.ZCH = { barChart, donut, niceMax, tableView, empty };
})();
