(function () {
  var KEY = 'ea-lang';
  var root = document.documentElement;

  function apply(lang) {
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', lang);
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    try { localStorage.setItem(KEY, lang); } catch (e) {}
  }

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved !== 'ar' && saved !== 'en') { saved = 'ar'; }
  apply(saved);

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('#langToggle') : null;
    if (!btn) { return; }
    apply(root.getAttribute('data-lang') === 'ar' ? 'en' : 'ar');
  });

  var y = document.getElementById('year');
  if (y) { y.textContent = new Date().getFullYear(); }
})();
