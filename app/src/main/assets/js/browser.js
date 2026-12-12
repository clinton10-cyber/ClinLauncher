/* Clinton Browser: e-ink browser layer with private tabs, a media grabber and a media vault.
   Page content is a native WebView (BrowserHost.kt) laid over #br-slot; everything else is launcher UI. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), N = window.Native || {};
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
  const fname = u => { try { return (decodeURIComponent(new URL(u).pathname.split('/').pop()) || host(u)).slice(0, 40); } catch (e) { return String(u).slice(0, 40); } };
  const sz = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const ENG = { google: ['Google', 'https://www.google.com/search?q='], ddg: ['DuckDuckGo', 'https://duckduckgo.com/?q='], wiki: ['Wikipedia', 'https://en.m.wikipedia.org/w/index.php?search='] };
  const IC = {
    star: '<path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6L12 17l-5.1 2.6 1-5.6-4.1-4 5.7-.8z"/>',
    shield: '<path d="M12 4l7 3v5c0 4.4-3 7.4-7 8.5C8 19.4 5 16.4 5 12V7z"/><path d="M9 12l2.2 2.2L15 10"/>',
    spark: '<path d="M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9z"/><path d="M19 4v4M17 6h4"/>',
    mask: '<path d="M4 11h16M6.5 11l1.6-5.5h7.8l1.6 5.5"/><circle cx="8" cy="16" r="2.7"/><circle cx="16" cy="16" r="2.7"/><path d="M10.7 16h2.6"/>',
    vdots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>', grab: '<path d="M12 4v10M7.5 10l4.5 4.5 4.5-4.5M5 19h14"/>',
    tabs: '<path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>', news: '<rect x="4" y="5" width="14" height="14" rx="2"/><path d="M18 9h2v8a2 2 0 0 1-2 2M7 9h8M7 12.5h8M7 16h5"/>', book: '<path d="M6 4h12v16H6zM6 17h12M9 4v13"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>', reload: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const svg = k => '<svg class="ic" viewBox="0 0 24 24">' + IC[k] + '</svg>';

  let cfg = Object.assign({ gray: true, se: 'google', cp: true }, LS.get('br.cfg', {}));
  if (!LS.get('br.se2', 0)) { if (cfg.se === 'ddg') cfg.se = 'google'; LS.set('br.se2', 1); }
  let marks = LS.get('br.marks', [
    { t: 'Wikipedia', u: 'https://en.m.wikipedia.org' }, { t: 'Gutenberg', u: 'https://www.gutenberg.org' },
    { t: 'Standard Ebooks', u: 'https://standardebooks.org' }, { t: 'NPR Text', u: 'https://text.npr.org' },
    { t: 'Hacker News', u: 'https://news.ycombinator.com' }, { t: 'Wikisource', u: 'https://en.m.wikisource.org' }]);
  try { localStorage.removeItem('br.hist'); } catch (e) {}   // history is gone for good: never stored, no way to view it
  let st = { cur: -1, tabs: [], back: false, fwd: false };
  let built = false, onTop = false, sheet = '', kbOpen = false, homeMode = false, mode = 'n';
  const consOn = {};   // tabs whose in-page console is open (keyed by tab index + address)
  let cons = false, lastKey = '', lastCur = -1;
  let media = null, saves = {}, byId = {}, vaultOK = false, vItems = [], vIdx = -1, vMsg = '', delArm = false;
  const priv = () => mode === 'p';
  const curT = () => { const t = st.tabs[st.cur]; return t && !!t.i === priv() ? t : null; };
  const save = () => { LS.set('br.cfg', cfg); LS.set('br.marks', marks); };
  const showStart = () => homeMode || !curT() || !curT().u;
  const inMode = () => st.tabs.filter(x => !!x.i === priv());

  function norm(s) {
    s = s.trim(); if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s)) return 'https://' + s;
    return (ENG[cfg.se] || ENG.google)[1] + encodeURIComponent(s);
  }
  function go(text) {
    const u = norm(text); if (!u) return;
    homeMode = false; closeSheet();
    if (!curT()) N.brNewTab(u, priv()); else N.brLoad(u);
    apply();
  }
  function setMode(m) {
    mode = m; homeMode = false;
    const b = $('#browser'); if (m === 'p') b.setAttribute('data-inc', '1'); else b.removeAttribute('data-inc');
    renderStart(); apply();
  }
  /* The page view is a native WebView sitting exactly on the inside of #br-slot. */
  function place() {
    const s = $('#br-slot'); if (!s) return;
    const r = s.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    try { N.brBounds(r.left + s.clientLeft, r.top + s.clientTop, s.clientWidth, s.clientHeight); } catch (e) {}
  }

  function build() {
    if (built) return; built = true;
    $('#browser').innerHTML =
      '<div id="br-col"><div class="br-top">' +
      '<button class="br-ib" data-br="home" aria-label="Home">' + svg('home') + '</button>' +
      '<span class="br-sp"></span>' +
      '<label class="br-urlf"><span class="br-sec" id="br-sec">' + svg('lock') + '</span>' +
      '<input id="br-url" data-kb="search" data-enter="search" inputmode="none" type="text" placeholder="Search or type URL" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
      '<button class="br-av" data-br="set" aria-label="Browser settings"><span id="br-fav">C</span></button>' +
      '<button class="br-ib br-count" data-br="tabs" aria-label="Tabs"><i id="br-tc">1</i></button>' +
      '<button class="br-ib" data-br="menu" aria-label="Menu">' + svg('vdots') + '<i class="bd" id="br-mc"></i></button></div>' +
      '<div class="br-cons"><button class="br-cx" data-br="consoff" aria-label="Close console"><span class="ic-wrap">' + svg('x') + '</span><b>Close</b></button>' +
      '<label class="br-jsf"><span class="br-jp">›</span><input id="br-js" data-kb="code" data-enter="run" inputmode="none" type="text" placeholder="JavaScript" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
      '<button class="br-run" data-br="jsrun" aria-label="Run">Run</button></div>' +
      '<div class="br-prog"><i id="br-bar"></i></div>' +
      '<div id="br-slot"><div id="br-start"></div></div></div><div id="br-sheet" hidden></div>';
    $('#browser').addEventListener('click', e => {
      const b = e.target.closest('[data-br]'); if (b) act(b.dataset.br, b.dataset.i, b.dataset.go, b.dataset.d);
    });
    const u = $('#br-url');
    u.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); u.blur(); go(u.value); } });
    u.addEventListener('focus', () => { kbOpen = true; u.select(); apply(); });
    u.addEventListener('blur', () => { kbOpen = false; apply(); });
    const j = $('#br-js');
    j.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runJs(); } });
    j.addEventListener('focus', () => { kbOpen = true; apply(); });
    j.addEventListener('blur', () => { kbOpen = false; apply(); });
    try { new ResizeObserver(place).observe($('#br-slot')); } catch (e) {}
    window.addEventListener('resize', place);
  }

  function apply() {
    if (!built) return;
    const start = showStart(), t = curT(), list = inMode();
    const key = st.cur + '|' + (t && t.u || '');
    // the page navigated (address changed, same tab) while its console was open: tidy up; a full page load already removed it
    if (consOn[lastKey] && lastCur === st.cur && key !== lastKey) { try { N.brCmd('consoleoff', 0); } catch (e) {} delete consOn[lastKey]; }
    lastKey = key; lastCur = st.cur; cons = !!consOn[key] && !start;
    $('#browser').classList.toggle('cons-on', cons);
    $('#br-start').style.display = start ? 'block' : 'none';
    try { N.brVisible(onTop && !sheet && (!kbOpen || cons) && !start); } catch (e) {}
    const inp = $('#br-url'); if (document.activeElement !== inp) inp.value = (t && !homeMode) ? t.u : '';
    $('#br-sec').classList.toggle('warn', !!(t && !homeMode && t.u && t.u.indexOf('https') !== 0));
    $('#browser').classList.toggle('is-start', !!start);
    const fav = $('#br-fav'); if (fav) fav.innerHTML = priv() ? svg('mask') : 'C';
    $('#br-tc').textContent = Math.max(list.length, 1);
    $('#br-mc').textContent = (t && !start && t.m > 0) ? t.m : '';
    $('#br-bar').style.width = (t && t.p > 0 && t.p < 100 && !start ? t.p : 0) + '%';
    const dis = (k, off) => { const b = $('[data-br="' + k + '"]'); if (b) b.classList.toggle('dis', off); };
    dis('back', !((t && st.back && !homeMode) || (homeMode && t && t.u))); dis('fwd', !(t && st.fwd) || homeMode);
  }

  /* run a line of JavaScript in the page; the answer shows in the page's console log */
  function runJs() {
    const j = $('#br-js'), v = j.value.trim(); if (!v) return;
    try { N.brEval(v); } catch (e) {}
    j.value = '';
  }

  function renderStart() {
    if (!built) return;
    const eng = (ENG[cfg.se] || ENG.google)[0];
    const defs = [['Wikipedia', 'https://en.m.wikipedia.org'], ['News', 'https://text.npr.org'], ['Docs', 'https://www.gutenberg.org'], ['Maps', 'https://www.openstreetmap.org']];
    const sc = marks.slice(0, 8).map(m => [m.t || host(m.u), m.u]);
    for (const d of defs) if (sc.length < 8 && !sc.some(x => host(x[1]) === host(d[1]))) sc.push(d);
    const tiles = sc.map(a => '<button class="br-sct" data-br="go" data-go="' + esc(a[1]) + '"><span class="br-ci">' + esc((host(a[1])[0] || a[0][0] || '·').toUpperCase()) + '</span><b>' + esc(a[0]) + '</b></button>').join('');
    $('#br-start').innerHTML =
      '<div class="br-g">' + (eng === 'Google' ? [['G', '#4285f4'], ['o', '#ea4335'], ['o', '#fbbc05'], ['g', '#4285f4'], ['l', '#34a853'], ['e', '#ea4335']].map(([c, k]) => '<span style="color:' + k + '">' + c + '</span>').join('') : esc(eng)) + '</div>' +
      '<label class="br-sf"><span class="ic-wrap">' + svg('search') + '</span><input id="br-sq" data-kb="search" data-enter="search" inputmode="none" type="text" placeholder="Search ' + esc(eng) + ' or type a URL" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
      '<div class="br-pills"><button data-br="ai"><span class="ic-wrap">' + svg('spark') + '</span>Clin AI</button><button data-br="private"><span class="ic-wrap">' + svg('mask') + '</span>Private tab</button></div>' +
      '<div class="br-card"><div class="br-ct">Shortcuts</div><div class="br-scr">' + tiles + '</div></div>' +
      '<div class="br-card"><div class="br-ct">Privacy check</div><div class="br-sr"><span class="br-si">' + svg('shield') + '</span><div><b>' + (priv() ? 'Private session' : 'No history is kept') + '</b><small>' +
      (priv() ? 'Cookies and site data are erased when you close private tabs.' : 'Pages you visit are not saved. Private tabs also erase cookies when closed.') + '</small></div></div>' +
      (priv() ? '' : '<button class="br-cta" data-br="private">Open a private tab</button>') + '</div>';
    const q = $('#br-sq'); if (q) q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); try { Kb.hide(); } catch (er) {} go(q.value); } });
  }

  /* ---------- sheets ---------- */
  const rowx = (m, s, att, x, on) => '<div class="br-row' + (on ? ' on' : '') + '">' + (att ? '<button class="br-m" ' + att + '>' : '<div class="br-m">') +
    '<strong>' + esc(m) + '</strong><small>' + esc(s) + '</small>' + (att ? '</button>' : '</div>') + (x || '') + '</div>';
  const xb = att => '<button class="br-x" ' + att + ' aria-label="Remove">✕</button>';
  const tile = (g, l, a) => '<button class="br-tile" data-br="' + a + '"><i>' + g + '</i><b>' + l + '</b></button>';
  const vsrc = m => '/vault/' + encodeURIComponent(m.n);
  const vthumb = m => m.k === 'video' ? '/vaultthumb/' + encodeURIComponent(m.n) : vsrc(m);
  function playVault(m) {
    let ok = false;
    try { ok = !!(N.mvPlay && N.mvPlay(m.n)); } catch (e) {}
    if (!ok) vMsg = 'This video needs the latest launcher app before it can play.';
    return ok;
  }

  function renderSheet() {
    let t = '', h = '';
    if (sheet === 'menu') {
      t = 'Menu';
      const cb = t0 => !!(t0 && t0.u && !homeMode);
      const t1 = curT(), canB = (cb(t1) && st.back) || (homeMode && t1 && t1.u), canF = cb(t1) && st.fwd, canR = cb(t1), canM = cb(t1) && !priv();
      h = '<div class="br-quick">' + [['back', 'Back', 'qback', canB], ['fwd', 'Forward', 'qfwd', canF], ['reload', 'Reload', 'qreload', canR], ['star', 'Bookmark', 'addm', canM]].map(([ic, l, a, on]) =>
        '<button data-br="' + a + '"' + (on ? '' : ' class="dis"') + '><span class="ic-wrap">' + svg(ic) + '</span><b>' + l + '</b></button>').join('') + '</div>' +
        '<div class="br-tiles">' + [['＋', 'New tab', 'newtab'], ['◑', 'Private tab', 'private'],
        ['☰', 'Bookmarks', 'marks'], ['⇩', 'Grab media', 'grab'], ['▤', 'Vault', 'vault'], ['▶', 'Games', 'ink'],
        ['›_', cons ? 'Close console' : 'Console', 'cons'], ['↗', 'Open outside', 'ext'], ['⚙', 'Settings', 'set']].map(a => tile(a[0], a[1], a[2])).join('') + '</div>';
    } else if (sheet === 'tabs') {
      t = 'Tabs';
      h = '<div class="br-seg"><button data-br="mode" data-i="n" class="' + (!priv() ? 'on' : '') + '">Normal</button><button data-br="mode" data-i="p" class="' + (priv() ? 'on' : '') + '">Private</button></div>' +
        st.tabs.map((x, i) => (!!x.i !== priv()) ? '' : rowx(x.u ? (x.t || host(x.u)) : 'New tab', x.u || 'Start page', 'data-br="pick" data-i="' + i + '"', xb('data-br="closetab" data-i="' + i + '"'), i === st.cur)).join('') +
        '<button class="br-btn" data-br="newtab">＋ ' + (priv() ? 'New private tab' : 'New tab') + '</button>' +
        (priv() && inMode().length ? '<button class="br-btn" data-br="closepriv">Close all private tabs</button>' : '');
    } else if (sheet === 'marks') {
      t = 'Bookmarks';
      h = marks.map((m, i) => rowx(m.t, m.u, 'data-br="go" data-go="' + esc(m.u) + '"', xb('data-br="delm" data-i="' + i + '"'))).join('') || '<p class="br-sub">No bookmarks yet</p>';
    } else if (sheet === 'grab') {
      t = 'Grab media';
      if (media === null) h = '<p class="br-sub">Scanning this page…</p>';
      else if (!media.length) h = '<p class="br-sub">No videos or images found</p><p class="br-note" style="text-align:left">Start the video first, let it load for a moment, then tap Grab again.</p>';
      else {
        const KL = { video: 'Video', image: 'Image', hls: 'Stream', dash: 'Stream', blob: 'Blob' };
        h = '<p class="br-sub">' + media.length + ' found on this page</p>' + media.map((m, i) => {
          const sv = saves[m.u], direct = m.k === 'video' || m.k === 'image';
          const x = !direct ? '<span class="br-tag">N/A</span>' : sv && sv.done ? '<span class="br-tag">' + (sv.phone ? 'ON PHONE' : 'IN VAULT') + '</span>' :
            sv && !sv.err ? '<span class="br-tag">' + (sv.p >= 0 ? sv.p + '%' : '…') + '</span>' :
            '<button class="br-x br-xs" data-br="save" data-d="vault" data-i="' + i + '" aria-label="Save to vault">VAULT</button><button class="br-x br-xs" data-br="save" data-d="phone" data-i="' + i + '" aria-label="Download to phone">PHONE</button>';
          return rowx(KL[m.k] + ' · ' + host(m.u), sv && sv.err ? sv.err : sv && sv.done && sv.note ? sv.note : fname(m.u), '', x);
        }).join('') +
        '<p class="br-note" style="text-align:left">VAULT keeps the file private inside the launcher. PHONE downloads it to your gallery (Movies or Pictures / Clinton Browser). Streams (HLS/DASH), blob players and DRM-protected video cannot be saved. Only save what you have the right to keep.</p>';
      }
    } else if (sheet === 'vault') {
      t = 'Vault';
      h = vItems.length ? '<p class="br-sub">' + vItems.length + ' item' + (vItems.length > 1 ? 's' : '') + ' · private to this launcher</p><div class="br-grid">' +
        vItems.map((m, i) => '<button class="br-th" data-br="vopen" data-i="' + i + '">' + (m.k === 'video' ? '<img src="' + vthumb(m) + '" alt=""><span class="br-tag">VIDEO</span>' : '<img src="' + vsrc(m) + '" alt="">') + '<small>' + sz(m.s) + '</small></button>').join('') + '</div>'
        : '<p class="br-sub">Nothing saved yet</p><p class="br-note" style="text-align:left">Open a page with a video or photo, tap Grab, then save it here.</p>';
    } else if (sheet === 'view') {
      const m = vItems[vIdx]; if (!m) { openVault(); return; }
      t = m.k === 'video' ? 'Video' : 'Image';
      h = '<div class="br-media">' + (m.k === 'video' ? '<img src="' + vthumb(m) + '" alt="">' : '<img src="' + vsrc(m) + '" alt="">') + '</div>' +
        '<p class="br-sub">' + esc(m.n.replace(/^\d+_/, '')) + ' · ' + sz(m.s) + '</p>' + (vMsg ? '<p class="br-note" style="text-align:left">' + esc(vMsg) + '</p>' : '') +
        (m.k === 'video' ? '<button class="br-btn" data-br="vplay">Play</button>' : '') +
        '<button class="br-btn" data-br="vexp">Export to gallery</button><button class="br-btn" data-br="vdel">' + (delArm ? 'Tap again to delete' : 'Delete') + '</button><button class="br-btn" data-br="vback">Back to vault</button>';
    } else if (sheet === 'set') {
      t = 'Settings';
      const tg = (k, l, s) => '<div class="br-set"><div>' + l + '<small>' + s + '</small></div><button data-br="tg" data-i="' + k + '">' + (cfg[k] ? '■ On' : '□ Off') + '</button></div>';
      h = tg('gray', 'E‑ink grayscale', 'Removes colour from pages') + tg('cp', 'Close private tabs on exit', 'Erase them when you leave the browser') +
        '<div class="br-set"><div>Search engine<small>Used by the address bar</small></div><button data-br="se">' + (ENG[cfg.se] || ENG.google)[0] + '</button></div>' +
        '<button class="br-btn" data-br="wipe">Erase bookmarks</button>';
    }
    $('#br-sheet').innerHTML = '<div class="br-sh"><h3>' + esc(t) + '</h3><button class="chip" data-br="sheetx">Close ✕</button></div><div class="br-sb">' + h + '</div>';
  }
  function openSheet(n) { sheet = n; renderSheet(); $('#br-sheet').hidden = false; apply(); }
  function closeSheet() { sheet = ''; const s = $('#br-sheet'); if (s) s.hidden = true; apply(); }
  function openVault() { vaultOK = true; try { vItems = N.mvList() || []; } catch (e) { vItems = []; } delArm = false; vMsg = ''; openSheet('vault'); }
  const gate = cb => { if (vaultOK) cb(); else if (window.__vaultGate) window.__vaultGate(cb); else cb(); };

  function act(k, i, u, d) {
    const t = curT();
    switch (k) {
      case 'back': if (homeMode) { homeMode = false; apply(); } else N.brCmd('back', 0); break;
      case 'fwd': N.brCmd('fwd', 0); break;
      case 'ai': if (window.__openLayer) window.__openLayer('chat'); break;
      case 'qback': closeSheet(); act('back'); break;
      case 'qfwd': closeSheet(); act('fwd'); break;
      case 'qreload': closeSheet(); act('reload'); break;
      case 'gsearch': { const q = $('#br-sq'); if (q && q.value.trim()) go(q.value); else if (q) q.focus(); break; }
      case 'lucky': { const q = $('#br-sq'); if (q && q.value.trim()) go('https://www.google.com/search?btnI=1&q=' + encodeURIComponent(q.value.trim())); else if (q) q.focus(); break; }
      case 'closecur': if (t) N.brCmd('close', st.cur); break;
      case 'reload': if (t && t.u && !homeMode) N.brCmd('reload', 0); break;
      case 'home': homeMode = true; closeSheet(); renderStart(); apply(); break;
      case 'tabs': case 'menu': case 'marks': case 'set': openSheet(k); break;
      case 'sheetx': closeSheet(); break;
      case 'go': go(u); break;
      case 'mode': { setMode(i); const x = st.tabs.findIndex(y => !!y.i === priv()); if (x >= 0) N.brCmd('switch', x); renderSheet(); break; }
      case 'private': setMode('p'); closeSheet(); N.brNewTab('', true); break;
      case 'closepriv': N.brCmd('closeinc', 0); setMode('n'); closeSheet(); break;
      case 'newtab': homeMode = false; closeSheet(); N.brNewTab('', priv()); renderStart(); break;
      case 'pick': homeMode = false; closeSheet(); N.brCmd('switch', +i); break;
      case 'closetab': N.brCmd('close', +i); break;
      case 'addm': if (t && t.u && !priv() && !marks.some(m => m.u === t.u)) { marks.push({ t: t.t || host(t.u), u: t.u }); save(); } openSheet('marks'); break;
      case 'delm': marks.splice(+i, 1); save(); renderSheet(); break;
      case 'wipe': marks = []; save(); renderSheet(); renderStart(); break;
      case 'tg': cfg[i] = !cfg[i]; save(); if (i === 'gray') N.brGray(cfg.gray); renderSheet(); break;
      case 'se': { const k = Object.keys(ENG); cfg.se = k[(k.indexOf(cfg.se) + 1) % k.length]; } save(); renderSheet(); break;
      case 'cons': {
        closeSheet();
        const k = st.cur + '|' + (t && t.u || '');
        if (cons) { try { N.brCmd('consoleoff', 0); } catch (e) {} delete consOn[k]; apply(); }
        else if (t && t.u && !showStart()) { consOn[k] = true; setTimeout(() => N.brCmd('console', 0), 80); apply(); }
        break;
      }
      case 'consoff': { const k = st.cur + '|' + (t && t.u || ''); try { N.brCmd('consoleoff', 0); } catch (e) {} delete consOn[k]; try { Kb.hide(); } catch (e) {} kbOpen = false; apply(); break; }
      case 'jsrun': runJs(); break;
      case 'ext': if (t && t.u) N.openUrl(t.u); break;
      case 'ink': if (window.__openLayer) window.__openLayer('ink'); break;
      case 'grab': if (!t || showStart()) media = []; else { media = null; N.brCmd('scan', 0); } openSheet('grab'); break;
      case 'save': {
        const m = media && media[+i]; if (!m) break;
        const id = 's' + Date.now() + i; saves[m.u] = { id, p: -1 }; byId[id] = m.u;
        N.brSave(id, m.u, (t && t.t) || fname(m.u), d || 'vault'); renderSheet(); break;
      }
      case 'vault': gate(openVault); break;
      case 'vopen': {
        vIdx = +i; delArm = false; vMsg = '';
        const m = vItems[vIdx];
        openSheet('view');
        if (m && m.k === 'video' && !playVault(m)) renderSheet();
        break;
      }
      case 'vplay': { const m = vItems[vIdx]; if (m && m.k === 'video' && !playVault(m)) renderSheet(); break; }
      case 'vback': openVault(); break;
      case 'vdel': { const m = vItems[vIdx]; if (!m) break; if (!delArm) { delArm = true; renderSheet(); } else { N.mvDelete(m.n); openVault(); } break; }
      case 'vexp': { const m = vItems[vIdx]; if (!m) break; vMsg = N.mvExport(m.n) ? 'Copied to the gallery (Movies or Pictures / ClinVault).' : 'Export needs Android 10 or newer.'; renderSheet(); break; }
    }
  }

  window.__brState = s => { try { st = JSON.parse(s); } catch (e) { return; } apply(); if (sheet === 'tabs' || sheet === 'menu') renderSheet(); };
  window.__brMedia = s => { try { media = JSON.parse(s); } catch (e) { media = []; } if (sheet === 'grab') renderSheet(); };
  window.__brSave = s => {
    let o; try { o = JSON.parse(s); } catch (e) { return; }
    const u = byId[o.id]; if (!u) return;
    saves[u] = Object.assign(saves[u] || {}, o); if (sheet === 'grab') renderSheet();
  };

  window.Browser = {
    start() { build(); onTop = true; try { N.brGray(cfg.gray); } catch (e) {} renderStart(); setTimeout(place, 80); setTimeout(place, 480); apply(); },
    /* the launcher calls this whenever the layer stack changes */
    sync(top) { onTop = top === 'browser'; if (!built) return; if (onTop) place(); apply(); },
    /* the browser layer was closed: lock the vault, end the private session */
    closed() {
      if (!built) return;
      if (cfg.cp) N.brCmd('closeinc', 0);
      vaultOK = false; vItems = []; sheet = ''; $('#br-sheet').hidden = true; setMode('n');
    },
    /* hardware back: true when the browser used it */
    back() {
      if (sheet === 'view') { openVault(); return true; }
      if (sheet) { closeSheet(); return true; }
      const t = curT();
      if (homeMode && t && t.u) { homeMode = false; apply(); return true; }
      if (t && st.back && !showStart()) { N.brCmd('back', 0); return true; }
      return false;
    }
  };
})();
