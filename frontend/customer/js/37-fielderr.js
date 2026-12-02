/**
 * 37-fielderr.js — a refused form says WHICH field is wrong, and a half-filled booking survives a reload.
 *
 * 1. The server names the field a refusal is about (r.field, from backend/src/domain/fields.js). This file maps that
 *    name to the box on the screen, marks it (red outline, aria-invalid), puts the message right under it, moves the
 *    focus there, and takes the mark away as soon as the person edits that box. The server stays the judge: nothing
 *    here decides what is valid, it only shows what the server said. A refusal with no field shows as before.
 * 2. Drafts: the plain text of the booking and rental forms is kept in sessionStorage (this tab only, gone when the tab
 *    closes) so a reload or an accidental back button does not lose it. Never kept: passwords, payment references,
 *    GCash numbers, photos and ID or licence numbers. A draft is dropped when the booking or rental is created.
 */
(function () {
  'use strict';
  /* action → { server field name → id of the box }. Names the server returns, ids the page uses. */
  const IDS = {
    createBooking: { pu: 'pu', dr: 'dr', dt: 'dt', tm: 'tm', it: 'zit-search', sz: 'z7-sz', dc: 'dc' },
    createRental: { s: 'fx-s', e: 'fx-e', pu: 'rp', rt: 'rr', lic: 'rl', exp: 'rx', ip: 'ri', lp: 'rlp' },
    ownerHelper: { name: 'zp-hn', ph: 'zp-hp', dob: 'zp-hb', photo: 'zp-hf', idph: 'zp-hi', consent: 'zp-hc' },
  };
  let cur = null; // { id, msg }: the box currently marked

  const clear = () => {
    if (!cur) return;
    const f = document.getElementById(cur.id),
      n = document.getElementById('zfe-' + cur.id);
    if (f) {
      f.removeAttribute('aria-invalid');
      f.removeAttribute('aria-describedby');
      f.classList.remove('zfe-bad');
    }
    if (n) n.remove();
    cur = null;
  };
  const mark = (focus, from) => {
    if (!cur) return false;
    const f = document.getElementById(cur.id);
    if (!f) return false;
    let n = document.getElementById('zfe-' + cur.id);
    if (!n) {
      n = document.createElement('p');
      n.id = 'zfe-' + cur.id;
      n.className = 'zfe';
      n.setAttribute('role', 'alert');
      const anchor = f.closest('.ac') || f;
      anchor.insertAdjacentElement('afterend', n);
    }
    n.textContent = cur.msg;
    f.setAttribute('aria-invalid', 'true');
    f.setAttribute('aria-describedby', n.id);
    f.classList.add('zfe-bad');
    if (focus) {
      try {
        f.scrollIntoView({ block: 'center' });
        f.focus({ preventScroll: true });
      } catch (e) {}
    }
    return true;
  };

  const _act = ZAPI.act;
  ZAPI.act = async (name, p) => {
    const r = await _act(name, p);
    if (r && r.ok === false && r.field && IDS[name] && IDS[name][r.field]) {
      clear();
      cur = { id: IDS[name][r.field], msg: r.err || 'Check this field.' };
      /* the screens redraw after a refusal: mark now and again after the redraws that follow */
      setTimeout(() => mark(true), 0);
      setTimeout(() => mark(false), 300);
    } else if (r && r.ok) {
      clear();
      if (name == 'createBooking') draftDrop('book');
      if (name == 'createRental') draftDrop('rent');
    }
    return r;
  };
  const onEdit = e => {
    /* the item picker writes into the hidden #it box: a change there clears the mark on the picker */
    if (cur && e.target && (e.target.id == cur.id || (cur.id == 'zit-search' && e.target.id == 'it'))) clear();
  };
  document.addEventListener('input', onEdit);
  document.addEventListener('change', onEdit);

  /* ---------- drafts ---------- */
  const DRAFT = {
    book: ['pu', 'dr', 'dt', 'tm', 'it', 'z7-sz', 'dc'],
    rent: ['rp', 'rr', 'fx-s', 'fx-e'],
  };
  const K = k => 'zm_draft_' + k + '_' + String((typeof S != 'undefined' && S.me && (S.me.em || S.me)) || '');
  const draftRead = k => {
    try {
      return JSON.parse(sessionStorage.getItem(K(k)) || '{}');
    } catch (e) {
      return {};
    }
  };
  function draftDrop(k) {
    try {
      sessionStorage.removeItem(K(k));
    } catch (e) {}
  }
  const which = id => (DRAFT.book.includes(id) ? 'book' : DRAFT.rent.includes(id) ? 'rent' : '');
  const save = e => {
    const f = e.target,
      k = f && f.id && which(f.id);
    if (!k || !(f.tagName == 'INPUT' || f.tagName == 'TEXTAREA' || f.tagName == 'SELECT')) return;
    const d = draftRead(k);
    d[f.id] = f.value;
    try {
      sessionStorage.setItem(K(k), JSON.stringify(d));
    } catch (err) {}
  };
  document.addEventListener('input', save);
  document.addEventListener('change', save);
  /* after each draw, an empty box that has a saved value gets it back (once per box) */
  const restore = () => {
    for (const k of Object.keys(DRAFT)) {
      const d = draftRead(k);
      for (const id of DRAFT[k]) {
        const f = document.getElementById(id);
        if (!f || f.value || !d[id] || f.dataset.zdr) continue;
        f.dataset.zdr = '1';
        f.value = d[id];
        if (f.value != d[id]) continue; // a select without that option stays as it was
        f.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  };
  const _r = render;
  render = function () {
    const out = _r.apply(this, arguments);
    setTimeout(() => {
      try {
        restore();
        mark(false);
      } catch (e) {}
    }, 0);
    return out;
  };

  const css = document.createElement('style');
  css.textContent = '.zfe{margin:4px 0 0;font-size:13px;font-weight:600;color:#b91c1c}.zfe-bad{outline:2px solid #b91c1c;outline-offset:1px}';
  document.head.appendChild(css);
})();
