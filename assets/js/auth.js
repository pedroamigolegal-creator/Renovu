/* Renovu - cadastro, login e reset (Supabase) */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s) { return document.querySelector(s); }

  /* ---- fundo de quadrados ---- */
  (function () {
    var canvas = $('.bgcanvas'); if (!canvas) return;
    var ctx = canvas.getContext('2d'), CUBE = 68;
    var TONES = ['#151137', '#191440', '#1E164B', '#221955', '#271D5F', '#2B2069', '#312573', '#36297E'];
    function draw() {
      var w = window.innerWidth, h = window.innerHeight;
      canvas.width = w; canvas.height = h;
      var cols = Math.ceil(w / CUBE), rows = Math.ceil(h / CUBE);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var n = Math.sin(x * 0.36) + Math.sin(y * 0.52) + Math.sin((x + y) * 0.27) + Math.sin((x - y) * 0.44);
        var idx = Math.max(0, Math.min(TONES.length - 1, Math.floor(((n + 4) / 8) * TONES.length)));
        ctx.fillStyle = TONES[idx]; ctx.fillRect(x * CUBE, y * CUBE, CUBE, CUBE);
      }
    }
    draw(); window.addEventListener('resize', draw);
  })();

  var fb = $('#feedback');
  function say(text, good) { fb.textContent = text || ''; fb.hidden = !text; fb.classList.toggle('ok', !!good); }
  var NOT_READY = 'Could not reach the login service. Check your connection and reload the page.';
  function friendly(err) {
    var m = (err && err.message) || '';
    if (/already registered|already been registered|duplicate/i.test(m)) return 'That username is already taken.';
    if (/database error/i.test(m)) return 'That username is not available.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a moment and try again.';
    if (/invalid login/i.test(m)) return 'Wrong username or password.';
    return m || 'Something went wrong. Please try again.';
  }

  /* quem já está logado vai direto para a home */
  if (R && R.client) R.client.auth.getSession().then(function (r) { if (r && r.data && r.data.session) location.replace('/home'); });

  var su = $('#signupForm'), li = $('#loginForm'), rs = $('#resetForm');

  if (su) su.addEventListener('submit', function (e) {
    e.preventDefault(); say('');
    var f = su.elements, u = f.username.value.trim(), pw = f.password.value, pw2 = f.confirm.value;
    var g = su.querySelector('input[name=gender]:checked');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u) || (u.match(/_/g) || []).length > 1) return say('Username must be 3 to 20 letters or numbers, with one _ at most.');
    if (pw.length < 8) return say('Password must be at least 8 characters long.');
    if (pw.toLowerCase() === u.toLowerCase()) return say('Password cannot be the same as your username.');
    if (pw !== pw2) return say('Passwords do not match.');
    if (!g) return say('Please select your gender.');
    if (!R || !R.client) return say(NOT_READY);
    var btn = su.querySelector('.submit'); btn.disabled = true;
    var done = function () { btn.disabled = false; };
    R.client.rpc('username_available', { p_username: u }).then(function (r) {
      if (r.error) { say('Could not check the username (' + r.error.message + ').'); return done(); }
      if (r.data === false) { say('That username is already taken.'); return done(); }
      return R.client.auth.signUp({ email: R.emailFor(u), password: pw, options: { data: { username: u, gender: Number(g.value) } } }).then(function (res) {
        if (res.error) { say(friendly(res.error)); return done(); }
        if (res.data && res.data.session) { location.href = '/home'; return; }
        say('Account created, but e-mail confirmation is turned on in Supabase. Turn off "Confirm email" (Authentication > Sign In / Providers > Email).');
        done();
      });
    }).catch(function (er) { say(friendly(er)); done(); });
  });

  if (li) li.addEventListener('submit', function (e) {
    e.preventDefault(); say('');
    var f = li.elements, u = f.username.value.trim(), pw = f.password.value;
    if (!u || !pw) return say('Enter your username and password.');
    if (!R || !R.client) return say(NOT_READY);
    var btn = li.querySelector('.submit'); btn.disabled = true;
    R.client.auth.signInWithPassword({ email: R.emailFor(u), password: pw }).then(function (res) {
      if (res.error) { say(friendly(res.error)); btn.disabled = false; return; }
      location.href = '/home';
    }).catch(function (er) { say(friendly(er)); btn.disabled = false; });
  });

  /* reset: ainda não existe recuperação de senha no Renovu */
  if (rs) rs.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!rs.elements.username.value.trim()) return say('Enter your username.');
    say('Password reset is not available yet. Please contact the Renovu team.');
  });
})();
