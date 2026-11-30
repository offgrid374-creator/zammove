/**
 * 40-a11y.js — links that act like buttons can be reached and used with the keyboard.
 * Many controls are <a data-a="..."> with no href (the app handles the click itself). A link with no href is not
 * focusable, so keyboard and screen-reader users could not reach the navigation. After each draw this gives them
 * role="button" and tabindex="0", and Enter or Space presses them.
 */
(function () {
  'use strict';
  const fix = () => {
    document.querySelectorAll('a[data-a]:not([href])').forEach(a => {
      if (!a.hasAttribute('role')) a.setAttribute('role', 'button');
      if (!a.hasAttribute('tabindex')) a.tabIndex = 0;
    });
  };
  let q = false;
  const later = () => {
    if (q) return;
    q = true;
    requestAnimationFrame(() => ((q = false), fix()));
  };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', e => {
    const a = e.target && e.target.closest && e.target.closest('a[role="button"][data-a]');
    if (a && (e.key == 'Enter' || e.key == ' ')) {
      e.preventDefault();
      a.click();
    }
  });
  fix();
})();
