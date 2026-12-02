/**
 * shared/update.js — an open page never keeps showing an old design or old code.
 * The app refreshes its data every few seconds but never reloads its own files, so a tab opened before an update
 * kept the old styles until someone reloaded it. This asks the server for the version of the page files
 * (/api/version) when the page opens, every 2 minutes and whenever the tab comes back into view; when it changed,
 * a bar offers "Reload". It never reloads by itself, so nothing being typed is lost.
 * Without a server (the demo) the request fails and nothing is shown.
 */
(function () {
  'use strict';
  const API = window.ZM_API_BASE || '/api';
  let first = '',
    shown = false;
  const check = async () => {
    if (shown) return;
    try {
      const r = await (await fetch(API + '/version', { cache: 'no-store' })).json();
      if (!r || !r.ok || !r.v) return;
      if (!first) first = r.v;
      else if (r.v != first) show();
    } catch (e) {
      /* offline or no server: try again later */
    }
  };
  const show = () => {
    shown = true;
    const bar = document.createElement('div');
    bar.id = 'zupd';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>ZamMove was updated. Reload to get the latest version.</span><button type="button">Reload</button><button type="button" class="zupd-x" aria-label="Later">×</button>';
    bar.querySelector('button').onclick = () => location.reload();
    bar.querySelector('.zupd-x').onclick = () => bar.remove();
    const st = document.createElement('style');
    st.textContent =
      '#zupd{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:99998;display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);padding:10px 12px 10px 16px;border-radius:12px;background:#0b2b28;color:#fff;font-size:14px;box-shadow:0 10px 30px rgba(0,0,0,.25)}#zupd span{flex:1;min-width:0}#zupd button{min-height:40px;padding:0 14px;border:0;border-radius:8px;background:#fff;color:#0b2b28;font:inherit;font-weight:700;cursor:pointer}#zupd .zupd-x{background:transparent;color:#fff;font-size:20px;padding:0 8px}';
    document.head.appendChild(st);
    document.body.appendChild(bar);
  };
  check();
  setInterval(check, 120000);
  document.addEventListener('visibilitychange', () => document.visibilityState == 'visible' && check());
  window.ZUPDATE_CHECK = check; // for tests
})();
