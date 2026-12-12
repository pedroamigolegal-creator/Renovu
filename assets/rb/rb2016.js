/* Renovu – comportamento das páginas 2016: sessão, menu lateral, busca, configurações, perfil e boneco */
(function () {
  'use strict';
  var R = window.Renovu, $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function show() { var b = $('rbBody'); if (b) b.style.visibility = 'visible'; }
  $('rbBody').style.visibility = 'hidden';

  function fill(s) {
    [].forEach.call(document.querySelectorAll('[data-user]'), function (e) { e.textContent = s.username; });
    $('rbName').textContent = s.username; $('rbMe').textContent = s.username;
    var d = s.created ? new Date(s.created) : null;
    var txt = d && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    var j = $('joined'); if (j) j.textContent = txt ? 'Joined ' + txt : '';
    var j2 = $('joined2'); if (j2) j2.textContent = txt || '-';
    if (window.Renovu3D) {
      [].forEach.call(document.querySelectorAll('[data-r6]'), function (el) {
        var head = el.getAttribute('data-r6') === 'head';
        try {
          window.Renovu3D.mount(el, head ? { interactive: false, yaw: 0, pitch: 4, fov: 16, dist: 11.5, cy: -1.5 }
                                         : { interactive: true, yaw: -0.4, pitch: 4, fov: 28, cy: 0, dist: 16 });
        } catch (e) {}
      });
    }
  }

  var p = R && R.session ? R.session() : Promise.resolve(null);
  p.then(function (s) {
    if (!s) { location.replace('/auth/login'); return; }
    fill(s); show();
  }, function () { location.replace('/auth/login'); });

  /* menu lateral (telas estreitas) */
  var menu = $('rbMenu');
  menu.addEventListener('click', function () { body.classList.toggle('sb-open'); });
  $('rbShade').addEventListener('click', function () { body.classList.remove('sb-open'); });

  /* configurações */
  var drop = $('rbDrop');
  $('rbGear').addEventListener('click', function (e) { e.stopPropagation(); drop.hidden = !drop.hidden; });
  document.addEventListener('click', function () { drop.hidden = true; $('rbSug').hidden = true; });
  $('rbOut').addEventListener('click', function () { R.signOut(); });

  /* links ainda sem página */
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-soon]') : null;
    if (!a) return; e.preventDefault(); drop.hidden = true;
    R.toast(a.getAttribute('data-soon') + ' is coming soon.');
  });

  /* busca (só mostra as sugestões; ainda não há resultados) */
  var q = $('rbQ'), sug = $('rbSug');
  q.addEventListener('input', function () {
    var v = q.value.trim();
    if (!v) { sug.hidden = true; return; }
    sug.innerHTML = '';
    ['Catalog', 'People', 'Games', 'Groups'].forEach(function (k) {
      var a = document.createElement('a'); a.href = '#';
      a.textContent = 'Search "' + v + '" in ' + k;
      a.addEventListener('click', function (e) { e.preventDefault(); R.toast('Search is coming soon.'); sug.hidden = true; });
      sug.appendChild(a);
    });
    sug.hidden = false;
  });
  q.addEventListener('click', function (e) { e.stopPropagation(); });
  $('rbSearch').addEventListener('submit', function (e) { e.preventDefault(); if (q.value.trim()) R.toast('Search is coming soon.'); });
  $('rbGo').addEventListener('click', function () { if (q.value.trim()) R.toast('Search is coming soon.'); });

  /* abas do perfil */
  [].forEach.call(document.querySelectorAll('[data-tab]'), function (t) {
    t.addEventListener('click', function () {
      [].forEach.call(document.querySelectorAll('[data-tab]'), function (x) { x.classList.toggle('on', x === t); });
      [].forEach.call(document.querySelectorAll('[data-pane]'), function (pn) { pn.hidden = pn.getAttribute('data-pane') !== t.getAttribute('data-tab'); });
    });
  });
  /* abas das mensagens */
  var ot = $('otabs');
  if (ot) ot.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    [].forEach.call(ot.children, function (x) { x.classList.toggle('on', x === a); });
    var t = a.getAttribute('data-t');
    $('otxt').textContent = t === 'Inbox' ? 'No messages in your inbox.' : t === 'Sent' ? 'No sent messages.' : t === 'Notifications' ? 'No notifications.' : 'No archived messages.';
  });
})();
