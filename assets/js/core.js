/* Renovu – núcleo mínimo: cliente Supabase, login/sessão e utilidades */
(function () {
  'use strict';
  var cfg = window.RENOVU_CONFIG || {};
  var configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && String(cfg.SUPABASE_URL).indexOf('YOUR_') === -1);
  var client = null;
  if (configured && window.supabase && window.supabase.createClient) client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  var R = window.Renovu = { cfg: cfg, client: client, configured: configured };

  R.emailFor = function (username) { return String(username).trim().toLowerCase() + '@' + (cfg.EMAIL_DOMAIN || 'renovu.app'); };
  // sessão atual -> { username, birthday, id } ou null
  R.session = function () {
    if (!client) return Promise.resolve(null);
    return client.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session; if (!s) return null;
      var m = s.user.user_metadata || {};
      return { id: s.user.id, username: m.username || String(s.user.email || '').split('@')[0], birthday: m.birthday || null, gender: m.gender || null, created: s.user.created_at || null };
    }, function () { return null; });
  };
  R.signOut = function () {
    var done = function () { location.replace('/'); };
    if (!client) return done();
    client.auth.signOut().then(done, done);
  };
  R.ageBracket = function (birthday) {
    if (!birthday) return '13+';
    var b = new Date(birthday); if (isNaN(b)) return '13+';
    var a = (Date.now() - b.getTime()) / 31557600000;
    return a >= 13 ? '13+' : '<13';
  };
  R.toast = function (text) {
    var t = document.createElement('div'); t.className = 'rn-toast'; t.textContent = text; document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3500);
  };
})();
