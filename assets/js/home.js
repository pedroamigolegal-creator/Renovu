/* Renovu – Home: exige login, mostra o nome e o boneco */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s) { return document.querySelector(s); }
  R.session().then(function (me) {
    if (!me) { location.replace('/'); return; }
    var h = $('#home-hello'); if (h) h.textContent = 'Hello, ' + me.username + '!';
    var u = $('#nav-username'); if (u) u.textContent = me.username;
    var hu = $('#hdr-username'); if (hu) hu.textContent = me.username;
    var ag = $('#hdr-age'); if (ag) ag.textContent = R.ageBracket(me.birthday);
    document.title = 'Home - Renovu';
    var av = $('#home-avatar');
    if (av && window.Renovu3D) window.Renovu3D.mount(av, { interactive: false, yaw: 0, pitch: 4, fov: 16, dist: 11.5, cy: -1.5 });
  });
})();
