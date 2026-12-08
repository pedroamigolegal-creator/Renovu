/* =====================================================================
   Renovu – núcleo da área logada (Supabase + menu + páginas)
   ===================================================================== */
(function () {
  'use strict';

  var cfg = window.RENOVU_CONFIG || {};
  var configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
                      String(cfg.SUPABASE_URL).indexOf('YOUR_') === -1);
  var client = null;
  if (configured && window.supabase && window.supabase.createClient) {
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }

  var R = window.Renovu = { cfg: cfg, client: client, configured: configured, me: null };

  /* ---------------------------- utilidades ---------------------------- */
  R.userUrl = function (n) { return '/users?id=' + n; };   // funciona mesmo sem rewrite; a barra vira /users/N depois de carregar
  R.emailFor = function (username) {
    return String(username).trim().toLowerCase() + '@' + (cfg.EMAIL_DOMAIN || 'renovu.app');
  };
  // aviso curto no canto da tela
  R.toast = function (text) {
    var t = document.createElement('div'); t.className = 'r-toast'; t.textContent = text; document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 7000);
  };
  // atualiza os números de Robux/Tix da barra de cima
  R.setBalances = function (robux, tix) {
    var a = $('#pop-robux'), b = $('#pop-tix');
    if (a) { a.textContent = Number(robux).toLocaleString() + ' Robux'; if (a.parentNode.querySelector('.cnt')) a.parentNode.querySelector('.cnt').textContent = Number(robux).toLocaleString(); }
    if (b) { b.textContent = Number(tix).toLocaleString() + ' Tix'; if (b.parentNode.querySelector('.cnt')) b.parentNode.querySelector('.cnt').textContent = Number(tix).toLocaleString(); }
    if (R.me) { R.me.robux = robux; R.me.tix = tix; }
  };
  // selo azul de verificado: só a conta oficial "Renovu"
  // Builders Club (grátis): guardado em settings.bc = 'bc' | 'tbc' | 'obc'
  R.BC_NAMES = { bc: 'Builders Club', tbc: 'Turbo Builders Club', obc: 'Outrageous Builders Club' };
  R.bcOf = function (p) { var st = p && p.settings && typeof p.settings === 'object' ? p.settings : {}; return R.BC_NAMES[st.bc] ? st.bc : null; };
  R.bcBadge = function (p) { var t = R.bcOf(p); return t ? '<img class="bcbadge" src="/assets/img/' + t + '.png" alt="' + R.BC_NAMES[t] + '" title="' + R.BC_NAMES[t] + '">' : ''; };
  R.isVerified = function (name) { return String(name || '').toLowerCase() === 'renovu'; };
  R.vb = function (name) { return R.isVerified(name) ? '<img class="vbadge" src="/assets/img/verified.png" width="16" height="16" alt="Verified" title="Verified account">' : ''; };
  R.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  R.ageLabel = function (birthday) {
    if (!birthday) return '13+';
    var d = new Date(birthday), n = new Date();
    var age = n.getFullYear() - d.getFullYear();
    var m = n.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && n.getDate() < d.getDate())) age--;
    return age >= 13 ? '13+' : '<13';
  };
  // Cartão da página 404 (usado quando um perfil/página não existe)
  R.notFoundHtml = function () {
    return '<div class="nf-card"><div class="nf-text">' +
      '<h1>Page cannot be found or no longer exists</h1>' +
      '<p class="nf-code">404 <span>|</span> Page Not found</p>' +
      '<div class="nf-actions"><a class="nf-btn dark" href="/home" id="nf-back">Back</a><a class="nf-btn light" href="/home">Home</a></div>' +
      '</div><div class="nf-art"><img src="/assets/img/404.png" alt=""></div></div>';
  };
  // Tema: claro por padrão; escuro é opcional (Settings > Website Theme). O topo azul não muda.
  R.applyTheme = function (t) {
    var dark = t === 'dark';
    document.body.classList.toggle('dark', dark);
    try { localStorage.setItem('renovu_theme', dark ? 'dark' : 'light'); } catch (e) {}
  };
  R.theme = function (me) {
    var st = me && me.settings && typeof me.settings === 'object' ? me.settings : {};
    if (st.theme === 'dark' || st.theme === 'light') return st.theme;
    try { if (localStorage.getItem('renovu_theme') === 'dark') return 'dark'; } catch (e) {}
    return 'light';
  };
  R.signOut = function () {
    var done = function () { location.replace('/'); };
    if (!client) return done();
    client.auth.signOut().then(done, done);
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------ ícones ------------------------------ */
  var ICON = {
    menu: '<path d="M3 6.2h18M3 12h18M3 17.8h18"/>',
    search: '<circle cx="10.2" cy="10.2" r="6.4"/><path d="M15 15l6.2 6.2"/>',
    messages: '<path class="ic-f" fill="#fff" stroke="none" opacity="0" d="M3.18 2.02L2.13 3.07 1.69 3.72 1.22 4.78 1.22 5.14 1.00 5.76 1.00 18.10 1.44 19.73 2.13 20.89 3.07 21.84 3.72 22.27 5.21 22.85 5.68 22.85 5.86 22.96 17.99 22.96 19.41 22.64 20.89 21.84 21.84 20.89 22.27 20.24 22.85 18.75 22.85 18.28 22.96 18.10 22.96 5.86 22.53 4.23 21.84 3.07 20.89 2.13 20.02 1.58 19.08 1.22 17.99 1.00 5.86 1.00 4.78 1.22Z"/><path class="ic-r" fill="currentColor" fill-rule="evenodd" stroke="none" d="M3.18 2.02L2.13 3.07 1.69 3.72 1.22 4.78 1.22 5.14 1.00 5.76 1.00 18.10 1.44 19.73 2.13 20.89 3.07 21.84 3.72 22.27 5.21 22.85 5.68 22.85 5.86 22.96 17.99 22.96 19.41 22.64 20.89 21.84 21.84 20.89 22.27 20.24 22.85 18.75 22.85 18.28 22.96 18.10 22.96 5.86 22.53 4.23 21.84 3.07 20.89 2.13 20.02 1.58 19.08 1.22 17.99 1.00 5.86 1.00 4.78 1.22ZM4.16 3.50L5.21 2.92 6.19 2.71 17.77 2.71 18.75 2.92 19.26 3.18 20.35 4.05 20.93 4.99 21.26 6.30 21.26 17.77 21.04 18.75 20.79 19.26 19.91 20.35 18.97 20.93 17.66 21.26 6.19 21.26 5.21 21.04 4.49 20.68 3.50 19.81 2.92 18.75 2.71 17.88 2.71 6.19 3.03 4.99 3.29 4.49Z"/><path class="ic-g" fill="currentColor" fill-rule="evenodd" stroke="none" d="M4.70 17.30L4.70 17.77 4.85 18.06 5.43 18.39 18.43 18.39 18.97 18.17 19.26 17.66 19.26 17.30 19.12 17.01 18.75 16.68 18.28 16.61 5.68 16.61 5.14 16.72ZM4.70 13.60L4.70 14.07 4.85 14.36 5.43 14.69 18.53 14.69 18.93 14.54 19.26 14.07 19.26 13.60 19.12 13.31 18.64 12.98 5.32 12.98 5.03 13.13ZM4.70 9.89L4.70 10.37 4.85 10.66 5.32 10.98 18.64 10.98 18.93 10.84 19.26 10.37 19.26 9.89 19.12 9.60 18.53 9.28 5.43 9.28 5.03 9.42ZM4.70 6.30L4.70 6.66 4.85 6.95 5.21 7.28 5.68 7.35 18.28 7.35 18.83 7.24 19.26 6.66 19.26 6.30 19.04 5.86 18.53 5.57 5.54 5.57 4.92 5.83Z"/>',
    inbox: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M5.59 11.88L5.65 12.42 5.96 12.79 6.26 12.91 17.44 12.97 18.10 12.73 18.35 12.36 18.29 11.58 17.74 11.15 6.26 11.15 5.77 11.46ZM5.59 8.19L5.71 8.86 6.02 9.16 6.50 9.28 17.56 9.28 17.98 9.16 18.35 8.68 18.35 8.07 18.16 7.77 17.80 7.53 6.20 7.53 5.71 7.89ZM1.24 2.27L1.00 2.99 1.00 17.50 1.24 18.16 1.79 18.41 7.89 18.41 11.21 21.73 11.70 22.03 12.12 22.09 12.60 21.85 16.11 18.41 22.03 18.41 22.46 18.35 22.82 18.04 22.94 17.80 22.94 2.63 22.58 2.15 21.97 1.97 1.79 1.97ZM2.87 3.90L3.05 3.78 21.01 3.84 21.13 3.96 21.13 16.47 20.95 16.65 15.26 16.71 12.00 19.86 11.88 19.86 8.68 16.71 2.99 16.65 2.81 16.47Z"/>',
    robux: '<path class="ic-f" fill="#fff" stroke="none" opacity="0" d="M11.31 1.00L8.81 1.44 6.66 2.34 4.92 3.54 3.54 4.92 2.34 6.66 1.33 9.13 1.33 9.50 1.11 10.11 1.11 10.80 1.00 10.98 1.00 12.98 1.44 15.16 2.34 17.30 3.54 19.04 4.81 20.31 5.79 21.08 7.93 22.20 9.24 22.64 10.33 22.85 12.65 22.96 12.83 22.85 14.18 22.75 16.25 22.09 17.95 21.18 19.99 19.48 20.64 18.72 21.51 17.41 22.09 16.25 22.75 14.18 22.96 11.85 22.85 11.67 22.85 10.44 22.64 9.35 21.98 7.50 20.86 5.57 19.59 4.09 17.95 2.78 15.70 1.65 13.52 1.11Z"/><path class="ic-r" fill="currentColor" fill-rule="evenodd" stroke="none" d="M11.31 1.00L8.81 1.44 6.66 2.34 4.92 3.54 3.54 4.92 2.34 6.66 1.33 9.13 1.33 9.50 1.11 10.11 1.11 10.80 1.00 10.98 1.00 12.98 1.44 15.16 2.34 17.30 3.54 19.04 4.81 20.31 5.79 21.08 7.93 22.20 9.24 22.64 10.33 22.85 12.65 22.96 12.83 22.85 14.18 22.75 16.25 22.09 17.95 21.18 19.99 19.48 20.64 18.72 21.51 17.41 22.09 16.25 22.75 14.18 22.96 11.85 22.85 11.67 22.85 10.44 22.64 9.35 21.98 7.50 20.86 5.57 19.59 4.09 17.95 2.78 15.70 1.65 13.52 1.11ZM11.31 2.71L12.54 2.71 12.73 2.82 13.42 2.82 14.40 3.03 15.38 3.36 16.76 4.05 17.95 4.92 19.04 6.01 20.02 7.43 20.71 8.91 21.15 10.66 21.15 13.31 20.71 15.05 20.02 16.54 18.93 18.06 17.95 19.04 16.54 20.02 14.40 20.93 13.42 21.15 12.73 21.15 12.54 21.26 10.44 21.15 9.13 20.82 7.53 20.13 6.23 19.26 4.70 17.74 3.83 16.43 3.03 14.50 2.82 13.63 2.82 12.94 2.71 12.76 2.71 11.20 2.82 11.02 2.82 10.44 3.03 9.46 3.83 7.53 4.70 6.23 6.12 4.81 7.75 3.72 9.13 3.14Z"/><path class="ic-g" fill="currentColor" fill-rule="evenodd" stroke="none" d="M18.24 7.86L17.95 7.57 17.55 7.43 16.65 7.43 16.54 7.32 16.43 6.08 16.10 5.72 15.56 5.57 14.98 5.90 14.83 6.19 14.83 6.99 14.72 7.32 13.42 7.90 12.91 8.41 12.65 8.91 12.44 10.00 12.65 11.24 13.13 12.07 13.74 12.58 14.36 12.83 16.65 12.87 17.01 13.27 17.01 14.29 16.86 14.58 16.47 14.83 12.40 14.83 10.08 12.98 10.15 12.83 10.77 12.69 11.17 12.29 11.53 11.46 11.64 9.57 11.31 8.26 11.06 7.86 10.26 7.43 6.41 7.43 5.86 7.64 5.57 8.15 5.57 15.70 5.72 16.10 6.01 16.39 6.41 16.54 6.88 16.43 7.14 16.21 7.28 15.92 7.28 13.27 7.43 13.16 10.48 15.63 11.64 16.43 11.96 16.54 14.61 16.54 14.83 17.08 14.83 17.77 14.98 18.06 15.56 18.39 16.10 18.24 16.39 17.95 16.54 17.55 16.54 16.65 17.52 16.28 17.84 16.07 18.35 15.45 18.72 14.61 18.72 14.03 18.83 13.85 18.72 13.05 18.24 12.00 17.74 11.49 16.90 11.13 14.61 11.09 14.25 10.58 14.25 9.79 14.40 9.39 14.69 9.13 17.77 9.13 18.06 8.99 18.28 8.62ZM7.32 9.28L7.50 9.13 9.68 9.17 9.82 9.35 9.82 11.02 9.71 11.13 7.43 11.09 7.28 10.91Z"/>',
    tix: '<path class="ic-f" fill="#fff" stroke="none" opacity="0" d="M14.03 0.50L13.78 0.50 13.28 0.75 0.68 13.35 0.50 13.78 0.50 14.10 0.68 14.46 3.81 17.59 4.16 17.76 5.84 17.76 6.19 18.09 6.29 18.29 6.29 18.69 6.21 18.81 6.21 19.14 6.06 19.34 5.86 20.09 6.04 20.24 6.36 20.24 6.56 20.34 9.59 23.37 9.80 23.47 10.42 23.47 10.70 23.30 23.22 10.77 23.47 10.35 23.47 9.80 23.25 9.42 20.17 6.39 19.97 6.29 18.29 6.29 17.79 5.89 17.76 4.16 17.51 3.66 14.46 0.68Z"/><path class="ic-r" fill="currentColor" fill-rule="evenodd" stroke="none" d="M14.03 0.50L13.78 0.50 13.28 0.75 0.68 13.35 0.50 13.78 0.50 14.10 0.68 14.46 3.81 17.59 4.16 17.76 5.84 17.76 6.19 18.09 6.29 18.29 6.29 18.69 6.21 18.81 6.21 19.14 6.06 19.34 5.86 20.09 6.04 20.24 6.36 20.24 6.56 20.34 9.59 23.37 9.80 23.47 10.42 23.47 10.70 23.30 23.22 10.77 23.47 10.35 23.47 9.80 23.25 9.42 20.17 6.39 19.97 6.29 18.29 6.29 17.79 5.89 17.76 4.16 17.51 3.66 14.46 0.68ZM13.95 2.81L15.81 4.63 15.83 6.21 15.91 6.59 16.99 7.77 17.54 8.14 19.34 8.17 21.14 9.97 21.17 10.12 10.25 21.07 10.05 21.14 8.24 19.34 8.22 17.91 8.04 17.26 6.66 15.91 6.36 15.83 4.71 15.81 2.88 14.03 2.88 13.85 13.40 3.26Z"/><path class="ic-g" fill="currentColor" fill-rule="evenodd" stroke="none" d="M11.90 7.19L11.47 7.36 7.44 11.40 7.26 11.75 7.26 12.30 7.64 12.78 8.07 12.95 8.32 12.95 8.89 12.63 10.12 11.45 13.43 14.73 13.63 14.83 14.18 14.83 14.53 14.66 14.83 14.18 14.83 13.63 14.73 13.43 11.45 10.12 12.70 8.82 12.95 8.32 12.95 7.99 12.78 7.64 12.50 7.36Z"/>',
    gear: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M11.26 6.55L10.06 6.88 8.90 7.46 8.46 7.79 7.52 8.84 6.94 9.89 6.61 10.87 6.61 11.67 6.50 11.85 6.61 12.18 6.61 13.09 6.83 13.85 7.30 14.80 7.95 15.67 8.79 16.39 10.06 17.08 11.26 17.41 12.82 17.41 14.01 17.08 14.74 16.72 15.50 16.17 16.23 15.45 16.77 14.69 17.25 13.52 17.46 12.65 17.46 11.42 16.99 9.71 16.23 8.51 15.39 7.68 14.74 7.24 13.69 6.77 12.82 6.55ZM11.47 8.26L12.60 8.26 13.03 8.37 14.20 8.95 15.07 9.82 15.54 10.77 15.76 11.64 15.76 12.22 15.54 13.20 15.07 14.14 13.87 15.23 12.60 15.70 11.36 15.70 10.71 15.49 9.66 14.90 9.00 14.25 8.53 13.42 8.32 12.76 8.32 11.20 8.53 10.80 8.53 10.55 9.00 9.71 9.99 8.84 10.71 8.48ZM9.95 1.00L9.55 1.15 9.22 1.62 9.22 3.07 9.08 3.25 7.66 3.83 6.79 3.00 6.28 2.74 6.03 2.74 5.74 2.89 3.16 5.68 2.91 6.08 2.91 6.66 3.85 7.75 3.89 7.97 3.23 9.39 1.67 9.39 1.38 9.53 1.05 10.00 1.05 14.18 1.27 14.54 1.78 14.80 3.12 14.80 3.31 14.94 3.85 16.32 2.83 17.45 2.80 17.99 2.94 18.28 3.89 19.22 5.85 20.97 6.39 21.11 6.90 20.86 7.81 20.02 9.30 20.71 9.33 22.35 9.73 22.85 10.06 22.96 13.91 22.96 14.31 22.82 14.63 22.46 14.74 22.02 14.74 20.79 14.89 20.60 16.27 20.06 17.06 20.86 17.46 21.11 17.83 21.11 18.33 20.86 20.80 18.39 21.13 17.74 20.91 17.12 20.11 16.32 20.08 16.10 20.73 14.69 22.18 14.69 22.58 14.54 22.91 14.18 22.91 9.79 22.58 9.42 22.18 9.28 20.73 9.28 20.55 9.13 19.97 7.72 20.91 6.74 21.06 6.34 20.80 5.68 18.23 3.11 17.72 2.85 17.35 2.85 16.08 3.90 14.67 3.25 14.63 1.73 14.12 1.11 13.80 1.00ZM11.26 2.71L12.82 2.71 12.93 2.82 12.93 3.83 13.03 4.27 13.36 4.63 14.89 5.10 16.37 5.86 17.03 5.61 17.72 4.92 17.90 4.92 19.10 6.12 18.41 6.88 18.15 7.39 18.15 7.64 18.81 8.91 19.39 10.66 19.86 10.98 21.09 10.98 21.20 11.09 21.20 12.87 21.09 12.98 19.86 12.98 19.39 13.31 18.81 15.05 18.15 16.21 18.15 16.57 18.30 16.86 18.88 17.45 19.02 17.74 18.99 17.95 17.83 19.08 17.03 18.35 16.74 18.21 16.16 18.21 14.89 18.86 13.36 19.33 13.03 19.70 12.93 20.13 12.93 21.15 12.82 21.26 11.15 21.26 11.04 21.15 11.04 20.02 10.89 19.62 10.60 19.33 9.08 18.86 7.59 18.10 6.94 18.35 6.25 19.04 5.85 18.83 5.08 18.06 4.94 17.77 5.67 16.97 5.81 16.68 5.81 16.32 5.05 14.72 4.68 13.42 4.10 12.98 2.87 12.98 2.76 12.87 2.76 11.09 2.87 10.98 4.10 10.98 4.68 10.55 5.16 9.02 5.81 7.75 5.77 7.21 4.94 6.23 5.08 5.90 6.17 4.92 6.57 5.14 7.15 5.72 7.81 5.76 8.86 5.21 10.60 4.63 11.04 4.05 11.04 2.92Z"/>',
    home: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M22.76 11.70L21.43 10.37 12.42 2.33 11.94 2.15 11.15 2.51 8.19 5.23 7.47 5.77 6.86 6.44 5.05 7.95 3.36 9.58 2.63 10.13 1.18 11.52 1.00 11.88 1.06 12.42 1.30 12.73 1.73 12.91 2.57 12.91 2.75 13.03 2.81 21.49 3.12 21.79 3.42 21.91 10.43 21.85 10.79 21.49 10.91 21.19 10.91 15.75 11.15 15.57 12.60 15.57 12.85 15.81 12.79 21.07 12.97 21.55 13.21 21.79 13.51 21.91 20.52 21.85 20.82 21.61 21.07 21.19 21.07 13.09 21.25 12.91 22.21 12.91 22.46 12.79 22.82 12.36ZM11.76 4.20L12.06 4.26 19.55 11.09 19.55 11.34 19.25 11.76 19.25 19.98 19.01 20.22 14.78 20.22 14.60 20.10 14.60 14.72 14.54 14.36 14.12 13.93 13.87 13.87 9.88 13.87 9.52 13.99 9.34 14.18 9.16 14.60 9.16 19.98 9.04 20.16 4.69 20.22 4.51 20.10 4.51 12.00 4.14 11.15Z"/>',
    profile: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M3.78 19.74L3.84 20.58 4.26 21.01 5.17 21.49 7.10 22.21 8.74 22.64 10.85 22.88 13.63 22.82 16.23 22.34 17.44 21.97 17.86 21.73 18.16 21.73 19.80 20.88 20.16 20.40 20.16 19.86 19.68 18.16 19.62 17.62 18.95 15.57 18.35 14.36 17.50 13.63 16.65 13.33 15.51 13.09 12.85 12.85 11.09 12.85 9.40 12.97 9.10 13.09 8.31 13.09 6.56 13.57 5.77 14.12 5.47 14.48 4.75 15.99 4.32 17.32ZM5.53 19.49L6.44 16.35 6.86 15.45 7.10 15.20 7.77 14.96 8.19 14.96 8.86 14.78 10.73 14.66 13.21 14.66 15.02 14.78 15.57 14.96 15.99 14.96 16.71 15.26 17.26 16.35 18.16 19.37 18.10 19.74 17.44 20.10 17.02 20.16 15.99 20.58 13.57 21.07 9.64 21.01 9.22 20.82 8.43 20.76 6.98 20.34 5.71 19.86ZM10.85 1.06L10.01 1.30 9.10 1.73 8.49 2.15 7.23 3.54 6.50 5.23 6.50 7.59 6.68 7.95 6.68 8.25 7.35 9.52 8.37 10.61 8.92 11.03 9.64 11.46 10.43 11.64 10.73 11.82 13.03 11.82 13.51 11.58 13.93 11.52 14.84 11.03 15.69 10.37 16.41 9.46 16.84 8.68 17.26 7.35 17.26 5.35 17.02 4.87 16.96 4.45 16.47 3.48 15.99 2.87 14.90 1.91 13.75 1.30 12.85 1.06ZM11.52 2.75L13.09 2.93 13.99 3.42 14.66 4.02 15.32 5.11 15.57 6.08 15.57 6.74 15.32 7.77 14.60 8.92 13.99 9.46 13.09 9.95 12.12 10.13 11.34 10.13 10.49 9.88 9.40 9.22 8.98 8.74 8.31 7.59 8.13 6.50 8.43 5.05 9.04 4.02 10.25 3.12 10.55 3.05 10.79 2.87Z"/>',
    friends: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M1.06 19.62L1.06 20.40 1.24 20.70 2.33 21.43 4.20 22.15 5.90 22.58 8.68 22.88 11.70 22.70 13.21 22.40 13.99 22.09 14.30 22.09 16.96 20.95 17.26 20.64 17.44 20.28 17.44 19.86 16.77 17.26 16.59 16.96 16.11 15.32 15.45 14.18 15.14 13.87 14.05 13.33 13.69 13.33 13.33 13.15 10.73 12.85 7.89 12.85 5.41 13.09 4.08 13.45 3.36 13.81 2.63 14.60 2.09 15.75 1.54 17.44 1.54 17.74 1.36 18.10 1.30 18.77ZM2.81 19.43L3.60 16.59 4.14 15.38 4.38 15.14 4.93 14.96 5.35 14.96 6.44 14.72 10.79 14.66 11.94 14.72 12.91 14.96 13.33 14.96 13.87 15.20 14.12 15.45 14.42 16.05 15.08 18.10 15.14 18.65 15.38 19.19 15.38 19.74 14.05 20.34 13.75 20.34 13.45 20.52 12.91 20.58 12.18 20.82 11.70 20.82 11.46 20.95 10.49 21.07 7.83 21.07 5.77 20.76 4.69 20.40 4.20 20.34 3.84 20.10 3.60 20.10 2.93 19.80ZM15.32 1.97L15.08 2.09 14.66 2.57 14.66 3.05 14.78 3.36 15.38 3.78 16.47 4.14 17.50 5.05 18.10 6.14 18.29 6.98 18.23 8.13 17.80 9.04 17.80 9.28 16.84 10.31 15.69 11.03 15.57 11.76 15.63 12.00 16.23 12.54 16.59 12.54 17.56 13.03 18.95 13.99 19.68 14.72 19.92 15.26 20.46 16.96 20.46 17.32 20.64 17.62 20.95 19.01 19.92 19.86 18.59 20.40 18.29 20.76 18.29 21.31 18.65 21.73 18.95 21.91 19.74 21.97 21.49 21.01 22.52 20.04 22.82 19.55 22.76 18.71 21.61 14.72 20.88 13.39 19.98 12.54 18.41 11.46 18.47 11.15 19.19 10.31 19.92 8.86 20.10 7.10 19.98 6.86 19.98 6.26 19.49 4.81 18.95 3.96 17.62 2.75 16.59 2.21 15.87 1.97ZM8.31 1.00L7.10 1.30 6.32 1.73 5.35 2.45 4.57 3.42 4.02 4.38 3.78 5.17 3.66 6.26 3.78 7.71 3.96 8.01 4.02 8.43 4.57 9.46 5.23 10.31 5.59 10.49 6.26 11.09 7.10 11.52 8.13 11.82 10.13 11.82 11.40 11.40 11.94 11.09 12.66 10.55 13.57 9.58 14.12 8.68 14.48 7.53 14.60 6.68 14.54 5.65 14.12 4.20 13.57 3.24 12.30 1.97 11.09 1.30 10.31 1.06ZM9.22 2.69L10.67 3.05 11.40 3.48 11.82 3.90 12.42 4.75 12.66 5.29 12.79 6.74 12.73 7.23 12.42 8.07 11.52 9.22 10.43 9.88 9.76 10.07 8.92 10.13 7.41 9.70 6.98 9.46 6.14 8.62 5.65 7.77 5.59 7.29 5.47 7.10 5.41 6.08 5.65 5.11 5.96 4.51 6.80 3.54 7.83 2.93Z"/>',
    avatar: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M16.77 17.02L16.11 16.35 14.90 15.75 14.18 15.57 12.60 15.75 11.76 16.23 11.46 16.53 10.91 17.50 10.19 19.80 9.34 21.73 9.46 22.34 10.13 22.76 12.48 22.70 14.90 22.21 16.29 21.49 17.08 20.70 17.32 20.28 17.56 19.49 17.38 18.23 17.14 17.56 16.90 17.32ZM15.45 18.16L15.69 18.83 15.69 19.19 15.45 19.74 15.02 20.10 14.60 20.34 13.45 20.70 12.12 20.88 11.76 20.76 11.82 20.40 12.06 20.04 12.12 19.43 12.54 18.16 13.15 17.38 13.51 17.26 14.24 17.32 14.90 17.62ZM12.48 9.34L12.00 9.22 1.97 9.22 1.24 9.52 1.00 10.01 1.00 12.73 1.12 13.27 1.73 13.75 2.09 13.75 2.63 13.99 3.05 13.99 3.60 14.24 4.14 14.30 4.57 14.66 4.38 15.69 3.96 17.08 3.66 18.83 3.30 20.04 3.18 20.95 2.93 21.67 2.99 22.15 3.30 22.52 3.90 22.76 6.50 22.76 6.98 22.64 7.41 22.21 9.88 17.20 10.13 16.90 10.13 16.35 10.01 16.11 9.46 15.63 9.04 15.63 8.62 15.81 8.37 16.11 6.02 20.88 5.84 21.01 4.99 21.01 4.87 20.88 4.87 20.64 5.47 18.23 5.53 17.50 5.77 16.90 6.02 15.32 6.26 14.66 6.38 13.57 6.20 13.15 5.71 12.85 3.05 12.24 2.81 12.00 2.87 11.15 3.12 10.97 12.06 11.03 12.42 10.91 12.79 10.55 12.85 9.95ZM22.40 3.90L20.28 3.84 19.86 3.90 19.37 4.32 13.09 13.21 12.97 13.75 13.09 14.18 13.39 14.48 18.10 16.35 18.71 16.41 19.07 16.17 19.55 15.20 19.55 14.90 19.80 14.48 19.80 14.18 20.04 13.75 20.04 13.51 20.22 13.21 20.28 12.79 20.52 12.30 20.52 12.06 20.76 11.58 20.76 11.34 21.01 10.85 21.01 10.61 21.19 10.31 21.25 9.88 21.49 9.40 21.49 9.16 21.73 8.68 22.94 5.05 22.94 4.45ZM20.70 5.84L20.76 6.14 19.92 8.37 18.89 11.58 18.65 12.06 18.65 12.30 18.41 12.79 18.41 13.03 17.92 14.18 17.62 14.36 17.08 14.05 15.51 13.51 15.38 13.39 15.38 13.21 19.74 7.16 19.86 6.86ZM8.31 1.24L7.10 1.79 6.08 2.93 5.84 3.42 5.59 4.38 5.65 5.35 5.77 5.53 5.84 6.02 6.32 6.86 6.80 7.41 8.07 8.13 8.74 8.25 10.31 8.19 11.58 7.47 12.54 6.26 12.85 5.05 12.73 3.60 12.48 3.05 11.88 2.21 11.03 1.60 10.43 1.30 9.82 1.18ZM8.98 2.87L9.76 2.93 10.49 3.36 10.91 3.90 11.09 4.63 11.09 4.99 10.91 5.53 10.61 5.96 10.13 6.32 9.46 6.56 8.80 6.50 8.31 6.32 7.83 5.90 7.59 5.53 7.41 4.87 7.47 4.08 7.65 3.78 8.25 3.18Z"/>',
    inventory: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M10.31 1.30L9.46 1.79 8.68 2.51 8.13 3.42 7.89 4.08 7.89 4.38 7.71 4.69 6.20 5.11 4.81 6.14 4.14 7.16 3.78 8.07 3.66 9.22 3.72 22.40 3.90 22.70 4.51 22.94 19.49 22.88 19.86 22.64 20.10 22.09 20.10 9.28 19.98 8.31 19.68 7.29 18.95 6.20 18.04 5.41 17.08 4.93 16.17 4.75 15.87 4.51 15.81 3.96 15.32 2.87 14.05 1.60 13.27 1.24 12.12 1.00 10.85 1.12ZM5.41 13.45L5.53 13.33 5.71 13.33 6.38 13.87 7.29 14.36 7.35 15.87 7.47 16.17 7.89 16.47 8.49 16.47 8.98 16.11 9.10 15.63 9.04 14.96 9.16 14.72 14.54 14.72 14.66 14.84 14.66 15.93 14.84 16.23 15.20 16.47 15.87 16.47 16.11 16.35 16.35 15.99 16.47 14.36 17.32 13.93 18.04 13.33 18.16 13.33 18.29 13.45 18.29 21.01 18.04 21.19 5.53 21.13 5.41 20.95ZM5.41 9.04L5.65 8.13 5.96 7.59 6.56 6.98 7.23 6.62 9.04 6.44 15.99 6.50 16.59 6.68 17.26 7.04 17.92 7.83 18.29 8.92 18.29 10.07 17.32 11.70 16.41 12.42 15.63 12.79 14.84 12.91 9.04 12.91 8.31 12.85 7.23 12.36 6.50 11.76 5.90 10.91 5.47 10.07ZM9.70 4.26L10.13 3.60 10.67 3.12 11.21 2.87 12.12 2.81 12.73 2.93 13.45 3.42 13.93 4.08 14.05 4.51 13.81 4.69 9.88 4.69 9.70 4.57Z"/>',
    trade: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M20.22 12.06L20.04 11.52 19.74 11.21 19.07 11.09 17.80 11.94 15.38 13.81 1.79 13.81 1.30 13.99 1.06 14.24 1.00 14.78 1.36 15.38 9.64 22.76 10.37 22.88 10.73 22.70 11.03 22.21 11.03 20.34 11.21 20.16 15.99 20.10 19.55 17.50 20.04 17.02 20.22 16.47ZM18.41 13.99L18.41 16.05 18.29 16.23 15.38 18.41 10.01 18.41 9.46 18.71 9.28 19.13 9.28 19.68 9.10 19.86 8.55 19.49 4.51 15.81 4.63 15.57 15.81 15.57 16.84 14.96 18.16 13.87ZM22.94 9.04L22.34 8.25 22.09 8.13 14.78 1.54 14.05 1.06 13.27 1.18 12.91 1.73 12.97 3.48 12.85 3.72 8.01 3.78 3.96 6.86 3.78 7.35 3.78 11.88 3.90 12.36 4.08 12.60 4.45 12.85 4.87 12.85 8.74 10.07 22.27 10.07 22.58 10.01 22.88 9.70ZM19.55 8.13L19.43 8.37 8.07 8.37 5.77 10.01 5.53 9.88 5.59 7.83 8.55 5.53 13.93 5.53 14.42 5.35 14.66 4.99 14.66 4.20 14.78 4.02 14.96 4.02 15.51 4.63 16.11 5.05Z"/>',
    groups: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M6.20 14.30L5.71 16.17 5.71 16.84 5.59 17.14 5.47 18.47 5.53 19.13 6.44 19.98 7.83 20.70 9.34 21.25 9.82 21.25 10.25 21.43 13.27 21.43 13.51 21.31 14.36 21.25 15.81 20.76 17.68 19.74 18.23 19.19 18.29 17.98 18.16 16.35 17.74 14.48 17.32 13.69 17.02 13.39 16.47 13.09 15.08 12.66 14.12 12.60 13.57 12.42 10.61 12.36 9.76 12.54 8.68 12.60 7.65 12.91 6.74 13.39ZM7.83 14.90L8.43 14.48 11.76 14.05 14.18 14.30 14.42 14.42 15.32 14.54 15.75 14.72 16.05 15.20 16.29 16.29 16.47 18.16 16.05 18.65 15.63 18.89 13.45 19.62 11.64 19.74 10.25 19.62 9.10 19.31 8.01 18.83 7.29 18.29 7.41 16.96ZM18.10 5.23L17.56 5.65 17.44 6.26 17.68 6.74 18.59 7.29 18.95 7.71 19.19 8.31 19.19 9.10 18.77 9.88 18.23 10.37 17.86 10.49 17.38 10.43 16.77 10.73 16.47 11.27 16.47 11.58 16.59 12.00 16.96 12.30 17.62 12.36 19.01 13.03 19.80 13.51 20.28 13.99 20.88 16.05 20.88 16.53 20.70 16.71 19.68 17.08 19.25 17.56 19.31 18.35 19.55 18.59 20.04 18.77 21.37 18.35 22.40 17.74 22.76 17.20 22.82 16.65 22.34 14.54 21.73 13.03 21.25 12.36 19.86 11.52 19.92 11.27 20.34 10.85 20.88 9.88 20.95 9.28 21.07 9.04 21.07 8.43 20.82 7.41 20.40 6.62 19.62 5.84 18.71 5.29ZM5.84 5.29L5.29 5.23 4.08 5.90 3.36 6.68 2.87 7.71 2.75 8.55 2.81 9.46 3.18 10.43 4.02 11.52 3.60 11.88 2.63 12.42 2.09 13.09 1.48 14.60 1.48 14.90 1.12 16.05 1.12 16.47 1.00 16.77 1.00 17.20 1.12 17.50 2.03 18.23 3.36 18.77 4.26 18.53 4.63 17.98 4.45 17.44 4.20 17.20 3.42 16.96 2.93 16.59 2.99 15.87 3.54 14.18 3.90 13.75 5.53 12.79 7.04 12.18 7.35 11.76 7.35 11.09 7.04 10.73 6.44 10.49 5.90 10.49 5.29 10.19 4.93 9.76 4.69 9.28 4.63 8.43 4.75 7.95 5.41 7.16 5.90 6.92 6.20 6.62 6.38 6.26 6.32 5.71 6.08 5.41ZM10.79 2.45L10.07 2.69 8.98 3.36 8.31 4.02 7.65 5.11 7.41 5.96 7.41 8.01 7.65 8.43 7.65 8.68 8.13 9.52 8.98 10.43 9.58 10.85 10.79 11.34 13.03 11.34 13.45 11.09 13.69 11.09 14.60 10.55 15.81 9.22 16.29 7.95 16.41 7.04 16.23 5.59 16.05 5.05 15.57 4.20 14.90 3.48 14.24 2.99 12.85 2.45ZM11.52 4.14L12.18 4.14 12.91 4.32 13.57 4.69 14.42 5.71 14.48 6.32 14.66 6.74 14.42 8.01 13.99 8.55 13.93 8.80 13.09 9.40 12.24 9.64 10.97 9.52 9.95 8.92 9.34 8.07 9.10 7.23 9.10 6.62 9.28 5.84 9.76 5.11 10.67 4.38Z"/>',
    forums: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M22.52 10.37L22.15 10.25 20.10 10.25 19.68 10.37 19.37 10.79 19.37 11.40 19.68 11.82 20.04 12.00 20.95 12.00 21.13 12.18 21.19 16.35 20.95 16.65 18.83 16.65 18.29 16.90 16.77 18.10 16.53 17.98 16.53 17.38 16.41 16.96 16.05 16.59 13.09 16.53 12.54 16.59 12.18 16.90 12.06 17.14 12.06 17.74 12.48 18.23 14.60 18.29 14.72 18.41 14.78 20.46 15.14 20.88 15.45 21.07 15.87 21.07 16.47 20.82 19.19 18.47 22.27 18.41 22.76 18.04 22.94 17.74 22.94 10.91ZM1.24 3.12L1.00 3.84 1.00 14.78 1.42 15.45 1.79 15.57 4.26 15.57 8.62 19.92 8.92 20.10 9.34 20.16 9.76 19.98 10.13 19.55 10.13 15.69 10.25 15.57 17.62 15.57 17.98 15.38 18.29 15.08 18.35 3.48 17.92 2.93 17.68 2.81 1.79 2.81ZM2.81 4.81L3.12 4.57 16.41 4.63 16.59 4.81 16.53 13.69 16.35 13.81 8.86 13.87 8.55 14.12 8.37 14.48 8.37 16.59 8.25 16.84 8.07 16.84 5.23 13.99 4.75 13.81 2.99 13.81 2.81 13.57Z"/>',
    donate: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M9.82 1.60L8.43 2.63 7.59 4.02 7.41 4.63 7.29 7.35 7.16 7.47 5.29 7.53 4.81 7.71 4.57 8.25 4.20 14.36 4.02 15.69 3.96 17.98 3.78 19.31 3.78 20.64 3.66 21.61 3.78 22.34 4.02 22.58 4.51 22.82 19.49 22.76 19.92 22.40 20.10 21.79 19.98 21.07 19.92 19.07 19.13 8.07 18.83 7.65 18.35 7.47 16.59 7.47 16.41 7.29 16.41 5.41 16.23 4.32 15.57 2.99 14.96 2.33 14.42 1.91 13.51 1.42 12.54 1.18 10.85 1.24ZM6.38 9.34L6.56 9.22 7.04 9.22 7.29 9.34 7.41 11.46 7.71 11.82 8.43 11.94 8.62 11.88 9.04 11.40 9.10 9.40 9.34 9.22 14.48 9.22 14.66 9.46 14.72 11.46 15.14 11.88 15.69 11.94 16.23 11.64 16.35 11.46 16.41 9.40 16.65 9.22 17.38 9.28 17.50 9.40 17.56 10.91 17.80 13.21 17.80 14.30 18.29 20.88 18.04 21.07 5.65 21.01 5.53 20.82 5.65 18.23 5.84 17.14 5.90 14.84ZM9.58 4.08L10.43 3.30 10.97 3.05 11.64 2.93 12.60 2.99 13.63 3.54 14.30 4.32 14.60 5.17 14.60 7.35 14.48 7.47 14.12 7.53 9.22 7.47 9.10 7.35 9.10 5.29 9.28 4.93 9.28 4.63Z"/>',
    place: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 8h5M8 12h5M8 16h3"/><path d="M15 15l3 3"/>'
  };
  // Ícones reais de navegação (sprite navigation do styleGuide: 28px por célula; coluna 2 = hover). Valor = posição Y da linha.
  var SPR = { menu: 0, robux: 28, tix: 56, gear: 84, search: 112, home: 140, profile: 168, inbox: 196, friends: 224, avatar: 252, inventory: 280, trade: 308, groups: 336, forums: 364, donate: 448 };
  function svg(name, extra) {
    if (SPR[name] !== undefined) return '<i class="sp" style="--y:-' + SPR[name] + 'px" aria-hidden="true"></i>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + ICON[name] + '</svg>';
  }
  R.icon = svg;

  /* ------------------------------ shell ------------------------------- */
  // "Show Tix in Navbar" (Settings > Account Info). Padrão: ligado.
  function showTix(me) {
    var st = me && me.settings && typeof me.settings === 'object' ? me.settings : {};
    if (typeof st.show_tix === 'boolean') return st.show_tix;
    try { var v = localStorage.getItem('renovu_show_tix'); if (v !== null) return v === '1'; } catch (e) {}
    return true;
  }
  R.showTix = showTix;
  function buildShell(me) {
    var page = document.body.getAttribute('data-page') || '';
    var navActive = { games: 'games', catalog: 'catalog', develop: 'develop', download: 'download' }[page] || '';
    var uname = R.esc(me.username);
    function navItems() {
      return [['/games', 'games', 'Games'], ['/catalog', 'catalog', 'Catalog'], ['/develop', 'develop', 'Create'], ['/download', 'download', 'Download']].map(function (x) {
        return '<li><a href="' + x[0] + '"' + (navActive === x[1] ? ' class="active"' : '') + '>' + x[2] + '</a></li>';
      }).join('');
    }
    var html =
      '<header class="navbar-fixed-top rbx-header" id="header">' +
        '<div class="container-fluid">' +
          '<div class="rbx-navbar-header">' +
            '<button type="button" class="rbx-nav-collapse hamburger" id="btn-menu" aria-label="Menu"><span class="rbx-icon-nav-menu">' + svg('menu') + '</span></button>' +
            '<div class="navbar-header"><a class="navbar-brand" href="/home" aria-label="Renovu"><span class="logo"></span></a></div>' +
          '</div>' +
          '<ul class="nav rbx-navbar hidden-xs hidden-sm col-md-4 col-lg-4">' + navItems() + '</ul>' +
          '<form class="navbar-left rbx-navbar-search col-xs-5 col-sm-6 col-md-3" id="top-search" action="/catalog" method="get" autocomplete="off">' +
            '<div class="input-group">' +
              '<input type="text" name="q" id="top-q" class="form-control rbx-input-field" placeholder="Search" aria-label="Search" autocomplete="off">' +
              '<span class="input-group-btn"><button type="submit" class="rbx-input-addon-btn" aria-label="Search"><span class="rbx-icon-nav-search">' + svg('search') + '</span></button></span>' +
            '</div>' +
            '<div class="search-dd" id="search-dd" role="listbox" hidden></div>' +
          '</form>' +
          '<div class="navbar-right rbx-navbar-right col-xs-4 col-sm-3">' +
            '<ul class="nav navbar-right rbx-navbar-icon-group">' +
              '<li><button class="rbx-menu-item icon-btn" id="btn-gear" aria-label="Settings" aria-haspopup="true"><span class="rbx-icon-nav-settings">' + svg('gear') + '</span></button></li>' +
              '<li id="wrap-tix"' + (showTix(me) ? '' : ' hidden') + '><span class="pop-wrap"><button type="button" class="rbx-menu-item icon-btn" id="btn-tix" aria-label="Tix" aria-haspopup="true"><span class="rbx-icon-nav-tix">' + svg('tix') + '</span></button>' +
                '<div class="pop" id="pop-tix" role="status" hidden>' + Number(me.tix || 0).toLocaleString() + ' Tix</div><span class="rbx-text-navbar-right cnt">' + Number(me.tix || 0).toLocaleString() + '</span></span></li>' +
              '<li><span class="pop-wrap"><button type="button" class="rbx-menu-item icon-btn" id="btn-robux" aria-label="Robux" aria-haspopup="true"><span class="rbx-icon-nav-robux">' + svg('robux') + '</span></button>' +
                '<div class="pop" id="pop-robux" role="status" hidden>' + Number(me.robux || 0).toLocaleString() + ' Robux</div><span class="rbx-text-navbar-right cnt">' + Number(me.robux || 0).toLocaleString() + '</span></span></li>' +
              '<li><span class="pop-wrap notif-wrap"><button type="button" class="rbx-menu-item icon-btn" id="btn-notif" title="Notifications" aria-label="Notifications" aria-haspopup="true"><span class="rbx-icon-nav-notification">' + svg('messages') + '</span><span class="badge" id="msg-badge" hidden></span></button>' +
                '<div class="notif" id="notif" hidden><div class="notif-h"><b>Notifications</b><span><button type="button" id="notif-read">Mark all as read</button><a href="/settings">Settings</a></span></div><div class="notif-list" id="notif-list"></div></div></span></li>' +
              '<li class="hidden-xs hidden-sm hidden-md"><span class="who">' + uname + ': <small>' + R.ageLabel(me.birthday) + '</small></span></li>' +
              '<li class="rbx-navbar-right-search"><button type="button" class="rbx-menu-item icon-btn" id="btn-search-toggle" aria-label="Search"><span class="rbx-icon-nav-search">' + svg('search') + '</span></button></li>' +
            '</ul>' +
          '</div>' +
          '<ul class="nav rbx-navbar hidden-md hidden-lg col-xs-12">' + navItems() + '</ul>' +
        '</div>' +
        '<div class="menu rbx-dropdown-menu" id="gear-menu" hidden>' +
          '<a href="/settings">Settings</a>' +
          '<button type="button" id="btn-logout">Logout</button>' +
        '</div>' +
      '</header>' +
      '<div class="sidebar-backdrop" id="menu-backdrop"></div>' +
      '<aside class="sidebar rbx-left-col" id="sidebar">' +
        '<div class="s-name">' + uname + '</div>' +
        link('/home', 'home', 'Home') +
        link(R.userUrl(me.user_number), 'profile', 'Profile') +
        link('/messages', 'inbox', 'Messages') +
        link('/friends', 'friends', 'Friends') +
        link('/avatar', 'avatar', 'Avatar') +
        link('/inventory', 'inventory', 'Inventory') +
        link('/trade', 'trade', 'Trade') +
        link('/groups', 'groups', 'Groups') +
        link('/forums', 'forums', 'Forums') +
        link('/donate', 'donate', 'Donate') +
        '<div class="rbx-upgrade-now"><a class="btn-secondary-md btn-full-width" href="/upgrade">Upgrade Now</a></div>' +
      '</aside>';

    var mount = $('#shell');
    mount.innerHTML = html;

    function link(href, icon, label) {
      return '<a class="s-link left-col-list-link" data-i="' + icon + '" href="' + href + '">' + svg(icon) + '<span>' + label + '</span></a>';
    }

    var body = document.body;
    // computador largo: menu lateral fixo e aberto (como em 2017/2018); o botão ☰ recolhe e lembra a escolha. Telas pequenas: menu por cima.
    var wide = window.matchMedia ? window.matchMedia('(min-width: 1346px)') : { matches: false };
    function pinned() { var v = null; try { v = localStorage.getItem('renovu_side'); } catch (e) {} return wide.matches && (v === '1' || (v === null && (document.body.getAttribute('data-page') === 'home'))); }   // igual ao memora: aberto na Home, fechado nas outras até a pessoa abrir o ☰
    function placeSide() {
      var sb = $('#sidebar'), bd = $('#menu-backdrop'), bn = $('#site-banner'), top = '';
      // o menu começa sempre logo abaixo do aviso laranja (nunca o cobre ou corta)
      if (bn) { var r = bn.getBoundingClientRect(); top = Math.round(r.bottom + (window.pageYOffset || 0)) + 'px'; }
      sb.style.top = top;
      if (bd) bd.style.top = bn ? Math.round(bn.getBoundingClientRect().bottom) + 'px' : '';
    }
    function applyPin() { body.classList.toggle('side-pin', pinned()); if (body.classList.contains('side-pin')) body.classList.remove('menu-open'); placeSide(); }
    applyPin(); R.placeSide = placeSide; R.applyPin = applyPin;
    if (wide.addListener) wide.addListener(applyPin);
    window.addEventListener('resize', placeSide); window.addEventListener('scroll', placeSide, { passive: true });
    $('#btn-menu').addEventListener('click', function () {
      if (wide.matches) { var on = !body.classList.contains('side-pin'); try { localStorage.setItem('renovu_side', on ? '1' : '0'); } catch (e) {} applyPin(); }
      else { body.classList.toggle('menu-open'); placeSide(); }
    });
    $('#menu-backdrop').addEventListener('click', function () { body.classList.remove('menu-open'); });

    var gear = $('#btn-gear'), gmenu = $('#gear-menu');
    var pops = [$('#pop-robux'), $('#pop-tix')];
    function closeAll(except) {
      gmenu.hidden = except !== gmenu;
      pops.forEach(function (p) { p.hidden = except !== p; });
      [['#btn-robux', pops[0]], ['#btn-tix', pops[1]]].forEach(function (x) { var b = $(x[0]); if (b) b.setAttribute('aria-expanded', except === x[1] ? 'true' : 'false'); });
    }
    gear.addEventListener('click', function (e) { e.stopPropagation(); closeAll(gmenu.hidden ? gmenu : null); });
    $('#btn-robux').addEventListener('click', function (e) { e.stopPropagation(); closeAll(pops[0].hidden ? pops[0] : null); });
    $('#btn-tix').addEventListener('click', function (e) { e.stopPropagation(); closeAll(pops[1].hidden ? pops[1] : null); });
    document.addEventListener('click', function () { closeAll(null); });
    $('#btn-logout').addEventListener('click', R.signOut);
    $('#btn-search-toggle').addEventListener('click', function (e) { e.stopPropagation(); var f = $('#top-search'); f.classList.toggle('search-show'); if (f.classList.contains('search-show')) $('#top-q').focus(); });

    // a busca preenche com ?q= no catálogo / resultados
    var q = new URLSearchParams(location.search).get('q');
    if (q && (page === 'catalog' || page === 'search')) $('#top-q').value = q;
    initSearch();
  }

  /* ------------------------------ boot -------------------------------- */
  function fatal(msg) {
    document.body.classList.add('ready');
    document.body.innerHTML = '<div style="padding:40px;font:16px/1.5 sans-serif;max-width:560px;margin:0 auto">' +
      '<h2 style="font-weight:400">Renovu</h2><p>' + R.esc(msg) + '</p><p><a href="/">Back to start</a></p></div>';
  }

  // 3 quadradinhos de carregamento (mesmo estilo e velocidade do original)
  R.spin = function () { return '<span class="rbx-load"><img class="rbx-spin" src="/assets/img/loading.gif" width="56" height="16" alt="Loading..."></span>'; };
  R.boot = function (onReady) {
    if (!client) {
      fatal(configured
        ? 'Could not load the Supabase library. Check your connection and reload.'
        : 'Supabase is not configured yet. Fill in assets/js/config.js (SUPABASE_URL and SUPABASE_ANON_KEY).');
      return;
    }
    client.auth.getSession().then(function (res) {
      var session = res && res.data && res.data.session;
      if (!session) { location.replace('/'); return; }
      // pagamento diário do Builders Club (se for membro e ainda não recebeu hoje); erro/ausência não atrapalha
      var claim = Promise.resolve().then(function () { return client.rpc('claim_stipend'); }).then(function (r) { R.stipend = r && r.data || null; }, function () {});
      return claim.then(function () { return client.from('profiles').select('*').eq('id', session.user.id).maybeSingle(); }).then(function (p) {
        if (p.error || !p.data) {
          // conta sem perfil (ex.: schema.sql não foi rodado)
          fatal(p.error ? 'Could not load your profile: ' + p.error.message
                        : 'Your account has no profile yet. Make sure supabase/schema.sql was run.');
          return;
        }
        R.me = p.data;
        try { var t = client.rpc('touch_online'); if (t && t.then) t.then(function () {}, function () {}); } catch (e) {}   // "Last Online"
        R.applyTheme(R.theme(p.data));
        buildShell(p.data);
        try { buildChrome(p.data); } catch (e) {}
        document.body.classList.add('ready');
        initRouter();
        if (R.stipend && R.stipend.robux > 0) R.toast('Builders Club: you received ' + R.stipend.robux + ' R$ and ' + R.stipend.tix.toLocaleString() + ' Tix today.');
        onReady(p.data);
      });
    }).catch(function (e) { fatal('Something went wrong: ' + (e && e.message || e)); });
  };

  /* ------------- rodapé, aviso do site, Chat (como no site de 2017) ------------- */
  var BANNER = 'Welcome to Renovu! Thanks for being here at the very beginning.';   // deixe vazio ('') para esconder o aviso
  function buildChrome(me) {
    var body = document.body;
    // aviso do site (laranja), pode ser fechado
    var seen = false; try { seen = localStorage.getItem('renovu_banner') === BANNER; } catch (e) {}
    if (BANNER && !seen && $('#shell')) {
      var b = document.createElement('div'); b.className = 'site-banner'; b.id = 'site-banner';
      b.innerHTML = '<span>' + R.esc(BANNER) + '</span><button type="button" aria-label="Close">&times;</button>';
      $('#shell').appendChild(b); if (R.placeSide) R.placeSide();
      b.querySelector('button').addEventListener('click', function () { b.remove(); try { localStorage.setItem('renovu_banner', BANNER); } catch (e) {} if (R.placeSide) R.placeSide(); });
    }
    // rodapé
    var f = document.createElement('footer'); f.className = 'container-footer rbx-footer';
    function fl(t, k) { return '<li class="col-xs-4 col-sm-2 footer-link"><a href="/soon?p=' + encodeURIComponent(t) + '"><h2>' + t + '</h2></a></li>'; }
    f.innerHTML = '<div class="footer"><ul class="row footer-links">' + ['About Us', 'Jobs', 'Blog', 'Parents', 'Help', 'Privacy'].map(fl).join('') + '</ul>' +
      '<p class="footer-note">Renovu, characters, logos, names, and all related indicia are trademarks of Renovu, &copy;2026. All rights reserved. Use of this site signifies your acceptance of the <a class="rbx-link" href="/soon?p=Terms">Terms and Conditions</a>.</p></div>';
    body.appendChild(f);
    // número de pedidos de amizade na lateral (bolinha azul)
    client.from('friendships').select('requester').eq('addressee', me.id).eq('status', 'pending').then(function (r) {
      var n = (r.data || []).length, a = $('.sidebar a[href="/friends"]');
      if (n && a) { var i = document.createElement('i'); i.className = 's-badge'; i.textContent = n > 99 ? '99+' : n; a.appendChild(i); }
    }, function () {});
    // Notificações: pedidos de amizade recebidos e pedidos seus que foram aceitos
    (function () {
      var KEY = 'renovu_notif_read', box = $('#notif'), list = $('#notif-list'), items = null;
      function readAt() { try { return Number(localStorage.getItem(KEY) || 0); } catch (e) { return 0; } }
      function short(t) { var m = Math.floor((Date.now() - t) / 60000); if (m < 1) return 'now'; if (m < 60) return m + 'm'; var h = Math.floor(m / 60); if (h < 24) return h + 'h'; return Math.floor(h / 24) + 'd'; }
      function unread() { var r = readAt(); return (items || []).filter(function (x) { return x.t > r; }).length; }
      function badge() { var n = unread(), b = $('#msg-badge'); if (!b) return; b.hidden = !n; b.textContent = n > 9 ? '9+' : n; }
      function paint() {
        if (items === null) { list.innerHTML = '<div class="notif-empty">' + R.spin() + '</div>'; return; }
        var r = readAt();
        list.innerHTML = items.length ? items.map(function (x) {
          return '<a class="notif-i" href="' + x.href + '"><img class="notif-av" src="/assets/noob/noob-head.png" alt=""><span class="notif-t">' + x.text + '<small>' + short(x.t) + '</small></span>' + (x.t > r ? '<i class="notif-dot"></i>' : '') + '</a>';
        }).join('') : '<div class="notif-empty">You have no notifications.</div>';
      }
      client.from('friendships').select('requester,addressee,status,created_at').or('addressee.eq.' + me.id + ',requester.eq.' + me.id).order('created_at', { ascending: false }).limit(30).then(function (r) {
        var rows = (r.data || []).filter(function (f) { return (f.addressee === me.id && f.status === 'pending') || (f.requester === me.id && f.status === 'accepted'); });
        var ids = rows.map(function (f) { return f.requester === me.id ? f.addressee : f.requester; });
        return (ids.length ? client.from('profiles').select('id,username,user_number').in('id', ids) : Promise.resolve({ data: [] })).then(function (pr) {
          var by = {}; (pr.data || []).forEach(function (p) { by[p.id] = p; });
          items = rows.map(function (f) {
            var o = by[f.requester === me.id ? f.addressee : f.requester]; if (!o) return null;
            return { t: new Date(f.created_at).getTime() || 0, href: f.status === 'pending' ? '/friends' : '/users/' + o.user_number, text: '<b>' + R.esc(o.username) + '</b> ' + (f.status === 'pending' ? 'sent you a friend request.' : 'accepted your friend request.') };
          }).filter(Boolean); badge(); if (!box.hidden) paint();
        });
      }).then(null, function () { items = []; });
      $('#btn-notif').addEventListener('click', function (e) { e.stopPropagation(); box.hidden = !box.hidden; if (!box.hidden) paint(); });
      $('#notif-read').addEventListener('click', function (e) { e.stopPropagation(); try { localStorage.setItem(KEY, String(Date.now())); } catch (x) {} badge(); paint(); });
      box.addEventListener('click', function (e) { e.stopPropagation(); });
      document.addEventListener('click', function () { box.hidden = true; });
    })();
    // Chat (visual: lista de amigos; conversa ainda não abre)
    var c = document.createElement('div'); c.className = 'chat-dock chat-container'; c.id = 'chat-dock';
    c.innerHTML = '<div class="chat-panel chat-main" id="chat-panel" hidden>' +
        '<div class="chat-head chat-header chat-windows-header"><button type="button" class="chat-title chat-header-label font-bold" id="chat-x" aria-label="Close chat">Chat</button><span class="chat-icons"><button type="button" aria-label="Friends" title="Friends"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="8.5" cy="8" r="3.2" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M2.5 19c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="16.5" cy="9" r="2.5" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M16.5 13.5c2.6 0 5 1.5 5 4.5" fill="none" stroke="#fff" stroke-width="1.5"/></svg></button><button type="button" aria-label="Chat groups" title="Chat groups"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="9" cy="8" r="3.4" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M2.5 19.5c0-3.6 2.8-5.8 6.5-5.8s6.5 2.2 6.5 5.8" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="18" cy="6" r="3" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M18 4.6v2.8M16.6 6h2.8" stroke="#fff" stroke-width="1.4"/></svg></button></span></div>' +
        '<div class="chat-search"><input type="text" class="chat-search-input" id="chat-q" placeholder="Search" autocomplete="off" aria-label="Search"></div>' +
        '<div class="chat-newgrp"><button type="button" id="chat-new">Create Chat Group</button></div>' +
        '<div class="chat-list chat-friend-list" id="chat-list"></div><div class="chat-note" id="chat-note" hidden>Chat is not open yet. We will let you know when it is.</div>' +
      '</div><button type="button" class="chat-tab" id="chat-tab">Chat</button>';
    body.appendChild(c);
    var friends = null;
    function paint() {
      var q = ($('#chat-q').value || '').toLowerCase(), list = (friends || []).filter(function (f) { return !q || f.username.toLowerCase().indexOf(q) >= 0; });
      $('#chat-list').innerHTML = friends === null ? '<div class="chat-empty">' + R.spin() + '</div>' : list.length
        ? list.map(function (f) { return '<button type="button" class="chat-f chat-friend-container"><img class="chat-av chat-friend-avatar" src="/assets/noob/noob-head.png" alt=""><span class="chat-n chat-friend-name">' + R.esc(f.username) + '</span>' + (R.isOnline(f.last_online) ? '<i class="dot on"></i>' : '') + '</button>'; }).join('')
        : '<div class="chat-empty">' + (friends.length ? 'No friends found.' : 'You have no friends yet.') + '</div>';
    }
    function open(v) {
      $('#chat-panel').hidden = !v; $('#chat-tab').hidden = v;
      if (v && friends === null) {
        paint();
        R.friendsOf(me.id).then(function (fs) {
          var nums = fs.map(function (x) { return x.user_number; });
          return nums.length ? client.from('profiles').select('*').in('user_number', nums).then(function (r) { return r.data || []; }) : [];
        }).then(function (ps) { friends = ps; paint(); }, function () { friends = []; paint(); });
      }
    }
    $('#chat-tab').addEventListener('click', function () { open(true); });
    $('#chat-x').addEventListener('click', function () { open(false); });
    $('#chat-q').addEventListener('input', paint);
    $('#chat-new').addEventListener('click', function () { $('#chat-note').hidden = false; });
    $('#chat-list').addEventListener('click', function (e) { if (e.target.closest('.chat-f')) { var n = $('#chat-note'); n.hidden = false; } });
  }

  /* ------------------------------ busca (lista) ----------------------------- */
  var SEARCH_KINDS = [
    { k: 'games', n: 'Games', c: '#00a2ff', u: '/games?q=' },
    { k: 'players', n: 'Players', c: '#f68802', u: '/search?type=players&q=' },
    { k: 'catalog', n: 'Catalog', c: '#02b757', u: '/catalog?q=' },
    { k: 'groups', n: 'Groups', c: '#8e5fd0', u: '/groups?q=' },
    { k: 'library', n: 'Library', c: '#d6417a', u: '/search?type=library&q=' }
  ];
  function initSearch() {
    var form = $('#top-search'), inp = $('#top-q'), dd = $('#search-dd'), sel = 0;
    if (!form) return;
    function draw() {
      var v = inp.value.trim();
      if (!v) { dd.hidden = true; return; }
      dd.innerHTML = SEARCH_KINDS.map(function (x, i) {
        return '<a class="sd-row' + (i === sel ? ' sel' : '') + '" role="option" data-i="' + i + '" href="' + x.u + encodeURIComponent(v) + '" style="border-left-color:' + x.c + '">Search &quot;' + R.esc(v) + '&quot; in ' + x.n + '</a>';
      }).join('');
      dd.hidden = false;
    }
    inp.addEventListener('input', function () { sel = 0; draw(); });
    inp.addEventListener('focus', draw);
    inp.addEventListener('keydown', function (e) {
      if (dd.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % SEARCH_KINDS.length; draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + SEARCH_KINDS.length - 1) % SEARCH_KINDS.length; draw(); }
      else if (e.key === 'Escape') dd.hidden = true;
    });
    dd.addEventListener('mouseover', function (e) { var a = e.target.closest('.sd-row'); if (a) { sel = Number(a.getAttribute('data-i')); $$('.sd-row', dd).forEach(function (r, i) { r.classList.toggle('sel', i === sel); }); } });
    form.addEventListener('submit', function (e) {          // Enter = opção marcada (a primeira: Games)
      e.preventDefault(); var v = inp.value.trim(); if (!v) return;
      R.go(SEARCH_KINDS[sel].u + encodeURIComponent(v));
    });
    document.addEventListener('click', function (e) { if (!form.contains(e.target)) dd.hidden = true; });
  }

  /* ------------------ avatar: imagem parada + 3D de verdade ----------- */
  // O botão "3D" troca a imagem pelo modelo (WebGL) NA MESMA POSE. Ele fica parado
  // e só gira quando você arrasta. Desligar o 3D volta para a imagem parada.
  var DRAG_SPEED = 0.45;   // graus por pixel arrastado (menor = mais lento)
  R.mountViewer = function (box, btn, getAcc) {
    var img = $('img', box), canvas = null, viewer = null, on = false, drag = false, lastX = 0;

    function stop() {
      on = false; drag = false;
      btn.classList.remove('active'); box.classList.remove('is-3d');
      if (viewer) { viewer.destroy(); viewer = null; }
      if (canvas) { canvas.remove(); canvas = null; }
      img.style.visibility = '';
    }

    function start() {
      if (!window.Noob3D) return;
      on = true; btn.classList.add('active'); box.classList.add('is-3d');
      canvas = document.createElement('canvas');
      canvas.className = 'noob-canvas';
      box.appendChild(canvas);
      // mesmo enquadramento da imagem parada (ela ocupa só parte da caixa)
      var k = box.clientHeight / (img.clientHeight || box.clientHeight);
      viewer = window.Noob3D.create(canvas, { heightScale: k });
      if (!viewer) { stop(); return; }
      viewer.ready.then(function () { if (on) img.style.visibility = 'hidden'; refresh(); }, stop);

      canvas.addEventListener('pointerdown', function (e) {
        drag = true; lastX = e.clientX;
        try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!drag || !viewer) return;
        viewer.setYaw(viewer.getYaw() + (e.clientX - lastX) * DRAG_SPEED);
        lastX = e.clientX;
      });
      function up() { drag = false; }
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
    }

    // itens vestidos (UGC) no 3D
    function refresh() {
      if (!getAcc || !viewer) return;
      var v = viewer;
      v.ready.then(function () { return getAcc(); }).then(function (list) { if (viewer === v) { v.setAccessories(list || []); v.setBodyColors(list && list.bc); } }, function () {});
    }

    btn.addEventListener('click', function () { on ? stop() : start(); });
    img.addEventListener('dragstart', function (e) { e.preventDefault(); });
    return { start: start, stop: stop, refresh: refresh, isOn: function () { return on; } };
  };

  /* ---------------------- UGC: dados e utilidades --------------------- */
  R.itemUrl = function (id) { return '/item?id=' + id; };
  R.fmtDate = function (iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
  };
  var CLOTHES = ['shirt', 'tshirt', 'pants'];
  R.isCloth = function (k) { return CLOTHES.indexOf(k) >= 0; };
  // preço vazio (null) = Off Sale
  R.priceHtml = function (n) {
    if (n === null || n === undefined) return '<span class="offsale">Off Sale</span>';
    return '<span class="rs">R$</span> ' + (Number(n) === 0 ? 'Free' : Number(n).toLocaleString());
  };
  // estado de venda: Limited / Limited Unique, estoque e data de fim
  R.saleInfo = function (it) {
    var now = Date.now(), ends = it.sale_ends ? new Date(it.sale_ends).getTime() : 0, lim = it.limited || 'none', sold = Number(it.sold || 0);
    var ended = !!ends && ends <= now, soldOut = lim === 'unique' && it.stock != null && sold >= it.stock;
    return { lim: lim, ended: ended, soldOut: soldOut, off: it.price == null || ended || soldOut,
      left: lim === 'unique' && it.stock != null ? Math.max(0, it.stock - sold) : null, endsIn: ends && !ended ? ends - now : null, endsAt: ends || null };
  };
  R.durText = function (ms) {
    var m = Math.max(1, Math.ceil(ms / 60000)); if (m < 60) return m + (m === 1 ? ' minute' : ' minutes');
    var h = Math.ceil(ms / 3600000); if (h < 48) return h + (h === 1 ? ' hour' : ' hours');
    return Math.ceil(ms / 864e5) + ' days';
  };
  R.itemPrice = function (it) {
    var s = R.saleInfo(it);
    if (s.soldOut) return '<span class="offsale">Sold Out</span>';
    if (s.ended) return '<span class="offsale">Off Sale</span>';
    return R.priceHtml(it.price);
  };
  // Janela de confirmação no estilo Roblox 2018 (styleGuide: modal 400px, quadrada, cabeçalho com X, botões centralizados)
  R.modal = function (o) {
    return new Promise(function (resolve) {
      var old = document.querySelector('.rb-modal'); if (old) old.parentNode.removeChild(old);
      var prev = document.activeElement, wrap = document.createElement('div'); wrap.className = 'rb-modal';
      wrap.innerHTML = '<div class="rb-back modal-backdrop"></div><div class="rb-dialog modal-dialog" role="dialog" aria-modal="true" aria-label="' + R.esc(o.title || '') + '"><div class="modal-content">' +
        '<div class="modal-header"><button type="button" class="close rb-x" aria-label="Close"><span class="icon-close"></span></button><h5 class="modal-title">' + R.esc(o.title || '') + '</h5></div>' +
        '<div class="modal-body">' + (o.thumb ? '<div class="modal-image-container rb-thumb"><img src="' + R.esc(o.thumb) + '" alt=""></div>' : '') + '<p>' + (o.html || R.esc(o.body || '')) + '</p></div>' +
        '<div class="modal-footer">' + (o.cancel === null ? '' : '<button type="button" class="btn-control-md" data-r="0">' + R.esc(o.cancel || 'Cancel') + '</button>') +
        '<button type="button" class="' + (o.kind === 'danger' ? 'btn-alert-md' : 'btn-primary-md') + '" data-r="1">' + R.esc(o.ok || 'OK') + '</button></div>' +
        (o.note ? '<div class="modal-footer-note">' + R.esc(o.note) + '</div>' : '') + '</div></div>';
      document.body.appendChild(wrap); document.documentElement.classList.add('rb-open');
      var done = false;
      function close(v) { if (done) return; done = true; document.removeEventListener('keydown', key, true); document.documentElement.classList.remove('rb-open'); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); try { if (prev && prev.focus) prev.focus(); } catch (e) {} resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(false); } else if (e.key === 'Tab') { var b = wrap.querySelectorAll('button'); if (!b.length) return; var f = b[0], l = b[b.length - 1]; if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); } else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); } } }
      document.addEventListener('keydown', key, true);
      wrap.querySelector('.rb-back').addEventListener('click', function () { close(false); });
      wrap.querySelector('.rb-x').addEventListener('click', function () { close(false); });
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-r]'), function (b) { b.addEventListener('click', function () { close(b.getAttribute('data-r') === '1'); }); });
      var ok = wrap.querySelector('[data-r="1"]'); if (ok) ok.focus();
    });
  };
  R.sqlNote = function (where, msg) {
    var u = R.me && R.me.username; if (!/^renovu$/i.test(u || '') || !where || where.querySelector('.sql-note')) return;
    where.insertAdjacentHTML('afterbegin', '<div class="sql-note"><b>Limited is not active yet.</b> The new columns were not found. Run <code>supabase/limited.sql</code> in Supabase, then run <code>notify pgrst, \'reload schema\';</code> and reload this page.' + (msg ? '<br>Database says: <code class="sql-err"></code>' : '') + '</div>');
    var ce = where.querySelector('.sql-err'); if (ce) ce.textContent = msg;
  };
  R.limImg = function (it, cls) {
    var l = it.limited;
    return l === 'limited' ? '<img class="' + cls + '" src="/assets/img/limited.png" alt="Limited">' : l === 'unique' ? '<img class="' + cls + ' u" src="/assets/img/limited-u.png" alt="Limited U">' : '';
  };
  R.pgBtn = function (sel, off) { var a = $(sel); a.setAttribute('aria-disabled', off ? 'true' : 'false'); a.parentNode.classList.toggle('disabled', !!off); };
  // item do Catálogo no HTML do zip do Catálogo 2015 (CatalogItemOuter / BigView / CatalogHoverContent)
  R.catItemHtml = function (it) {
    var u = R.itemUrl(it.id), fresh = it.created_at && (Date.now() - new Date(it.created_at).getTime()) < 7 * 864e5, sv = R.saleInfo(it), n = R.esc(it.name);
    var lim = it.limited === 'limited' ? '<img src="/assets/img/limited.png" alt="Limited" class="limited-overlay">' : it.limited === 'unique' ? '<img src="/assets/img/limited-u.png" alt="Limited Unique" class="limited-overlay u">' : '';
    return '<div class="CatalogItemOuter BigOuter"><div class="SmallCatalogItemView BigView"><div class="CatalogItemInner BigInner">' +
      '<div class="roblox-item-image image-large"><div class="item-image-wrapper"><a href="' + u + '"><img class="original-image cg-img" title="' + n + '" alt="' + n + '" src="' + R.esc(it.thumb) + '" loading="lazy">' + lim +
      ((fresh || sv.endsIn !== null) ? '<span class="cg-badges">' + (fresh ? '<span class="cg-new" aria-hidden="true">New</span>' : '') + (sv.endsIn !== null ? '<span class="cg-clock" title="Off sale in ' + R.durText(sv.endsIn) + '"></span>' : '') + '</span>' : '') + '</a></div></div>' +
      '<div class="textDisplay"><div class="CatalogItemName"><a class="name" href="' + u + '" title="' + n + '">' + n + '</a></div><div class="robux-price">' + R.itemPrice(it) + '</div>' + (sv.endsIn !== null && !sv.soldOut ? '<div class="cg-off">Off sale in ' + R.durText(sv.endsIn) + '</div>' : '') + '</div>' +
      '<div class="CatalogHoverContent"><div><span class="CatalogItemInfoLabel">Creator:</span> <span class="HoverInfo">' + R.esc(it.creator_name) + '</span></div>' +
      '<div><span class="CatalogItemInfoLabel">Updated:</span> <span class="HoverInfo">' + R.fmtDate(it.updated_at || it.created_at) + '</span></div>' +
      '<div><span class="CatalogItemInfoLabel">Sales:</span> <span class="HoverInfo">' + Number(it.sold || 0).toLocaleString() + '</span></div>' +
      (sv.left !== null && !sv.off ? '<div><span class="CatalogItemInfoLabel">Remaining:</span> <span class="HoverInfo">' + sv.left.toLocaleString() + '</span></div>' : '') +
      '</div></div></div></div>';
  };
  R.tileHtml = function (it, by, noPrice, ex) {
    ex = ex || {};
    var u = R.itemUrl(it.id), fresh = it.created_at && (Date.now() - new Date(it.created_at).getTime()) < 7 * 864e5, sv = R.saleInfo(it);
    return '<li class="list-item item-card' + (ex.cls ? ' ' + ex.cls : '') + '"' + (ex.id ? ' data-id="' + ex.id + '" tabindex="0" role="button"' : '') + '><div class="item-card-container">' + (ex.on ? '<div class="item-card-equipped"><div class="item-card-equipped-label"><span class="icon-checkmark-white-bold"></span></div></div>' : '') +
      '<a class="item-card-link" href="' + u + '" title="' + R.esc(it.name) + '"><div class="item-card-thumb-container"><img class="item-card-thumb cg-img" src="' + R.esc(it.thumb) + '" alt="" loading="lazy">' + R.limImg(it, 'cg-lim') + (it.serial ? '<span class="item-serial-number" title="Serial #' + it.serial + (it.stock ? ' of ' + Number(it.stock).toLocaleString() : '') + '">#' + it.serial + '</span>' : '') +
      ((!noPrice && (fresh || sv.endsIn !== null)) ? '<span class="cg-badges">' + (fresh ? '<span class="cg-new" aria-hidden="true">New</span>' : '') + (sv.endsIn !== null ? '<span class="cg-clock" title="Off sale in ' + R.durText(sv.endsIn) + '"></span>' : '') + '</span>' : '') + '</div></a>' +
      '<div class="item-card-caption">' +
        '<a class="item-card-name-link" href="' + u + '"><div class="item-card-name" title="' + R.esc(it.name) + '">' + R.esc(it.name) + '</div></a>' +
        (by ? '<div class="item-card-creator"><span class="item-card-label">By</span> <span class="text-link">' + R.esc(it.creator_name) + '</span>' + R.vb(it.creator_name) + '</div>' : '') +
        (noPrice ? '' : '<div class="item-card-price">' + R.itemPrice(it) + '</div>') +
        (noPrice ? '' : sv.left !== null && !sv.off ? '<div class="item-card-secondary-info text-secondary">Remaining: ' + sv.left.toLocaleString() + '</div>' : '') +
        (!noPrice && sv.endsIn !== null && !sv.soldOut ? '<div class="item-card-secondary-info text-secondary red">Off sale in ' + R.durText(sv.endsIn) + '</div>' : '') +
      '</div></div></li>';
  };
  var accCache = {};
  // lê os itens vestidos (modelo + textura) para o 3D
  R.loadWorn = function (ids) {
    var bc = ids && ids.bc || null;                         // cores do corpo viajam junto com a lista
    ids = (ids || []).slice(0, 8);
    function withBC(list) { list.bc = bc; return list; }
    if (!ids.length || !window.UGC) return Promise.resolve(withBC([]));
    return client.from('ugc_items').select('id,kind,mesh,texture').in('id', ids).then(function (r) {
      return Promise.all((r.data || []).map(function (row) {
        if (accCache[row.id]) return accCache[row.id];
        var u = R.isCloth(row.kind) ? { v: null, i: null, rep: false } : UGC.unpack(row.mesh);   // roupa não tem malha: só a imagem
        return (row.texture ? UGC.loadImage(row.texture) : Promise.resolve(null)).catch(function () { return null; }).then(function (img) {
          return (accCache[row.id] = { v: u.v, i: u.i, rep: u.rep, tex: img, kind: row.kind });
        });
      }));
    }, function () { return []; }).then(withBC);
  };
  var BC_KEYS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
  R.BC_DEFAULT = { head: '#f5cd30', torso: '#0d69ac', armL: '#f5cd30', armR: '#f5cd30', legL: '#a4bd47', legR: '#a4bd47' };
  R.cleanBC = function (bc) {
    if (!bc || typeof bc !== 'object') return null;
    var o = {}, any = false;
    BC_KEYS.forEach(function (k) { if (/^#[0-9a-f]{6}$/i.test(String(bc[k] || ''))) { o[k] = String(bc[k]).toLowerCase(); any = true; } });
    return any ? o : null;
  };
  R.wornIds = function (p) {                                // ids vestidos (+ .bc = cores do corpo)
    var st = p && p.settings && typeof p.settings === 'object' ? p.settings : {};
    var a = Array.isArray(st.worn) ? st.worn.slice() : [];
    a.bc = R.cleanBC(st.bodyColors);
    return a;
  };
  // texto para data-worn: "1,2|head=f5cd30;torso=0d69ac"
  R.wornAttr = function (p) {
    var a = R.wornIds(p);
    return a.join(',') + (a.bc ? '|' + BC_KEYS.filter(function (k) { return a.bc[k]; }).map(function (k) { return k + '=' + a.bc[k].slice(1); }).join(';') : '');
  };

  /* ------------- imagens do boneco VESTIDO (foto de perfil / Currently Wearing) ------------- */
  var shotCache = {}, shotQ = Promise.resolve();
  // páginas como a Home não carregam o 3D/UGC: busca na hora, só quando tem alguém vestindo algo
  var needP = null;
  function loadScript(src) {
    return new Promise(function (res) {
      var el = document.createElement('script'); el.src = src; el.onload = function () { res(); }; el.onerror = function () { res(); };
      document.head.appendChild(el);
    });
  }
  R.needScripts = function () {
    if (window.Noob3D && window.UGC) return Promise.resolve();
    return needP || (needP = Promise.all([window.Noob3D ? 0 : loadScript('/assets/js/noob3d.js'), window.UGC ? 0 : loadScript('/assets/js/ugc.js')]));
  };
  R.avatarShot = function (ids, what) {                      // what: 'full' | 'head'  ->  Promise<dataURL|null>
    var bc = ids && ids.bc || null;
    ids = (ids || []).slice(0, 8); ids.bc = bc;
    if (!ids.length && !bc) return Promise.resolve(null);
    var key = what + ':' + ids.slice().sort(function (a, b) { return a - b; }).join(',') + (bc ? JSON.stringify(bc) : '');
    if (shotCache[key]) return shotCache[key];
    return (shotCache[key] = R.needScripts().then(function () { return R.loadWorn(ids); }).then(function (list) {
      if (!window.Noob3D || (!list.length && !bc)) return null;
      var c = document.createElement('canvas'), o = { preserve: true }, hasAcc = list.some(function (x) { return !R.isCloth(x.kind); });
      c.width = c.height = what === 'head' ? 360 : 600;
      if (what === 'head') {
        var H = Noob3D.HEAD; o.view = { yaw: H.yaw, pitch: H.pitch, cy: H.cy + (hasAcc ? 0.2 : 0), size: H.size * (hasAcc ? 1.2 : 1), fov: H.fov };
      }
      var job = function () {                                  // um desenho por vez (o navegador limita os contextos WebGL)
        var v = Noob3D.create(c, o); if (!v) return null;
        return v.ready.then(function () {
          v.setAccessories(list); v.setBodyColors(bc); v.draw();
          var url = c.toDataURL('image/png'); v.destroy(); return url;
        }, function () { try { v.destroy(); } catch (e) {} return null; });
      };
      var pr = shotQ.then(job, job); shotQ = pr.catch(function () {}); return pr;
    }).catch(function () { return null; }));
  };
  // troca a imagem fixa pela versão vestida (se a pessoa estiver vestindo algo)
  R.dressImg = function (img, ids, what) {
    if (!img) return;
    if (!img.hasAttribute('data-static')) img.setAttribute('data-static', img.getAttribute('src'));
    var stamp = img._dressStamp = (img._dressStamp || 0) + 1;
    if (!ids || (!ids.length && !ids.bc)) { img.src = img.getAttribute('data-static'); return; }
    R.avatarShot(ids, what).then(function (url) { if (url && stamp === img._dressStamp) img.src = url; });
  };
  function timeAgo(d) {
    var m = Math.floor((Date.now() - d.getTime()) / 60000);
    if (m < 5) return 'Online now';
    if (m < 60) return m + ' minutes ago';
    var h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var dd = Math.floor(h / 24); if (dd < 30) return dd + (dd === 1 ? ' day ago' : ' days ago');
    return d.toLocaleDateString('en-US');
  }
  R.dressAll = function (root) {                              // <img data-worn="1,2"> -> boneco vestido
    $$('img[data-worn]', root).forEach(function (im) {
      var raw = (im.getAttribute('data-worn') || '').split('|'), ids = raw[0].split(',').filter(Boolean).map(Number);
      if (raw[1]) { var o = {}; raw[1].split(';').forEach(function (kv) { var q = kv.split('='); if (q[1]) o[q[0]] = '#' + q[1]; }); ids.bc = R.cleanBC(o); }
      if (ids.length || ids.bc) R.dressImg(im, ids, 'head');
    });
  };
  R.isOnline = function (iso) { return !!iso && (Date.now() - new Date(iso).getTime()) < 5 * 60000; };

  /* ------------------------ amigos (função do banco) ------------------ */
  R.friendsOf = function (userId) {
    return client.rpc('friends_of', { p_user: userId }).then(function (r) {
      return r.error ? [] : (r.data || []);
    });
  };
  function homeFriendHtml(f) {
    return '<li class="list-item friend"><a class="friend-link" href="' + R.userUrl(f.user_number) + '" title="' + R.esc(f.username) + '"><span class="friend-avatar"><img src="/assets/noob/noob-head.png" alt="' + R.esc(f.username) + '"></span>' +
      '<span class="friend-name rbx-text-overflow">' + R.esc(f.username) + '</span>' + (R.isOnline(f.last_online) ? '<span class="friend-status rbx-icon-online" title="Online"></span>' : '') + '</a></li>';
  }
  function friendHtml(f) {
    return '<a class="friend" href="' + R.userUrl(f.user_number) + '">' +
      '<span class="avatar-circle mid"><img src="/assets/noob/noob-body.png" alt=""></span>' +
      '<span>' + R.esc(f.username) + '</span></a>';
  }

  /* ----------------------------- páginas ------------------------------ */
  var pages = {};

  pages.search = function (me) {
    var qs = new URLSearchParams(location.search), type = qs.get('type') || 'players', q = (qs.get('q') || '').trim();
    var K = SEARCH_KINDS.filter(function (x) { return x.k === type; })[0] || SEARCH_KINDS[1];
    $('#sr-title').textContent = 'Search results';
    $('#sr-sub').innerHTML = 'Showing results for <b>' + R.esc(q) + '</b> in ' + K.n;
    $('#sr-tabs').innerHTML = SEARCH_KINDS.map(function (x) {
      var href = x.k === 'catalog' || x.k === 'groups' || x.k === 'games' ? x.u + encodeURIComponent(q) : '/search?type=' + x.k + '&q=' + encodeURIComponent(q);
      return '<a class="rbx-tab' + (x.k === K.k ? ' active' : '') + '" href="' + href + '"><span class="rbx-tab-heading"><span class="text-lead">' + x.n + '</span></span></a>';
    }).join('');
    var box = $('#sr-list');
    if (K.k !== 'players') { box.innerHTML = '<div class="fq-empty">No ' + K.n.toLowerCase() + ' found for &quot;' + R.esc(q) + '&quot;.</div>'; return; }
    box.innerHTML = R.spin();
    var term = q.replace(/[%_,()]/g, '');
    if (!term) { box.innerHTML = '<div class="fq-empty">Type a username to search.</div>'; return; }
    client.from('profiles').select('*').ilike('username', '%' + term + '%').order('username', { ascending: true }).limit(30).then(function (r) {
      var list = r.data || [];
      box.innerHTML = list.length ? list.map(function (f) {
        return '<a class="sr-row" href="' + R.userUrl(f.user_number) + '"><span class="sr-av"><img src="/assets/noob/noob-head.png" alt="" data-worn="' + R.wornAttr(f) + '"></span>' +
          '<span class="sr-info"><b>' + R.esc(f.username) + '</b><small>' + (R.isOnline(f.last_online) ? 'Online' : 'Offline') + '</small></span></a>';
      }).join('') : '<div class="fq-empty">No players found for &quot;' + R.esc(q) + '&quot;.</div>';
      R.dressAll(box);
    });
  };


  pages.home = function (me) {
    $$('[data-me-name]').forEach(function (n) { n.textContent = me.username; if (R.isVerified(me.username) && !n.nextElementSibling) n.insertAdjacentHTML('afterend', R.vb(me.username)); });
    R.dressImg($('.home-thumbnail-bust img'), R.wornIds(me), 'head'); $('#home-bust').href = $('#home-hello').href = R.userUrl(me.user_number);
    if (R.bcOf(me)) $('.home-header-content h1').insertAdjacentHTML('afterbegin', R.bcBadge(me));
    R.friendsOf(me.id).then(function (list) {
      $('#friend-count').textContent = list.length;
      $('#friends').innerHTML = list.length
        ? list.map(homeFriendHtml).join('')
        : '<li class="muted">You have no friends yet.</li>';
    });
  };

  pages.games = function () { /* só estrutura por enquanto */ };

  pages.catalog = function () {
    var PER = 28;
    var qs = new URLSearchParams(location.search);
    var st = { q: (qs.get('q') || '').trim(), c: qs.get('c') || '', s: qs.get('s') || 'new', p: Math.max(1, Number(qs.get('p')) || 1), min: qs.get('min') || '', max: qs.get('max') || '' };
    $('#cat-q').value = st.q;
    if ($('#cg-cat option[value="' + st.c + '"]')) $('#cg-cat').value = st.c;
    $('#cg-sort').value = st.s; $('#cg-min').value = st.min; $('#cg-max').value = st.max;
    var TITLES = { '': 'All Items', collectibles: 'Collectibles', limited: 'Limited Items', unique: 'Limited Unique Items', clothing: 'Clothing', accessories: 'Accessories', hat: 'Hats', hair: 'Hair', face: 'Face Accessories', neck: 'Neck Accessories', back: 'Back Accessories', shirt: 'Shirts', tshirt: 'T-Shirts', pants: 'Pants', none: 'Items' };
    var PARENT = { limited: 'Collectibles', unique: 'Collectibles', shirt: 'Clothing', tshirt: 'Clothing', pants: 'Clothing', hat: 'Accessories', hair: 'Accessories', face: 'Accessories', neck: 'Accessories', back: 'Accessories' };
    $('#cg-title').textContent = !st.c ? 'All Items' : PARENT[st.c] ? PARENT[st.c] + ' > ' + (TITLES[st.c] || '').replace(/ Items$/, '') : (TITLES[st.c] || 'Items') + ' > All';
    $$('#cg-tree a').forEach(function (a) { a.classList.toggle('selected', a.getAttribute('data-c') === st.c); });
    $$('#cg-tree .grp').forEach(function (g) {
      var has = $$('ul.slideOut a', g).some(function (a) { return a.getAttribute('data-c') === st.c; });
      g.classList.toggle('open', has);
      $('.pm', g).addEventListener('click', function () { g.classList.toggle('open'); });
    });
    function url(over) {
      var o = Object.assign({}, st, over), u = [];
      ['q', 'c', 's', 'min', 'max'].forEach(function (k) { if (o[k] && !(k === 's' && o[k] === 'new')) u.push(k + '=' + encodeURIComponent(o[k])); });
      if (o.p > 1) u.push('p=' + o.p);
      return '/catalog' + (u.length ? '?' + u.join('&') : '');
    }
    $('#cg-form').addEventListener('submit', function (e) { e.preventDefault(); R.go(url({ q: $('#cat-q').value.trim(), c: $('#cg-cat').value, p: 1 })); });
    $('#cg-sort').addEventListener('change', function () { R.go(url({ s: $('#cg-sort').value, p: 1 })); });
    $('#cg-price').addEventListener('submit', function (e) { e.preventDefault(); R.go(url({ min: $('#cg-min').value, max: $('#cg-max').value, p: 1 })); });

    function empty(msg, n) { $('#cg-grid').innerHTML = ''; $('#cg-count').textContent = '0 Results'; $('#cg-empty').textContent = msg || 'No items found.'; $('#cg-empty').hidden = false; }
    if (st.c === 'none') return empty();
    var coll = ['collectibles', 'limited', 'unique'].indexOf(st.c) >= 0;
    var order = { new: ['created_at', false], plow: ['price', true], phigh: ['price', false], upd: ['updated_at', false], sold: ['sold', false] }[st.s] || ['created_at', false];
    function query(withLimited) {
      var cols = 'id,name,price,kind,thumb,creator_name,sold,created_at,updated_at' + (withLimited ? ',limited,stock,sale_ends' : '');
      var qb = client.from('ugc_items').select(cols, { count: 'exact' });
      if (coll && withLimited) qb = st.c === 'collectibles' ? qb.neq('limited', 'none') : qb.eq('limited', st.c);      // Colecionáveis aparecem mesmo fora de venda
      else {
        qb = qb.not('price', 'is', null);                                                                              // Off Sale não aparece
        if (withLimited) qb = qb.or('sale_ends.is.null,sale_ends.gt.' + new Date().toISOString());                      // passou do prazo: some
        if (coll) qb = qb.eq('id', -1);                                                                                 // sem o SQL novo não há colecionáveis
      }
      if (st.q) qb = qb.ilike('name', '%' + st.q.replace(/[%_,()]/g, '') + '%');
      if (st.c === 'clothing') qb = qb.in('kind', CLOTHES);
      else if (st.c === 'accessories') qb = qb.in('kind', ['hat', 'hair', 'face', 'neck', 'back']);
      else if (st.c && !coll) qb = qb.eq('kind', st.c);
      if (st.min !== '' && isFinite(st.min)) qb = qb.gte('price', Number(st.min));
      if (st.max !== '' && isFinite(st.max)) qb = qb.lte('price', Number(st.max));
      return qb.order(order[0], { ascending: order[1] }).range((st.p - 1) * PER, st.p * PER - 1);
    }
    var fell = false, fmsg = '';
    query(true).then(function (r0) { if (r0.error) { fell = true; fmsg = r0.error.message; if (window.console) console.warn('Limited columns:', r0.error.message); return query(false); } return r0; }).then(function (r) {
      if (fell) R.sqlNote($('.cg-main'), fmsg);
      if (r.error) return empty('The catalog is not set up yet. Run supabase/ugc.sql in Supabase.');
      var rows = r.data || [], total = r.count == null ? rows.length : r.count;
      if (!rows.length) return empty();
      var from = (st.p - 1) * PER + 1, to = from + rows.length - 1;
      $('#cg-count').textContent = from + ' - ' + to + ' of ' + total.toLocaleString() + ' Results';
      $('#cg-grid').innerHTML = rows.map(R.catItemHtml).join('');
      var pages_ = Math.max(1, Math.ceil(total / PER));
      if (pages_ > 1) {
        $('#cg-pager').hidden = false; $('#cg-page').textContent = 'Page ' + st.p + ' of ' + pages_;
        R.pgBtn('#cg-prev', st.p <= 1); R.pgBtn('#cg-next', st.p >= pages_);
        $('#cg-prev').addEventListener('click', function (e) { e.preventDefault(); if (st.p > 1) R.go(url({ p: st.p - 1 })); });
        $('#cg-next').addEventListener('click', function (e) { e.preventDefault(); if (st.p < pages_) R.go(url({ p: st.p + 1 })); });
      }
    });
  };

  /* ------------------------- página do item (UGC) --------------------- */
  pages.item = function (me) {
    var m = location.pathname.match(/\/catalog\/(\d+)/);
    var id = m ? Number(m[1]) : (Number(new URLSearchParams(location.search).get('id')) || 0);
    function notFound() {
      $('#it-loading').hidden = true; $('#it-nf').hidden = false;
      document.title = 'Page Not Found - Renovu';
      $('#it-nf').innerHTML = R.notFoundHtml();
      var back = $('#nf-back'); if (back) back.addEventListener('click', function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } });
    }
    if (!id) return notFound();
    client.from('ugc_items').select('id,name,description,kind,price,thumb,mesh,texture,creator_id,creator_name,sold,created_at,updated_at,comments_on,limited,stock,sale_ends').eq('id', id).maybeSingle().then(function (r0) { return r0.error ? client.from('ugc_items').select('id,name,description,kind,price,thumb,mesh,texture,creator_id,creator_name,sold,created_at,updated_at,comments_on').eq('id', id).maybeSingle() : r0; }).then(function (r) {
      if (r.error || !r.data) return notFound();
      var it = r.data, viewer = null;
      try { if (m === null) history.replaceState(null, '', '/catalog/' + it.id); } catch (e) {}
      document.title = it.name + ' - Renovu';
      $('#it-loading').hidden = true; $('#it-main').hidden = false;
      $('#it-name').textContent = it.name;
      $('#it-sub').textContent = R.isCloth(it.kind) ? (UGC.KINDS[it.kind] || 'Clothing') + ' / Clothing' : (UGC.KINDS[it.kind] || 'Accessory') + ' / UGC Item';
      $('#it-creator').textContent = it.creator_name; $('#it-creator').insertAdjacentHTML('afterend', R.vb(it.creator_name));
      $('#it-creator').href = '/users?id=' + 0;
      client.from('profiles').select('user_number').eq('id', it.creator_id).maybeSingle().then(function (c) {
        if (c.data) $('#it-creator').href = R.userUrl(c.data.user_number);
      });
      $('#it-created').textContent = R.fmtDate(it.created_at); $('#it-updated').textContent = R.fmtDate(it.updated_at);
      $('#it-desc').textContent = it.description || '';
      $('#it-price').innerHTML = R.itemPrice(it);
      var sv = R.saleInfo(it), li = [];
      if (it.limited === 'limited') li.push('<b>Limited</b> &ndash; once it goes off sale, it will not come back.');
      if (it.limited === 'unique') li.push('<b>Limited Unique</b> &ndash; every copy has its own serial number.');
      if (sv.left !== null) li.push(sv.soldOut ? 'Sold Out' : 'Remaining: <b>' + sv.left.toLocaleString() + '</b> of ' + Number(it.stock).toLocaleString());
      if (sv.endsIn !== null) li.push('<span class="red">Off sale in <b>' + R.durText(sv.endsIn) + '</b></span>');
      else if (sv.ended) li.push('Went off sale on ' + R.fmtDate(new Date(sv.endsAt).toISOString()));
      $('#it-lim-info').innerHTML = li.join('<br>');
      function addLim() { var v = $('#it-view'); if (v && !$('.it-lim', v)) v.insertAdjacentHTML('beforeend', R.limImg(it, 'it-lim')); }
      addLim();
      function sold() { $('#it-sold').textContent = '( ' + Number(it.sold || 0).toLocaleString() + ' Sold)'; }
      sold();

      // 3D (arraste para girar); se o navegador não tiver WebGL, usa a miniatura
      var canvas = $('#it-canvas');
      function fallback() { $('#it-view').innerHTML = '<img src="' + R.esc(it.thumb) + '" alt="">'; addLim(); }
      try {
        if (R.isCloth(it.kind)) {                         // roupa: manequim vestido
          UGC.loadImage(it.texture).then(function (img) {
            viewer = Noob3D.create(canvas, { view: Noob3D.CLOTH_VIEWS[it.kind] || Noob3D.CLOTH_VIEW, pose: Noob3D.CLOTH_POSE, mannequin: true });
            if (!viewer) throw new Error('nogl');
            viewer.ready.then(function () { var o = {}; o[it.kind] = img; viewer.setClothing(o); }, fallback);
            var dr = false, lx = 0;
            canvas.style.touchAction = 'none'; canvas.style.cursor = 'grab';
            canvas.addEventListener('pointerdown', function (e) { dr = true; lx = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
            canvas.addEventListener('pointermove', function (e) { if (dr) { viewer.setYaw(viewer.getYaw() + (e.clientX - lx) * 0.6); lx = e.clientX; } });
            canvas.addEventListener('pointerup', function () { dr = false; });
            canvas.addEventListener('pointercancel', function () { dr = false; });
          }).catch(fallback);
        } else {
          var u = UGC.unpack(it.mesh);
          (it.texture ? UGC.loadImage(it.texture) : Promise.resolve(null)).catch(function () { return null; }).then(function (img) {
            viewer = UGC.createItemView(canvas, u, img, { drag: true, kind: it.kind });
            if (!viewer) throw new Error('nogl');
          }).catch(fallback);
        }
      } catch (e) { fallback(); }

      // comprar
      var act = $('#it-action'), err = $('#it-err');
      function owned(serial) { act.innerHTML = '<div class="it-own">You own this item.' + (serial ? ' <span class="it-serial">Serial #' + serial + (it.stock ? ' of ' + Number(it.stock).toLocaleString() : '') + '</span>' : '') + '</div>'; }
      client.from('inventory').select('item_id,serial').eq('user_id', me.id).eq('item_id', it.id).maybeSingle().then(function (o0) {
        return o0.error ? client.from('inventory').select('item_id').eq('user_id', me.id).eq('item_id', it.id).maybeSingle() : o0;
      }).then(function (o) {
        if (o.data) return owned(o.data.serial);
        if (sv.soldOut) { act.innerHTML = '<div class="it-own off">This item is sold out.</div>'; return; }
        if (sv.ended) { act.innerHTML = '<div class="it-own off">This item is no longer on sale.</div>'; return; }
        if (it.price === null || it.price === undefined) { act.innerHTML = '<div class="it-own off">This item is off sale.</div>'; return; }
        act.innerHTML = '<button type="button" class="it-btn" id="it-buy-btn">' + (Number(it.price) === 0 ? 'Get' : 'Buy with R$') + '</button>';
        $('#it-buy-btn').addEventListener('click', function () {
          var b = $('#it-buy-btn'), price = Number(it.price), have = Number(R.me && R.me.robux) || 0, free = price === 0;
          if (!free && have < price) { R.modal({ title: 'Insufficient Robux', body: 'You need ' + (price - have).toLocaleString() + ' more Robux to buy this item.', cancel: null }); return; }
          R.modal({
            title: free ? 'Get Item' : 'Buy Item', thumb: it.thumb, ok: free ? 'Get Now' : 'Buy Now',
            body: 'Would you like to ' + (free ? 'get' : 'buy') + ' "' + it.name + '"' + (it.creator_name ? ' from ' + it.creator_name : '') + (free ? ' for free?' : ' for R$ ' + price.toLocaleString() + '?'),
            note: free ? '' : 'Your balance after this transaction will be R$ ' + (have - price).toLocaleString() + '.'
          }).then(function (yes) {
            if (!yes) return;
            b.disabled = true; err.hidden = true;
            client.rpc('buy_item', { p_item: it.id }).then(function (res) {
              if (res.error) { err.textContent = res.error.message; err.hidden = false; b.disabled = false; return; }
              it.sold = (it.sold || 0) + 1; sold(); owned(it.limited === 'unique' ? it.sold : null);
              var left = Number(res.data); if (isFinite(left)) {
                R.me.robux = left;
                var c = $('#pop-robux'); if (c) { c.textContent = left.toLocaleString() + ' Robux'; var n = c.parentNode.querySelector('.cnt'); if (n) n.textContent = left.toLocaleString(); }
              }
              R.modal({ title: 'Purchase Complete!', thumb: it.thumb, body: 'You have successfully ' + (free ? 'got' : 'bought') + ' "' + it.name + '".', ok: 'Customize', cancel: 'Continue' }).then(function (go) { if (go) R.go('/avatar'); });
            });
          });
        });
      });

      // abas
      var pane = $('#it-pane');
      function tab(t) {
        $$('#it-tabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-t') === t); });
        if (t === 'com') { pane.innerHTML = '<div class="it-empty">' + (it.comments_on ? 'No comments yet.' : 'Comments are turned off for this item.') + '</div>'; return; }
        pane.innerHTML = '<div class="it-empty">' + R.spin() + '</div>';
        if (t === 'own') {
          client.rpc('item_owners', { p_item: it.id }).then(function (o) {
            var list = o.data || [];
            pane.innerHTML = list.length ? '<div class="it-owners">' + list.map(function (u) {
              return '<a class="friend" href="' + R.userUrl(u.user_number) + '"><span class="avatar-circle mid"><img src="/assets/noob/noob-body.png" alt=""></span><span>' + R.esc(u.username) + '</span>' + (u.serial ? '<small class="it-serial">#' + u.serial + '</small>' : '') + '</a>';
            }).join('') + '</div>' : '<div class="it-empty">No owners yet.</div>';
          });
          return;
        }
        client.from('ugc_items').select('id,name,price,thumb,creator_name,created_at,limited,stock,sold,sale_ends').not('price', 'is', null).neq('id', it.id).order('created_at', { ascending: false }).limit(8).then(function (o0) {
          return o0.error ? client.from('ugc_items').select('id,name,price,thumb,creator_name,created_at').not('price', 'is', null).neq('id', it.id).order('created_at', { ascending: false }).limit(8) : o0;
        }).then(function (o) {
          var list = o.data || [];
          pane.innerHTML = list.length ? '<ul class="hlist item-cards cg-rec">' + list.map(function (x) { return R.tileHtml(x, true); }).join('') + '</ul>' : '<div class="it-empty">No other items yet.</div>';
        });
      }
      $$('#it-tabs button').forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-t')); }); });
      tab('rec');
    });
  };

  pages.develop = function (me) {
    $$('[data-me-name]').forEach(function (n) { n.textContent = me.username; });
    var isRenovu = /^renovu$/i.test(me.username || '');   // UGC 3D: só a conta Renovu (o banco também só aceita ela). Roupas: todos.
    if (isRenovu && window.UGC) $('#dev-ugc-link').hidden = false;
    var started = {}, creator = null, ugc = null, cfg = null, layout = $('.dev-layout');
    var PANES = ['dev-list', 'dev-empty', 'ugc-pane', 'cr-pane', 'cfg'];
    function show(id) {
      PANES.forEach(function (p) { $('#' + p).hidden = p !== id; });
      $('#dev-title').hidden = id === 'cr-pane' || id === 'cfg';
      $('#dev-create').hidden = id !== 'dev-list';
      layout.classList.toggle('cfg-mode', id === 'cfg');
    }
    function gearMenus(box) {
      $$('.cr-gear .gear-btn', box).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var menu = b.parentNode.querySelector('.cr-menu'), open = menu.hidden;
          $$('.cr-menu').forEach(function (m) { m.hidden = true; });
          menu.hidden = !open;
        });
      });
    }
    document.addEventListener('click', function () { $$('.cr-menu').forEach(function (m) { m.hidden = true; }); });

    // redesenha a miniatura de cada item com o enquadramento atual (ângulo por tipo) e grava
    function refreshThumbs(box, rows) {
      var btn = $('.cr-refresh .btn-control-sm', box), out = $('.cr-refresh-msg', box), busy = false;
      btn.addEventListener('click', function () {
        if (busy || !window.UGC || !window.Noob3D) return; busy = true; btn.disabled = true;
        var n = 0, bad = 0;
        (function next(i) {
          if (i >= rows.length) { busy = false; btn.disabled = false; out.textContent = bad ? 'Done, but ' + bad + ' failed (is supabase/thumbs.sql applied?).' : 'Done. ' + n + ' updated.'; return; }
          var it = rows[i]; out.textContent = 'Updating ' + (i + 1) + ' of ' + rows.length + '…';
          client.from('ugc_items').select('kind,mesh,texture').eq('id', it.id).maybeSingle().then(function (r) {
            if (r.error || !r.data) throw new Error('read');
            var d = r.data;
            return UGC.loadImage(d.texture).then(function (im) {
              return R.isCloth(d.kind) ? UGC.clothThumb(d.kind, im, 256) : UGC.thumb(UGC.unpack(d.mesh), im, 256, d.kind);
            });
          }).then(function (th) {
            if (!th) throw new Error('draw');
            return client.rpc('set_ugc_thumb', { p_id: it.id, p_thumb: th }).then(function (res) {
              if (res.error) throw new Error('save');
              n++; var img = $('.cr-item[data-id="' + it.id + '"] .cr-th img', box); if (img) img.src = th;
            });
          }).catch(function () { bad++; }).then(function () { next(i + 1); });
        })(0);
      });
    }

    /* lista "My items": miniatura, nome, data e engrenagem (Configure / Delete) */
    function limLine(it) {
      var sv = R.saleInfo(it), a = [];
      if (it.limited === 'limited') a.push('<b>Limited</b>');
      if (it.limited === 'unique') a.push('<b>Limited Unique</b> &middot; ' + Number(it.sold || 0) + ' of ' + Number(it.stock || 0).toLocaleString() + ' sold');
      if (sv.endsIn !== null) a.push('<span class="red">Off sale in ' + R.durText(sv.endsIn) + '</span>'); else if (sv.ended) a.push('Sale ended');
      return a.length ? '<div class="cr-lim">' + a.join(' &middot; ') + '</div>' : '';
    }
    function itemList(box, kinds) {
      box.innerHTML = '<div class="cr-empty">' + R.spin() + '</div>';
      function q(cols) { return client.from('ugc_items').select(cols).eq('creator_id', me.id).in('kind', kinds).order('created_at', { ascending: false }); }
      var fell = false, fmsg = '';
      return q('id,name,kind,thumb,created_at,price,limited,stock,sale_ends,sold').then(function (r0) { if (r0.error) { fell = true; fmsg = r0.error.message; if (window.console) console.warn('Limited columns:', r0.error.message); return q('id,name,kind,thumb,created_at,price'); } return r0; }).then(function (r) {
        if (r.error) { box.innerHTML = '<div class="cr-empty">Could not load your items. Run supabase/creator.sql in Supabase.</div>'; return; }
        var rows = r.data || [];
        if (!rows.length) { box.innerHTML = '<div class="cr-empty">Nothing created yet.</div>'; return; }
        box.innerHTML = rows.map(function (it) {
          return '<div class="cr-item" data-id="' + it.id + '">' +
            '<a class="cr-th" href="' + R.itemUrl(it.id) + '"><img src="' + R.esc(it.thumb) + '" alt="">' + R.limImg(it, 'cg-lim') + '</a>' +
            '<div class="cr-info"><a href="' + R.itemUrl(it.id) + '">' + R.esc(it.name) + '</a>' +
            '<div class="cr-date">Created: ' + R.fmtDate(it.created_at) + '</div>' +
            '<div class="cr-price">' + R.itemPrice(it) + '</div>' + limLine(it) + '</div>' +
            '<div class="cr-gear"><button type="button" class="gear-btn" aria-label="Options" aria-haspopup="true">&#9881; &#9662;</button>' +
            '<div class="cr-menu" hidden><a href="#" data-act="cfg">Configure</a><a href="#" data-act="del">Delete</a></div></div></div>';
        }).join('');
        box.insertAdjacentHTML('afterbegin', '<div class="cr-refresh"><button type="button" class="btn-control-sm">Refresh thumbnails</button> <span class="cr-refresh-msg"></span></div>');
        if (fell) R.sqlNote(box, fmsg);
        refreshThumbs(box, rows);
        gearMenus(box);
        $$('.cr-menu a', box).forEach(function (a) {
          a.addEventListener('click', function (e) {
            e.preventDefault();
            var row = a.closest('.cr-item'), id = Number(row.getAttribute('data-id')), it = rows.filter(function (x) { return x.id === id; })[0];
            a.parentNode.hidden = true;
            if (a.getAttribute('data-act') === 'cfg') return cfg.open(id, box.id === 'ugc-list' ? 'ugc-pane' : 'cr-pane');
            R.modal({ title: 'Delete Item', body: 'Delete "' + it.name + '" forever?\nIt disappears from the catalog and from everyone\'s inventory. This cannot be undone.', ok: 'Delete', kind: 'danger' }).then(function (yes) {
              if (!yes) return;
              client.rpc('delete_ugc', { p_id: id }).then(function (res) {
                if (res.error) return R.modal({ title: 'Error', body: res.error.message, cancel: null });
                row.parentNode.removeChild(row);
                if (!$('.cr-item', box)) box.innerHTML = '<div class="cr-empty">Nothing created yet.</div>';
              });
            });
          });
        });
      });
    }

    $$('.dev-menu a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        $$('.dev-menu a').forEach(function (x) { x.classList.remove('active'); });
        a.classList.add('active');
        var kind = a.getAttribute('data-cloth'), isUgc = a.id === 'dev-ugc-link', isGames = a.textContent === 'Games';
        $('#dev-title').textContent = isUgc ? 'Create UGC' : a.textContent;
        if (kind && window.UGC) { show('cr-pane'); if (!creator) creator = initCreator(); creator.open(kind); return; }
        if (isUgc) { show('ugc-pane'); if (!ugc) ugc = initUGC(me, itemList); else ugc.list(); return; }
        show(isGames ? 'dev-list' : 'dev-empty');
      });
    });

    /* ---------------- Shirts / T-Shirts / Pants ---------------- */
    function initCreator() {
      var kind = 'shirt', img = null, norm = null, viewer = null, busy = false;
      var HELP = {
        shirt: 'Download the template, paint your shirt on it (torso + both arms) and save it as a .png with transparency. Then pick the image, name it and press Upload.',
        pants: 'Download the template, paint your pants on it (torso + both legs) and save it as a .png with transparency. Then pick the image, name it and press Upload.',
        tshirt: 'A T-Shirt is a square picture printed on the chest. Use a .png with transparency (128×128 or bigger), name it and press Upload.'
      };
      function msg(t, bad) { var m = $('#cr-msg'); m.hidden = !t; m.className = 'ugc-msg' + (bad ? ' bad' : ''); m.innerHTML = t || ''; }
      function ready() { return !!norm && !UGC.nameProblem($('#cr-name').value) && !busy; }
      function paint() { $('#cr-upload').disabled = !ready(); }
      function preview() {
        var box = $('#cr-prev'); box.hidden = !norm;
        if (!norm) return;
        if (!viewer) {
          var c = $('#cr-canvas');
          viewer = Noob3D.create(c, { view: Noob3D.CLOTH_VIEW, pose: Noob3D.CLOTH_POSE, mannequin: true });
          if (!viewer) { box.hidden = true; return; }
          var dr = false, lx = 0;
          c.addEventListener('pointerdown', function (e) { dr = true; lx = e.clientX; try { c.setPointerCapture(e.pointerId); } catch (x) {} });
          c.addEventListener('pointermove', function (e) { if (dr) { viewer.setYaw(viewer.getYaw() + (e.clientX - lx) * 0.6); lx = e.clientX; } });
          c.addEventListener('pointerup', function () { dr = false; }); c.addEventListener('pointercancel', function () { dr = false; });
        }
        var v = viewer; v.ready.then(function () { var o = {}; o[kind] = norm.canvas; v.setClothing(o); });
      }
      function reset() {
        img = null; norm = null; $('#cr-file').value = ''; $('#cr-name').value = ''; msg(''); paint();
        $('#cr-prev').hidden = true;
        if (viewer) { var v = viewer; v.ready.then(function () { v.setClothing({}); }); }
      }
      function open(k) {
        kind = k;
        var label = UGC.CLOTH[k];
        $('#cr-h').textContent = k === 'pants' ? 'Create Pants' : 'Create a ' + label;
        $('#cr-namelbl').textContent = label + ' Name:';
        var t = $('#cr-tpl'); t.href = k === 'tshirt' ? '/assets/templates/tshirt-template.png' : '/assets/templates/clothing-template.png';
        t.setAttribute('download', k === 'tshirt' ? 'renovu-tshirt-template.png' : 'renovu-clothing-template.png');
        $('#cr-help').textContent = HELP[k]; $('#cr-help').hidden = true;
        reset();
        itemList($('#cr-list'), [k]);
      }
      $('#cr-how').addEventListener('click', function (e) { e.preventDefault(); $('#cr-help').hidden = !$('#cr-help').hidden; });
      $('#cr-name').addEventListener('input', paint);
      $('#cr-file').addEventListener('change', function () {
        var f = this.files && this.files[0]; img = null; norm = null; msg('');
        if (!f) { preview(); return paint(); }
        if (!/^image\/(png|jpeg)$/.test(f.type)) { msg('Use a .png or .jpg image.', true); this.value = ''; preview(); return paint(); }
        if (f.size > UGC.LIMITS.texBytes) { msg('The image is larger than 2 MB.', true); this.value = ''; preview(); return paint(); }
        UGC.loadImage(URL.createObjectURL(f)).then(function (im) {
          img = im; norm = UGC.normalizeCloth(kind, im);
          if (!$('#cr-name').value) { $('#cr-name').value = f.name.replace(/\.[^.]+$/, '').replace(/[^\w \-'.!&()]+/g, ' ').trim().slice(0, 50); }
          if (norm.log.length) msg(norm.log.join(' '));
          preview(); paint();
        }).catch(function (x) { msg(x.message, true); paint(); });
      });
      $('#cr-upload').addEventListener('click', function () {
        if (!ready()) return;
        busy = true; paint(); msg('Uploading&hellip;');
        var name = $('#cr-name').value.trim(), url = UGC.textureToDataURL(norm.canvas);
        UGC.clothThumb(kind, norm.canvas, 256).then(function (th) {
          if (!th) throw new Error('Could not draw the thumbnail (WebGL is needed).');
          return client.rpc('create_ugc', { p_name: name, p_description: '', p_kind: kind, p_price: null, p_thumb: th, p_mesh: {}, p_texture: url, p_script: null });
        }).then(function (r) {
          busy = false;
          if (r.error) { msg(R.esc(r.error.message), true); return paint(); }
          reset();
          msg('Uploaded! It is in your inventory and <b>Off Sale</b>. Use the gear &rarr; Configure to set a price.');
          itemList($('#cr-list'), [kind]);
        }).catch(function (x) { busy = false; msg(R.esc(x.message || 'Upload failed.'), true); paint(); });
      });
      return { open: open };
    }

    /* ---------------- Configure ---------------- */
    cfg = (function () {
      var GENRES = ['All', 'Fighting', 'Sports', 'Building', 'TownAndCity', 'Horror', 'Comedy', 'FPS', 'Medieval', 'Naval', 'Western', 'RPG', 'SciFi', 'Adventure', 'Military', 'Skatepark'];
      var item = null, from = 'cr-pane', viewer = null, scriptLoaded = false;
      function msg(t, bad) { var m = $('#cfg-msg'); m.hidden = !t; m.className = 'ugc-msg' + (bad ? ' bad' : ''); m.textContent = t || ''; }
      function genres() { return $$('#cfg-genres input').filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); }
      function money() {
        var raw = $('#cfg-price').value, sell = $('#cfg-sell').checked, p = Number(raw);
        $('#cfg-price').disabled = !sell;
        if (!sell || raw === '' || !isFinite(p) || p < 0) { $('#cfg-fee').textContent = ' -'; $('#cfg-earn').textContent = ' -'; return; }
        var fee = p === 0 ? 0 : Math.max(1, Math.floor(p * 0.3));
        $('#cfg-fee').textContent = ' ' + fee.toLocaleString(); $('#cfg-earn').textContent = ' ' + (p - fee).toLocaleString();
      }
      // Limited / Limited Unique (só a conta Renovu, só antes da 1ª venda) e "sai de venda em X dias"
      var hasLim = false;
      function limOpen() {
        var isR = /^renovu$/i.test(me.username || ''), sv = R.saleInfo(item);
        hasLim = item.limited !== undefined;                                   // o SQL novo já foi rodado?
        $('#cfg-sale-box').hidden = !hasLim;
        $('#cfg-lim-box').hidden = !isR;
        var cur = item.limited || 'none', locked = Number(item.sold || 0) > 0;
        $$('input[name="cfg-lim"]').forEach(function (r) { r.checked = r.value === cur; r.disabled = locked; });
        $('#cfg-stock').value = item.stock || ''; $('#cfg-stock').disabled = locked;
        $('#cfg-stock-row').hidden = cur !== 'unique';
        $('#cfg-lim-note').textContent = locked ? 'This item already has sales, so its collectible type is locked.' : 'Can only be changed before the first sale.';
        $('#cfg-days').value = '';
        $('#cfg-days-note').textContent = sv.endsIn !== null ? 'Currently ends in ' + R.durText(sv.endsIn) + '. Type a new number to change it, or 0 to remove the end date.'
          : sv.ended ? 'The sale ended on ' + R.fmtDate(new Date(sv.endsAt).toISOString()) + '. Type a number to open it again.' : 'No end date set.';
      }
      function close() {
        if (viewer) { try { viewer.destroy(); } catch (e) {} viewer = null; }
        item = null; show(from);
        if (from === 'ugc-pane') { if (ugc) ugc.list(); } else if (creator) creator.open($('.dev-menu a.active').getAttribute('data-cloth') || 'shirt');
      }
      function drag(c) {
        var dr = false, lx = 0;
        c.style.touchAction = 'none'; c.style.cursor = 'grab';
        c.addEventListener('pointerdown', function (e) { dr = true; lx = e.clientX; try { c.setPointerCapture(e.pointerId); } catch (x) {} });
        c.addEventListener('pointermove', function (e) { if (dr && viewer) { viewer.setYaw(viewer.getYaw() + (e.clientX - lx) * 0.6); lx = e.clientX; } });
        c.addEventListener('pointerup', function () { dr = false; }); c.addEventListener('pointercancel', function () { dr = false; });
      }
      function open(id, fromPane) {
        from = fromPane; msg('');
        show('cfg');
        client.from('ugc_items').select('id,name,description,kind,price,thumb,mesh,texture,comments_on,genres,limited,stock,sale_ends,sold').eq('id', id).eq('creator_id', me.id).maybeSingle().then(function (r0) {
          return r0.error ? client.from('ugc_items').select('id,name,description,kind,price,thumb,mesh,texture,comments_on,genres').eq('id', id).eq('creator_id', me.id).maybeSingle() : r0;
        }).then(function (r) {
          if (r.error || !r.data) { show(from); return R.modal({ title: 'Item Not Found', body: 'This item could not be found.', cancel: null }); }
          item = r.data;
          var label = UGC.KINDS[item.kind] || 'Item', cloth = R.isCloth(item.kind);
          $('#cfg-title').textContent = 'Configure ' + label;
          $('#cfg-genre-p').textContent = 'Classify your ' + label + ' to help people find it.';
          $('#cfg-name').value = item.name; $('#cfg-desc').value = item.description || '';
          var sell = item.price !== null && item.price !== undefined;
          $('#cfg-sell').checked = sell; $('#cfg-price').value = sell ? item.price : ''; money();
          $('#cfg-comments').checked = !!item.comments_on;
          limOpen();
          var g = item.genres && item.genres.length ? item.genres : ['all'];
          $('#cfg-genres').innerHTML = GENRES.map(function (n) {
            var v = n.toLowerCase();
            return '<label><input type="checkbox" value="' + v + '"' + (g.indexOf(v) >= 0 ? ' checked' : '') + '> ' + n + '</label>';
          }).join('');
          $$('#cfg-genres input').forEach(function (c) {
            c.addEventListener('change', function () {
              if (c.value === 'all' && c.checked) $$('#cfg-genres input').forEach(function (o) { if (o !== c) o.checked = false; });
              else if (c.checked) $('#cfg-genres input[value="all"]').checked = false;
              if (!genres().length) $('#cfg-genres input[value="all"]').checked = true;
            });
          });
          // vitrine
          if (viewer) { try { viewer.destroy(); } catch (e) {} viewer = null; }
          var box = $('#cfg-view'); box.innerHTML = '<canvas id="cfg-canvas"></canvas>'; var c = $('#cfg-canvas');
          UGC.loadImage(item.texture).catch(function () { return null; }).then(function (im) {
            if (cloth) {
              viewer = Noob3D.create(c, { view: Noob3D.CLOTH_VIEWS[item.kind] || Noob3D.CLOTH_VIEW, pose: Noob3D.CLOTH_POSE, mannequin: true });
              if (!viewer) throw new Error('nogl');
              var v = viewer; v.ready.then(function () { var o = {}; o[item.kind] = im; v.setClothing(o); });
            } else {
              viewer = UGC.createItemView(c, UGC.unpack(item.mesh), im, { drag: false, kind: item.kind });
              if (!viewer) throw new Error('nogl');
            }
            drag(c);
          }).catch(function () { box.innerHTML = '<img src="' + R.esc(item.thumb) + '" alt="">'; });
          // script (só para itens 3D; só o criador lê)
          scriptLoaded = false; $('#cfg-script-box').hidden = cloth; $('#cfg-script').value = '';
          if (!cloth) client.rpc('my_ugc_script', { p_id: id }).then(function (s) { if (!s.error) { $('#cfg-script').value = s.data || ''; scriptLoaded = true; } });
          window.scrollTo(0, 0);
        });
      }
      $('#cfg-back').addEventListener('click', function (e) { e.preventDefault(); close(); });
      $('#cfg-cancel').addEventListener('click', close);
      $('#cfg-sell').addEventListener('change', function () { if (this.checked && !$('#cfg-price').value) $('#cfg-price').value = ''; money(); if (this.checked) $('#cfg-price').focus(); });
      $('#cfg-price').addEventListener('input', money);
      $$('input[name="cfg-lim"]').forEach(function (r) { r.addEventListener('change', function () { $('#cfg-stock-row').hidden = $('input[name="cfg-lim"]:checked').value !== 'unique'; }); });
      $('#cfg-save').addEventListener('click', function () {
        if (!item) return;
        var name = $('#cfg-name').value, np = UGC.nameProblem(name);
        if (np) return msg('Name: ' + np + '.', true);
        var sell = $('#cfg-sell').checked, raw = $('#cfg-price').value, price = sell && raw !== '' ? Number(raw) : null;
        if (price !== null) { var pp = UGC.priceProblem(raw); if (pp) return msg('Price: ' + pp + '.', true); }
        var limV = null, stockV = null, daysV = null;
        if (hasLim) {
          if (!$('#cfg-lim-box').hidden && !$('input[name="cfg-lim"]').disabled) {
            limV = $('input[name="cfg-lim"]:checked').value; stockV = limV === 'unique' ? Number($('#cfg-stock').value) : null;
            if (limV === 'unique' && !(stockV >= 1 && stockV <= 1000000 && Math.floor(stockV) === stockV)) return msg('Copies: whole number from 1 to 1,000,000.', true);
          }
          var dr = $('#cfg-days').value.trim();
          if (dr !== '') { daysV = Number(dr); if (!(daysV >= 0 && daysV <= 3650 && Math.floor(daysV) === daysV)) return msg('Off sale after: whole number of days from 1 to 3650 (0 removes the date).', true); }
        }
        var b = $('#cfg-save'); b.disabled = true; msg('Saving…');
        client.rpc('update_ugc', {
          p_id: item.id, p_name: name.trim(), p_description: $('#cfg-desc').value.trim(), p_price: price,
          p_comments: $('#cfg-comments').checked, p_genres: genres(), p_script: scriptLoaded ? $('#cfg-script').value : null
        }).then(function (r) {
          if (r.error) return r;
          if (!hasLim || (limV === null && daysV === null)) return r;
          return client.rpc('set_sale_options', { p_id: item.id, p_limited: limV, p_stock: stockV, p_days: daysV });
        }).then(function (r) {
          b.disabled = false;
          if (r.error) return msg(r.error.message, true);
          msg(price === null ? 'Saved. No price set, so this item is Off Sale.' : 'Saved.');
          item.price = price;
          if (limV !== null) { item.limited = limV; item.stock = stockV; }
          if (daysV !== null) { item.sale_ends = daysV === 0 ? null : new Date(Date.now() + daysV * 864e5).toISOString(); }
          limOpen();
        });
      });
      return { open: open };
    })();

    show('dev-list');
  };

  /* ------------------ Create > UGC (somente a conta Renovu) ----------- */
  function initUGC(me, itemList) {
    var st = { mesh: null, embedded: null, img: null, fixed: null, kind: 'hat', adj: Object.assign({}, UGC.ADJ0) }, parts = null, viewer = null, busy = false;
    var VIEWS = {
      front: { yaw: -24, pitch: 10, cy: 1.9, size: 3.6, fov: 28 },
      back: { yaw: 156, pitch: 10, cy: 0.9, size: 5.4, fov: 28 }
    };
    function setMsg(t, bad) { var m = $('#ugc-msg'); m.hidden = !t; m.textContent = t || ''; m.className = 'ugc-msg' + (bad ? ' bad' : ''); }
    function list() { itemList($('#ugc-list'), ['hat', 'hair', 'face', 'neck', 'back']); }
    list();

    Noob3D.preload().then(function (m) { parts = m.bounds; refresh(); });
    var canvas = $('#ugc-canvas');
    viewer = Noob3D.create(canvas, { view: VIEWS.front });
    if (viewer) {
      var drag = false, lx = 0;
      canvas.addEventListener('pointerdown', function (e) { drag = true; lx = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
      canvas.addEventListener('pointermove', function (e) { if (drag) { viewer.setYaw(viewer.getYaw() + (e.clientX - lx) * 0.45); lx = e.clientX; } });
      canvas.addEventListener('pointerup', function () { drag = false; });
      canvas.addEventListener('pointercancel', function () { drag = false; });
    } else { $('#ugc-ph').textContent = 'Your browser has no WebGL, so the preview is off. You can still upload.'; }

    function criteria() {
      var name = $('#ugc-name').value, price = $('#ugc-price').value, tris = st.mesh ? st.mesh.i.length / 3 : 0;
      var np = UGC.nameProblem(name), pp = UGC.priceProblem(price);
      var texOk = !!(st.img || st.embedded);
      return [
        { ok: !np, t: 'Name: 3 to 50 characters', n: np },
        { ok: !pp, t: 'Price: empty (Off Sale) or a whole number up to 1,000,000 R$', n: pp },
        { ok: !!st.mesh, t: 'Model: .obj or .glb up to 4 MB', n: st.mesh ? '' : 'not loaded' },
        { ok: !!st.mesh && tris <= UGC.LIMITS.tris, t: 'Up to ' + UGC.LIMITS.tris.toLocaleString() + ' triangles', n: st.mesh ? tris.toLocaleString() + ' triangles' : '' },
        { ok: !!st.mesh && st.mesh.hasUV, t: 'Model has a UV map', n: '' },
        { ok: texOk, t: 'Texture: .png or .jpg up to 2 MB', n: texOk ? '' : 'not loaded' }
      ];
    }
    function renderCriteria() {
      var c = criteria(), all = true;
      $('#ugc-criteria').innerHTML = c.map(function (x) {
        if (!x.ok) all = false;
        return '<li class="' + (x.ok ? 'ok' : 'no') + '"><i>' + (x.ok ? '✓' : '✗') + '</i><span>' + R.esc(x.t) + (x.n ? ' <em>(' + R.esc(x.n) + ')</em>' : '') + '</span></li>';
      }).join('');
      $('#ugc-upload').disabled = !all || busy;
    }
    function refresh() {
      renderCriteria();
      var has = !!(st.mesh && parts);
      $('#ugc-ph').hidden = has || !viewer;
      if (!viewer || !parts) return;
      if (!st.mesh) { viewer.setAccessories([]); $('#ugc-fitlog').hidden = true; return; }
      var f;
      try { f = UGC.fit(st.mesh, st.kind, parts, st.fixed, adjArg()); } catch (x) { setMsg(x.message, true); return; }
      var fl = $('#ugc-fitlog'); fl.hidden = false;
      fl.innerHTML = '<b>Auto-fit</b><ul>' + (f.notes.length ? f.notes : ['The item already faced the right way.']).concat(['Sized and placed on the ' + (st.kind === 'back' || st.kind === 'neck' ? 'body' : 'head') + '.']).map(function (x) { return '<li>' + R.esc(x) + '</li>'; }).join('') + '</ul>';
      viewer.setAccessories([{ v: f.v, i: f.i, tex: st.fixed ? st.fixed.canvas : st.img, kind: st.kind, rep: f.rep }]);
    }
    // ajuste manual: sliders (tamanho em %, ângulos em graus, posição em 1/100 da largura da cabeça)
    function adjArg() { var a = st.adj; return { auto: a.auto, size: a.size, yaw: a.yaw, pitch: a.pitch, roll: a.roll, flip: a.flip, x: a.x * 0.012, y: a.y * 0.012, z: a.z * 0.012 }; }
    function adjPaint() {
      $$('#ugc-adj input[type=range]').forEach(function (r) {
        var k = r.getAttribute('data-k'), v = k === 'size' ? Math.round(st.adj.size * 100) : st.adj[k];
        r.value = v; var o = r.parentNode.querySelector('output');
        o.textContent = k === 'size' ? v + '%' : (k === 'yaw' || k === 'pitch' || k === 'roll') ? v + '\u00b0' : v;
      });
      $('#adj-auto').checked = st.adj.auto; $('#adj-flip').classList.toggle('on', st.adj.flip);
    }
    function adjReset() { st.adj = Object.assign({}, UGC.ADJ0); adjPaint(); }
    $$('#ugc-adj input[type=range]').forEach(function (r) {
      r.addEventListener('input', function () {
        var k = r.getAttribute('data-k'), v = Number(r.value);
        st.adj[k] = k === 'size' ? v / 100 : v; adjPaint(); refresh();
      });
    });
    $('#adj-auto').addEventListener('change', function () { st.adj.auto = this.checked; adjPaint(); refresh(); });
    $('#adj-flip').addEventListener('click', function () { st.adj.flip = !st.adj.flip; adjPaint(); refresh(); });
    $('#adj-r90').addEventListener('click', function () { var y = st.adj.yaw + 90; st.adj.yaw = y > 180 ? y - 360 : y; adjPaint(); refresh(); });
    $('#adj-reset').addEventListener('click', function () { adjReset(); refresh(); });
    function setView() {
      var V = st.kind === 'back' ? VIEWS.back : VIEWS.front;
      if (viewer) { Object.keys(V).forEach(function (k) { viewer.view[k] = V[k]; }); viewer.setYaw(V.yaw, true); }
    }
    // Adjust Texture: DESLIGADO = textura do jeito que veio. LIGADO = olha o modelo + a textura e coloca certo.
    st.adjTex = false; st.uvOps = [];
    function doFix(silent) {
      if (!st.mesh || !st.img) { if (!silent) setMsg('Load a model and a texture first.', true); return null; }
      st.fixed = UGC.fixTexture(st.img, st.mesh, st.uvOps);
      var l = $('#ugc-fixlog'); l.hidden = false;
      l.innerHTML = '<b>Adjust Texture</b><ul>' + st.fixed.log.map(function (x) { return '<li>' + R.esc(x) + '</li>'; }).join('') + '</ul>' +
        '<div class="ugc-uv"><span>Texture with the item\u2019s UV map on top (blue lines). They should sit on the colored parts:</span></div>';
      try { l.querySelector('.ugc-uv').appendChild(UGC.uvPreview(st.fixed.canvas, st.mesh, 240)); } catch (e) {}
      setMsg('');
      refresh();
      return st.fixed;
    }
    function applyTex() {                                   // chamado quando o arquivo muda ou o botão liga/desliga
      if (!st.mesh || !st.img) { st.fixed = null; $('#ugc-fixlog').hidden = true; return refresh(); }
      if (st.adjTex) return doFix(true);
      st.fixed = UGC.rawTexture(st.img, st.mesh); $('#ugc-fixlog').hidden = true; setMsg(''); refresh();
    }
    function texFor() { return st.fixed || (st.adjTex ? doFix(true) : UGC.rawTexture(st.img, st.mesh)); }
    $('#ugc-adjtex').addEventListener('click', function () {
      st.adjTex = !st.adjTex;
      this.classList.toggle('on', st.adjTex); this.setAttribute('aria-checked', st.adjTex ? 'true' : 'false');
      this.querySelector('em').textContent = st.adjTex ? 'ON' : 'OFF';
      $('#ugc-uvtools').hidden = !st.adjTex;
      if (st.mesh && st.img) applyTex();
    });
    $$('#ugc-uvtools [data-uvop]').forEach(function (b) {
      b.addEventListener('click', function () {
        var o = Number(b.getAttribute('data-uvop')); if (o) st.uvOps.push(o); else st.uvOps = [];
        if (st.mesh && st.img && st.adjTex) doFix(true);
      });
    });

    $$('input[name="ugc-lim"]').forEach(function (r) { r.addEventListener('change', function () { $('#ugc-stock-row').hidden = $('input[name="ugc-lim"]:checked').value !== 'unique'; }); });
    $('#ugc-kind').addEventListener('change', function () { st.kind = this.value; $('#ugc-kind-hint').hidden = true; setView(); refresh(); });
    // a plataforma olha a forma do modelo e sugere o tipo certo (o ângulo da foto e o encaixe dependem dele)
    function hintKind(mesh) {
      var h = $('#ugc-kind-hint'); h.hidden = true;
      var g = mesh && UGC.guessKind(mesh);
      if (!g || g === st.kind) return;
      h.innerHTML = 'This model looks like a <b>' + R.esc(UGC.KINDS[g] || g) + '</b>. <a href="#" id="ugc-kind-use">Use it</a>'; h.hidden = false;
      $('#ugc-kind-use').addEventListener('click', function (e) { e.preventDefault(); $('#ugc-kind').value = g; st.kind = g; h.hidden = true; setView(); refresh(); });
    }
    $('#ugc-name').addEventListener('input', renderCriteria);
    $('#ugc-price').addEventListener('input', renderCriteria);

    function useEmbedded() {
      UGC.loadImage(URL.createObjectURL(st.embedded)).then(function (im) { st.img = im; $('#ugc-tex-info').textContent = 'Using the texture inside the .glb'; applyTex(); });
    }
    $('#ugc-model').addEventListener('change', function () {
      var f = this.files && this.files[0]; st.mesh = null; st.embedded = null; st.fixed = null; st.uvOps = []; $('#ugc-fixlog').hidden = true; adjReset();
      if (st.imgEmb) { st.img = null; st.imgEmb = false; $('#ugc-tex-info').textContent = ''; }
      $('#ugc-model-info').textContent = ''; $('#ugc-kind-hint').hidden = true;
      if (!f) return refresh();
      UGC.loadModelFile(f).then(function (r) {
        st.mesh = r.mesh; st.embedded = r.embedded; hintKind(r.mesh);
        $('#ugc-model-info').textContent = f.name + ' – ' + (r.mesh.i.length / 3).toLocaleString() + ' triangles';
        setMsg('');
        if (r.embedded && !st.img) { st.imgEmb = true; return useEmbedded(); }
        if (st.img) return applyTex();
        refresh();
      }).catch(function (e) { setMsg(e.message, true); $('#ugc-model').value = ''; refresh(); });
    });
    $('#ugc-tex').addEventListener('change', function () {
      var f = this.files && this.files[0]; st.fixed = null; st.img = null; st.imgEmb = false;
      $('#ugc-tex-info').textContent = ''; $('#ugc-fixlog').hidden = true;
      if (!f) { if (st.embedded) { st.imgEmb = true; return useEmbedded(); } return refresh(); }
      if (!/^image\/(png|jpeg)$/.test(f.type)) { setMsg('Use a .png or .jpg texture.', true); this.value = ''; return refresh(); }
      if (f.size > UGC.LIMITS.texBytes) { setMsg('Texture is larger than 2 MB.', true); this.value = ''; return refresh(); }
      UGC.loadImage(URL.createObjectURL(f)).then(function (im) {
        st.img = im; $('#ugc-tex-info').textContent = f.name + ' – ' + im.naturalWidth + '×' + im.naturalHeight;
        setMsg(''); applyTex();
      }).catch(function (e) { setMsg(e.message, true); refresh(); });
    });

    $('#ugc-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy || !parts) return;
      var c = criteria(); if (c.some(function (x) { return !x.ok; })) return setMsg('Fix the items marked with ✗ first.', true);
      var limV = $('input[name="ugc-lim"]:checked').value, stockV = limV === 'unique' ? Number($('#ugc-stock').value) : null, dRaw = $('#ugc-days').value.trim(), daysV = dRaw === '' ? null : Number(dRaw);
      if (limV === 'unique' && !(stockV >= 1 && stockV <= 1000000 && Math.floor(stockV) === stockV)) return setMsg('Copies: whole number from 1 to 1,000,000.', true);
      if (daysV !== null && !(daysV >= 1 && daysV <= 3650 && Math.floor(daysV) === daysV)) return setMsg('Off sale after: whole number of days from 1 to 3650.', true);
      busy = true; renderCriteria(); setMsg('Fixing the texture and fitting the item to the character…');
      setTimeout(function () {
        try {
          var fx = texFor();
          var f = UGC.fit(st.mesh, st.kind, parts, fx, adjArg());     // automático + o que você ajustou
          var texUrl = UGC.textureToDataURL(fx.canvas);
          var th = UGC.thumb(f, fx.canvas, 256, st.kind);
          if (!th) throw new Error('Could not draw the item thumbnail (WebGL is needed).');
          setMsg('Uploading…');
          client.rpc('create_ugc', {
            p_name: $('#ugc-name').value.trim(), p_description: $('#ugc-desc').value.trim(), p_kind: st.kind,
            p_price: UGC.parsePrice($('#ugc-price').value), p_thumb: th, p_mesh: UGC.pack(f), p_texture: texUrl,
            p_script: $('#ugc-script').value.trim() || null
          }).then(function (r) {
            busy = false;
            if (r.error) { setMsg(r.error.message, true); return renderCriteria(); }
            var m = $('#ugc-msg'); m.hidden = false; m.className = 'ugc-msg';
            m.innerHTML = 'Uploaded! It is already in your inventory. <a href="' + R.itemUrl(r.data) + '">View item</a>';
            if (limV !== 'none' || daysV !== null) {                                    // Limited / Limited Unique / dias para sair de venda
              client.rpc('set_sale_options', { p_id: r.data, p_limited: limV, p_stock: stockV, p_days: daysV }).then(function (o) {
                if (o.error) { m.className = 'ugc-msg bad'; m.innerHTML = 'Uploaded, but the Limited settings were not saved: ' + R.esc(o.error.message) + ' (run supabase/limited.sql, then use the gear &rarr; Configure). <a href="' + R.itemUrl(r.data) + '">View item</a>'; }
                else m.innerHTML += ' &ndash; ' + (limV === 'unique' ? 'Limited Unique x' + stockV : limV === 'limited' ? 'Limited' : 'Normal') + (daysV ? ', off sale in ' + daysV + ' days' : '') + '. Set a price in Configure to put it on sale.';
              });
            }
            $('#ugc-form').reset(); $('#ugc-stock-row').hidden = true; st.mesh = null; st.embedded = null; st.img = null; st.imgEmb = false; st.fixed = null; adjReset();
            $('#ugc-model-info').textContent = ''; $('#ugc-tex-info').textContent = ''; $('#ugc-fixlog').hidden = true; st.kind = 'hat'; setView(); refresh(); list();
          });
        } catch (x) { busy = false; setMsg(x.message || 'Upload failed.', true); renderCriteria(); }
      }, 30);
    });
    renderCriteria();
    return { list: list };
  }

  // botão "Add Friend" no perfil de outra pessoa
  function friendButton(p) {
    var box = $('#p-actions'), btn = $('#p-add'); box.hidden = false;
    function state(label, enabled, act) { btn.textContent = label; btn.disabled = !enabled; btn.onclick = act || null; }
    function refreshBtn() {
      Promise.all([
        client.from('friendships').select('status').eq('requester', Renovu_me.id).eq('addressee', p.id).maybeSingle(),
        client.from('friendships').select('status').eq('requester', p.id).eq('addressee', Renovu_me.id).maybeSingle()
      ]).then(function (r) {
        var out = r[0].data, inc = r[1].data;
        if ((out && out.status === 'accepted') || (inc && inc.status === 'accepted')) return state('Friends', false);
        if (out) return state('Request Sent', false);
        if (inc) return state('Accept Request', true, function () {
          client.from('friendships').update({ status: 'accepted' }).eq('requester', p.id).eq('addressee', Renovu_me.id).then(refreshBtn);
        });
        state('Add Friend', true, function () {
          btn.disabled = true;
          client.from('friendships').insert({ requester: Renovu_me.id, addressee: p.id, status: 'pending' }).then(refreshBtn);
        });
      });
    }
    refreshBtn();
  }
  var Renovu_me = null;

  pages.users = function (me) {
    Renovu_me = me;
    var m = location.pathname.match(/\/users\/(\d+)/);
    var number = m ? Number(m[1]) : (/^\/users\//.test(location.pathname) ? 0 : (Number(new URLSearchParams(location.search).get('id')) || me.user_number));
    var root = $('#profile');
    client.from('profiles').select('*').eq('user_number', number).maybeSingle().then(function (r) {
      if (r.error || !r.data) {
        document.body.classList.remove('bg-profile'); document.body.classList.add('bg-white');
        document.title = 'Page Not Found - Renovu';
        root.className = 'nf-wrap';
        root.innerHTML = R.notFoundHtml();
        var back = $('#nf-back');
        if (back) back.addEventListener('click', function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } });
        return;
      }
      var p = r.data, mine = p.id === me.id;
      try { if (!m) history.replaceState(null, '', '/users/' + p.user_number); } catch (e) {}   // URL bonita
      document.title = p.username + ' - Renovu';
      $('#p-avatar').src = '/assets/noob/noob-head.png';
      R.dressImg($('#p-avatar'), R.wornIds(p), 'head');           // foto de perfil com o que está vestindo
      $('#p-name').innerHTML = R.esc(p.username) + R.vb(p.username) + R.bcBadge(p);
      $('#p-inv').href = '/inventory?u=' + p.user_number;
      $('#p-handle').textContent = '@' + p.username;
      $('#p-about').textContent = p.description || '';
      $('#p-wear-img').src = '/assets/noob/noob-full.png';
      R.dressImg($('#p-wear-img'), R.wornIds(p), 'full');         // "Currently Wearing" com os itens
      (function () {                                          // painel "usando agora": só aparece se a pessoa estiver usando algo
        var wn = R.wornIds(p);
        if (!wn.length) return;
        client.from('ugc_items').select('id,name,thumb').in('id', wn.slice(0, 8)).then(function (r) {
          var rows = r.data || []; if (!rows.length) return;
          $('#p-wgrid').innerHTML = rows.map(function (x) {
            return '<a class="pf-w" href="' + R.itemUrl(x.id) + '" title="' + R.esc(x.name) + '"><img src="' + R.esc(x.thumb) + '" alt="' + R.esc(x.name) + '"></a>';
          }).join('');
          $('#p-wear').classList.add('has-items');
        });
      })();
      R.mountViewer($('#p-viewer'), $('#p-3d'), function () { return R.loadWorn(R.wornIds(p)); });
      $('#p-badge').hidden = !(mine || R.isOnline(p.last_online));
      var jd = p.created_at ? new Date(p.created_at) : null;
      $('#p-join').textContent = jd && !isNaN(jd) ? jd.toLocaleDateString('en-US') : '-';
      var lo = mine ? new Date() : (p.last_online ? new Date(p.last_online) : null);
      $('#p-last').textContent = lo ? timeAgo(lo) : 'Unknown';
      if (lo) $('#p-last').title = lo.toLocaleString('en-US');
      $('#p-seeall').href = '/friends';
      $('#p-badges').addEventListener('click', function (e) { e.preventDefault(); });
      (function () {                                           // Collections: até 6 itens (Limited primeiro)
        function q(cols) { return client.from('inventory').select('item_id,ugc_items(' + cols + ')').eq('user_id', p.id); }
        q('id,name,thumb,limited,stock').then(function (r0) { return r0.error ? q('id,name,thumb') : r0; }).then(function (r) {
          var rows = (r.data || []).map(function (x) { return x.ugc_items; }).filter(Boolean);
          rows.sort(function (a, b) { return (b.limited && b.limited !== 'none' ? 1 : 0) - (a.limited && a.limited !== 'none' ? 1 : 0) || b.id - a.id; });
          $('#p-coll').innerHTML = '<ul class="hlist item-cards">' + rows.slice(0, 6).map(function (it) {
            return R.tileHtml(it, false, true);
          }).join('') + '</ul>';
        }, function () {});
      })();
      if (!mine) friendButton(p);

      /* menu "..." */
      var pop = $('#p-pop');
      $('#p-more').addEventListener('click', function (e) { e.stopPropagation(); pop.hidden = !pop.hidden; });
      document.addEventListener('click', function () { pop.hidden = true; });
      $('#p-copy').addEventListener('click', function () {
        var url = location.origin + '/users/' + p.user_number;
        function done() { $('#p-copy').textContent = 'Copied!'; setTimeout(function () { $('#p-copy').textContent = 'Copy Profile Link'; pop.hidden = true; }, 900); }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, done); else done();
      });
      $('#p-report').addEventListener('click', function (e) { e.preventDefault(); });

      if (mine) {
        var box = $('#about-edit'), txt = $('#about-text');
        $('#about-edit-btn').hidden = false;
        $('#about-edit-btn').addEventListener('click', function () {
          box.hidden = false; $('#about-ta').value = p.description || ''; txt.hidden = true; $('#about-edit-btn').hidden = true;
        });
        $('#about-cancel').addEventListener('click', function () {
          box.hidden = true; txt.hidden = false; $('#about-edit-btn').hidden = false;
        });
        $('#about-save').addEventListener('click', function () {
          var val = $('#about-ta').value.slice(0, 1000);
          client.from('profiles').update({ description: val }).eq('id', me.id).then(function (u) {
            if (u.error) { $('#about-err').textContent = 'Could not save: ' + u.error.message; return; }
            p.description = val; $('#p-about').textContent = val;
            $('#about-err').textContent = '';
            box.hidden = true; txt.hidden = false; $('#about-edit-btn').hidden = false;
          });
        });
      }

      R.friendsOf(p.id).then(function (list) {
        $('#p-friends-n').textContent = list.length;
        $('#p-friends-title span').textContent = 'Friends (' + list.length + ')';
        $('#p-friends').innerHTML = list.length ? list.map(friendHtml).join('') : '<span class="muted">No friends yet.</span>';
      });
    });

    $$('.ptabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.ptabs button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        var creations = b.getAttribute('data-tab') === 'creations';
        $('#tab-about').hidden = creations; $('#tab-creations').hidden = !creations;
      });
    });
  };

  /* ------------------------------ Settings ----------------------------- */
  pages.settings = function (me) {
    var settings = (me.settings && typeof me.settings === 'object') ? JSON.parse(JSON.stringify(me.settings)) : {};
    var msgTimer = 0;
    function say(text, bad) {
      var el = $('#st-msg'); el.textContent = text; el.hidden = !text; el.classList.toggle('bad', !!bad);
      clearTimeout(msgTimer); if (text) msgTimer = setTimeout(function () { el.hidden = true; }, 4500);
    }
    function save(patch, ok) {
      var next = Object.assign({}, settings, patch);
      return client.from('profiles').update({ settings: next }).eq('id', me.id).then(function (u) {
        if (u.error) {
          say('Could not save: ' + u.error.message + '. Run the latest supabase/schema.sql in the Supabase SQL Editor (it adds the "settings" column).', true);
          return false;
        }
        settings = next; me.settings = next; if (ok) say(ok); return true;
      });
    }

    /* abas (#security, #social...) */
    var tabs = $$('#st-tabs button');
    function openTab(name) {
      if (!$('#tab-' + name)) name = 'account';
      tabs.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === name); });
      $$('.st-pane').forEach(function (p) { p.hidden = p.id !== 'tab-' + name; });
    }
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        var n = b.getAttribute('data-tab'); openTab(n);
        try { history.replaceState(null, '', '#' + n); } catch (e) {}
      });
    });
    openTab(location.hash.replace('#', ''));

    /* Account Info */
    $('#st-username').textContent = me.username;
    $('#st-display').textContent = me.username;
    $('#st-pw-edit').addEventListener('click', function () { $('#st-pw').hidden = !$('#st-pw').hidden; });
    $('#st-pw-cancel').addEventListener('click', function () { $('#st-pw').hidden = true; $('#st-pw1').value = $('#st-pw2').value = ''; });
    $('#st-pw-save').addEventListener('click', function () {
      var a = $('#st-pw1').value, b = $('#st-pw2').value;
      if (a.length < 8) return say('Password must be at least 8 characters long.', true);
      if (a.toLowerCase() === String(me.username).toLowerCase()) return say('Password cannot be the same as your username.', true);
      if (a !== b) return say('Passwords do not match.', true);
      client.auth.updateUser({ password: a }).then(function (r) {
        if (r.error) return say('Could not change the password: ' + r.error.message, true);
        $('#st-pw').hidden = true; $('#st-pw1').value = $('#st-pw2').value = ''; say('Password changed.');
      });
    });

    $('#st-about').value = me.description || '';
    var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var bd = /^(\d{4})-(\d{2})-(\d{2})/.exec(me.birthday || '');
    if (bd) { $('#st-bm').textContent = MN[Number(bd[2]) - 1]; $('#st-bd').textContent = Number(bd[3]); $('#st-by').textContent = bd[1]; }
    $('#st-about-save').addEventListener('click', function () {
      var val = $('#st-about').value.slice(0, 1000);
      client.from('profiles').update({ description: val }).eq('id', me.id).then(function (u) {
        if (u.error) return say('Could not save: ' + u.error.message, true);
        me.description = val; say('Saved.');
      });
    });

    var theme = $('#st-theme');
    theme.value = R.theme(me);
    theme.addEventListener('change', function () { R.applyTheme(theme.value); save({ theme: theme.value }, 'Saved.'); });

    var tix = $('#st-tix');
    function paintTix(on) { tix.classList.toggle('on', on); tix.setAttribute('aria-checked', on ? 'true' : 'false'); }
    paintTix(showTix(me));
    tix.addEventListener('click', function () {
      var on = !tix.classList.contains('on');
      paintTix(on);
      var wrap = $('#wrap-tix'); if (wrap) wrap.hidden = !on;
      try { localStorage.setItem('renovu_show_tix', on ? '1' : '0'); } catch (e) {}
      save({ show_tix: on });
    });

    /* Security */
    $('#st-signout-others').addEventListener('click', function () {
      client.auth.signOut({ scope: 'others' }).then(function (r) {
        say(r && r.error ? 'Could not sign out other sessions: ' + r.error.message : 'Signed out of all other sessions.', !!(r && r.error));
      });
    });

    /* Social */
    var soc = settings.socials || {};
    $$('#st-social input').forEach(function (i) { i.value = soc[i.getAttribute('data-k')] || ''; });
    $('#st-social-save').addEventListener('click', function () {
      var o = {}; $$('#st-social input').forEach(function (i) { var v = i.value.trim(); if (v) o[i.getAttribute('data-k')] = v; });
      save({ socials: o }, 'Saved.');
    });

    /* Privacy (salvo ao mudar) */
    var priv = settings.privacy || {};
    $$('#st-privacy select').forEach(function (sel) {
      var k = sel.getAttribute('data-k'); if (priv[k]) sel.value = priv[k];
      sel.addEventListener('change', function () {
        priv[k] = sel.value; save({ privacy: Object.assign({}, priv) }, 'Saved.');
      });
    });
    var voice = $('#st-voice');
    function paintVoice() { voice.textContent = settings.voice ? 'Turn Off' : 'Turn On'; }
    paintVoice();
    voice.addEventListener('click', function () { save({ voice: !settings.voice }).then(paintVoice); });

    /* Billing */
    $('#st-robux').textContent = Number(me.robux || 0).toLocaleString();
  };

  pages.avatar = function (me) {
    var worn = R.wornIds(me).slice(), bc = R.wornIds(me).bc ? Object.assign({}, R.wornIds(me).bc) : {}, inv = [], tab = 'Recent', subk = null, bcPart = 'all';
    var ctl = R.mountViewer($('#av-preview'), $('#av-3d'), function () { return R.loadWorn(spec()); });
    function spec() { var a = worn.slice(); a.bc = R.cleanBC(bc); return a; }
    function still() { R.dressImg($('#av-img'), spec(), 'full'); }
    function save() {
      var next = Object.assign({}, me.settings && typeof me.settings === 'object' ? me.settings : {}, { worn: worn, bodyColors: R.cleanBC(bc) });
      me.settings = next; if (R.me) R.me.settings = next;
      client.from('profiles').update({ settings: next }).eq('id', me.id).then(function () {});
    }
    function bust() { still(); }
    still();
    $('#av-refetch').addEventListener('click', bust);
    $('#av-redraw').addEventListener('click', bust);

    // Aba Body: tom de pele (paleta) e, se quiser, cor de cada parte
    var SKIN = ['#ffcc99', '#eab892', '#d7c59a', '#cc8e69', '#ae7a59', '#7c5c46', '#694028', '#4d2e1e',
      '#f8f8f8', '#cdcdcd', '#a3a2a5', '#635f62', '#1b2a35', '#f5cd30', '#ffff00', '#ffaf00',
      '#da8541', '#ff0000', '#a34b4b', '#ff66cc', '#ff00bf', '#aa00aa', '#8c5b9f', '#6225d1',
      '#0000ff', '#2154b9', '#0d69ac', '#04afec', '#00ffff', '#12eed4', '#a4bd47', '#00ff00', '#3a7d15', '#c1be42'];
    var PARTS = [['all', 'All'], ['head', 'Head'], ['torso', 'Torso'], ['armR', 'Right Arm'], ['armL', 'Left Arm'], ['legR', 'Right Leg'], ['legL', 'Left Leg']];
    function colorOf(k) { return bc[k] || R.BC_DEFAULT[k]; }
    function drawBody() {
      var box = $('#av-items'), cur = bcPart === 'all' ? null : colorOf(bcPart);
      function fig(k) { return '<button type="button" class="bdy-p bdy-' + k + (bcPart === k ? ' on' : '') + '" data-part="' + k + '" style="background:' + colorOf(k) + '" title="' + k + '"></button>'; }
      box.innerHTML = '<div class="bdy">' +
        '<div class="bdy-left"><div class="bdy-fig">' + fig('head') + '<div class="bdy-row">' + fig('armR') + fig('torso') + fig('armL') + '</div><div class="bdy-row">' + fig('legR') + fig('legL') + '</div></div>' +
        '<div class="bdy-parts">' + PARTS.map(function (x) { return '<button type="button" class="bdy-tab' + (bcPart === x[0] ? ' on' : '') + '" data-part="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="bdy-right"><h3>Skin Tone' + (bcPart === 'all' ? '' : ' &middot; ' + PARTS.filter(function (x) { return x[0] === bcPart; })[0][1]) + '</h3>' +
        '<div class="bdy-grid">' + SKIN.map(function (c) { return '<button type="button" class="bdy-sw' + (cur === c ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" title="' + c + '"></button>'; }).join('') + '</div>' +
        '<button type="button" class="btn-control-sm bdy-reset">Reset to default</button></div></div>';
      $$('.bdy-p, .bdy-tab', box).forEach(function (b) { b.addEventListener('click', function () { bcPart = b.getAttribute('data-part'); drawBody(); }); });
      $$('.bdy-sw', box).forEach(function (b) {
        b.addEventListener('click', function () {
          var c = b.getAttribute('data-c');
          (bcPart === 'all' ? BC_ALL : [bcPart]).forEach(function (k) { bc[k] = c; });
          bodyChanged();
        });
      });
      $('.bdy-reset', box).addEventListener('click', function () { bc = {}; bodyChanged(); });
    }
    var BC_ALL = ['head', 'torso', 'armR', 'armL', 'legR', 'legL'];
    function bodyChanged() { save(); drawBody(); still(); if (ctl.isOn()) ctl.refresh(); }

    function draw() {
      if (tab === 'Body') return drawBody();
      var box = $('#av-items'), list = inv.filter(function (x) { return tab === 'Recent' || (tab === 'Clothing' && (!subk || x.kind === subk)); });
      if (!list.length) { box.innerHTML = '<p>You don\'t have any items yet.</p>'; return; }
      box.innerHTML = '<ul class="hlist item-cards item-cards-embed av-grid">' + list.map(function (x) {
        return R.tileHtml(x, false, true, { cls: 'av-it' + (worn.indexOf(x.id) >= 0 ? ' on' : ''), id: x.id, on: worn.indexOf(x.id) >= 0 });
      }).join('') + '</ul>';
      $$('.av-it', box).forEach(function (btn) {
        btn.addEventListener('click', function (e) { e.preventDefault(); toggle(Number(btn.getAttribute('data-id'))); });
        btn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(Number(btn.getAttribute('data-id'))); } });
      });
    }
    function toggle(id) {
      var it = inv.filter(function (x) { return x.id === id; })[0]; if (!it) return;
      if (worn.indexOf(id) >= 0) worn = worn.filter(function (w) { return w !== id; });
      else {
        // um item por tipo (um chapéu, um cabelo...)
        var sameKind = inv.filter(function (x) { return x.kind === it.kind; }).map(function (x) { return x.id; });
        worn = worn.filter(function (w) { return sameKind.indexOf(w) < 0; }); worn.push(id);
      }
      save();
      draw(); still();
      if (ctl.isOn()) ctl.refresh(); else ctl.start();      // mostra o item no 3D
    }
    client.from('inventory').select('item_id, acquired_at, ugc_items(id,name,kind,thumb,limited)').eq('user_id', me.id).order('acquired_at', { ascending: false }).then(function (r0) {
      return r0.error ? client.from('inventory').select('item_id, acquired_at, ugc_items(id,name,kind,thumb)').eq('user_id', me.id).order('acquired_at', { ascending: false }) : r0;
    }).then(function (r) {
      inv = (r.data || []).map(function (x) { return x.ugc_items; }).filter(Boolean);
      draw();
    });

    var KN = { hat: 'Hat', hair: 'Hair', face: 'Face', neck: 'Neck', shoulders: 'Shoulders', front: 'Front', back: 'Back', waist: 'Waist', shirt: 'Shirts', pants: 'Pants', tshirt: 'T-Shirts', gear: 'Gear' };
    function crumb() { $('#av-crumb').textContent = tab === 'Body' ? 'Body > Skin Tone' : tab === 'Clothing' && subk ? 'Clothing > ' + KN[subk] : tab + ' > All'; }
    var menu = $('#av-menu');
    $$('.av-tabs button').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var t = b.getAttribute('data-t');
        if (t === 'Clothing' && tab === 'Clothing') { menu.hidden = !menu.hidden; return; }
        $$('.av-tabs button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); tab = t; subk = null; menu.hidden = t !== 'Clothing';
        crumb(); draw();
      });
    });
    $$('.av-mrow a', menu).forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); subk = a.getAttribute('data-k'); menu.hidden = true; crumb(); draw(); });
    });
    document.addEventListener('click', function () { menu.hidden = true; });
  };

  pages.messages = function () {
    $$('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.tabs button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        $('#msg-empty').textContent = 'No ' + b.getAttribute('data-name') + '.';
      });
    });
  };

  /* ------------------------- painéis (abas simples) -------------------- */
  function panes(menuSel, onShow) {
    var items = $$(menuSel + ' [data-pane]');
    items.forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        items.forEach(function (x) { x.classList.toggle('active', x === b); });
        $$('.pane').forEach(function (p) { p.hidden = p.getAttribute('data-id') !== b.getAttribute('data-pane'); });
        if (onShow) onShow(b);
      });
    });
  }
  function notice(sel, text) { var m = $(sel); m.hidden = false; m.textContent = text; }

  /* ----------------------------- Friends ------------------------------ */
  pages.friends = function (me) {
    panes('#fr-tabs');
    var friends = [], incoming = [], outgoing = [], first = true;
    var HEAD = '/assets/noob/noob-head.png';
    function av(f) { return '<a class="fq-av" href="' + R.userUrl(f.user_number) + '"><img src="' + HEAD + '" alt="" data-worn="' + R.wornAttr(f) + '"></a>'; }
    function card(f, bar, sub) {
      return '<div class="fq-card"><div class="fq-top">' + av(f) + '<div class="fq-info"><a class="fq-name" href="' + R.userUrl(f.user_number) + '">' + R.esc(f.username) + '</a>' + (sub || '') + '</div></div>' +
        (bar ? '<div class="fq-bar">' + bar + '</div>' : '') + '</div>';
    }
    function paint() {
      $('#fr-rn').textContent = incoming.length; $('#fr-n').textContent = friends.length; $('#fr-sn').textContent = outgoing.length;
      $('#fr-in').innerHTML = incoming.length
        ? incoming.map(function (f) { return card(f, '<button class="fq-btn btn-control-md fr-decline" type="button" data-id="' + f.id + '">Ignore</button><button class="fq-btn btn-secondary-md fr-accept" type="button" data-id="' + f.id + '">Accept</button>'); }).join('')
        : '<div class="fq-empty">You have no friend requests.</div>';
      $('#fr-list').innerHTML = friends.length
        ? friends.map(function (f) {
            var on = R.isOnline(f.last_online);
            return card(f, '<a class="fq-btn btn-control-md" href="/messages">Message</a><button class="fq-btn btn-control-md fr-remove" type="button" data-id="' + f.id + '">Remove</button>',
              '<div class="fq-status' + (on ? ' on' : '') + '">' + (on ? 'Online' : 'Offline') + '</div>');
          }).join('')
        : '<div class="fq-empty">You have no friends yet. Use <b>Find People</b> above to send a request.</div>';
      $('#fr-out').innerHTML = outgoing.length
        ? outgoing.map(function (f) { return card(f, '<button class="fq-btn btn-control-md fr-cancel" type="button" data-id="' + f.id + '">Cancel request</button>'); }).join('')
        : '<div class="fq-empty">You have not sent any requests.</div>';
      R.dressAll($('#shell').parentNode);
    }
    function profilesByIds(ids) {
      if (!ids.length) return Promise.resolve([]);
      return client.from('profiles').select('*').in('id', ids).then(function (r) { return r.data || []; });
    }
    function showTab(id) {
      $$('#fr-tabs button').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-pane') === id); });
      $$('.pane').forEach(function (p) { p.hidden = p.getAttribute('data-id') !== id; });
    }
    function load() {
      return Promise.all([
        R.friendsOf(me.id),
        client.from('friendships').select('requester,addressee,status').eq('status', 'pending')
      ]).then(function (res) {
        var pend = (res[1].data || []), inIds = [], outIds = [];
        pend.forEach(function (f) { if (f.addressee === me.id) inIds.push(f.requester); else if (f.requester === me.id) outIds.push(f.addressee); });
        var nums = res[0].map(function (f) { return f.user_number; });
        return Promise.all([
          nums.length ? client.from('profiles').select('*').in('user_number', nums).then(function (r) { return r.data || []; }) : [],
          profilesByIds(inIds), profilesByIds(outIds)
        ]);
      }).then(function (r) {
        friends = r[0]; incoming = r[1]; outgoing = r[2]; paint();
        if (first) { first = false; showTab(incoming.length ? 'fr-req' : 'fr-all'); }       // abre em Friend Requests se tiver pedido
      });
    }
    function removeBoth(id) {
      return client.from('friendships').delete().eq('requester', me.id).eq('addressee', id)
        .then(function () { return client.from('friendships').delete().eq('requester', id).eq('addressee', me.id); });
    }
    document.addEventListener('click', function (e) {
      if (document.body.getAttribute('data-page') !== 'friends') return;
      var b = e.target.closest && e.target.closest('button[data-id]'); if (!b) return;
      var id = b.getAttribute('data-id'), done = function () { load(); };
      if (b.classList.contains('fr-accept')) client.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', me.id).then(done);
      else if (b.classList.contains('fr-decline') || b.classList.contains('fr-cancel') || b.classList.contains('fr-remove')) {
        if (b.classList.contains('fr-remove')) { R.modal({ title: 'Remove Friend', body: 'Are you sure you want to remove this friend?', ok: 'Remove', kind: 'danger' }).then(function (yes) { if (yes) removeBoth(id).then(done); }); return; }
        removeBoth(id).then(done);
      } else if (b.classList.contains('fr-add')) {
        b.disabled = true;
        client.from('friendships').insert({ requester: me.id, addressee: id, status: 'pending' }).then(function (r) {
          b.textContent = r.error ? 'Could not send' : 'Request sent'; if (!r.error) load();
        });
      }
    });
    $('#fr-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = $('#fr-q').value.trim().replace(/[%_,()]/g, ''); if (!q) return;
      $('#fr-res').innerHTML = R.spin();
      client.from('profiles').select('*').ilike('username', '%' + q + '%').neq('id', me.id).order('username', { ascending: true }).limit(15).then(function (r) {
        var list = r.data || [], known = {};
        friends.concat(incoming, outgoing).forEach(function (f) { known[f.id] = 1; });
        $('#fr-res').innerHTML = list.length ? list.map(function (f) {
          return card(f, known[f.id] ? '<span class="fq-note">Already connected</span>' : '<button class="fq-btn btn-secondary-md fr-add" type="button" data-id="' + f.id + '">Add Friend</button>');
        }).join('') : '<div class="fq-empty">No people found.</div>';
        R.dressAll($('#fr-res'));
      });
    });
    load();
  };

  /* ---------------------------- Inventory ----------------------------- */
  pages.inventory = function (me) {
    var CATS = [
      { n: 'Accessories', subs: [['hat', 'Hats'], ['hair', 'Hair'], ['face', 'Face Accessories'], ['neck', 'Neck Accessories'], ['back', 'Back Accessories']] },
      { n: 'Clothing', subs: [['shirt', 'Shirts'], ['tshirt', 'T-Shirts'], ['pants', 'Pants']] },
      { n: 'Body Parts', subs: [['-', 'Heads'], ['-', 'Faces'], ['-', 'Packages']] },
      { n: 'Gear', subs: [['-', 'Gear']] },
      { n: 'Games', subs: [['-', 'Places'], ['-', 'Badges'], ['-', 'Game Passes']] },
      { n: 'Creations', subs: [['-', 'Models'], ['-', 'Decals'], ['-', 'Audio']] }
    ];
    /* lista da esquerda (igual a de 2018): uma lista simples; "Accessories" abre os tipos */
    var SIDE = [['-', 'Heads', 2, 0], ['-', 'Faces', 2, 1], ['-', 'Gear', 3, 0], ['acc', 'Accessories', 0, 0], ['tshirt', 'T-Shirts', 1, 1], ['shirt', 'Shirts', 1, 0], ['pants', 'Pants', 1, 2], ['-', 'Decals', 5, 1], ['-', 'Models', 5, 0], ['-', 'Audio', 5, 2], ['-', 'Places', 4, 0], ['-', 'Badges', 4, 1], ['-', 'Game Passes', 4, 2]];
    var PER = 24, all = [], cat = 0, sub = 0, page = 1, owner = me;
    var m = location.pathname.match(/\/users\/(\d+)\/inventory/), q = new URLSearchParams(location.search).get('u'), num = m ? m[1] : q;
    function title() { $('#inv-title').textContent = (owner.id === me.id ? owner.username : owner.username) + "'s Inventory"; document.title = owner.username + "'s Inventory - Renovu"; }
    function fillSub() {
      $('#inv-sub').innerHTML = CATS[cat].subs.map(function (x, i) { return '<option value="' + i + '">' + R.esc(x[1]) + '</option>'; }).join('');
      $('#inv-sub').value = String(sub);
    }
    function sideDraw() {
      $('#inv-list').innerHTML = SIDE.map(function (x, i) {
        var on = x[2] === cat && (x[0] === 'acc' ? cat === 0 : x[3] === sub), h = '<li><a href="#" data-i="' + i + '"' + (on ? ' class="on"' : '') + '>' + R.esc(x[1]) + '</a>';
        if (x[0] === 'acc' && cat === 0) h += '<ul>' + CATS[0].subs.map(function (y, j) { return '<li><a href="#" data-a="' + j + '"' + (j === sub ? ' class="on"' : '') + '>' + R.esc(y[1].replace(' Accessories', '')) + '</a></li>'; }).join('') + '</ul>';
        return h + '</li>';
      }).join('');
    }
    $('#inv-list').addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return; e.preventDefault();
      if (a.hasAttribute('data-a')) { cat = 0; sub = Number(a.getAttribute('data-a')); }
      else { var x = SIDE[Number(a.getAttribute('data-i'))]; cat = x[2]; sub = x[0] === 'acc' ? (cat === 0 && sub ? sub : 0) : x[3]; }
      page = 1; $('#inv-cat').value = String(cat); fillSub(); paint();
    });
    function paint() {
      var S = CATS[cat].subs[sub], rows = S[0] === '-' ? [] : all.filter(function (it) { return it.kind === S[0]; });
      var pages = Math.max(1, Math.ceil(rows.length / PER)); if (page > pages) page = pages;
      var from = (page - 1) * PER, cur = rows.slice(from, from + PER);
      $('#inv-h').textContent = S[1].toUpperCase(); sideDraw();
      $('#inv-count').textContent = rows.length ? 'Showing ' + (from + 1) + ' to ' + (from + cur.length) + ' of ' + rows.length : 'Showing 0 of 0';
      $('#inv-grid').style.display = ''; $('#inv-grid').innerHTML = cur.map(function (it) {
        var u = R.itemUrl(it.id);
        return R.tileHtml(it, true, true);
      }).join('');
      $('#inv-empty').hidden = rows.length > 0;
      $('#inv-pager').hidden = pages < 2;
      $('#inv-pg').textContent = 'Page ' + page + ' of ' + pages;
      R.pgBtn('#inv-prev', page <= 1); R.pgBtn('#inv-next', page >= pages);
    }
    $('#inv-cat').innerHTML = CATS.map(function (c, i) { return '<option value="' + i + '">' + R.esc(c.n) + '</option>'; }).join('');
    $('#inv-cat').addEventListener('change', function () { cat = Number(this.value); sub = 0; page = 1; fillSub(); paint(); });
    $('#inv-sub').addEventListener('change', function () { sub = Number(this.value); page = 1; paint(); });
    $('#inv-prev').addEventListener('click', function (e) { e.preventDefault(); if (page > 1) { page--; paint(); window.scrollTo(0, 0); } });
    $('#inv-next').addEventListener('click', function (e) { e.preventDefault(); if (page < pages) { page++; paint(); window.scrollTo(0, 0); } });
    function load() {
      title();
      client.from('inventory').select('item_id,serial,ugc_items(id,name,kind,thumb,price,creator_name,limited,stock,sold,sale_ends)').eq('user_id', owner.id).then(function (r0) {
        return r0.error ? client.from('inventory').select('item_id,ugc_items(id,name,kind,thumb,price,creator_name)').eq('user_id', owner.id) : r0;
      }).then(function (r) {
        all = (r.data || []).map(function (x) { if (x.ugc_items) x.ugc_items.serial = x.serial; return x.ugc_items; }).filter(Boolean).sort(function (a, b) { return b.id - a.id; });
        // abre na primeira subcategoria que tem itens (padrão: Accessories > Hats)
        outer: for (var c = 0; c < CATS.length; c++) for (var s2 = 0; s2 < CATS[c].subs.length; s2++) {
          var k = CATS[c].subs[s2][0]; if (k !== '-' && all.some(function (it) { return it.kind === k; })) { cat = c; sub = s2; break outer; }
        }
        $('#inv-cat').value = String(cat); fillSub(); paint();
      });
    }
    if (num && Number(num) !== me.user_number) {
      client.from('profiles').select('id,username,user_number').eq('user_number', Number(num)).maybeSingle().then(function (r) {
        if (!r.data) { $('#inv-title').textContent = 'User not found'; return; }
        owner = r.data; load();
      });
    } else load();
  };

  /* ------------------------- Trade / Groups / etc --------------------- */
  pages.trade = function () {
    $('#tr-how').addEventListener('click', function (e) { e.preventDefault(); var t = $('#tr-how-text'); t.hidden = !t.hidden; });
    $('#tr-type').addEventListener('change', function () { $('#tr-empty').textContent = 'No trades found.'; });
  };
  pages.groups = function () {
    $('#gr-form').addEventListener('submit', function (e) {
      e.preventDefault(); var q = $('#gr-q').value.trim();
      $('#gr-title').textContent = 'Group results for' + (q ? ' ' + q : '');
      $('#gr-res').innerHTML = q ? '<p class="gr-none">No groups found.</p>' : '';
    });
    $('#gr-create-link').addEventListener('click', function (e) { e.preventDefault(); var b = $('#gr-make-box'); b.hidden = !b.hidden; });
    $('#gr-make').addEventListener('click', function () { notice('#gr-msg', 'You need 100 R$ and Builders Club to create a group.'); });
  };
  pages.forums = function () {};
  pages.upgrade = function (me) {
    var cur = R.bcOf(me);
    function paint() {
      $$('.bc-card').forEach(function (card) {
        var t = card.getAttribute('data-tier'), b = $('.bc-buy', card), on = cur === t;
        card.classList.toggle('on', on);
        b.textContent = on ? 'Cancel membership' : 'Get it free';
        b.className = (on ? 'btn-soft2' : 'btn-primary-lg') + ' bc-buy';
      });
    }
    paint();
    $$('.bc-card').forEach(function (card) {
      $('.bc-buy', card).addEventListener('click', function () {
        var t = card.getAttribute('data-tier'), next = cur === t ? null : t;
        var st = Object.assign({}, me.settings && typeof me.settings === 'object' ? me.settings : {});
        if (next) st.bc = next; else delete st.bc;
        client.from('profiles').update({ settings: st }).eq('id', me.id).then(function (r) {
          var m = $('#bc-msg'); m.hidden = false;
          if (r.error) { m.className = 'ugc-msg err'; m.textContent = r.error.message; return; }
          me.settings = st; if (R.me) R.me.settings = st; cur = next; paint();
          m.className = 'ugc-msg'; m.textContent = next ? 'You are now a member of ' + R.BC_NAMES[next] + '. Your badge shows on your home and profile.' : 'Membership cancelled.';
          if (!next) return;
          client.rpc('claim_stipend').then(function (c) {                 // já recebe o de hoje, se ainda não recebeu
            var g = c && c.data;
            if (g && g.robux > 0) {
              m.textContent += ' Today\'s stipend: +' + g.robux + ' R$ and +' + g.tix.toLocaleString() + ' Tix.';
              client.from('profiles').select('robux,tix').eq('id', me.id).maybeSingle().then(function (q) { if (q.data) R.setBalances(q.data.robux, q.data.tix); });
            }
          }, function () {});
        });
      });
    });
  };
  pages.donate = function () {
    $$('.rb-buy').forEach(function (b) { b.addEventListener('click', function () { notice('#rb-msg', 'Donations are not open yet.'); }); });
  };
  pages.download = function () {
    $('#dl-btn').addEventListener('click', function () { notice('#dl-msg', 'The player is not available yet.'); });
  };

  pages.soon = function () {
    var p = new URLSearchParams(location.search).get('p') || 'This page';
    $('#soon-title').textContent = p;
  };


  /* ---------- navegação sem recarregar a página (como o menu do Roblox: só o conteúdo troca) ---------- */
  var navTok = 0, navCur = '', routerOn = false;
  R.go = function (u) { if (R.nav) R.nav(u, true); else location.href = u; };
  function navBar(on) {
    var b = document.getElementById('nav-bar');
    if (!b) { b = document.createElement('div'); b.id = 'nav-bar'; document.body.appendChild(b); }
    b.className = on ? 'on' : 'done';
    if (!on) setTimeout(function () { if (b.className === 'done') b.className = ''; }, 350);
  }
  function killGL(root) {
    if (!root) return;
    $$('canvas', root).forEach(function (c) {
      try { var g = c.getContext('webgl') || c.getContext('experimental-webgl'); var x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {}
    });
  }
  function markNav(page) {
    var map = { games: '/games', catalog: '/catalog', develop: '/develop', download: '/download' };
    $$('#header .rbx-navbar a').forEach(function (a) { a.classList.toggle('active', map[page] === a.getAttribute('href')); });
  }
  R.nav = function (url, push) {
    var u; try { u = new URL(url, location.href); } catch (e) { location.href = url; return Promise.resolve(); }
    if (u.origin !== location.origin) { location.href = u.href; return Promise.resolve(); }
    var tok = ++navTok; navBar(true);
    var full = function () { location.href = u.href; };
    var pageP = fetch(u.pathname + u.search).then(function (r) { return r.text(); });
    var meP = (R.me && R.me.id) ? client.from('profiles').select('*').eq('id', R.me.id).maybeSingle().then(function (r) { return r && r.data; }, function () { return null; }) : Promise.resolve(null);
    return Promise.all([pageP, meP]).then(function (res) {
      if (tok !== navTok) return;
      var doc = new DOMParser().parseFromString(res[0], 'text/html');
      var page = doc.body && doc.body.getAttribute('data-page'), nm = doc.querySelector('body > main');
      if (!page || page === 'landing' || !nm || !doc.getElementById('shell') || !pages[page]) { full(); return; }
      var need = /noob3d\.js|ugc\.js/.test(res[0]) ? R.needScripts() : Promise.resolve();
      return need.then(function () {
        if (tok !== navTok) return;
        var old = document.querySelector('body > main'), body = document.body;
        killGL(old);
        var fresh = document.importNode(nm, true);
        if (old) old.parentNode.replaceChild(fresh, old); else body.insertBefore(fresh, $('#shell').nextSibling);
        Array.prototype.slice.call(body.classList).forEach(function (c) { if (/^bg-/.test(c)) body.classList.remove(c); });
        Array.prototype.slice.call(doc.body.classList).forEach(function (c) { if (/^bg-/.test(c)) body.classList.add(c); });
        body.setAttribute('data-page', page);
        body.classList.remove('menu-open');
        document.title = doc.title || document.title;
        if (push !== false) { try { history.pushState({ r: 1 }, '', u.pathname + u.search + u.hash); } catch (e) {} }
        navCur = location.pathname + location.search;
        markNav(page);
        if (R.applyPin) R.applyPin(); else if (R.placeSide) R.placeSide();
        window.scrollTo(0, 0);
        if (res[1]) { R.me = res[1]; R.setBalances(res[1].robux, res[1].tix); }
        try { pages[page](R.me); } catch (e) { if (window.console) console.error(e); }
        navBar(false);
      });
    }).catch(function () { if (tok === navTok) full(); });
  };
  function initRouter() {
    if (routerOn || !window.fetch || !window.DOMParser || !history.pushState) return;
    routerOn = true; navCur = location.pathname + location.search;
    try { history.replaceState({ r: 1 }, '', location.href); } catch (e) {}
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-full')) return;
      var h = a.getAttribute('href') || '';
      if (!h || h.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(h)) return;
      var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (u.origin !== location.origin || u.pathname === '/' || /\.[a-z0-9]+$/i.test(u.pathname)) return;
      if (u.pathname + u.search === navCur && u.hash) return;
      e.preventDefault(); R.nav(u.href, true);
    });
    window.addEventListener('popstate', function () {
      if (location.pathname + location.search === navCur) return;   // só mudou o #
      R.nav(location.href, false);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (!page || page === 'landing') return;
    R.boot(function (me) { if (pages[page]) pages[page](me); });
  });
})();
