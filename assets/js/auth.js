/* Renovu - cadastro e login (Supabase) */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s) { return document.querySelector(s); }

  /* ---- aviso "Before you play" ---- */
  var notice = $('#authNotice'), c1 = $('#authNotice1'), c2 = $('#authNotice2'), ok = $('#authNoticeAccept');
  var KEY = 'rn_notice_ok';
  try { if (localStorage.getItem(KEY) === '1') notice.hidden = true; } catch (e) {}
  function upd() { ok.disabled = !(c1.checked && c2.checked); }
  c1.onchange = upd; c2.onchange = upd;
  ok.onclick = function () { notice.hidden = true; try { localStorage.setItem(KEY, '1'); } catch (e) {} };

  /* ---- fileiras de miniaturas de jogos ---- */
  var ROW1 = [['004','Natural Disaster Survival'],['005','Prison Life'],['006','Tower Of Hell (Dusk Ver)'],['007',"Escape McDonald's Obby!"],['008','Epic Minigames'],['009','Trade Hangout'],['010','Tower Of Hell'],['011','Pet Simulator X'],['012','FREE ADMIN'],['013','Counter Blox'],['015','Doomspire Brickbattle']];
  var ROW2 = [['016','Murder Mystery 2'],['017','Deathrun 2'],['018','The Plaza Hangout'],['019','Work at a Pizza Place'],['020','Breaking Point'],['021','Arsenal'],['022','Baseplate'],['023','KAT'],['024','Natural Disaster Survival (2016)'],['026','Baseplate with emotes'],['027','Super Hero Tycoon']];
  function fill(id, list) {
    var el = $(id), h = '';
    list.forEach(function (g) { h += '<img class="tile" src="/assets/img/games/' + g[0] + '.png" alt="" title="' + g[1] + '" decoding="async" width="112" height="112">'; });
    el.innerHTML = h + h; // duplicado: o loop da animação anda 50%
  }
  fill('#authRow1', ROW1); fill('#authRow2', ROW2);

  /* ---- abas ---- */
  function tab(login) {
    $('#paneSignup').hidden = login; $('#paneLogin').hidden = !login;
    $('#tabSignup').setAttribute('aria-pressed', String(!login));
    $('#tabLogin').setAttribute('aria-pressed', String(login));
  }
  $('#tabSignup').onclick = function () { tab(false); };
  $('#tabLogin').onclick = function () { tab(true); };

  /* ---- mostrar/ocultar senha ---- */
  Array.prototype.forEach.call(document.querySelectorAll('.eye'), function (b) {
    b.onclick = function () {
      var i = b.parentNode.querySelector('input');
      var show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.classList.toggle('on', show);
    };
  });

  function msg(id, text, good) { var m = $(id); m.textContent = text || ''; m.hidden = !text; m.classList.toggle('ok', !!good); }
  var NOT_READY = 'Could not load the login service. Check your connection and reload the page.';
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

  /* ---- cadastro ---- */
  $('#signupForm').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#signupMsg', '');
    var u = $('#signupUsername').value.trim(), pw = $('#signupPassword').value, pw2 = $('#signupConfirmPassword').value;
    var g = document.querySelector('input[name=signupGender]:checked');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u) || (u.match(/_/g) || []).length > 1) return msg('#signupMsg', 'Username must be 3 to 20 letters or numbers, with one _ at most.');
    if (pw.length < 8) return msg('#signupMsg', 'Password must be at least 8 characters long.');
    if (pw.toLowerCase() === u.toLowerCase()) return msg('#signupMsg', 'Password cannot be the same as your username.');
    if (pw !== pw2) return msg('#signupMsg', 'Passwords do not match.');
    if (!g) return msg('#signupMsg', 'Please select your gender.');
    if (!R || !R.client) return msg('#signupMsg', NOT_READY);

    var btn = $('#signupBtn'); btn.disabled = true;
    var done = function () { btn.disabled = false; };
    R.client.rpc('username_available', { p_username: u }).then(function (r) {
      if (r.error) { msg('#signupMsg', 'Could not check the username (' + r.error.message + ').'); return done(); }
      if (r.data === false) { msg('#signupMsg', 'That username is already taken.'); return done(); }
      return R.client.auth.signUp({ email: R.emailFor(u), password: pw, options: { data: { username: u, gender: Number(g.value) } } }).then(function (res) {
        if (res.error) { msg('#signupMsg', friendly(res.error)); return done(); }
        if (res.data && res.data.session) { location.href = '/home'; return; }
        msg('#signupMsg', 'Account created, but e-mail confirmation is turned on in Supabase. Turn off "Confirm email" (Authentication > Sign In / Providers > Email).');
        done();
      });
    }).catch(function (er) { msg('#signupMsg', friendly(er)); done(); });
  });

  /* ---- login ---- */
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#loginMsg', '');
    var u = $('#loginUsername').value.trim(), pw = $('#loginPassword').value;
    if (!u || !pw) return msg('#loginMsg', 'Enter your username and password.');
    if (!R || !R.client) return msg('#loginMsg', NOT_READY);
    var btn = $('#loginBtn'); btn.disabled = true;
    R.client.auth.signInWithPassword({ email: R.emailFor(u), password: pw }).then(function (res) {
      if (res.error) { msg('#loginMsg', friendly(res.error)); btn.disabled = false; return; }
      location.href = '/home';
    }).catch(function (er) { msg('#loginMsg', friendly(er)); btn.disabled = false; });
  });
})();
