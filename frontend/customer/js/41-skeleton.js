/**
 * 41-skeleton.js — while a signed-in page waits for its first data from the server, show grey placeholder blocks
 * instead of a page drawn from empty lists (which would wrongly say "No bookings yet"). The page area is marked
 * aria-busy. It ends with the first answer from the server, or after 8 seconds at most.
 */
(function () {
  'use strict';
  const app = document.getElementById('app');
  if (!app || !ZAPI.token() || ZAPI.version() >= 0) return;
  const sk = document.createElement('div');
  sk.className = 'zsk';
  sk.setAttribute('aria-hidden', 'true');
  sk.innerHTML = '<i style="width:40%;height:34px"></i><i style="width:70%"></i><div><i></i><i></i><i></i></div><i style="height:120px"></i><i style="height:120px"></i>';
  const css = document.createElement('style');
  css.textContent =
    '#app.zsk-on>*:not(.zsk){display:none!important}.zsk{display:grid;gap:14px;padding:8px 0}.zsk div{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.zsk i{display:block;height:18px;border-radius:10px;background:linear-gradient(90deg,var(--s2,#eef0ee) 0,var(--bd,#e2e8f0) 50%,var(--s2,#eef0ee) 100%);background-size:200% 100%;animation:zsk 1.2s linear infinite}.zsk div i{height:84px}@keyframes zsk{to{background-position:-200% 0}}@media (prefers-reduced-motion:reduce){.zsk i{animation:none}}';
  document.head.appendChild(css);
  let on = true;
  const show = () => {
    if (!on) return;
    if (!app.contains(sk)) app.prepend(sk);
    app.classList.add('zsk-on');
    app.setAttribute('aria-busy', 'true');
  };
  const off = () => {
    if (!on) return;
    on = false;
    sk.remove();
    app.classList.remove('zsk-on');
    app.removeAttribute('aria-busy');
  };
  const o = ZAPI.onState;
  ZAPI.onState = v => {
    if (o) o(v);
    off();
  };
  /* a redraw replaces the page area: put the placeholder back until the data is here */
  new MutationObserver(() => on && !app.contains(sk) && show()).observe(app, { childList: true });
  setTimeout(off, 8000);
  show();
})();
