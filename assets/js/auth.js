/* Renovu – cadastro e login (Supabase) */
(function () {
  'use strict';
  var R = window.Renovu;
  function $(s) { return document.querySelector(s); }

  /* ---- fundo: fileiras de quadradinhos ---- */
  function fill(id, seed) {
    var el = $(id), h = '';
    for (var i = 0; i < 24; i++) {
      var a = (seed + i * 37) % 360;
      h += '<span class="tile" style="background:linear-gradient(135deg,hsl(' + a + ',70%,55%),hsl(' + ((a + 40) % 360) + ',70%,35%))"></span>';
    }
    el.innerHTML = h + h; // duplicado para o loop ficar contínuo
  }
  fill('#row1', 200); fill('#row2', 20);

  /* ---- boneco R6 ---- */
  try { if (window.Renovu3D) Renovu3D.mount($('#authAvatar'), { interactive: true, yaw: -0.4, pitch: 4, fov: 28, cy: 0, dist: 16 }); } catch (e) {}

  /* ---- abas ---- */
  function tab(login) {
    $('#paneSignup').hidden = login; $('#paneLogin').hidden = !login;
    $('#tabSignup').setAttribute('aria-selected', String(!login));
    $('#tabLogin').setAttribute('aria-selected', String(login));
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

  function msg(id, text, ok) { var m = $(id); m.textContent = text || ''; m.hidden = !text; m.classList.toggle('ok', !!ok); }
  function ready() {
    if (R && R.client) return true;
    return false;
  }
  var NOT_READY = 'Could not load the login service. Check your connection and reload the page.';

  function friendly(err) {
    var m = (err && err.message) || '';
    if (/already registered|already been registered|duplicate/i.test(m)) return 'That username is already taken.';
    if (/database error/i.test(m)) return 'That username is not available.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a moment and try again.';
    if (/invalid login/i.test(m)) return 'Wrong username or password.';
    return m || 'Something went wrong. Please try again.';
  }

  /* ---- cadastro ---- */
  $('#signupForm').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#signupMsg', '');
    var u = $('#signupUsername').value.trim(), pw = $('#signupPassword').value, pw2 = $('#signupConfirm').value;
    var bd = $('#signupBirthday').value, g = document.querySelector('input[name=gender]:checked');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) return msg('#signupMsg', 'Username must be 3-20 characters and only use letters, numbers and _.');
    if (pw.length < 8) return msg('#signupMsg', 'Password must be at least 8 characters long.');
    if (pw.toLowerCase() === u.toLowerCase()) return msg('#signupMsg', 'Password cannot be the same as your username.');
    if (pw !== pw2) return msg('#signupMsg', 'Passwords do not match.');
    if (!bd || isNaN(new Date(bd)) || new Date(bd) > new Date()) return msg('#signupMsg', 'Please enter a valid birthday.');
    if (!g) return msg('#signupMsg', 'Please select your gender.');
    if (!ready()) return msg('#signupMsg', NOT_READY);

    var btn = $('#signupBtn'); btn.disabled = true;
    var done = function () { btn.disabled = false; };
    R.client.rpc('username_available', { p_username: u }).then(function (r) {
      if (r.error) { msg('#signupMsg', 'Could not check the username (' + r.error.message + ').'); return done(); }
      if (r.data === false) { msg('#signupMsg', 'That username is already taken.'); return done(); }
      return R.client.auth.signUp({ email: R.emailFor(u), password: pw, options: { data: { username: u, birthday: bd, gender: Number(g.value) } } }).then(function (res) {
        if (res.error) msg('#signupMsg', friendly(res.error));
        else msg('#signupMsg', 'Account created! Renovu is being rebuilt — come back soon.', true);
        done();
      });
    }).catch(function (er) { msg('#signupMsg', friendly(er)); done(); });
  });

  /* ---- login ---- */
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#loginMsg', '');
    var u = $('#loginUsername').value.trim(), pw = $('#loginPassword').value;
    if (!u || !pw) return msg('#loginMsg', 'Enter your username and password.');
    if (!ready()) return msg('#loginMsg', NOT_READY);
    var btn = $('#loginBtn'); btn.disabled = true;
    R.client.auth.signInWithPassword({ email: R.emailFor(u), password: pw }).then(function (res) {
      if (res.error) msg('#loginMsg', friendly(res.error));
      else msg('#loginMsg', 'Logged in! Renovu is being rebuilt — come back soon.', true);
      btn.disabled = false;
    }).catch(function (er) { msg('#loginMsg', friendly(er)); btn.disabled = false; });
  });
})();
