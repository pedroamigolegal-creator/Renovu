/* Renovu – comportamento do cabeçalho, menu lateral e rodapé (HTML estático em cada página) */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* menu lateral: o botão do cabeçalho abre/fecha (classe nav-show, como no CSS do zip) */
  var nav = $('#navigation'), tgl = $('#nav-menu-toggle');
  function setNav(open) {
    nav.classList.toggle('nav-show', open);
    document.body.classList.toggle('nav-open', open);
    try { localStorage.setItem('rn_nav', open ? '1' : '0'); } catch (e) {}
  }
  var saved = null; try { saved = localStorage.getItem('rn_nav'); } catch (e) {}
  setNav(saved === null ? window.innerWidth >= 1200 : saved === '1');
  if (tgl) {
    tgl.addEventListener('click', function () { setNav(!nav.classList.contains('nav-show')); });
    tgl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tgl.click(); } });
  }
  document.addEventListener('click', function (e) {
    // no celular o menu fecha ao tocar fora
    if (window.innerWidth < 992 && nav.classList.contains('nav-show') && !e.target.closest('#navigation') && !e.target.closest('#nav-menu-toggle')) setNav(false);
  });

  /* menu de configurações */
  var sb = $('#settings-popover-btn'), sm = $('#settings-menu');
  if (sb && sm) {
    sb.addEventListener('click', function (e) { e.stopPropagation(); sm.hidden = !sm.hidden; });
    document.addEventListener('click', function (e) { if (!e.target.closest('#settings-menu')) sm.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') sm.hidden = true; });
  }
  var lo = $('#logout-btn'); if (lo) lo.addEventListener('click', function () { R.signOut(); });

  /* páginas que ainda não existem */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-soon]');
    if (!a) return;
    e.preventDefault(); R.toast(a.getAttribute('data-soon') + ' is coming soon.');
  });
  var sf = $('#navbar-search-form'); if (sf) sf.addEventListener('submit', function (e) { e.preventDefault(); R.toast('Search is coming soon.'); });
})();
