/**
 * 42-items.js — the booking form's item picker (step “What are you moving”): pick items from a list instead of typing them.
 *
 * Search the list (shared/items.js) or tap a quick button, set how many with − and +, and add anything not listed
 * as "Other". The picker writes the same text the booking always used into the (now hidden) #it box, e.g.
 * "Dining table x1, Chair x6, Box (medium) x5", so the rest of the app (server rules, receipts, the driver's
 * checklist for older bookings, the admin) keeps working; the list itself is sent too (createBooking items).
 * From the items it suggests the load size and the weight, and fills them only while the customer has not
 * changed them by hand.
 */
(function () {
  'use strict';
  if (!window.ZITEMS) return;
  const LIST = window.ZITEMS;
  let rows = []; // [{ n, q, fr, other }]
  let sizeByHand = false,
    weightByHand = false,
    lastAutoWt = '';
  const key = s => String(s || '').toLowerCase().trim();
  const find = n => LIST.find(x => key(x.n) == key(n));

  /* the text for #it, and the list for the server */
  const text = () => rows.map(r => `${r.n} x${r.q}`).join(', ');
  const totals = () =>
    rows.reduce(
      (t, r) => {
        const x = find(r.n) || { kg: 10, v: 1 }; // "Other": counted as a medium box
        return { kg: t.kg + x.kg * r.q, v: t.v + x.v * r.q };
      },
      { kg: 0, v: 0 }
    );
  const fire = (el, ev) => el && el.dispatchEvent(new Event(ev, { bubbles: true }));
  const sync = () => {
    const it = document.getElementById('it');
    if (it && it.value != text()) {
      it.value = text();
      fire(it, 'input');
      fire(it, 'change');
    }
    /* suggestions: load size and weight, only while the customer has not set them */
    const t = totals(),
      sz = document.getElementById('z7-sz'),
      wt = document.getElementById('z7-wt');
    if (rows.length && sz && !sizeByHand && window.ZITEMS_SIZE) {
      const s = ZITEMS_SIZE(t.v);
      if (sz.value != s && [...sz.options].some(o => o.value == s)) {
        sz.value = s;
        fire(sz, 'change');
      }
    }
    if (rows.length && wt && !weightByHand) {
      const w = String(Math.max(1, Math.round(t.kg / 5) * 5));
      if (wt.value != w) {
        wt.value = w;
        lastAutoWt = w;
        fire(wt, 'input');
        fire(wt, 'change');
      }
    }
    draw();
  };

  const add = (n, other) => {
    const x = find(n);
    const name = x ? x.n : String(n || '').trim().slice(0, 60);
    if (name.length < 2) return;
    const r = rows.find(y => key(y.n) == key(name));
    if (r) r.q = Math.min(99, r.q + 1);
    else rows.push({ n: name, q: 1, ...(x && x.fr ? { fr: true } : {}), ...(!x || other ? { other: true } : {}) });
    sync();
  };

  /* a description typed earlier (a draft, an edit) becomes rows */
  const fromText = t =>
    String(t || '')
      .split(/[\n,;]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => {
        let m = s.match(/^(.+?)\s*x\s*(\d+)$/i) || null,
          n = s,
          q = 1;
        if (m) (n = m[1]), (q = +m[2]);
        else if ((m = s.match(/^(\d+)\s*(?:x|pcs?)?\s+(.+)$/i))) (q = +m[1]), (n = m[2]);
        const x = find(n);
        return { n: x ? x.n : n.slice(0, 60), q: Math.max(1, Math.min(99, q)), ...(x && x.fr ? { fr: true } : {}), ...(x ? {} : { other: true }) };
      });

  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const draw = () => {
    const box = document.getElementById('zit-rows');
    if (!box) return;
    const t = totals();
    box.innerHTML = rows.length
      ? `<ul class="zit-list">${rows
          .map(
            (r, i) =>
              `<li><span class="zit-n">${esc2(r.n)}${r.fr ? ' <span class="zit-fr">handle with care</span>' : ''}${r.other ? ' <span class="zit-o">other</span>' : ''}</span><span class="zit-q"><button type="button" data-zit="dec" data-i="${i}" aria-label="One fewer ${esc2(r.n)}">−</button><output aria-live="polite">${r.q}</output><button type="button" data-zit="inc" data-i="${i}" aria-label="One more ${esc2(r.n)}">+</button><button type="button" class="zit-x" data-zit="del" data-i="${i}" aria-label="Remove ${esc2(r.n)}">×</button></span></li>`
          )
          .join('')}</ul><p class="zit-sum">About <b>${Math.round(t.kg).toLocaleString('en-PH')} kg</b> in total. The load size and weight below are filled in from your list; change them if you know better.</p>`
      : '<p class="zit-empty">Nothing added yet. Search above, tap a quick button, or add your own.</p>';
  };
  const sugg = q => {
    const ul = document.getElementById('zit-sug');
    if (!ul) return;
    const k = key(q);
    /* best first: the exact name, then a name or a word in it that starts with what was typed, then anywhere, then the group */
    const score = x => {
      const n = key(x.n);
      return n == k || n.replace(/ \(.+\)$/, '') == k ? 0 : n.startsWith(k) ? 1 : n.split(/[^a-z0-9]+/).some(w => w.startsWith(k)) ? 2 : n.includes(k) ? 3 : key(x.g).includes(k) ? 4 : 9;
    };
    const hits = k ? LIST.map((x, i) => [score(x), i, x]).filter(a => a[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 8).map(a => a[2]) : [];
    ul.innerHTML = hits.map((x, i) => `<li role="option" id="zit-o${i}" data-zit="pick" data-n="${esc2(x.n)}">${esc2(x.n)} <span class="mu">· ${esc2(x.g)}</span></li>`).join('') + (k && !hits.some(x => key(x.n) == k) ? `<li role="option" data-zit="other" data-n="${esc2(q.trim())}">Add “${esc2(q.trim())}” as other</li>` : '');
    ul.hidden = !ul.children.length;
  };

  /* put the picker on the booking form (after every draw that rebuilt the form) */
  const mount = () => {
    const it = document.getElementById('it');
    if (!it || document.getElementById('zit')) return;
    if (!rows.length && it.value.trim()) rows = fromText(it.value);
    const lab = it.previousElementSibling && it.previousElementSibling.tagName == 'LABEL' ? it.previousElementSibling : null;
    if (lab) {
      lab.textContent = 'Your items'; // the step is already titled “What are you moving”
      lab.htmlFor = 'zit-search';
    }
    it.hidden = true;
    it.dataset.zlab = 'zit-search'; // the guide marks the picker's label as required
    it.setAttribute('aria-hidden', 'true');
    const quick = (window.ZITEMS_QUICK || []).map(n => `<button type="button" class="zit-chip" data-zit="pick" data-n="${esc2(n)}">${esc2(n.replace(/ \(.+\)$/, ''))}</button>`).join('');
    it.insertAdjacentHTML(
      'beforebegin',
      `<div id="zit" class="zit"><div class="zit-s"><input id="zit-search" type="search" autocomplete="off" placeholder="Search: table, chair, box, ref…" role="combobox" aria-expanded="false" aria-controls="zit-sug" aria-autocomplete="list"><ul id="zit-sug" class="zit-sug" role="listbox" hidden></ul></div><div class="zit-quick" aria-label="Quick add">${quick}</div><div id="zit-rows"></div><div class="zit-other"><input id="zit-other" placeholder="Not on the list? e.g. rice cooker stand" aria-label="Other item"><button type="button" class="btn o sm" data-zit="addother">Add</button></div></div>`
    );
    draw();
  };

  document.addEventListener('input', e => {
    if (e.target.id == 'zit-search') {
      sugg(e.target.value);
      e.target.setAttribute('aria-expanded', String(!document.getElementById('zit-sug').hidden));
    }
  });
  document.addEventListener('keydown', e => {
    if (e.target.id == 'zit-search' && e.key == 'Enter') {
      e.preventDefault();
      const first = document.querySelector('#zit-sug [data-zit]');
      if (first) first.click();
    }
    if (e.target.id == 'zit-other' && e.key == 'Enter') {
      e.preventDefault();
      document.querySelector('[data-zit="addother"]').click();
    }
  });
  document.addEventListener(
    'click',
    e => {
      const t = e.target.closest && e.target.closest('[data-zit]');
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      const a = t.dataset.zit,
        i = +t.dataset.i;
      if (a == 'pick' || a == 'other') {
        add(t.dataset.n, a == 'other');
        const s = document.getElementById('zit-search');
        if (s) {
          s.value = '';
          sugg('');
          s.focus();
        }
      } else if (a == 'addother') {
        const o = document.getElementById('zit-other');
        if (o && o.value.trim()) {
          add(o.value, true);
          o.value = '';
        }
      } else if (a == 'inc') {
        rows[i].q = Math.min(99, rows[i].q + 1);
        sync();
      } else if (a == 'dec') {
        if (rows[i].q > 1) rows[i].q--;
        else rows.splice(i, 1);
        sync();
      } else if (a == 'del') {
        rows.splice(i, 1);
        sync();
      }
    },
    true
  );
  /* a load size or weight chosen by hand is never overwritten */
  document.addEventListener('change', e => {
    if (!e.isTrusted) return;
    if (e.target.id == 'z7-sz') sizeByHand = true;
    if (e.target.id == 'z7-wt' && e.target.value != lastAutoWt) weightByHand = true;
  });
  document.addEventListener('input', e => {
    if (e.isTrusted && e.target.id == 'z7-wt') weightByHand = true;
  });

  /* the list goes with the booking; a booking that went through starts a new, empty list */
  const _act = ZAPI.act;
  ZAPI.act = async (n, p) => {
    const r = await _act(n, n == 'createBooking' && rows.length && p && !p.items ? { ...p, items: rows } : p);
    if (n == 'createBooking' && r && r.ok) {
      rows = [];
      sizeByHand = weightByHand = false;
    }
    return r;
  };

  const _r = render;
  render = function () {
    const out = _r.apply(this, arguments);
    setTimeout(() => {
      try {
        mount();
      } catch (e) {
        console.error('[zammove items]', e);
      }
    }, 0);
    return out;
  };
  const css = document.createElement('style');
  css.textContent =
    '.zit{margin:4px 0 6px}.zit-s{position:relative}.zit-sug{position:absolute;left:0;right:0;top:100%;z-index:30;margin:4px 0 0;padding:4px;list-style:none;background:var(--s,#fff);border:1px solid var(--bd);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);max-height:280px;overflow:auto}.zit-sug li{padding:10px 12px;border-radius:8px;cursor:pointer;min-height:44px;display:flex;align-items:center;gap:6px}.zit-sug li:hover{background:var(--s2,#eef0ee)}.zit-quick{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.zit-chip{min-height:36px;padding:0 12px;border:1px solid var(--bd2,#cbd5e1);border-radius:999px;background:var(--s,#fff);color:var(--tx);font:inherit;font-size:14px;cursor:pointer}.zit-chip:hover{border-color:var(--ac,#0f766e)}.zit-list{list-style:none;margin:6px 0 0;padding:0;border:1px solid var(--bd);border-radius:10px}.zit-list li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-bottom:1px solid var(--bd)}.zit-list li:last-child{border-bottom:0}.zit-n{min-width:0;flex:1}.zit-fr,.zit-o{font-size:12px;padding:1px 6px;border-radius:999px;background:#fff7ed;color:#9a3412;white-space:nowrap}.zit-o{background:var(--s2,#eef0ee);color:var(--tx2,#334155)}.zit-q{display:flex;align-items:center;gap:4px;flex:none}.zit-q button{width:36px;height:36px;border:1px solid var(--bd2,#cbd5e1);border-radius:8px;background:var(--s,#fff);color:var(--tx);font:inherit;font-size:18px;line-height:1;cursor:pointer}.zit-q output{min-width:26px;text-align:center;font-variant-numeric:tabular-nums;font-weight:600}.zit-q .zit-x{border-color:transparent;color:var(--mu)}.zit-sum,.zit-empty{margin:6px 0 0;font-size:13px;color:var(--mu)}.zit-other{display:flex;gap:8px;margin-top:8px}.zit-other input{flex:1;min-width:0}';
  document.head.appendChild(css);
  render();
})();
