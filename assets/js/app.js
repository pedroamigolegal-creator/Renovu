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
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    messages: '<rect x="3" y="3.5" width="18" height="17" rx="3.5"/><path d="M6.8 8h10.4M6.8 11.3h10.4M6.8 14.6h10.4M6.8 17.9h10.4" stroke-width="1.7"/>',
    inbox: '<path d="M3.4 4.2h17.2v12.4h-9.4l-4.6 4v-4H3.4z"/><path d="M7 8.4h10M7 12.2h6.4"/>',
    robux: '<circle cx="12" cy="12" r="10"/><text x="12" y="15.9" text-anchor="middle" font-size="10.5" font-weight="800" fill="currentColor" stroke="currentColor" stroke-width=".45" stroke-linejoin="round" textLength="12.5" lengthAdjust="spacingAndGlyphs" font-family="Arial,sans-serif">R$</text>',
    tix: '<g transform="rotate(-38 12 12)"><path d="M3.2 7.2h17.6v3.1a1.9 1.9 0 0 0 0 3.8v3.1H3.2v-3.1a1.9 1.9 0 0 0 0-3.8z"/><text x="12" y="15.4" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor" stroke="currentColor" stroke-width=".4" font-family="Arial,sans-serif">T</text></g>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    home: '<path d="M2.8 11.6L12 3.2l9.2 8.4"/><path d="M5.2 10v10.8h4.6v-6h4.4v6h4.6V10"/><path d="M16.6 6.6V3.8h2.6v4.8"/>',
    profile: '<circle cx="12" cy="7.3" r="3.8"/><path d="M4.4 21.2c.4-3.7 3-5.8 7.6-5.8s7.2 2.1 7.6 5.8z"/>',
    friends: '<circle cx="8.6" cy="7.6" r="3.3"/><path d="M2.3 20.6c0-3.6 2.6-5.6 6.3-5.6s6.3 2 6.3 5.6z"/><path d="M14.4 4.6a3 3 0 1 1 .9 5.7M17 14.6c2.6.3 4.7 2 4.7 5.2v.8h-3.6"/>',
    avatar: '<circle cx="7.4" cy="6.6" r="3.1"/><path d="M2.2 21c.2-4.2 2.3-6.4 5.2-6.4s5 2.2 5.2 6.4z"/><path d="M21.4 3.4l-3.6 6.2"/><path d="M17.8 9.6c-1.7-.7-3.4.1-3.6 1.8-.2 1.3-.9 2.1-1.8 2.4 3 1.2 6.2-.2 5.4-4.2z"/>',
    inventory: '<path d="M9.4 4.6V3.8a2.6 2.6 0 0 1 5.2 0v.8"/><path d="M6.2 9.2a4.6 4.6 0 0 1 4.6-4.6h2.4a4.6 4.6 0 0 1 4.6 4.6v11.6H6.2z"/><path d="M9.2 15.2h5.6v3.6H9.2z"/>',
    trade: '<path d="M3.4 8h15.2M15 4.4L18.8 8 15 11.6M20.6 16H5.4M9 12.4L5.2 16 9 19.6"/>',
    groups: '<circle cx="12" cy="6.8" r="3.2"/><path d="M6.4 20.4c0-3.5 2.3-5.3 5.6-5.3s5.6 1.8 5.6 5.3z"/><circle cx="4.6" cy="10.2" r="2.2"/><circle cx="19.4" cy="10.2" r="2.2"/><path d="M1.4 19c0-2.4 1.3-3.9 3.2-3.9M22.6 19c0-2.4-1.3-3.9-3.2-3.9"/>',
    forums: '<path d="M2.6 3.6h12.6v8.8H9.4l-3.6 3v-3H2.6z"/><path d="M18.4 8.4h2.8v9.2h-2.2v3l-3.6-3H9.6v-2.2"/>',
    donate: '<path d="M5.2 8.2h13.6l1.2 13H4z"/><path d="M8.8 10.4V7.2a3.2 3.2 0 0 1 6.4 0v3.2"/>',
    place: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 8h5M8 12h5M8 16h3"/><path d="M15 15l3 3"/>'
  };
  function svg(name, extra) {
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
    var html =
      '<header class="topbar">' +
        '<div class="topbar-row">' +
          '<button class="hamburger" id="btn-menu" aria-label="Menu">' + svg('menu') + '</button>' +
          '<a class="logo" href="/home" aria-label="Renovu"><img src="/assets/img/icon-96.png" alt="Renovu"></a>' +
          '<form class="search" id="top-search" action="/catalog" method="get" autocomplete="off">' +
            '<input type="text" name="q" id="top-q" placeholder="Search" aria-label="Search" autocomplete="off">' +
            '<button type="submit" aria-label="Search">' + svg('search') + '</button>' +
            '<div class="search-dd" id="search-dd" role="listbox" hidden></div>' +
          '</form>' +
          '<div class="topbar-right">' +
            '<span class="who">' + uname + ': <small>' + R.ageLabel(me.birthday) + '</small></span>' +
            '<span class="pop-wrap notif-wrap"><button type="button" class="icon-btn" id="btn-notif" title="Notifications" aria-label="Notifications" aria-haspopup="true">' + svg('messages') + '<span class="badge" id="msg-badge" hidden></span></button>' +
              '<div class="notif" id="notif" hidden><div class="notif-h"><b>Notifications</b><span><button type="button" id="notif-read">Mark all as read</button><a href="/settings">Settings</a></span></div><div class="notif-list" id="notif-list"></div></div></span>' +
            '<span class="pop-wrap"><button type="button" class="icon-btn" id="btn-robux" aria-label="Robux" aria-haspopup="true">' + svg('robux') + '</button>' +
              '<div class="pop" id="pop-robux" role="status" hidden>' + Number(me.robux || 0).toLocaleString() + ' Robux</div><span class="cnt">' + Number(me.robux || 0).toLocaleString() + '</span></span>' +
            '<span class="pop-wrap" id="wrap-tix"' + (showTix(me) ? '' : ' hidden') + '><button type="button" class="icon-btn" id="btn-tix" aria-label="Tix" aria-haspopup="true">' + svg('tix') + '</button>' +
              '<div class="pop" id="pop-tix" role="status" hidden>' + Number(me.tix || 0).toLocaleString() + ' Tix</div><span class="cnt">' + Number(me.tix || 0).toLocaleString() + '</span></span>' +
            '<button class="icon-btn" id="btn-gear" aria-label="Settings" aria-haspopup="true">' + svg('gear') + '</button>' +
          '</div>' +
          '<div class="menu" id="gear-menu" hidden>' +
            '<a href="/settings">Settings</a>' +
            '<button type="button" id="btn-logout">Logout</button>' +
          '</div>' +
        '</div>' +
        '<nav class="mainnav">' +
          '<a href="/games"' + (navActive === 'games' ? ' class="active"' : '') + '>Games</a>' +
          '<a href="/catalog"' + (navActive === 'catalog' ? ' class="active"' : '') + '>Catalog</a>' +
          '<a href="/develop"' + (navActive === 'develop' ? ' class="active"' : '') + '>Create</a>' +
          '<a href="/download"' + (navActive === 'download' ? ' class="active"' : '') + '>Download</a>' +
        '</nav>' +
      '</header>' +
      '<div class="sidebar-backdrop" id="menu-backdrop"></div>' +
      '<aside class="sidebar" id="sidebar">' +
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
        '<a class="btn-blue" href="/upgrade">Upgrade Now</a>' +
      '</aside>';

    var mount = $('#shell');
    mount.innerHTML = html;

    function link(href, icon, label) {
      return '<a class="s-link" href="' + href + '">' + svg(icon) + '<span>' + label + '</span></a>';
    }

    var body = document.body;
    // computador largo: menu lateral fixo e aberto (como em 2017/2018); o botão ☰ recolhe e lembra a escolha. Telas pequenas: menu por cima.
    var wide = window.matchMedia ? window.matchMedia('(min-width: 1100px)') : { matches: false };
    function pinned() { var v = null; try { v = localStorage.getItem('renovu_side'); } catch (e) {} return wide.matches && v !== '0'; }
    function placeSide() {
      var sb = $('#sidebar'), bn = $('#site-banner'), top = 42;
      if (bn) { var r = bn.getBoundingClientRect(); top = Math.round(r.bottom + (window.pageYOffset || 0)); }
      sb.style.top = body.classList.contains('side-pin') ? top + 'px' : '';
    }
    function applyPin() { body.classList.toggle('side-pin', pinned()); if (body.classList.contains('side-pin')) body.classList.remove('menu-open'); placeSide(); }
    applyPin(); R.placeSide = placeSide;
    if (wide.addListener) wide.addListener(applyPin);
    window.addEventListener('resize', placeSide);
    $('#btn-menu').addEventListener('click', function () {
      if (wide.matches) { var on = !body.classList.contains('side-pin'); try { localStorage.setItem('renovu_side', on ? '1' : '0'); } catch (e) {} applyPin(); }
      else body.classList.toggle('menu-open');
    });
    $('#menu-backdrop').addEventListener('click', function () { body.classList.remove('menu-open'); });

    var gear = $('#btn-gear'), gmenu = $('#gear-menu');
    var pops = [$('#pop-robux'), $('#pop-tix')];
    function closeAll(except) {
      gmenu.hidden = except !== gmenu;
      pops.forEach(function (p) { p.hidden = except !== p; });
    }
    gear.addEventListener('click', function (e) { e.stopPropagation(); closeAll(gmenu.hidden ? gmenu : null); });
    $('#btn-robux').addEventListener('click', function (e) { e.stopPropagation(); closeAll(pops[0].hidden ? pops[0] : null); });
    $('#btn-tix').addEventListener('click', function (e) { e.stopPropagation(); closeAll(pops[1].hidden ? pops[1] : null); });
    document.addEventListener('click', function () { closeAll(null); });
    $('#btn-logout').addEventListener('click', R.signOut);

    // a busca preenche com ?q= no catálogo / resultados
    var q = new URLSearchParams(location.search).get('q');
    if (q && (page === 'catalog' || page === 'search')) $('.topbar .search input').value = q;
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
    var f = document.createElement('footer'); f.className = 'rbx-footer';
    f.innerHTML = '<nav class="rf-links"><a href="/soon?p=About Us">About Us</a><a href="/soon?p=Jobs">Jobs</a><a href="/soon?p=Blog">Blog</a><a href="/soon?p=Parents">Parents</a><a href="/soon?p=Help">Help</a><a href="/soon?p=Terms">Terms</a><a href="/soon?p=Privacy">Privacy</a></nav>' +
      '<p>Renovu, characters, logos, names, and all related indicia are trademarks of Renovu, &copy;2026. All rights reserved.</p>';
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
    var c = document.createElement('div'); c.className = 'chat-dock'; c.id = 'chat-dock';
    c.innerHTML = '<div class="chat-panel" id="chat-panel" hidden>' +
        '<div class="chat-head"><button type="button" class="chat-title" id="chat-x" aria-label="Close chat">Chat</button><span class="chat-icons"><button type="button" aria-label="Friends" title="Friends"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="8.5" cy="8" r="3.2" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M2.5 19c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="16.5" cy="9" r="2.5" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M16.5 13.5c2.6 0 5 1.5 5 4.5" fill="none" stroke="#fff" stroke-width="1.5"/></svg></button><button type="button" aria-label="Chat groups" title="Chat groups"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="9" cy="8" r="3.4" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M2.5 19.5c0-3.6 2.8-5.8 6.5-5.8s6.5 2.2 6.5 5.8" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="18" cy="6" r="3" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M18 4.6v2.8M16.6 6h2.8" stroke="#fff" stroke-width="1.4"/></svg></button></span></div>' +
        '<div class="chat-search"><input type="text" id="chat-q" placeholder="Search" autocomplete="off" aria-label="Search"></div>' +
        '<div class="chat-newgrp"><button type="button" id="chat-new">Create Chat Group</button></div>' +
        '<div class="chat-list" id="chat-list"></div><div class="chat-note" id="chat-note" hidden>Chat is not open yet. We will let you know when it is.</div>' +
      '</div><button type="button" class="chat-tab" id="chat-tab">Chat</button>';
    body.appendChild(c);
    var friends = null;
    function paint() {
      var q = ($('#chat-q').value || '').toLowerCase(), list = (friends || []).filter(function (f) { return !q || f.username.toLowerCase().indexOf(q) >= 0; });
      $('#chat-list').innerHTML = friends === null ? '<div class="chat-empty">' + R.spin() + '</div>' : list.length
        ? list.map(function (f) { return '<button type="button" class="chat-f"><img class="chat-av" src="/assets/noob/noob-head.png" alt=""><span class="chat-n">' + R.esc(f.username) + '</span>' + (R.isOnline(f.last_online) ? '<i class="dot on"></i>' : '') + '</button>'; }).join('')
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
      location.href = SEARCH_KINDS[sel].u + encodeURIComponent(v);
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
  R.sqlNote = function (where, msg) {
    var u = R.me && R.me.username; if (!/^renovu$/i.test(u || '') || !where || where.querySelector('.sql-note')) return;
    where.insertAdjacentHTML('afterbegin', '<div class="sql-note"><b>Limited is not active yet.</b> The new columns were not found. Run <code>supabase/limited.sql</code> in Supabase, then run <code>notify pgrst, \'reload schema\';</code> and reload this page.' + (msg ? '<br>Database says: <code class="sql-err"></code>' : '') + '</div>');
    var ce = where.querySelector('.sql-err'); if (ce) ce.textContent = msg;
  };
  R.limImg = function (it, cls) {
    var l = it.limited;
    return l === 'limited' ? '<img class="' + cls + '" src="/assets/img/limited.png" alt="Limited">' : l === 'unique' ? '<img class="' + cls + ' u" src="/assets/img/limited-u.png" alt="Limited U">' : '';
  };
  R.tileHtml = function (it, by) {
    var u = R.itemUrl(it.id), fresh = it.created_at && (Date.now() - new Date(it.created_at).getTime()) < 7 * 864e5, sv = R.saleInfo(it);
    return '<div class="cg-item"><a class="cg-thumb" href="' + u + '"><img class="cg-img" src="' + R.esc(it.thumb) + '" alt="" loading="lazy">' + R.limImg(it, 'cg-lim') + '</a>' +
      ((fresh || sv.endsIn !== null) ? '<span class="cg-badges">' + (fresh ? '<span class="cg-new" aria-hidden="true">New</span>' : '') + (sv.endsIn !== null ? '<span class="cg-clock" title="Off sale in ' + R.durText(sv.endsIn) + '"></span>' : '') + '</span>' : '') +
      '<a class="cg-name" href="' + u + '" title="' + R.esc(it.name) + '">' + R.esc(it.name) + '</a>' +
      (by ? '<div class="cg-by">By <b>' + R.esc(it.creator_name) + '</b>' + R.vb(it.creator_name) + '</div>' : '') +
      '<div class="cg-price">' + R.itemPrice(it) + '</div>' +
      (sv.left !== null && !sv.off ? '<div class="cg-ends">Remaining: ' + sv.left.toLocaleString() + '</div>' : '') +
      (sv.endsIn !== null && !sv.soldOut ? '<div class="cg-ends red">Off sale in ' + R.durText(sv.endsIn) + '</div>' : '') + '</div>';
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
      return '<a class="' + (x.k === K.k ? 'active' : '') + '" href="' + href + '">' + x.n + '</a>';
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
    R.dressImg($('.hello .avatar-circle img'), R.wornIds(me), 'head');
    if (R.bcOf(me)) $('.hello .title').insertAdjacentHTML('afterbegin', R.bcBadge(me));
    R.friendsOf(me.id).then(function (list) {
      $('#friend-count').textContent = list.length;
      $('#friends').innerHTML = list.length
        ? list.map(friendHtml).join('')
        : '<span class="muted">You have no friends yet.</span>';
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
    $('#cg-title').textContent = (TITLES[st.c] || 'Items') + ' on Renovu';
    $$('#cg-tree a').forEach(function (a) { a.classList.toggle('sel', a.getAttribute('data-c') === st.c); });
    $$('#cg-tree .grp').forEach(function (g) {
      var has = $$('ul a', g).some(function (a) { return a.getAttribute('data-c') === st.c; });
      g.classList.toggle('open', has);
      $('.pm', g).addEventListener('click', function () { g.classList.toggle('open'); });
    });
    function url(over) {
      var o = Object.assign({}, st, over), u = [];
      ['q', 'c', 's', 'min', 'max'].forEach(function (k) { if (o[k] && !(k === 's' && o[k] === 'new')) u.push(k + '=' + encodeURIComponent(o[k])); });
      if (o.p > 1) u.push('p=' + o.p);
      return '/catalog' + (u.length ? '?' + u.join('&') : '');
    }
    $('#cg-form').addEventListener('submit', function (e) { e.preventDefault(); location.href = url({ q: $('#cat-q').value.trim(), c: $('#cg-cat').value, p: 1 }); });
    $('#cg-sort').addEventListener('change', function () { location.href = url({ s: $('#cg-sort').value, p: 1 }); });
    $('#cg-price').addEventListener('submit', function (e) { e.preventDefault(); location.href = url({ min: $('#cg-min').value, max: $('#cg-max').value, p: 1 }); });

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
      $('#cg-count').textContent = 'Showing ' + from + ' - ' + to + ' of ' + total.toLocaleString() + ' results';
      $('#cg-grid').style.display = ''; $('#cg-grid').innerHTML = rows.map(function (it) { return R.tileHtml(it); }).join('');
      var pages_ = Math.max(1, Math.ceil(total / PER));
      if (pages_ > 1) {
        $('#cg-pager').hidden = false; $('#cg-page').textContent = 'Page ' + st.p + ' of ' + pages_;
        $('#cg-prev').disabled = st.p <= 1; $('#cg-next').disabled = st.p >= pages_;
        $('#cg-prev').addEventListener('click', function () { location.href = url({ p: st.p - 1 }); });
        $('#cg-next').addEventListener('click', function () { location.href = url({ p: st.p + 1 }); });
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
          var b = $('#it-buy-btn'); b.disabled = true; err.hidden = true;
          client.rpc('buy_item', { p_item: it.id }).then(function (res) {
            if (res.error) { err.textContent = res.error.message; err.hidden = false; b.disabled = false; return; }
            it.sold = (it.sold || 0) + 1; sold(); owned(it.limited === 'unique' ? it.sold : null);
            var left = Number(res.data); if (isFinite(left)) {
              R.me.robux = left;
              var c = $('#pop-robux'); if (c) { c.textContent = left.toLocaleString() + ' Robux'; var n = c.parentNode.querySelector('.cnt'); if (n) n.textContent = left.toLocaleString(); }
            }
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
          pane.innerHTML = list.length ? '<div class="cg-grid cg-rec">' + list.map(function (x) { return R.tileHtml(x, true); }).join('') + '</div>' : '<div class="it-empty">No other items yet.</div>';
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
      var btn = $('.cr-refresh .btn-lite', box), out = $('.cr-refresh-msg', box), busy = false;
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
        box.insertAdjacentHTML('afterbegin', '<div class="cr-refresh"><button type="button" class="btn-lite">Refresh thumbnails</button> <span class="cr-refresh-msg"></span></div>');
        if (fell) R.sqlNote(box, fmsg);
        refreshThumbs(box, rows);
        gearMenus(box);
        $$('.cr-menu a', box).forEach(function (a) {
          a.addEventListener('click', function (e) {
            e.preventDefault();
            var row = a.closest('.cr-item'), id = Number(row.getAttribute('data-id')), it = rows.filter(function (x) { return x.id === id; })[0];
            a.parentNode.hidden = true;
            if (a.getAttribute('data-act') === 'cfg') return cfg.open(id, box.id === 'ugc-list' ? 'ugc-pane' : 'cr-pane');
            if (!window.confirm('Delete "' + it.name + '" forever?\nIt disappears from the catalog and from everyone\'s inventory. This cannot be undone.')) return;
            client.rpc('delete_ugc', { p_id: id }).then(function (res) {
              if (res.error) return window.alert(res.error.message);
              row.parentNode.removeChild(row);
              if (!$('.cr-item', box)) box.innerHTML = '<div class="cr-empty">Nothing created yet.</div>';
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
          if (r.error || !r.data) { show(from); return window.alert('Item not found.'); }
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
          $('#p-coll').innerHTML = rows.slice(0, 6).map(function (it) {
            return '<a class="pf-ci" href="' + R.itemUrl(it.id) + '"><span class="pf-cth"><img src="' + R.esc(it.thumb) + '" alt="">' + R.limImg(it, 'cg-lim') + '</span><span class="pf-cn">' + R.esc(it.name) + '</span></a>';
          }).join('');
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
        '<button type="button" class="btn-lite bdy-reset">Reset to default</button></div></div>';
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
      box.innerHTML = '<div class="av-grid">' + list.map(function (x) {
        var on = worn.indexOf(x.id) >= 0;
        return '<button type="button" class="av-it' + (on ? ' on' : '') + '" data-id="' + x.id + '" title="' + R.esc(x.name) + '">' +
          '<img src="' + R.esc(x.thumb) + '" alt="">' + R.limImg(x, 'cg-lim') + '<span>' + R.esc(x.name) + '</span>' + (on ? '<i>Wearing</i>' : '') + '</button>';
      }).join('') + '</div>';
      $$('.av-it', box).forEach(function (btn) {
        btn.addEventListener('click', function () { toggle(Number(btn.getAttribute('data-id'))); });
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
        ? incoming.map(function (f) { return card(f, '<button class="fq-btn fr-decline" type="button" data-id="' + f.id + '">Ignore</button><button class="fq-btn blue fr-accept" type="button" data-id="' + f.id + '">Accept</button>'); }).join('')
        : '<div class="fq-empty">You have no friend requests.</div>';
      $('#fr-list').innerHTML = friends.length
        ? friends.map(function (f) {
            var on = R.isOnline(f.last_online);
            return card(f, '<a class="fq-btn" href="/messages">Message</a><button class="fq-btn fr-remove" type="button" data-id="' + f.id + '">Remove</button>',
              '<div class="fq-status' + (on ? ' on' : '') + '">' + (on ? 'Online' : 'Offline') + '</div>');
          }).join('')
        : '<div class="fq-empty">You have no friends yet. Use <b>Find People</b> above to send a request.</div>';
      $('#fr-out').innerHTML = outgoing.length
        ? outgoing.map(function (f) { return card(f, '<button class="fq-btn fr-cancel" type="button" data-id="' + f.id + '">Cancel request</button>'); }).join('')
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
      var b = e.target.closest && e.target.closest('button[data-id]'); if (!b) return;
      var id = b.getAttribute('data-id'), done = function () { load(); };
      if (b.classList.contains('fr-accept')) client.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', me.id).then(done);
      else if (b.classList.contains('fr-decline') || b.classList.contains('fr-cancel') || b.classList.contains('fr-remove')) {
        if (b.classList.contains('fr-remove') && !confirm('Remove this friend?')) return;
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
          return card(f, known[f.id] ? '<span class="fq-note">Already connected</span>' : '<button class="fq-btn blue fr-add" type="button" data-id="' + f.id + '">Add Friend</button>');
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
        return '<div class="iv-item"><a class="iv-thumb" href="' + u + '"><img src="' + R.esc(it.thumb) + '" alt="" loading="lazy">' + R.limImg(it, 'cg-lim') + '</a>' +
          '<a class="iv-name" href="' + u + '">' + R.esc(it.name) + '</a><div class="iv-by">By <b>' + R.esc(it.creator_name) + '</b>' + R.vb(it.creator_name) + '</div>' +
          (it.serial ? '<div class="iv-serial">Serial #' + it.serial + (it.stock ? ' of ' + Number(it.stock).toLocaleString() : '') + '</div>' : '') + '</div>';
      }).join('');
      $('#inv-empty').hidden = rows.length > 0;
      $('#inv-pager').hidden = pages < 2;
      $('#inv-pg').textContent = 'Page ' + page + ' of ' + pages;
      $('#inv-prev').disabled = page <= 1; $('#inv-next').disabled = page >= pages;
    }
    $('#inv-cat').innerHTML = CATS.map(function (c, i) { return '<option value="' + i + '">' + R.esc(c.n) + '</option>'; }).join('');
    $('#inv-cat').addEventListener('change', function () { cat = Number(this.value); sub = 0; page = 1; fillSub(); paint(); });
    $('#inv-sub').addEventListener('change', function () { sub = Number(this.value); page = 1; paint(); });
    $('#inv-prev').addEventListener('click', function () { page--; paint(); window.scrollTo(0, 0); });
    $('#inv-next').addEventListener('click', function () { page++; paint(); window.scrollTo(0, 0); });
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
        b.className = (on ? 'btn-soft2' : 'btn-green') + ' lg bc-buy';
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

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (!page || page === 'landing') return;
    R.boot(function (me) { if (pages[page]) pages[page](me); });
  });
})();
