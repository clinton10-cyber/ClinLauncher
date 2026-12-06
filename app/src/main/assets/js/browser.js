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
    back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>', grab: '<path d="M12 4v10M7.5 10l4.5 4.5 4.5-4.5M5 19h14"/>',
    tabs: '<rect x="3" y="4" width="18" height="16" rx="5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', reload: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const svg = k => '<svg class="ic" viewBox="0 0 24 24">' + IC[k] + '</svg>';

  let cfg = Object.assign({ gray: true, se: 'google', cp: true }, LS.get('br.cfg', {}));
  if (!LS.get('br.se2', 0)) { if (cfg.se === 'ddg') cfg.se = 'google'; LS.set('br.se2', 1); }
  let marks = LS.get('br.marks', [
    { t: 'Wikipedia', u: 'https://en.m.wikipedia.org' }, { t: 'Gutenberg', u: 'https://www.gutenberg.org' },
    { t: 'Standard Ebooks', u: 'https://standardebooks.org' }, { t: 'NPR Text', u: 'https://text.npr.org' },
    { t: 'Hacker News', u: 'https://news.ycombinator.com' }, { t: 'Wikisource', u: 'https://en.m.wikisource.org' }]);
  let hist = LS.get('br.hist', []);
  let st = { cur: -1, tabs: [], back: false, fwd: false };
  let built = false, onTop = false, sheet = '', kbOpen = false, homeMode = false, mode = 'n';
  let media = null, saves = {}, byId = {}, vaultOK = false, vItems = [], vIdx = -1, vMsg = '', delArm = false;
  const priv = () => mode === 'p';
  const curT = () => { const t = st.tabs[st.cur]; return t && !!t.i === priv() ? t : null; };
  const save = () => { LS.set('br.cfg', cfg); LS.set('br.marks', marks); LS.set('br.hist', hist); };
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
    if (!priv()) { hist.unshift({ u, d: Date.now() }); hist = hist.slice(0, 100); save(); }   // private tabs leave no history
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
    const dock = [['back', 'Back'], ['fwd', 'Next'], ['grab', 'Grab'], ['tabs', 'Tabs'], ['menu', 'Menu']].map(([k, l]) =>
      '<button data-br="' + k + '"><span class="g">' + svg(k) + (k === 'tabs' ? '<i id="br-tc">0</i>' : k === 'grab' ? '<i class="bd" id="br-mc"></i>' : '') + '</span><b>' + l + '</b></button>').join('');
    $('#browser').innerHTML =
      '<div id="br-col"><div class="bar"><label class="field"><span class="br-sec" id="br-sec">⌂</span>' +
      '<input id="br-url" data-kb="search" data-enter="go" inputmode="none" type="text" placeholder="Search or enter address" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
      '<button class="xbtn" data-br="gosearch" aria-label="Search"><span class="ic-wrap">' + svg('search') + '</span></button>' +
      '<button class="xbtn" data-br="reload" aria-label="Reload"><span class="ic-wrap">' + svg('reload') + '</span></button>' +
      '<button class="xbtn" data-close="browser" aria-label="Close browser"><span class="ic-wrap">' + svg('x') + '</span></button></div>' +
      '<div class="br-meta"><span id="br-title">Clinton Browser</span><span id="br-tabn"></span></div>' +
      '<div class="br-prog"><i id="br-bar"></i></div>' +
      '<div id="br-slot"><div id="br-start"></div></div>' +
      '<div class="br-dock">' + dock + '</div></div><div id="br-sheet" hidden></div>';
    $('#browser').addEventListener('click', e => {
      const b = e.target.closest('[data-br]'); if (b) act(b.dataset.br, b.dataset.i, b.dataset.go, b.dataset.d);
    });
    const u = $('#br-url');
    u.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); u.blur(); go(u.value); } });
    u.addEventListener('focus', () => { kbOpen = true; u.select(); apply(); });
    u.addEventListener('blur', () => { kbOpen = false; apply(); });
    try { new ResizeObserver(place).observe($('#br-slot')); } catch (e) {}
    window.addEventListener('resize', place);
  }

  function apply() {
    if (!built) return;
    const start = showStart(), t = curT(), list = inMode();
    $('#br-start').style.display = start ? 'block' : 'none';
    try { N.brVisible(onTop && !sheet && !kbOpen && !start); } catch (e) {}
    const inp = $('#br-url'); if (document.activeElement !== inp) inp.value = (t && !homeMode) ? t.u : '';
    $('#br-sec').textContent = (!t || homeMode || !t.u) ? '⌂' : (t.u.indexOf('https') === 0 ? '▣' : '△');
    $('#br-title').textContent = start ? (priv() ? 'Private browsing' : 'Clinton Browser') : (t.t || host(t.u));
    $('#br-tabn').textContent = 'Tab ' + (t ? list.indexOf(t) + 1 : 1) + ' / ' + Math.max(list.length, 1);
    $('#br-tc').textContent = list.length;
    $('#br-mc').textContent = (t && !start && t.m > 0) ? t.m : '';
    $('#br-bar').style.width = (t && t.p > 0 && t.p < 100 && !start ? t.p : 0) + '%';
    const dis = (k, off) => { const b = $('[data-br="' + k + '"]'); if (b) b.classList.toggle('dis', off); };
    dis('back', !((t && st.back && !homeMode) || (homeMode && t && t.u))); dis('fwd', !(t && st.fwd) || homeMode);
  }

  function renderStart() {
    if (!built) return;
    const n = new Date();
    const tm = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const d = n.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    $('#br-start').innerHTML =
      '<div class="br-hero"><div class="brand">Clinton · ' + (priv() ? 'Private' : 'Browser') + '</div><div class="rule" style="margin:16px auto 0"></div><div class="br-time">' + tm + '</div><div class="br-date">' + d + '</div></div>' +
      (priv() ? '<p class="br-note">Private tabs keep no history. When you close them, cookies and storage for the sites you opened are erased.</p>' : '') +
      '<div class="eyebrow br-h">Quick access</div><div class="br-tiles">' +
      marks.slice(0, 6).map(m => '<button class="br-tile" data-br="go" data-go="' + esc(m.u) + '"><i>' + esc((m.t[0] || '?').toUpperCase()) + '</i><b>' + esc(m.t) + '</b></button>').join('') + '</div>' +
      '<div class="eyebrow br-h">Library</div><div class="br-tiles"><button class="br-tile" data-br="vault"><i>▤</i><b>Vault</b></button><button class="br-tile" data-br="ink"><i>▶</i><b>Games</b></button><button class="br-tile" data-br="private"><i>◑</i><b>Private</b></button></div>';
  }

  /* ---------- sheets ---------- */
  const rowx = (m, s, att, x, on) => '<div class="br-row' + (on ? ' on' : '') + '">' + (att ? '<button class="br-m" ' + att + '>' : '<div class="br-m">') +
    '<strong>' + esc(m) + '</strong><small>' + esc(s) + '</small>' + (att ? '</button>' : '</div>') + (x || '') + '</div>';
  const xb = att => '<button class="br-x" ' + att + ' aria-label="Remove">✕</button>';
  const tile = (g, l, a) => '<button class="br-tile" data-br="' + a + '"><i>' + g + '</i><b>' + l + '</b></button>';
  const vsrc = m => '/vault/' + encodeURIComponent(m.n);

  function renderSheet() {
    let t = '', h = '';
    if (sheet === 'menu') {
      t = 'Menu';
      h = '<div class="br-tiles">' + [['＋', 'New tab', 'newtab'], ['◑', 'Private tab', 'private'], ['⌂', 'Start page', 'home'], ['★', 'Bookmark', 'addm'],
        ['☰', 'Bookmarks', 'marks'], ['↺', 'History', 'hist'], ['⇩', 'Grab media', 'grab'], ['▤', 'Vault', 'vault'], ['▶', 'Games', 'ink'],
        ['›_', 'Console', 'cons'], ['↗', 'Open outside', 'ext'], ['⚙', 'Settings', 'set']].map(a => tile(a[0], a[1], a[2])).join('') + '</div>';
    } else if (sheet === 'tabs') {
      t = 'Tabs';
      h = '<div class="br-seg"><button data-br="mode" data-i="n" class="' + (!priv() ? 'on' : '') + '">Normal</button><button data-br="mode" data-i="p" class="' + (priv() ? 'on' : '') + '">Private</button></div>' +
        st.tabs.map((x, i) => (!!x.i !== priv()) ? '' : rowx(x.u ? (x.t || host(x.u)) : 'New tab', x.u || 'Start page', 'data-br="pick" data-i="' + i + '"', xb('data-br="closetab" data-i="' + i + '"'), i === st.cur)).join('') +
        '<button class="br-btn" data-br="newtab">＋ ' + (priv() ? 'New private tab' : 'New tab') + '</button>' +
        (priv() && inMode().length ? '<button class="br-btn" data-br="closepriv">Close all private tabs</button>' : '');
    } else if (sheet === 'marks') {
      t = 'Bookmarks';
      h = marks.map((m, i) => rowx(m.t, m.u, 'data-br="go" data-go="' + esc(m.u) + '"', xb('data-br="delm" data-i="' + i + '"'))).join('') || '<p class="br-sub">No bookmarks yet</p>';
    } else if (sheet === 'hist') {
      t = 'History';
      h = hist.map(x => rowx(host(x.u), x.u, 'data-br="go" data-go="' + esc(x.u) + '"')).join('') || '<p class="br-sub">Nothing here yet</p>';
      if (hist.length) h += '<button class="br-btn" data-br="clrh">Clear history</button>';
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
        vItems.map((m, i) => '<button class="br-th" data-br="vopen" data-i="' + i + '">' + (m.k === 'video' ? '<video src="' + vsrc(m) + '#t=0.1" preload="metadata" muted playsinline></video><span class="br-tag">VIDEO</span>' : '<img src="' + vsrc(m) + '" alt="">') + '<small>' + sz(m.s) + '</small></button>').join('') + '</div>'
        : '<p class="br-sub">Nothing saved yet</p><p class="br-note" style="text-align:left">Open a page with a video or photo, tap Grab, then save it here.</p>';
    } else if (sheet === 'view') {
      const m = vItems[vIdx]; if (!m) { openVault(); return; }
      t = m.k === 'video' ? 'Video' : 'Image';
      h = '<div class="br-media">' + (m.k === 'video' ? '<video src="' + vsrc(m) + '" controls playsinline autoplay></video>' : '<img src="' + vsrc(m) + '" alt="">') + '</div>' +
        '<p class="br-sub">' + esc(m.n.replace(/^\d+_/, '')) + ' · ' + sz(m.s) + '</p>' + (vMsg ? '<p class="br-note" style="text-align:left">' + esc(vMsg) + '</p>' : '') +
        '<button class="br-btn" data-br="vexp">Export to gallery</button><button class="br-btn" data-br="vdel">' + (delArm ? 'Tap again to delete' : 'Delete') + '</button><button class="br-btn" data-br="vback">Back to vault</button>';
    } else if (sheet === 'set') {
      t = 'Settings';
      const tg = (k, l, s) => '<div class="br-set"><div>' + l + '<small>' + s + '</small></div><button data-br="tg" data-i="' + k + '">' + (cfg[k] ? '■ On' : '□ Off') + '</button></div>';
      h = tg('gray', 'E‑ink grayscale', 'Removes colour from pages') + tg('cp', 'Close private tabs on exit', 'Erase them when you leave the browser') +
        '<div class="br-set"><div>Search engine<small>Used by the address bar</small></div><button data-br="se">' + (ENG[cfg.se] || ENG.google)[0] + '</button></div>' +
        '<button class="br-btn" data-br="wipe">Erase bookmarks and history</button>';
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
      case 'gosearch': { const u = $('#br-url'); if (u) { u.blur(); try { Kb.hide(); } catch (e) {} go(u.value); } break; }
      case 'reload': if (t && t.u && !homeMode) N.brCmd('reload', 0); break;
      case 'home': homeMode = true; closeSheet(); renderStart(); apply(); break;
      case 'tabs': case 'menu': case 'marks': case 'hist': case 'set': openSheet(k); break;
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
      case 'clrh': hist = []; save(); renderSheet(); break;
      case 'wipe': marks = []; hist = []; save(); renderSheet(); renderStart(); break;
      case 'tg': cfg[i] = !cfg[i]; save(); if (i === 'gray') N.brGray(cfg.gray); renderSheet(); break;
      case 'se': { const k = Object.keys(ENG); cfg.se = k[(k.indexOf(cfg.se) + 1) % k.length]; } save(); renderSheet(); break;
      case 'cons': closeSheet(); setTimeout(() => N.brCmd('console', 0), 80); break;
      case 'ext': if (t && t.u) N.openUrl(t.u); break;
      case 'ink': if (window.__openLayer) window.__openLayer('ink'); break;
      case 'grab': if (!t || showStart()) media = []; else { media = null; N.brCmd('scan', 0); } openSheet('grab'); break;
      case 'save': {
        const m = media && media[+i]; if (!m) break;
        const id = 's' + Date.now() + i; saves[m.u] = { id, p: -1 }; byId[id] = m.u;
        N.brSave(id, m.u, (t && t.t) || fname(m.u), d || 'vault'); renderSheet(); break;
      }
      case 'vault': gate(openVault); break;
      case 'vopen': vIdx = +i; delArm = false; vMsg = ''; openSheet('view'); break;
      case 'vback': openVault(); break;
      case 'vdel': { const m = vItems[vIdx]; if (!m) break; if (!delArm) { delArm = true; renderSheet(); } else { N.mvDelete(m.n); openVault(); } break; }
      case 'vexp': { const m = vItems[vIdx]; if (!m) break; vMsg = N.mvExport(m.n) ? 'Copied to the gallery (Movies or Pictures / ClinVault).' : 'Export needs Android 10 or newer.'; renderSheet(); break; }
    }
  }

  window.__brState = s => { try { st = JSON.parse(s); } catch (e) { return; } apply(); if (sheet === 'tabs') renderSheet(); };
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
