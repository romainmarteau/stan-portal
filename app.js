// Stan app (v1.2, Dec 18, 2026) — the portal as a phone app at stan.bgrmdev.com
// Loads each portal page from n8n (Stan – Portal, webhook "portal") and shows it here, full screen, outside n8n's sandbox.
// - Your personal link (…/?k=…) is remembered on this phone, and so is your login (the same token as the browser's
//   cookie, from your PIN). A new PIN logs the app out too.
// - Links on the pages point back to this app (n8n's Check access v2.8 builds them that way when shell=1).
// - Every request a page makes to "this app" (saves, clicks, Ask Stan) is sent to n8n instead, with the login added.
// - The PIN screens (log in, choose your PIN, change PIN) are drawn here; n8n answers them in JSON.
(function () {
  'use strict';
  var N8N = 'https://bgrm-stan.app.n8n.cloud/webhook/portal';
  var APP = location.origin + location.pathname.replace(/[^/]*$/, '');   // this app's folder, e.g. https://stan.bgrmdev.com/
  // v1.1: the login is kept twice on the phone (storage + a 1-year cookie on this site), like the browser's 1-year cookie
  var CK = function (k) { return 'stan_' + k.replace(/[^a-z]/gi, ''); };
  var LS = {
    get: function (k) {
      var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) {}
      if (!v) { var m = document.cookie.match(new RegExp('(?:^|; )' + CK(k) + '=([^;]*)')); if (m) { v = decodeURIComponent(m[1]); try { localStorage.setItem(k, v); } catch (e) {} } }
      return v;
    },
    set: function (k, v) {
      try { localStorage.setItem(k, v); } catch (e) {}
      document.cookie = CK(k) + '=' + encodeURIComponent(v) + '; Max-Age=31536000; Path=/; Secure; SameSite=Lax';
    },
    del: function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
      document.cookie = CK(k) + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
    }
  };
  var root = document.getElementById('app');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js'); } catch (e) {} }

  // ---- who is this: the personal link (?k=…), remembered on the phone
  var qs = new URLSearchParams(location.search);
  if (qs.get('k')) LS.set('stan.k', qs.get('k'));
  var key = qs.get('k') || LS.get('stan.k');
  var ck = LS.get('stan.ck');
  if (qs.get('logout') === '1') { LS.del('stan.ck'); ck = ''; }

  function n8nUrl(extra) {
    var p = new URLSearchParams(location.search);
    p.delete('logout');
    if (extra) Object.keys(extra).forEach(function (k) { p.set(k, extra[k]); });
    p.set('k', key); p.set('shell', '1'); p.set('app', APP);
    if (ck) p.set('ck', ck);
    return N8N + '?' + p.toString();
  }

  // ---- screens drawn by the app
  function screen(inner) {
    root.innerHTML = '<div class="box"><img class="logo" src="icon-192.png" alt="">' + inner + '</div>';
  }
  function msg(title, text, retry) {
    screen('<h1>' + esc(title) + '</h1><p>' + esc(text) + '</p>' + (retry ? '<button type="button" id="again">Try again</button>' : ''));
    var b = document.getElementById('again'); if (b) b.onclick = function () { location.reload(); };
  }
  function askLink(err) {
    screen('<h1>Welcome to Stan</h1><p>Open your personal portal link once on this phone (the one Romain sent you), or paste it here.</p>' +
      '<form id="f"><label for="l">Your link</label><input class="link" id="l" type="url" autocomplete="off" placeholder="https://…?k=…" required>' +
      '<button type="submit">Open</button>' + (err ? '<div class="err" role="alert">' + esc(err) + '</div>' : '') + '</form>');
    document.getElementById('f').onsubmit = function (e) {
      e.preventDefault();
      var m = String(document.getElementById('l').value).match(/[?&]k=([^&#\s]+)/);
      if (!m) { askLink("That doesn't look like a portal link. It should contain ?k="); return; }
      LS.set('stan.k', decodeURIComponent(m[1])); location.href = APP;
    };
  }
  var pinField = function (id, label, auto, focus) {
    return '<label for="' + id + '">' + label + '</label><input class="pin" id="' + id + '" name="' + id + '" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="' + auto + '"' + (focus ? ' autofocus' : '') + ' required>';
  };
  function pinScreen(j) {
    var mode = j.stan, title, intro, fields, button;
    var user = '<input class="user" type="text" name="username" autocomplete="username" value="' + esc(j.name || '') + '" readonly tabindex="-1" aria-hidden="true">';
    if (mode === 'choose') {
      title = 'Choose your PIN'; button = 'Save my PIN';
      intro = 'Pick 6 digits only you know. Your phone can save it for you (Face ID / Touch ID).';
      fields = pinField('new1', 'New PIN', 'new-password', true) + pinField('new2', 'New PIN again', 'new-password', false);
    } else if (mode === 'change') {
      title = 'Change your PIN'; button = 'Change PIN';
      intro = 'Every phone and browser where you are logged in will ask for the new PIN.';
      fields = pinField('current', 'Current PIN', 'current-password', true) + pinField('new1', 'New PIN', 'new-password', false) + pinField('new2', 'New PIN again', 'new-password', false);
    } else {
      title = 'Hi ' + (j.first || ''); button = 'Open';
      intro = 'Enter your PIN. This phone will remember you.';
      fields = pinField('pin', 'PIN', 'current-password', true);
    }
    screen('<h1>' + esc(title) + '</h1><p>' + esc(intro) + '</p><form id="f">' + user + fields +
      '<button type="submit" id="go">' + esc(button) + '</button>' + (j.error ? '<div class="err" role="alert">' + esc(j.error) + '</div>' : '') + '</form>' +
      (mode === 'change' ? '<p class="small"><a href="' + esc(APP + '?k=' + encodeURIComponent(key)) + '">Back to my page</a></p>' : '<p class="small">Forgot it? Ask Romain to reset your PIN.</p>'));
    document.getElementById('f').onsubmit = function (e) {
      e.preventDefault();
      var go = document.getElementById('go'); go.disabled = true; go.textContent = 'One moment…';
      var b = new URLSearchParams();
      b.set('k', key); b.set('shell', '1'); b.set('app', APP); b.set('mode', mode === 'choose' || mode === 'change' ? mode : 'login');
      if (ck) b.set('ck', ck);
      if (mode === 'choose') b.set('temp', j.temp || '');
      ['pin', 'current', 'new1', 'new2'].forEach(function (n) { var el = document.getElementById(n); if (el) b.set(n, el.value); });
      fetch(N8N + '?shell=1&app=' + encodeURIComponent(APP), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: b.toString(), credentials: 'omit' })
        .then(function (r) { return r.text(); })
        .then(function (t) {
          var x; try { x = JSON.parse(t); } catch (err) { x = null; }
          if (!x || !x.stan) { msg('Something went wrong', 'Stan answered in a way the app did not expect. Try again in a minute.', true); return; }
          if (x.stan === 'ok' && x.ck) { LS.set('stan.ck', x.ck); location.href = APP + '?k=' + encodeURIComponent(key); return; }
          handle(x);
        })
        .catch(function () { go.disabled = false; go.textContent = button; msg("Can't reach Stan", 'Check your connection and try again.', true); });
    };
  }
  function handle(j) {
    if (j.stan === 'login' || j.stan === 'choose' || j.stan === 'change') { if (j.stan === 'login') { LS.del('stan.ck'); ck = ''; } pinScreen(j); return; }
    if (j.stan === 'msg') { msg(j.title || 'Stan', j.text || ''); return; }
    msg('Something went wrong', 'Try again in a minute.', true);
  }

  // ---- n8n wraps HTML in a sandboxed frame: take the page out of it
  function unwrap(t) {
    if (!/<iframe[^>]*srcdoc=/i.test(t.slice(0, 4000))) return t;
    try {
      var d = new DOMParser().parseFromString(t, 'text/html');
      var f = d.querySelector('iframe[srcdoc]');
      return f ? f.getAttribute('srcdoc') : t;
    } catch (e) { return t; }
  }
  // ---- what each page gets first: app icon/name for "Add to Home Screen", and the bridge to n8n for its requests
  // v1.2 (Romain, Dec 18: tabs slow in the app): the bridge also lets the page's own tab preloading work (bg=1 → n8n,
  //   answer taken out of n8n's frame and given the same bridge), and starts that preloading by itself (phones have
  //   no mouse-over), one tab after another, 0.7 s after the page shows. A tap on a preloaded tab then opens at once.
  function bridge(C) {
    var W = window;
    if (W.__stanBridge) {                             // the page was rewritten in place (a preloaded tab): keep the first
      if (W.__stanWarm) document.addEventListener('DOMContentLoaded', W.__stanWarm);   // bridge, preload again
      return;
    }
    W.__stanBridge = 1;
    var me = document.currentScript ? document.currentScript.outerHTML : '';
    var of = W.fetch.bind(W);
    var unwrap = function (t) {
      if (!/<iframe[^>]*srcdoc=/i.test(t.slice(0, 4000))) return t;
      try { var f = new DOMParser().parseFromString(t, 'text/html').querySelector('iframe[srcdoc]'); return f ? f.getAttribute('srcdoc') : t; } catch (e) { return t; }
    };
    var inject = function (h) { var m = h.match(/<head[^>]*>/i); return m ? h.replace(m[0], m[0] + C.meta + me) : C.meta + me + h; };
    var opt = function (o) { return Object.assign({}, o || {}, { credentials: 'omit' }); };
    W.fetch = function (u, o) {
      var s = typeof u === 'string' ? u : (u && u.url) || '';
      if (s.indexOf(C.app) === 0 && s.indexOf('?') > 0) {
        var p = new URLSearchParams(s.slice(s.indexOf('?') + 1));
        if (!p.get('k')) p.set('k', C.k);
        p.set('shell', '1'); p.set('app', C.app); if (C.ck) p.set('ck', C.ck);
        var go = of(C.n8n + '?' + p.toString(), opt(o));
        if (p.get('bg') !== '1') return go;
        return go.then(function (r) { return r.text().then(function (t) {
          return new Response(inject(unwrap(t)), { status: r.status, headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }); });
      }
      if (s === C.app || s === C.app + 'index.html') return of(C.n8n + '?shell=1&app=' + encodeURIComponent(C.app) + (C.ck ? '&ck=' + encodeURIComponent(C.ck) : ''), opt(o));
      return of(u, o);
    };
    // preload the other tabs (the page's own script does the work on "mouseenter")
    var warm = function () {
      var links = [].slice.call(document.querySelectorAll('nav.tabs a[href]'));
      links.forEach(function (a, i) { setTimeout(function () { try { a.dispatchEvent(new Event('mouseenter')); } catch (e) {} }, 700 + i * 1500); });
    };
    W.__stanWarm = warm;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', warm); else setTimeout(warm, 0);
  }
  var META = '<link rel="manifest" href="' + APP + 'manifest.webmanifest"><link rel="apple-touch-icon" href="' + APP + 'icon-180.png">' +
    '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Stan">' +
    '<meta name="theme-color" content="#F6F5F1"><style>body{padding-bottom:env(safe-area-inset-bottom)}</style>';
  function inject(html) {
    var cfg = JSON.stringify({ n8n: N8N, app: APP, k: key, ck: ck, meta: META }).replace(/</g, '\\u003c');
    var head = META + '<script>(' + bridge.toString() + ')(' + cfg + ');<\/script>';
    var m = html.match(/<head[^>]*>/i);
    return m ? html.replace(m[0], m[0] + head) : head + html;
  }

  // ---- load the page
  if (!key) { askLink(''); return; }
  fetch(n8nUrl(), { credentials: 'omit', cache: 'no-store' })
    .then(function (r) { return r.text(); })
    .then(function (t) {
      var trimmed = t.replace(/^\s+/, '');
      if (trimmed.charAt(0) === '{') {
        var j; try { j = JSON.parse(trimmed); } catch (e) { j = null; }
        if (j && j.stan) { handle(j); return; }
        if (j && j.message) { msg('Stan is not answering', j.message, true); return; }
      }
      var html = unwrap(t);
      if (!/<html|<body|<nav/i.test(html)) { msg('Stan is not answering', 'Try again in a minute.', true); return; }
      document.open(); document.write(inject(html)); document.close();
    })
    .catch(function () { msg("Can't reach Stan", 'Check your connection and try again.', true); });
})();
