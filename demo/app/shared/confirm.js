/**
 * shared/confirm.js — one confirmation dialog for the whole product, instead of the browser's own confirm() box or
 * "tap again to confirm" toasts.   const yes = await ZCONFIRM('Cancel this booking?', { ok: 'Cancel booking', cancel: 'Keep it', title: 'Cancel booking' })
 * A real <dialog>: the focus stays inside it, Escape and Cancel answer false, and the safe button (Cancel) has the focus
 * first, so Enter never confirms something destructive by accident. Lines of the message break into paragraphs.
 */
(function () {
  'use strict';
  if (window.ZCONFIRM) return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const css = document.createElement('style');
  css.textContent =
    '.zcf{border:0;border-radius:14px;padding:22px;max-width:min(440px,92vw);box-shadow:0 12px 40px rgba(0,0,0,.25);color:var(--tx,#111);background:var(--s,#fff)}.zcf::backdrop{background:rgba(0,0,0,.45)}.zcf h2{margin:0 0 8px;font-size:18px}.zcf p{margin:0 0 8px;font-size:15px;line-height:1.45}.zcf .zcf-b{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}.zcf button{min-height:44px;padding:0 18px;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;border:1px solid var(--bd,#cbd5d1);background:var(--s,#fff);color:inherit}.zcf button.zcf-ok{background:var(--ac,#0f766e);border-color:transparent;color:#fff}.zcf button.zcf-ok.zcf-danger{background:#b91c1c}';
  document.head.appendChild(css);
  window.ZCONFIRM = (message, o = {}) =>
    new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'zcf';
      d.setAttribute('aria-labelledby', 'zcf-t');
      const paras = String(message)
        .split(/\n+/)
        .filter(Boolean)
        .map(x => `<p>${esc(x)}</p>`)
        .join('');
      d.innerHTML = `<h2 id="zcf-t">${esc(o.title || 'Please confirm')}</h2>${paras}<div class="zcf-b"><button type="button" class="zcf-no">${esc(o.cancel || 'Cancel')}</button><button type="button" class="zcf-ok${o.danger === false ? '' : ' zcf-danger'}">${esc(o.ok || 'Confirm')}</button></div>`;
      const prev = document.activeElement;
      let done = false;
      const end = v => {
        if (done) return;
        done = true;
        try {
          d.close();
        } catch (e) {}
        d.remove();
        try {
          prev && prev.focus && prev.focus();
        } catch (e) {}
        resolve(v);
      };
      d.querySelector('.zcf-no').onclick = () => end(false);
      d.querySelector('.zcf-ok').onclick = () => end(true);
      d.addEventListener('cancel', e => (e.preventDefault(), end(false)));
      d.addEventListener('click', e => e.target === d && end(false));
      document.body.appendChild(d);
      if (d.showModal) d.showModal();
      else d.setAttribute('open', '');
      d.querySelector('.zcf-no').focus();
    });
})();
