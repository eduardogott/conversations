/* Light or dark theme, as on gttr.com.br (same storage key and toggle).
   Loaded from <head> without defer, so the theme is set before the first paint. */
(function () {
  var KEY = 'gttr-theme';
  function stored() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    if (v === 'dark' || v === 'light') return v;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function current() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function paint() {
    var dark = current() === 'dark';
    var btns = document.querySelectorAll('.theme-toggle');
    for (var i = 0; i < btns.length; i++) {
      btns[i].textContent = dark ? '☀' : '☾';
      btns[i].setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      btns[i].title = btns[i].getAttribute('aria-label');
    }
  }
  function apply(theme) {
    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    paint();
  }
  apply(stored());
  document.addEventListener('DOMContentLoaded', function () {
    paint();
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.theme-toggle')) return;
      var next = current() === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (err) {}
      document.dispatchEvent(new CustomEvent('themechange', { detail: next }));
    });
  });
})();
