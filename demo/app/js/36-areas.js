/**
 * 36-areas.js — two separate geographic rules in the browser (the server decides; this only guides).
 *
 *   Hauling and moving   Zamboanga City only. Typing a place outside it shows why at once.
 *   Vehicle rental       any approved rental area (Zamboanga City and the areas an administrator switched on).
 *                        Suggestions follow the area list, "Use my current location" accepts any approved area,
 *                        and a line under the two boxes names each area and any location fee.
 *
 * The list of areas is S.rentAreas (from the server). ZAREA mirrors the server's matching: coordinates first,
 * then the place name.
 */
(function () {
  'use strict';
  const API = window.ZM_API_BASE || '/api';
  const RENT_IDS = ['rp', 'rr'];
  const HAUL_MSG = 'Hauling and moving services are currently available only within Zamboanga City.';
  const areas = () => (S.rentAreas && S.rentAreas.length ? S.rentAreas : [{ id: 'zc', name: 'Zamboanga City', city: true, on: true, fee: 0 }]);
  const hv = (a, b) => {
    const r = Math.PI / 180,
      x = (b[0] - a[0]) * r,
      y = (b[1] - a[1]) * r,
      h = Math.sin(x / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(y / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };
  const coordOf = t => {
    const m = String(t || '').match(/\((-?\d+\.\d+), (-?\d+\.\d+)\)/);
    return m ? [+m[1], +m[2]] : null;
  };
  const of = t => {
    const L = areas().filter(a => a.on),
      city = L.find(a => a.city) || null,
      c = coordOf(t);
    if (c) {
      if (zcBox(c[0], c[1])) return city;
      const hit = L.filter(a => !a.city && hv([a.lat, a.lng], c) <= a.r).sort((a, b) => hv([a.lat, a.lng], c) - hv([b.lat, b.lng], c));
      return hit[0] || null;
    }
    if (inZC(t)) return city;
    const s = String(t || '').toLowerCase();
    return L.find(a => !a.city && [a.name, ...(a.alias || [])].some(k => s.includes(String(k).toLowerCase()))) || null;
  };
  const names = () => areas().filter(a => a.on).map(a => a.name).join(', ');
  const outside = what => `${what} is outside our rental coverage. We rent in: ${names()}. Choose a suggestion from the list.`;
  window.ZAREA = { of, names, outside, HAUL_MSG };

  const v = id => ((document.getElementById(id) || {}).value || '').trim();
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const money = n => '₱' + Number(n).toLocaleString('en-PH');

  /* ---------- rentals: the line under the two location boxes ---------- */
  const rentLine = () => {
    const el = document.getElementById('zar-line');
    if (!el) return;
    const pu = v('rp'),
      rt = v('rr'),
      pa = pu ? of(pu) : null,
      ra = rt ? of(rt) : null;
    let html, cls = 'zar';
    if (pu && !pa) (html = outside('The pickup location')), (cls += ' bad');
    else if (rt && !ra) (html = outside('The return location')), (cls += ' bad');
    else if (pa) {
      const fee = (+pa.fee || 0) + (ra && ra.id != pa.id ? +ra.fee || 0 : 0);
      html = `Pickup in <b>${esc(pa.name)}</b>${ra ? ` · return in <b>${esc(ra.name)}</b>` : ''}.${fee ? ` A location fee of <b>${money(fee)}</b> is added to the rental total.` : ''}`;
    } else html = `Pickup and return can be in: <b>${esc(names())}</b>.`;
    if (el.dataset.h != html) {
      el.dataset.h = html;
      el.className = cls;
      el.innerHTML = html;
    }
  };

  /* ---------- hauling: say why when a place is outside the city ---------- */
  const haulLine = id => {
    const f = document.getElementById(id);
    if (!f) return;
    let n = document.getElementById('zar-h-' + id);
    const bad = f.value.trim().length > 3 && !inZC(f.value);
    if (!bad) return n && n.remove(), f.removeAttribute('aria-invalid');
    if (!n) {
      n = document.createElement('p');
      n.id = 'zar-h-' + id;
      n.className = 'zar bad';
      f.closest('.ac').insertAdjacentElement('afterend', n);
    }
    f.setAttribute('aria-invalid', 'true');
    n.textContent = HAUL_MSG + ' Choose a place inside Zamboanga City.';
  };

  /* ---------- suggestions for rental boxes: the approved areas first ---------- */
  const areaSuggestions = q => {
    const out = [];
    areas().filter(a => a.on && !a.city).forEach(a => {
      out.push(a.name, ...(a.alias || []).map(x => cap(x) + ', ' + a.name));
    });
    return out.filter(x => x.toLowerCase().includes(q)).slice(0, 5);
  };
  document.addEventListener('input', e => {
    const f = e.target;
    if (f.dataset && f.dataset.a == 'ac' && RENT_IDS.includes(f.id)) {
      setTimeout(() => {
        const q = f.value.trim().toLowerCase(),
          box = document.getElementById('s-' + f.id);
        if (!box || !q) return rentLine();
        [...box.children].forEach(x => !x.dataset.a && !x.classList.contains('zbm-osm') && x.textContent.startsWith('No match in Zamboanga City') && x.remove());
        areaSuggestions(q).forEach(x => {
          if ([...box.querySelectorAll('[data-a="sg"]')].some(y => y.dataset.v == x)) return;
          const d = document.createElement('div');
          d.dataset.a = 'sg';
          d.dataset.f = f.id;
          d.dataset.v = x;
          d.textContent = x;
          box.appendChild(d);
        });
        if (!box.children.length) box.innerHTML = `<div class="mu">No match yet. Try a town (we rent in ${esc(names())}) or a landmark.</div>`;
        box.hidden = false;
        rentLine();
      }, 0);
    } else if (f.dataset && f.dataset.a == 'ac' && ['pu', 'dr'].includes(f.id)) setTimeout(() => haulLine(f.id), 250);
  });
  document.addEventListener('change', e => {
    if (RENT_IDS.includes(e.target.id)) rentLine();
    if (['pu', 'dr'].includes(e.target.id)) haulLine(e.target.id);
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-a="sg"]')) setTimeout(() => (rentLine(), haulLine('pu'), haulLine('dr')), 20);
  });

  /* ---------- "Use my current location" for a rental: any approved area ---------- */
  window.addEventListener(
    'click',
    e => {
      const t = e.target.closest('[data-a="loc"]');
      if (!t || !RENT_IDS.includes(t.dataset.f)) return;
      e.preventDefault();
      e.stopPropagation();
      const tf = t.dataset.f,
        M = () => document.getElementById(t.dataset.m || 'lm2') || {};
      if (!navigator.geolocation) return void (M().textContent = 'Location is not supported by this browser. Type the address instead.');
      if (window.isSecureContext === false) return void (M().textContent = 'Location only works on https:// or localhost. Type the address instead.');
      M().textContent = 'Getting your location…';
      navigator.geolocation.getCurrentPosition(
        async p => {
          const la = p.coords.latitude,
            lo = p.coords.longitude,
            txt = `(${la.toFixed(5)}, ${lo.toFixed(5)})`,
            a = of(txt);
          if (!a) return void (M().textContent = `Your location is outside our rental coverage. We rent in: ${names()}. Choose a place from the suggestions instead.`);
          let place = `Pinned location, ${a.name} ${txt}`;
          try {
            const r = await (await fetch(`${API}/geo/reverse?lat=${la.toFixed(5)}&lng=${lo.toFixed(5)}&svc=rent`)).json();
            if (r.ok && r.place) place = r.place.place;
          } catch (err) {}
          const f = document.getElementById(tf);
          if (f) f.value = place;
          M().textContent = 'Using your current location in ' + a.name + '.';
          rentLine();
        },
        () => (M().textContent = 'Could not get your location. Type the address instead.'),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    },
    true
  );

  /* ---------- after each draw: placeholders, the rental line ---------- */
  const _r = render;
  render = function () {
    const out = _r.apply(this, arguments);
    setTimeout(() => {
      try {
        RENT_IDS.forEach(id => {
          const f = document.getElementById(id);
          if (f && f.dataset.a == 'ac') f.placeholder = 'Search a place in a rental area';
        });
        const rr = document.getElementById('rr');
        if (rr && rr.dataset.a == 'ac' && !document.getElementById('zar-line')) {
          const d = document.createElement('p');
          d.id = 'zar-line';
          d.className = 'zar';
          rr.closest('.ac').insertAdjacentElement('afterend', d);
        }
        rentLine();
      } catch (e) {
        /* never break a redraw */
      }
    }, 0);
    return out;
  };
  const css = document.createElement('style');
  css.textContent = '.zar{margin:6px 0 0;font-size:13px;color:var(--mu)}.zar.bad{color:var(--err,#b91c1c);font-weight:600}.zar b{color:var(--tx)}';
  document.head.appendChild(css);
  render();
})();
