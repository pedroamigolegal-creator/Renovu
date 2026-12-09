/* Renovu - home: sessão, nome do usuário, menu lateral e engrenagem */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s) { return document.querySelector(s); }

  R.session().then(function (s) {
    if (!s) { location.replace('/'); return; }
    var n = $('#nav-username'); if (n) n.textContent = s.username;
    var h = $('#hdr-username'); if (h) h.textContent = '@' + s.username;
    var a = $('#hdr-age'); if (a) a.textContent = R.ageBracket(s.birthday);
    var hello = $('#rn-hello'); if (hello) hello.textContent = 'Hello, ' + s.username + '!';
    Array.prototype.forEach.call(document.querySelectorAll('[data-bind=username]'), function (e) { e.textContent = s.username; });
    var j = document.querySelector('[data-bind=joined]');
    if (j) { var d = s.created ? new Date(s.created) : null; j.textContent = d && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'; }
  });

  /* menu lateral (celular) */
  var tog = $('#header-menu-icon'), nav = $('#navigation');
  if (tog && nav) {
    tog.addEventListener('click', function () { nav.classList.toggle('nav-show'); });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('nav-show') && !nav.contains(e.target) && !tog.contains(e.target)) nav.classList.remove('nav-show');
    });
  }

  /* páginas que ainda não existem */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-soon]');
    if (!a) return;
    e.preventDefault(); R.toast('Coming soon');
  });
  var f = $('#navbar-search-form');
  if (f) f.addEventListener('submit', function (e) { e.preventDefault(); R.toast('Coming soon'); });

  /* engrenagem: sair */
  var gear = $('#navbar-settings');
  if (gear) gear.addEventListener('click', function (e) {
    e.stopPropagation();
    var old = $('.rn-menu'); if (old) { old.remove(); return; }
    var m = document.createElement('div'); m.className = 'rn-menu';
    m.innerHTML = '<button type="button">Log Out</button>';
    m.firstChild.onclick = function () { R.signOut(); };
    gear.style.position = 'relative'; gear.appendChild(m);
  });
  document.addEventListener('click', function () { var m = $('.rn-menu'); if (m) m.remove(); });
})();
