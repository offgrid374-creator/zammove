/**
 * 38-pagehead.js — every page of every role opens the same way: a breadcrumb (on pages below the first one), the
 * page title, and one line saying what the page is for. The title itself is the page's own <h1>; this file only adds
 * what is missing around it, after each draw, and never touches a page it has no entry for.
 */
(function () {
  'use strict';
  /* "workspace/page" → [first page of that workspace, purpose line] */
  const FIRST = { customer: 'home', owner: 'dash', driver: 'dash', cashier: 'queue', account: 'overview' };
  const WS = { customer: 'Home', owner: 'Vehicle owner', driver: 'Driver', cashier: 'Cashier', account: 'Account' };
  const P = {
    'customer/book': 'Describe the move, choose a vehicle and see the price before you send it.',
    'customer/bookings': 'Every haul you booked and where it stands.',
    'customer/rent': 'Rent a vehicle by the day, with or without a driver.',
    'customer/track': 'Follow a trip live and see who is coming.',
    'customer/settings': 'Your details, password and notifications.',
    'customer/reports': 'Tell us about a problem with a trip or a rental.',
    'owner/veh': 'Add vehicles, set rental rates and choose the areas you serve.',
    'owner/drv': 'Your drivers and movers, and the vehicles they use.',
    'driver/req': 'Trips waiting for you and the ones you accepted.',
    'driver/veh': 'The vehicles you drive and their documents.',
    'cashier/pv': 'Payments waiting to be checked against GCash or cash.',
    'cashier/led': 'Every payment recorded, by day.',
    'cashier/sum': 'Cash and GCash collected, and what is still to be handed in.',
  };
  const key = () => {
    const w = (typeof S != 'undefined' && S.ws) || 'customer';
    const pg = w == 'customer' ? (typeof view != 'undefined' ? view : '') : (S.wp || {})[w] || FIRST[w];
    return [w, pg];
  };
  const add = () => {
    const app = document.getElementById('app');
    if (!app) return;
    const [w, pg] = key();
    const h = app.querySelector('h1');
    if (!h || app.querySelector('.zph-p,.zph-bc')) return;
    const purpose = P[w + '/' + pg];
    const first = FIRST[w] || '';
    if (pg && pg != first) {
      const bc = document.createElement('nav');
      bc.className = 'zph-bc';
      bc.setAttribute('aria-label', 'Breadcrumb');
      bc.innerHTML = `<a href="#" data-zph="${w}">${WS[w] || 'Home'}</a><i aria-hidden="true">/</i><span aria-current="page">${(h.textContent || '').trim().replace(/</g, '&lt;')}</span>`;
      /* above the whole block that holds the title (not inside a title row, where it would sit beside the title) */
      let top = h;
      while (top.parentElement && top.parentElement !== app) top = top.parentElement;
      top.insertAdjacentElement('beforebegin', bc);
    }
    if (purpose && !(h.nextElementSibling && /^(P|SPAN)$/.test(h.nextElementSibling.tagName))) {
      const p = document.createElement('p');
      p.className = 'zph-p';
      p.textContent = purpose;
      h.insertAdjacentElement('afterend', p);
    }
  };
  document.addEventListener(
    'click',
    e => {
      const a = e.target.closest && e.target.closest('[data-zph]');
      if (!a) return;
      e.preventDefault();
      const w = a.dataset.zph;
      if (w == 'customer') {
        location.hash = '#home';
        view = 'home';
      } else {
        S.wp = S.wp || {};
        S.wp[w] = FIRST[w];
        if (typeof save == 'function') save();
      }
      render();
    },
    true
  );
  /* some pages are drawn again a moment after the first draw: watch the page area and add what is missing */
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      try {
        add();
      } catch (e) {
        /* never break a redraw */
      }
    });
  };
  const app = document.getElementById('app');
  if (app) new MutationObserver(later).observe(app, { childList: true });
  const _r = render;
  render = function () {
    const out = _r.apply(this, arguments);
    later();
    return out;
  };
  const css = document.createElement('style');
  css.textContent =
    '.zph-bc{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:13px;color:var(--mu)}.zph-bc a{color:var(--mu);text-decoration:underline}.zph-bc i{font-style:normal;opacity:.6}.zph-bc span{color:var(--tx);font-weight:600}.zph-p{margin:4px 0 12px;font-size:14px;color:var(--mu);max-width:60ch}';
  document.head.appendChild(css);
})();
