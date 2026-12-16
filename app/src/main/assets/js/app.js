/* ClinLauncher · UI logic */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const N = window.Native;
  const body = document.body;

  /* ================= state ================= */
  const DEF = { assist: 'command', name: 'Clinton', theme: 'paper', flash: true, anim: true, glance: true, ctx: true, f: false, pinned: null, hidden: [], seen: false, stick: true, kb: true, kvol: 60, csb: true, grec: true, shade: true, voice: true, sbg: 'auto', sbh: 16, wpm: true, fx: 'twinkle', voiceEng: 'auto', rcGone: {}, season: 'auto', seasonLast: 'auto', sfx: true, ninjaai: true };
  /* Layout / text / notch settings (no secrets here: AI keys live only in Kotlin). */
  const UI_DEF = { smart: false, cols: 4, rows: 4, ico: 46, lbl: 100, rgap: 0, igap: 9, labels: true, text: 100, isl: 'island', islSize: 'm', islDur: 5, islAnim: 'pop', islY: 0, islGreet: true, islRest: false, glance: 100 };
  let cfg = Object.assign({}, DEF);
  try { Object.assign(cfg, JSON.parse(localStorage.getItem('clin.cfg') || '{}')); } catch (e) {}
  cfg.ui = Object.assign({}, UI_DEF, cfg.ui && typeof cfg.ui === 'object' ? cfg.ui : {});
  /* Native SharedPreferences survive reboot with the app; restore season/fx if present. */
  try {
    if (window.Native && Native.getPref) {
      const ns = Native.getPref('season'); if (ns) cfg.season = ns;
      const nl = Native.getPref('seasonLast'); if (nl) cfg.seasonLast = nl;
      const nx = Native.getPref('sfx'); if (nx === '0' || nx === '1') cfg.sfx = nx === '1';
      const nf = Native.getPref('fx'); if (nf) cfg.fx = nf;
    }
  } catch (e) {}
  if (!cfg.seasonLast || cfg.seasonLast === 'off') cfg.seasonLast = (cfg.season && cfg.season !== 'off') ? cfg.season : 'auto';
  window.Kb && (Kb.enabled = () => cfg.kb !== false);
  const save = () => {
    try { localStorage.setItem('clin.cfg', JSON.stringify(cfg)); } catch (e) {}
    try {
      if (window.Native && Native.setPref) {
        Native.setPref('season', String(cfg.season || 'auto'));
        Native.setPref('seasonLast', String(cfg.seasonLast || 'auto'));
        Native.setPref('sfx', cfg.sfx === false ? '0' : '1');
        Native.setPref('fx', String(cfg.fx || 'off'));
      }
    } catch (e) {}
  };

  const S = { apps: [], byPkg: {}, roles: {}, notifs: [], events: null, tg: {}, battery: { level: -1, charging: false }, access: true, badges: new Set(), wx: null, bright: { pct: 50, canWrite: true } };

  /* ================= helpers ================= */
  const fmtClock = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fmtShort = ms => { const d = new Date(ms); let h = d.getHours(); const m = d.getMinutes(), ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + ap; };
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good Night' : h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'; };
  const buzz = () => { try { N.haptic(); } catch (e) {} };
  let toastT;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2400); }
  window.toast = toast;
  function flash() { if (!cfg.flash) return; const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  // fill <span data-ic="name">
  function hydrateIcons(root) {
    $$('[data-ic]', root || document).forEach(el => { if (!el.firstChild) el.innerHTML = el.dataset.ic === 'cal' ? calIcon() : ico(el.dataset.ic); });
    $$('[data-brand]', root || document).forEach(el => { if (!el.firstChild) el.innerHTML = brandMark(); });
  }
  const vis = arr => arr.filter(n => !cfg.hidden.includes(n.pkg));
  /* Virtual apps: show in the drawer / home like real apps, but open inside the launcher. */
  const SETTINGS_PKG = 'clin:settings', SETTINGS_APP = { p: SETTINGS_PKG, l: 'Clin Settings' };
  const BUMBLE_PKG = 'clin:bumble', BUMBLE_APP = { p: BUMBLE_PKG, l: 'Bumble' };
  const INK_PKG = 'clin:ink', INK_APP = { p: INK_PKG, l: 'Ink Games' };
  const BROWSER_PKG = 'clin:browser', BROWSER_APP = { p: BROWSER_PKG, l: 'Clinton Browser' };
  const HOUSE_PKG = 'clin:house', HOUSE_APP = { p: HOUSE_PKG, l: 'Kage House' };
  const NATIVE = [['clin:phone', 'Phone', 'aphone'], ['clin:contacts', 'Contacts', 'acontacts'], ['clin:notes', 'Notes', 'anotes'], ['clin:rec', 'Voice Recorder', 'arec'], ['clin:camera', 'Camera', 'acam']];
  const NAPP = {}; NATIVE.forEach(([p, l, id]) => { NAPP[p] = { p, l, id }; });
  const VIRTUAL = Object.assign({}, NAPP, { [SETTINGS_PKG]: SETTINGS_APP, [BUMBLE_PKG]: BUMBLE_APP, [INK_PKG]: INK_APP, [BROWSER_PKG]: BROWSER_APP, [HOUSE_PKG]: HOUSE_APP });
  const isVirtual = p => !!VIRTUAL[p];
  const launch = p => {
    if (p === SETTINGS_PKG) { setTimeout(() => { closeAll(); open('clinset'); }, 30); return; }
    if (p === BUMBLE_PKG) { setTimeout(() => { closeAll(); open('chat'); }, 30); return; }
    if (p === INK_PKG) { setTimeout(() => { closeAll(); open('ink'); }, 30); return; }
    if (NAPP[p]) { const id = NAPP[p].id; setTimeout(() => { closeAll(); open(id); }, 30); return; }
    if (p === BROWSER_PKG) { setTimeout(() => { closeAll(); open('browser'); }, 30); return; }
    if (p === HOUSE_PKG) { setTimeout(() => { closeAll(); open('stickworld'); }, 30); return; }
    try { rcRevive(p); } catch (e) {}
    N.launch(p);
  };

  /* ================= icons ================= */
  /* --- custom icon store: { pkg: {t:'svg',v,src}|{t:'glyph',v}|{t:'real'} } --- */
  let ICONSET = {};
  try { ICONSET = JSON.parse(localStorage.getItem('clin.icons') || '{}') || {}; } catch (e) { ICONSET = {}; }
  const saveIcons = () => { try { localStorage.setItem('clin.icons', JSON.stringify(ICONSET)); } catch (e) { toast('Icon storage is full'); } };

  const SVG_TAGS = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
  const SVG_ATTR = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'clip-rule', 'pathLength']);
  const ROOT_ATTR = new Set(['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']);
  function svgColor(v) {
    v = String(v).trim().toLowerCase().replace(/\s+/g, '');
    if (v === 'none' || v === 'transparent') return 'none';
    if (v === 'currentcolor') return 'currentColor';
    if (/^(#fff|#ffffff|white|rgb\(255,255,255\))$/.test(v)) return 'var(--paper)';
    return 'currentColor';
  }
  /* Rebuild any pasted / AI-made SVG from a strict whitelist. Returns clean markup or null. */
  function svgSafe(src) {
    src = String(src || '').trim(); if (!src || src.length > 24000) return null;
    const m = src.match(/<svg[\s\S]*<\/svg>/i); if (m) src = m[0];
    else if (/^<(path|circle|rect|line|polyline|polygon|ellipse|g)\b/i.test(src)) src = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + src + '</svg>';
    else return null;
    if (!/xmlns=/.test(src.slice(0, 200))) src = src.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    let doc; try { doc = new DOMParser().parseFromString(src, 'image/svg+xml'); } catch (e) { return null; }
    if (doc.querySelector('parsererror')) return null;
    const root = doc.documentElement; if (!root || root.localName !== 'svg') return null;
    let count = 0;
    const build = n => {
      const tag = n.localName; if (!SVG_TAGS.has(tag) || ++count > 80) return '';
      let at = '';
      for (const a of Array.from(n.attributes)) {
        if (!SVG_ATTR.has(a.name)) continue; let v = a.value;
        if (a.name === 'fill' || a.name === 'stroke') v = svgColor(v);
        if (/url\(|javascript|expression|data:/i.test(v) || v.length > 6000) continue;
        at += ` ${a.name}="${esc(v)}"`;
      }
      return `<${tag}${at}>${Array.from(n.children).map(build).join('')}</${tag}>`;
    };
    const inner = Array.from(root.children).map(build).join(''); if (!inner || count === 0) return null;
    let vb = root.getAttribute('viewBox');
    if (!vb || !/^[\d.\s,-]+$/.test(vb)) { const w = parseFloat(root.getAttribute('width')), h = parseFloat(root.getAttribute('height')); vb = (w > 0 && h > 0) ? `0 0 ${w} ${h}` : '0 0 24 24'; }
    let ra = ''; ROOT_ATTR.forEach(k => { const v = root.getAttribute(k); if (v != null) ra += ` ${k}="${esc(k === 'fill' || k === 'stroke' ? svgColor(v) : v)}"`; });
    return `<svg class="ic custom" viewBox="${esc(vb)}"${ra} aria-hidden="true">${inner}</svg>`;
  }
  const realImg = app => {
    if (!N.real) return `<span class="letter">${esc((app.l || '?')[0])}</span>`;
    return `<img src="/icons/mono/${esc(app.p)}.png" alt="" draggable="false" onerror="iconErr(this,'${esc(app.p)}','${esc((app.l || '?')[0])}')">`;
  };
  function iconHTML(app) {
    if (app.p === SETTINGS_PKG) return ico('sliders');
    if (app.p === BUMBLE_PKG) return ico('message');
    if (app.p === INK_PKG) return ico('game');
    if (app.p === BROWSER_PKG) return ico('globe');
    const o = ICONSET[app.p];
    if (o) {
      if (o.t === 'svg' && o.v) return o.v;
      if (o.t === 'glyph' && window.ICONS[o.v]) return o.v === 'cal' ? calIcon() : ico(o.v);
      if (o.t === 'real') return realImg(app);
    }
    const g = glyphFor(app.p, app.l);
    if (g === 'cal') return calIcon();
    if (g) return ico(g);
    return realImg(app);
  }
  function rerenderIcons() {
    renderHome(); renderDock();
    if (stack.includes('drawer')) drawList($('#d-q').value);
    if (stack.includes('vault')) renderVault();
    if (stack.includes('panel')) renderNotifs();
    if (stack.includes('hidepick')) hpList($('#hp-q').value);
    if (stack.includes('iconlist')) ilList($('#il-q').value);
  }
  window.iconErr = function (img, p, l) {
    if (img.dataset.f) { const s = document.createElement('span'); s.className = 'letter'; s.textContent = l; img.replaceWith(s); return; }
    img.dataset.f = 1; img.classList.add('gray'); img.src = '/icons/full/' + p + '.png';
  };
  const appFor = n => S.byPkg[n.pkg] || { p: n.pkg, l: n.app };

  /* ================= data ================= */
  function findPkg(re) { const a = S.apps.find(x => re.test(x.p)); return a && a.p; }
  function findLabel(re) { const a = S.apps.find(x => re.test(x.l) || re.test(x.p)); return a && a.p; }
  function defaultPinned() {
    const out = [], add = p => { if (p && S.byPkg[p] && !out.includes(p)) out.push(p); }, r = S.roles;
    ['phone', 'messages', 'camera', 'gallery', 'music', 'settings', 'browser'].forEach(k => add(r[k]));
    add(findPkg(/^com\.whatsapp$/));
    add(r.maps); add(r.calendar); add(findLabel(/keep|notes|notepad|memo/i)); add(r.calculator); add(r.clock); add(r.files);
    add(findPkg(/^com\.google\.android\.youtube$/)); add(findPkg(/^com\.instagram\.android$/));
    add(BUMBLE_PKG);
    return out;
  }
  function loadApps() {
    S.apps = N.getApps(); S.byPkg = {}; S.apps.forEach(a => { S.byPkg[a.p] = a; });
    Object.keys(VIRTUAL).forEach(p => { S.byPkg[p] = VIRTUAL[p]; });
    if (window.Kb) Kb.vocab = S.apps.map(a => a.l).concat(['Bumble', 'Chat', 'Ink', 'Games', 'Browser', 'Clinton']);
    S.roles = N.getRoles();
    if (!cfg.pinned) { cfg.pinned = defaultPinned(); save(); }
    /* the launcher's own Phone, Contacts, Notes and Voice Recorder take the place of the system ones on home (once) */
    if (!cfg.nativeHome) {
      cfg.nativeHome = true;
      const sys = /^(com\.(google\.)?android\.(dialer|contacts)|com\.google\.android\.(dialer|contacts|keep)|com\.samsung\.android\.(dialer|contacts|app\.notes|voicenote)|com\.android\.(soundrecorder|incallui)|com\.google\.android\.apps\.recorder|com\.miui\.(notes|soundrecorder)|com\.coloros\.(notes|soundrecorder)|com\.oneplus\.(note|soundrecorder))/i;
      cfg.pinned = NATIVE.map(n => n[0]).concat((cfg.pinned || []).filter(p => !sys.test(p) && !NAPP[p]));
      save();
    }
    /* Kage's house icon goes on home once */
    if (!cfg.houseHome) {
      cfg.houseHome = true;
      const pn = (cfg.pinned || []).slice(); if (!pn.includes(HOUSE_PKG)) { const i = pn.indexOf('clin:rec'); pn.splice(i >= 0 ? i + 1 : pn.length, 0, HOUSE_PKG); cfg.pinned = pn; }
      save();
    }
    /* the launcher's own Camera replaces the system camera on home (once) */
    if (!cfg.camHome) {
      cfg.camHome = true;
      const CAM = 'clin:camera', seen = new Set();
      cfg.pinned = (cfg.pinned || []).map(p => /camera/i.test(p) && p !== CAM ? CAM : p).filter(p => !seen.has(p) && seen.add(p));
      if (!cfg.pinned.includes(CAM)) cfg.pinned.splice(Math.min(2, cfg.pinned.length), 0, CAM);
      save();
    }
    /* ensure Bumble is on home once (for installs that already had a pinned list) */
    if (!cfg.bumbleHome) {
      cfg.bumbleHome = true;
      if (!(cfg.pinned || []).includes(BUMBLE_PKG)) { cfg.pinned = (cfg.pinned || []).concat([BUMBLE_PKG]); }
      save();
    }
  }
  function loadState() {
    S.battery = N.getBattery(); S.tg = N.getToggles(); S.access = N.hasNotifAccess(); S.notifs = vis(N.getNotifications());
    S.events = N.getEvents(); S.badges = new Set(S.notifs.map(n => n.pkg)); S.bright = N.getBrightness();
  }

  /* ================= layers ================= */
  const stack = [];
  window.ClinStack = { top: () => stack.length ? stack[stack.length - 1] : '' };
  let vaultOK = false;
  const hooks = { aphone: () => NApps.render('aphone'), acontacts: () => NApps.render('acontacts'), anotes: () => NApps.render('anotes'), arec: () => NApps.render('arec'), acam: () => NCam.render(), drawer: renderDrawer, panel: renderPanel, agenda: renderAgenda, recents: renderRecents, profile: renderProfile, spot: openSpot, chat: openChat, vault: renderVault, hidepick: renderHidePick, iconlist: renderIconList, iconed: renderEditor, aikeys: renderAIKeys, aiedit: renderAIEdit, clinset: renderClinSet, ink: () => { try { Ink.start(); } catch (e) {} }, browser: () => { try { Browser.start(); } catch (e) {} }, stickworld: () => { try { World.start(); } catch (e) {} } };
  const NAPP_IDS = ['aphone', 'acontacts', 'anotes', 'arec'];
  setTimeout(() => { try { voiceInit(); } catch (e) { console.error(e); } }, 0);

  /* ---- voice: connects the offline command parser to the launcher ---- */
  function voiceInit() {
    const V = window.NVoice; if (!V) return;
    V.api = {
      closeAll: () => closeAll(),
      openApp: t => {
        const q = t.replace(/^(my|the)\s+/, '');
        const alias = { settings: SETTINGS_PKG, 'clin settings': SETTINGS_PKG, 'launcher settings': SETTINGS_PKG, browser: BROWSER_PKG, chrome: BROWSER_PKG, notes: 'clin:notes', note: 'clin:notes', contacts: 'clin:contacts', phone: 'clin:phone', dialer: 'clin:phone', recorder: 'clin:rec', 'voice recorder': 'clin:rec', camera: 'clin:camera', ink: INK_PKG, house: HOUSE_PKG, chat: BUMBLE_PKG, bumble: BUMBLE_PKG };
        if (alias[q]) { const a = VIRTUAL[alias[q]]; launch(alias[q]); return 'Opening ' + (a ? a.l : q); }
        const a = matchApps(q)[0]; if (a) { launch(a.p); return 'Opening ' + a.l; }
        return null;
      },
      torch: on => { const nv = on === null ? !S.tg.torch : !!on; S.tg.torch = nv; N.setToggle('torch', nv); setTimeout(() => { try { S.tg = N.getToggles(); renderTiles(); } catch (e) {} }, 450); },
      toggle: (k, on) => { S.tg[k] = on; N.setToggle(k, on); },
      brightness: v => { let n = S.bright.pct; if (v === 'up') n += 20; else if (v === 'down') n -= 20; else if (v === 'max') n = 100; else if (v === 'min') n = 5; else n = +v; n = Math.max(1, Math.min(100, n)); if (!S.bright.canWrite) { toast('Allow “Modify system settings” to control brightness'); return 'Brightness needs permission'; } setBright(n); N.setBrightness(n); return 'Brightness ' + n + '%'; },
      web: q => N.openUrl('https://www.google.com/search?q=' + encodeURIComponent(q)),
      call: name => (window.NApps && NApps.callName) ? NApps.callName(name) : 'Calling is unavailable',
      addNote: t => NApps.addNote(t),
      voiceNote: () => { closeAll(); open('anotes'); setTimeout(() => NApps.voiceNote(), 60); },
      say: t => speakOut(t),
      text: name => (window.NApps && NApps.textName) ? NApps.textName(name) : 'Texting is unavailable',
      ask: q => { if (!stack.includes('spot')) open('spot'); setTimeout(() => { $('#s-q').value = q; renderSpot(); submitSpot(); }, 120); }
    };
    /* Android's assistant gesture (power-button hold / corner swipe) lands here. */
    window.__assist = () => {
      try {
        if (body.classList.contains('cover')) { hideGlance(); if (body.classList.contains('cover')) return; } // locked: unlock prompt shown instead
        if ((cfg.assist || 'command') === 'note') V.api.voiceNote(); else assistListen();
      } catch (e) { console.error(e); }
    };
    /* command mode: open the search card and start listening straight away ("call mum", "note buy milk", "open camera"…) */
    function assistListen() {
      closeAll(); open('spot');
      setTimeout(() => { try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (window.Kb && Kb.hide) Kb.hide(); } catch (e) {} const m = $('#s-mic'); if (m && !m.classList.contains('on')) m.click(); }, 520);
    }
    try { if (N.consumeAssist && N.consumeAssist()) setTimeout(window.__assist, 900); } catch (e) {}
    const mic = $('#s-mic'); if (!mic) return; const inp = $('#s-q');
    const stop = () => mic.classList.remove('on');
    mic.addEventListener('click', () => {
      if (V.isOn()) { V.stop(); return; }
      mic.classList.add('on'); inp.value = ''; inp.placeholder = 'Listening…'; renderSpot();
      V.listen({
        cont: false,
        partial: t => { inp.value = t; },
        final: t => { inp.value = t; renderSpot(); const r = V.run(t); if (r && r !== 'Asking') toast(r); },
        error: c => { toast(V.msg(c)); },
        end: () => { stop(); inp.placeholder = 'Ask Clin-AI or search…'; }
      });
    });
    addEventListener('clin:layer', () => { if (V.isOn() && !stack.includes('spot') && !stack.includes('anotes')) V.stop(); });
  }
  function open(id) {
    hideSheet();
    if (stack.includes(id)) return;
    flash(); buzz();
    if (hooks[id]) hooks[id]();
    $('#' + id).classList.add('open'); stack.push(id); body.classList.add('ov');
    try { Browser.sync(stack[stack.length - 1]); } catch (e) {}
    dispatchEvent(new Event('clin:layer'));
  }
  function close(id) {
    const i = stack.indexOf(id); if (i < 0) return;
    stack.splice(i, 1); $('#' + id).classList.remove('open'); try { if (NAPP_IDS.includes(id)) NApps.leave(id); if (id === 'acam') NCam.leave(); } catch (e) {} if (id === 'vault') vaultOK = false; if (id === 'chat') { try { N.stopSpeak(); } catch (e) {} } if (id === 'ink') { try { Ink.stop(); } catch (e) {} } if (id === 'browser') { try { Browser.closed(); } catch (e) {} } if (id === 'stickworld') { try { World.stop(); } catch (e) {} } try { Browser.sync(stack[stack.length - 1]); } catch (e) {} if (id === 'aiedit') $('#ae-body').innerHTML = ''; if (!stack.length) body.classList.remove('ov');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    dispatchEvent(new Event('clin:layer'));
  }
  function closeAll() { stack.slice().forEach(close); hideSheet(); }

  function showGlance() { lockPass = false; lkClose(); closeAll(); body.classList.add('cover'); $('#glance').classList.remove('gone'); renderGlance(); dispatchEvent(new Event('clin:layer')); }
  function hideGlance() {
    if ($('#glance').classList.contains('gone')) return;
    if (!lockPass && lockOn()) { lkOpen('unlock', N.lockState().type, 'Unlock', null); return; }
    flash(); buzz(); body.classList.remove('cover'); $('#glance').classList.add('gone'); dispatchEvent(new Event('clin:layer'));
    if (cfg.ui.islGreet && cfg.ui.isl !== 'off') setTimeout(greetIsland, 620);
    if (!cfg.seen) { cfg.seen = true; save(); if (N.real) setTimeout(() => toast('Tip: make Clin your default home app in Profile'), 900); }
  }

  /* ================= clock / greeting / summary ================= */
  function renderCsb() {
    if (!cfg.csb) return;
    const d = new Date(); let b = { level: -1, charging: false }, n = 'none';
    try { b = N.getBattery(); n = N.getNet(); } catch (e) {}
    $('#csb-t').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
    $('#csb-n').textContent = n === 'wifi' ? 'Wi‑Fi' : n === 'cell' ? 'Data' : 'Offline';
    const lv = Math.max(0, b.level);
    $('#csb-b').innerHTML = (b.charging ? '⚡' : '') + `<span class="bat"><i style="width:${lv}%"></i></span>${b.level >= 0 ? lv + '%' : ''}`;
  }
  const SBG = ['auto', 'white', 'black'];
  const SKINS = [['none', 'Ninja (default)'], ['armor', 'Armored hero'], ['web', 'Web climber'], ['thunder', 'Thunder god'], ['brute', 'Green brute']];
  const ROPES = [['auto', 'Auto (by skin)'], ['rope', 'Rope'], ['web', 'Web'], ['chain', 'Chain'], ['energy', 'Energy cord']];
  const ropeLabel = () => (ROPES.find(x => x[0] === (cfg.rope || 'auto')) || ROPES[0])[1];
  const ENDS = [['drop', 'Let go'], ['flip', 'Haul & flip']];
  const endLabel = () => (ENDS.find(x => x[0] === (cfg.swingEnd || 'drop')) || ENDS[0])[1];
  const skinLabel = () => (SKINS.find(x => x[0] === (cfg.skin || 'none')) || SKINS[0])[1];
  const FXL = ['off', 'twinkle', 'rain', 'snow', 'fireflies', 'waves', 'comets', 'confetti', 'hearts', 'petals'];
  const KV = [[0, 'OFF'], [25, 'LOW'], [60, 'MEDIUM'], [85, 'HIGH'], [100, 'MAX']];
  const kvolLbl = () => (KV.find(x => x[0] === cfg.kvol) || KV[2])[1];
  function kvolApply() { try { N.setPref('kbvol', String(cfg.kvol == null ? 60 : cfg.kvol)); } catch (e) {} }
  let IME = { enabled: false, active: false };
  function imeRead() { try { IME = JSON.parse(N.imeState()) || IME; } catch (e) {} }
  function imeLbl() { return IME.active ? 'ACTIVE' : IME.enabled ? 'SWITCH ›' : 'ENABLE ›'; }
  /* seasonal feel: accent colours + garland + a matching falling effect (your own background animation wins) */
  const SEAS = ['auto', 'off'].concat((window.Season ? Season.list.map(x => x[0]) : []));
  function seasonLabel() {
    const m = SEAS.includes(cfg.season) ? cfg.season : 'auto';
    if (m === 'off') return 'OFF';
    if (m === 'auto') { const k = window.Season ? Season.resolve('auto') : ''; return 'AUTO · ' + (k ? Season.nameOf(k).toUpperCase() : 'NONE'); }
    return Season.nameOf(m).toUpperCase();
  }
  let seasonSig = '';
  function applySeason() { seasonSig = window.Season ? Season.resolve(cfg.season) : ''; applyTheme(); }
  function seasonCheck() { const k = window.Season ? Season.resolve(cfg.season) : ''; if (k !== seasonSig) applySeason(); }
  function applyFx() {
    if (!window.Bg) return;
    const sf = (window.Season && cfg.sfx !== false) ? Season.info() : null, mine = FXL.includes(cfg.fx) ? cfg.fx : 'off';
    Bg.fx((mine === 'off' || !cfg.fxChosen) && sf ? sf.fx : mine, sf ? sf.pal : null);
  }
  const SBH = [[14, 'Slim'], [16, 'Normal'], [22, 'Tall'], [30, 'Taller']];
  const sbhOf = () => (SBH.find(x => x[0] === cfg.sbh) || SBH[1]);
  function applySbh() {
    const h = sbhOf()[0], rs = document.documentElement.style; rs.setProperty('--csbh', h + 'px');
    try { N.setStatusH(h); } catch (e) { const r = parseFloat(rs.getPropertyValue('--rst')) || 0; if (cfg.csb) rs.setProperty('--st', Math.max(r, h) + 'px'); }
  }
  function applySbg() {
    const m = SBG.includes(cfg.sbg) ? cfg.sbg : 'auto'; body.dataset.sbg = m;
    try { N.setStatusBg(m); } catch (e) {}
  }
  let lastT = '';
  function tickClock() {
    const d = new Date(), t = pad(d.getHours()) + ':' + pad(d.getMinutes());
    renderCsb();
    if (t === lastT) return; lastT = t;
    $('#g-time').textContent = t;
    $('#g-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).replace(',', '');
    renderGreeting(); renderSummary(); renderDock();
  }
  function renderGreeting() {
    const h = $('#hello'); h.innerHTML = esc(greet()) + ',<br>' + esc(cfg.name); fitHello();
    $('#g-greet').textContent = greet() + ', ' + cfg.name;
  }
  function fitHello() {
    const h = $('#hello'); h.style.fontSize = ''; h.style.whiteSpace = 'nowrap';
    let fs = parseFloat(getComputedStyle(h).fontSize); const max = h.parentElement.clientWidth - 44;
    for (let i = 0; i < 12 && h.scrollWidth > max && fs > 22; i++) { fs *= .93; h.style.fontSize = fs + 'px'; }
  }
  const isMsg = n => /msg|email/.test(n.cat) || /whatsapp|messag|\.sms|\.mms|telegram|signal|\.gm$|mail|slack|discord|messenger/i.test(n.pkg);
  function summaryParts() {
    const parts = [], msgs = S.notifs.filter(isMsg).length, other = S.notifs.length - msgs;
    const up = (S.events || []).filter(e => e.end > Date.now() && !e.allDay);
    if (msgs) parts.push(msgs + (msgs === 1 ? ' message' : ' messages'));
    if (up.length) parts.push(up.length === 1 ? '1 meeting at ' + fmtShort(up[0].begin) : up.length + ' meetings, next at ' + fmtShort(up[0].begin));
    if (other > 0 && !up.length) parts.push(other + (other === 1 ? ' alert' : ' alerts'));
    return parts;
  }
  function renderSummary() {
    const p = summaryParts();
    $('#sum-t').innerHTML = p.length ? p.map(x => '• ' + esc(x)).join(' &nbsp;') : 'Your day is calm today';
    $('#g-ai').innerHTML = '<b>Clin-AI:</b> ' + (p.length ? esc(p.join(' · ')) : 'Your day is calm today');
  }

  /* ================= glance ================= */
  function renderGlance() {
    const n = S.notifs.length, b = S.battery;
    $('#g-foot').innerHTML = 'Swipe up to unlock' + (b.level >= 0 ? '<i></i>' + b.level + '%' + (b.charging ? ' ⚡︎' : '') : '') + '<i></i>' + (n ? n + (n === 1 ? ' notification' : ' notifications') : 'No notifications');
    renderWx(); renderSummary();
  }
  async function loadWeather() {
    if (!N.real) { S.wx = { temp: 21, code: 2 }; return renderWx(); }
    try { const c = JSON.parse(localStorage.getItem('clin.wx') || 'null'); if (c && c.f === cfg.f && Date.now() - c.t < 30 * 60e3) { S.wx = c; return renderWx(); } } catch (e) {}
    const loc = N.getLocation(); if (!loc) { S.wx = null; return renderWx(); }
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat.toFixed(2)}&longitude=${loc.lon.toFixed(2)}&current=temperature_2m,weather_code&temperature_unit=${cfg.f ? 'fahrenheit' : 'celsius'}&timezone=auto`);
      const j = await r.json();
      S.wx = { t: Date.now(), f: cfg.f, temp: Math.round(j.current.temperature_2m), code: j.current.weather_code };
      localStorage.setItem('clin.wx', JSON.stringify(S.wx));
    } catch (e) { /* offline: keep old */ }
    renderWx();
  }
  function renderWx() {
    const w = S.wx, k = w ? wmo(w.code) : ['partly', ''];
    $('#g-wi').innerHTML = weatherIcon(k[0]);
    $('#g-wt').textContent = w ? `${w.temp}° ${cfg.f ? 'F' : 'C'} · ${k[1]}` : (N.real && !N.hasPerm('location') ? 'Tap for local weather' : '');
  }

  /* ================= home ================= */
  const tile = (a, badge) => `<button class="app" data-p="${esc(a.p)}"><span class="ico">${iconHTML(a)}${badge ? '<span class="badge"></span>' : ''}</span><span class="lbl">${esc(a.l)}</span></button>`;
  function renderHome() {
    const pins = (cfg.pinned || []).filter(p => S.byPkg[p] && !cfg.hidden.includes(p));
    renderGreeting(); // the greeting's height decides how much room the grid has
    const L = applyUI(), per = L.cols * L.rows;
    const pages = []; for (let i = 0; i < pins.length; i += per) pages.push(pins.slice(i, i + per)); if (!pages.length) pages.push([]);
    const el = $('#pages');
    el.innerHTML = pages.map(pg => `<div class="page">${pg.map(p => tile(S.byPkg[p], S.badges.has(p))).join('')}</div>`).join('');
    $('#dots').innerHTML = pages.length > 1 ? pages.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('') : '';
    el.scrollLeft = 0;
    renderGreeting();
  }
  $('#pages').addEventListener('scroll', () => { const el = $('#pages'), i = Math.round(el.scrollLeft / el.clientWidth); $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });

  const DOCK = [['compass', 'drawer', 'All apps'], ['recents', 'recents', 'Recent apps'], ['cal', 'agenda', 'Agenda'], ['gear', 'panel', 'Quick settings'], ['user', 'profile', 'Profile']];
  function renderDock() {
    $('#dock').innerHTML = DOCK.map(([ic, id, label]) => `<button data-open="${id}" aria-label="${label}"><span class="g">${ic === 'cal' ? calIcon() : ico(ic)}</span>${id === 'panel' && S.notifs.length ? '<span class="badge"></span>' : ''}</button>`).join('');
  }

  /* ================= drawer ================= */
  const visibleApps = () => {
    const arr = S.apps.filter(a => !cfg.hidden.includes(a.p));
    const insert = (app) => {
      if (cfg.hidden.includes(app.p)) return;
      const i = arr.findIndex(a => a.l.toLowerCase() > app.l.toLowerCase());
      arr.splice(i < 0 ? arr.length : i, 0, app);
    };
    insert(BUMBLE_APP);
    insert(INK_APP);
    insert(BROWSER_APP);
    insert(HOUSE_APP);
    NATIVE.forEach(([p]) => insert(NAPP[p]));
    insert(SETTINGS_APP);
    return arr;
  };
  function renderDrawer() {
    $('#d-q').value = ''; drawList(''); $('#d-scroll').scrollTop = 0;
  }
  function drawList(q) {
    const list = $('#d-list'), rail = $('#rail'); q = q.trim().toLowerCase();
    let apps = visibleApps();
    if (q) {
      apps = apps.filter(a => a.l.toLowerCase().includes(q)).sort((a, b) => (b.l.toLowerCase().startsWith(q) - a.l.toLowerCase().startsWith(q)));
      list.innerHTML = apps.length ? `<div class="grid4" style="margin-top:14px">${apps.map(a => tile(a, S.badges.has(a.p))).join('')}</div>` : `<div class="empty">No app matches “${esc(q)}”.<br>Try asking Clin-AI instead.</div>`;
      rail.innerHTML = ''; return;
    }
    const groups = {};
    apps.forEach(a => { let c = (a.l[0] || '#').toUpperCase(); if (!/[A-Z]/.test(c)) c = '#'; (groups[c] = groups[c] || []).push(a); });
    const keys = Object.keys(groups).sort((a, b) => a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b));
    list.innerHTML = keys.map(k => `<div class="sec" id="L-${k === '#' ? 'num' : k}">${k}</div><div class="grid4">${groups[k].map(a => tile(a, S.badges.has(a.p))).join('')}</div>`).join('');
    rail.innerHTML = keys.map(k => `<span data-l="${k}">${k}</span>`).join('');
  }
  $('#d-q').addEventListener('input', e => drawList(e.target.value));
  (function rail() {
    const r = $('#rail'); let last = '';
    const go = e => {
      const t = e.touches ? e.touches[0] : e, el = document.elementFromPoint(t.clientX, t.clientY), s = el && el.closest && el.closest('[data-l]');
      if (!s || s.dataset.l === last) return; last = s.dataset.l; buzz();
      const tgt = $('#L-' + (last === '#' ? 'num' : last)); if (tgt) $('#d-scroll').scrollTop = tgt.offsetTop - 6;
    };
    r.addEventListener('touchstart', e => { last = ''; go(e); if (e.cancelable) e.preventDefault(); }, { passive: false });
    r.addEventListener('touchmove', e => { go(e); if (e.cancelable) e.preventDefault(); }, { passive: false });
    r.addEventListener('click', go);
  })();

  /* ================= quick settings & notifications ================= */
  const TILES = [['wifi', 'Wi‑Fi', 'wifi', 0], ['bt', 'Bluetooth', 'bt', 0], ['torch', 'Torch', 'torch', 1], ['rotate', 'Auto‑rotate', 'rotate', 1], ['dnd', 'Do Not Disturb', 'moon', 1], ['data', 'Mobile data', 'data', 0], ['hotspot', 'Hotspot', 'hotspot', 0], ['airplane', 'Airplane', 'plane', 0]];
  function renderTiles() {
    $('#tiles').innerHTML = TILES.map(([k, name, ic]) => `<button class="tile ${S.tg[k] ? 'on' : ''}" data-tg="${k}"><div class="tr"><span class="ti">${ico(ic)}</span><span class="sw"></span></div><span class="nm">${name}</span></button>`).join('');
  }
  function setBright(pct) {
    pct = Math.max(1, Math.min(100, Math.round(pct)));
    $('#b-val').textContent = pct + '%'; $('#b-fill').style.width = pct + '%'; $('#b-knob').style.left = pct + '%';
    return pct;
  }
  (function slider() {
    const tr = $('#track'); let drag = false, lastSend = 0, v = 50;
    const at = e => { const r = tr.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
    tr.addEventListener('pointerdown', e => {
      if (!S.bright.canWrite) { toast('Allow “Modify system settings” to control brightness'); N.setBrightness(50); return; }
      drag = true; tr.setPointerCapture(e.pointerId); v = setBright(at(e)); N.setBrightness(v); lastSend = Date.now();
    });
    tr.addEventListener('pointermove', e => { if (!drag) return; v = setBright(at(e)); if (Date.now() - lastSend > 90) { N.setBrightness(v); lastSend = Date.now(); } });
    const end = () => { if (drag) { drag = false; N.setBrightness(v); buzz(); } };
    tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
  })();

  function noteHTML(n) {
    return `<div class="note" data-k="${esc(n.key)}" data-c="${n.clearable ? 1 : 0}"><span class="ni">${iconHTML(appFor(n))}</span><div class="nb"><div class="nh"><b>${esc(n.app)}</b><time>${fmtClock(n.time)}</time></div>${n.title ? `<div class="t1">${esc(n.title)}</div>` : ''}${n.text ? `<div class="t2">${esc(n.text)}</div>` : ''}</div></div>`;
  }
  function renderNotifs() {
    const el = $('#notifs');
    $('#clear-all').style.display = S.notifs.length ? '' : 'none';
    if (N.real && !S.access) {
      el.innerHTML = `<div class="callout">See your real notifications here.<button data-act="notif-access">Grant notification access</button><small>On Android 13+ you may first need App info → ⋮ → “Allow restricted settings”, because this app is installed outside the Play Store.</small></div>`; return;
    }
    el.innerHTML = S.notifs.length ? S.notifs.map(noteHTML).join('') : `<div class="empty">All quiet.<br>No notifications.</div>`;
  }
  function renderPanel() {
    loadState(); renderTiles(); renderNotifs(); renderSummary();
    setBright(S.bright.pct);
  }
  $('#tiles').addEventListener('click', e => {
    const b = e.target.closest('[data-tg]'); if (!b) return; const k = b.dataset.tg; buzz();
    const direct = ['torch', 'rotate', 'dnd'].includes(k);
    if (direct) { S.tg[k] = !S.tg[k]; b.classList.toggle('on', S.tg[k]); }
    N.setToggle(k, direct ? !!S.tg[k] : !S.tg[k]);
    setTimeout(() => { S.tg = N.getToggles(); renderTiles(); }, 450);
  });
  $('#clear-all').addEventListener('click', () => { S.notifs.forEach(n => N.dismissNotification(n.key)); S.notifs = []; renderNotifs(); renderSummary(); renderDock(); buzz(); });

  // notification tap / swipe-to-dismiss
  (function notes() {
    const box = $('#notifs'); let sx = 0, sy = 0, el = null, dx = 0, mode = '';
    box.addEventListener('touchstart', e => { el = e.target.closest('.note'); if (!el) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; mode = ''; el.style.transition = 'none'; }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (!el) return; const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
      if (!mode && (Math.abs(x) > 10 || Math.abs(y) > 10)) mode = Math.abs(x) > Math.abs(y) * 1.4 ? 'h' : 'v';
      if (mode === 'h' && el.dataset.c === '1') { dx = x; el.style.transform = `translateX(${x}px)`; el.style.opacity = String(1 - Math.min(Math.abs(x) / 320, .8)); }
    }, { passive: true });
    box.addEventListener('touchend', () => {
      if (!el) return; const n = el; el = null; n.style.transition = '';
      if (mode === 'h' && Math.abs(dx) > 110) { n.style.transform = `translateX(${dx > 0 ? 420 : -420}px)`; n.style.opacity = '0'; buzz(); const k = n.dataset.k; setTimeout(() => { N.dismissNotification(k); S.notifs = S.notifs.filter(x => x.key !== k); renderNotifs(); renderSummary(); renderDock(); }, 180); }
      else { n.style.transform = ''; n.style.opacity = ''; }
      if (mode) suppress();
    });
    box.addEventListener('click', e => { const n = e.target.closest('.note'); if (!n || sup) return; N.openNotification(n.dataset.k); closeAll(); });
  })();

  /* ================= agenda ================= */
  function renderAgenda() {
    S.events = N.getEvents(); const d = new Date(), now = Date.now();
    let h = `<div class="eyebrow">${esc(d.toLocaleDateString(undefined, { weekday: 'long' }))}</div><div class="big">${esc(d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }))}</div>`;
    if (S.events === null) h += `<div class="callout" style="margin-top:18px">Show today’s events from your calendar.<button data-act="cal-perm">Allow calendar access</button></div>`;
    else if (!S.events.length) h += `<div class="empty">Nothing scheduled.<br>Enjoy the calm.</div>`;
    else h += '<div style="margin-top:14px">' + S.events.map(e => `<div class="ev ${e.end < now ? 'past' : (e.begin <= now ? 'now' : '')}"><div class="tm">${e.allDay ? 'All day' : fmtClock(e.begin)}${e.allDay ? '' : `<small>${fmtClock(e.end)}</small>`}</div><div><div class="tt">${esc(e.title)}</div>${e.loc ? `<div class="lc">${esc(e.loc)}</div>` : ''}</div></div>`).join('') + '</div>';
    if (S.roles.calendar) h += `<div class="chips" style="margin-top:22px"><button class="chip" data-act="open-cal">Open Calendar</button></div>`;
    $('#ag-body').innerHTML = h; renderSummary();
  }

  /* ================= launcher lock (glance screen) ================= */
  const lk = { mode: 'unlock', type: 'pin', buf: '', first: '', then: null, bioWant: false, pat: [], drawing: false, pid: null };
  const lockOn = () => { try { return !!N.lockState().set; } catch (e) { return false; } };
  let lockPass = false;
  function lkDots() { $('#lk-d').innerHTML = lk.type === 'pin' ? Array.from({ length: Math.max(4, lk.buf.length) }, (_, i) => `<i class="${i < lk.buf.length ? 'on' : ''}"></i>`).join('') : ''; }
  function lkErr(m) { $('#lk-e').textContent = m || ''; if (m) buzz(); }
  function lkReset() { lk.buf = ''; lk.pat = []; lkDots(); drawPat(); }
  function lkOpen(mode, type, title, then) {
    Object.assign(lk, { mode, type, then, buf: '', pat: [], drawing: false, pid: null });
    $('#lk-t').textContent = title; lkErr('');
    const scr = $('#lockscr');
    scr.classList.toggle('mode-pattern', type === 'pattern');
    scr.classList.toggle('mode-pin', type !== 'pattern');
    $('#lk-pat').hidden = type !== 'pattern';
    $('#lk-pad').hidden = type !== 'pin';
    $('#lk-d').hidden = type !== 'pin';
    $('#lk-x').hidden = mode === 'unlock';
    const st = N.lockState(); $('#lk-bio').hidden = !(mode === 'unlock' && st.bio);
    lkDots(); drawPat(); $('#lockscr').classList.add('open'); dispatchEvent(new Event('clin:layer'));
    if (mode === 'unlock' && st.bio) setTimeout(() => N.lockBio(), 350);
  }
  function lkClose() { $('#lockscr').classList.remove('open'); dispatchEvent(new Event('clin:layer')); }
  /* shatter / regenerate effect for the lock screen (off when animations are off) */
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const calm = () => reduced || !cfg.anim;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function burst(x, y, n) {
    if (calm()) return;
    for (let i = 0; i < (n || 9); i++) {
      const f = document.createElement('i'), w = rnd(6, 16), h = rnd(6, 16);
      f.className = 'frag';
      f.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;clip-path:polygon(${rnd(0, 40)}% 0%,100% ${rnd(0, 50)}%,${rnd(30, 90)}% 100%)`;
      document.body.appendChild(f);
      const a = rnd(0, 6.283), d = rnd(40, 130);
      const an = f.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 60}px) rotate(${rnd(-300, 300)}deg)`, opacity: 0 }], { duration: rnd(460, 680), easing: 'steps(8)', fill: 'forwards' });
      an.onfinish = () => f.remove();
    }
  }
  function regen(el) { if (calm()) return; el.classList.remove('regen'); void el.offsetWidth; el.classList.add('regen'); }
  function shatterEl(el) { const r = el.getBoundingClientRect(); if (!r.width) return; burst(r.left + r.width / 2, r.top + r.height / 2); regen(el); }
  function nodeBurst(i) { const r = $('#lk-pat').getBoundingClientRect(); burst(r.left + PN[i][0] * r.width / PAT, r.top + PN[i][1] * r.height / PAT, 7); }
  function shatterAll() {
    if (!$('#lk-pad').hidden) $$('#lk-pad button').forEach(shatterEl);
    if (!$('#lk-pat').hidden) { PN.forEach((p, i) => nodeBurst(i)); regen($('#lk-dots')); }
  }
  function lkSubmit(secret) {
    const m = lk.mode;
    if (m === 'set1') { lk.first = secret; lkOpen('set2', lk.type, lk.type === 'pin' ? 'Repeat the PIN' : 'Draw it again', lk.then); return; }
    if (m === 'set2') {
      if (secret !== lk.first) { shatterAll(); lkOpen('set1', lk.type, lk.type === 'pin' ? 'Choose a PIN' : 'Draw a new pattern', lk.then); lkErr('Did not match'); return; }
      N.lockSet(lk.type, secret, lk.bioWant); lkClose(); toast('Launcher lock is on'); if (stack.includes('profile')) renderProfile(); return;
    }
    const r = N.lockVerify(secret);
    if (!r.ok) { shatterAll(); lkReset(); lkErr(r.wait ? 'Too many tries · wait ' + r.wait + 's' : 'Wrong ' + (lk.type === 'pin' ? 'PIN' : 'pattern')); return; }
    shatterAll();
    setTimeout(() => {
      lkClose();
      if (m === 'unlock') { lockPass = true; hideGlance(); }
      else if (lk.then) lk.then(secret);
    }, calm() ? 0 : 320);
  }
  $('#lk-pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-d="${d}">${d}</button>`).join('') + '<button data-d="b" aria-label="Delete">⌫</button><button data-d="0">0</button><button data-d="go" class="go" aria-label="Confirm">✓</button>';
  $('#lk-pad').addEventListener('click', e => {
    const b = e.target.closest('button[data-d]'); if (!b) return; const d = b.dataset.d; lkErr(''); shatterEl(b);
    if (d === 'b') lk.buf = lk.buf.slice(0, -1);
    else if (d === 'go') { if (lk.buf.length < 4) { lkErr('At least 4 digits'); return; } const v = lk.buf; lk.buf = ''; lkDots(); lkSubmit(v); return; }
    else if (lk.buf.length < 8) lk.buf += d;
    lkDots();
  });
  const PAT = 270;
  const PN = Array.from({ length: 9 }, (_, i) => [45 + (i % 3) * 90, 45 + Math.floor(i / 3) * 90]);
  const HIT = 40;

  /* ---------- rope physics for the pattern line ----------
     The line between dots is a real rope: a chain of Verlet particles with gravity, damping and distance
     constraints. Dots pin the rope, your finger pins the loose end, so it sags, lags behind the finger,
     swings when you stop and bounces when it snaps onto a dot. On release it lets go and falls away.
     It only runs while something is moving, and falls back to a plain line when animations are off. */
  var rope = (function () {
    const SEG = 12, G = 1500, SUB = 2, ITER = 8, LIFE = 0.9;
    let links = [], tail = null, ghosts = [], dropped = false, raf = 0, last = 0, still = 0;
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const phys = () => !body.classList.contains('noanim');
    function make(a, fromXY, toXY) {                       /* chain from point a (pinned) towards toXY */
      const A = fromXY, B = toXY || fromXY, pts = [];
      for (let i = 0; i <= SEG; i++) { const t = i / SEG; pts.push({ x: A[0] + (B[0] - A[0]) * t, y: A[1] + (B[1] - A[1]) * t, px: A[0] + (B[0] - A[0]) * t, py: A[1] + (B[1] - A[1]) * t }); }
      return { a, b: -1, pts, rest: 0.5, target: 0.5, pinA: A, pinB: null, free: false, fade: 1 };
    }
    function step(c, h) {                                   /* one Verlet sub-step for one rope */
      const damp = Math.pow(0.1, h), n = c.pts.length;
      for (let i = 0; i < n; i++) {
        const q = c.pts[i];
        if (!c.free && ((i === 0 && c.pinA) || (i === n - 1 && c.pinB))) continue;
        const vx = (q.x - q.px) * damp, vy = (q.y - q.py) * damp;
        q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + G * h * h;
      }
      for (let k = 0; k < ITER; k++) {
        if (!c.free) { if (c.pinA) { c.pts[0].x = c.pinA[0]; c.pts[0].y = c.pinA[1]; } if (c.pinB) { c.pts[n - 1].x = c.pinB[0]; c.pts[n - 1].y = c.pinB[1]; } }
        for (let i = 0; i < n - 1; i++) {
          const p = c.pts[i], q = c.pts[i + 1];
          let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1e-6;
          const diff = (d - c.rest) / d;
          const wp = !c.free && i === 0 && c.pinA ? 0 : 1, wq = !c.free && i + 1 === n - 1 && c.pinB ? 0 : 1, w = wp + wq;
          if (!w) continue;
          p.x += dx * diff * wp / w; p.y += dy * diff * wp / w;
          q.x -= dx * diff * wq / w; q.y -= dy * diff * wq / w;
        }
      }
    }
    function pathOf(pts) {                                 /* smooth curve through the particles */
      let d = 'M' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
      for (let i = 1; i < pts.length - 1; i++) d += ' Q' + pts[i].x.toFixed(1) + ',' + pts[i].y.toFixed(1) + ' ' + ((pts[i].x + pts[i + 1].x) / 2).toFixed(1) + ',' + ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
      const e = pts[pts.length - 1]; return d + ' L' + e.x.toFixed(1) + ',' + e.y.toFixed(1);
    }
    function render() {
      const g = $('#lk-rope'); if (!g) return;
      const all = links.concat(tail ? [tail] : [], ghosts);
      g.innerHTML = all.map(c => { const d = pathOf(c.pts); const o = c.fade < 1 ? ` opacity="${Math.max(0, c.fade).toFixed(2)}"` : ''; return `<g${o}><path class="rope-b" d="${d}"/><path class="rope-t" d="${d}"/></g>`; }).join('');
    }
    function straight(pat, cur) {                          /* no-physics fallback: the old plain line */
      const g = $('#lk-rope'); if (!g) return;
      const pts = pat.map(i => PN[i].join(',')).concat(cur && pat.length ? [cur.join(',')] : []).join(' ');
      g.innerHTML = pts ? `<polyline class="rope-s" points="${pts}"/>` : '';
    }
    function wake() { if (!raf) { last = 0; still = 0; raf = requestAnimationFrame(tick); } }
    function tick(now) {
      raf = 0;
      const scr = $('#lockscr'); if (!scr || !scr.classList.contains('open')) { links = []; tail = null; ghosts = []; render(); return; }
      const dt = Math.min(1 / 30, last ? (now - last) / 1000 : 1 / 60); last = now;
      const h = dt / SUB;
      const chains = links.concat(tail ? [tail] : [], ghosts);
      for (const c of chains) {                            /* rope length follows what it is tied to */
        if (c === tail && tail.pinB && tail.pinA) c.target = (Math.hypot(tail.pinB[0] - tail.pinA[0], tail.pinB[1] - tail.pinA[1]) * 1.12 + 10) / SEG;
        c.rest += (c.target - c.rest) * Math.min(1, dt * 9);
      }
      let moving = 0;
      for (let s = 0; s < SUB; s++) for (const c of chains) step(c, h);
      for (const c of chains) for (const q of c.pts) moving = Math.max(moving, Math.hypot(q.x - q.px, q.y - q.py));
      ghosts = ghosts.filter(c => { c.fade -= dt / LIFE; return c.fade > 0; });
      render();
      const busy = lk.drawing || ghosts.length || moving > 0.04;
      still = busy ? 0 : still + 1;
      if (still < 20 && (links.length || tail || ghosts.length)) raf = requestAnimationFrame(tick);
    }
    return {
      begin() { dropped = false; links = []; tail = null; },
      /* called from drawPat: pat = connected dot indexes, cur = [x,y] of the finger or null */
      sync(pat, cur) {
        if (!pat.length) { dropped = false; links = []; tail = null; render(); return; }
        if (!phys()) { straight(pat, cur); return; }
        if (dropped) return;
        while (links.length < pat.length - 1) {            /* a new dot was connected: the loose end snaps onto it */
          const a = pat[links.length], b = pat[links.length + 1];
          let c = tail && tail.a === a ? tail : make(a, PN[a], PN[b]);
          c.b = b; c.pinB = PN[b]; c.pinA = PN[a]; c.target = (dist(PN[a], PN[b]) * 1.1 + 6) / SEG;
          const m = c.pts[SEG >> 1]; m.y += 3;             /* a little bounce when it lands */
          links.push(c); tail = null;
        }
        const last = pat[pat.length - 1];
        if (cur) { if (!tail || tail.a !== last) tail = make(last, PN[last], cur); tail.pinA = PN[last]; tail.pinB = cur; }
        else if (tail) tail.pinB = null;                   /* finger lifted: loose end swings free */
        wake();
      },
      /* finger released: the rope lets go of everything and falls away */
      drop() {
        if (!phys()) { straight([], null); return; }
        const all = links.concat(tail ? [tail] : []);
        for (const c of all) { c.free = true; c.pinA = c.pinB = null; c.fade = 1; ghosts.push(c); }
        links = []; tail = null; dropped = true; wake();
      },
    };
  })();

  function drawPat(cur) {
    const svg = $('#lk-svg');
    if (!svg.querySelector('#lk-rope')) svg.innerHTML = '<g id="lk-rope"></g><g id="lk-dots"></g>';
    const c = cur ? cur.split(',').map(Number) : null;
    if (rope) rope.sync(lk.pat, c);
    $('#lk-dots').innerHTML = PN.map((p, i) => `<circle class="n ${lk.pat.includes(i) ? 'on' : ''}" cx="${p[0]}" cy="${p[1]}" r="${lk.pat.includes(i) ? 16 : 13}"/>`).join('');
  }
  (function patternInput() {
    const box = $('#lk-pat');
    const toLocal = e => {
      const r = box.getBoundingClientRect();
      return [(e.clientX - r.left) * PAT / (r.width || 1), (e.clientY - r.top) * PAT / (r.height || 1)];
    };
    const distSeg = (p, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    };
    /* Pick up dots the finger is on, and dots a fast stroke crossed between samples. */
    const absorb = (q, prev) => {
      let changed = false;
      for (let n = 0; n < 8; n++) {
        const origin = lk.pat.length ? PN[lk.pat[lk.pat.length - 1]] : null;
        let best = -1, bestD = Infinity;
        for (let i = 0; i < 9; i++) {
          if (lk.pat.includes(i)) continue;
          const p = PN[i];
          const near = Math.hypot(p[0] - q[0], p[1] - q[1]) < HIT;
          const seg = prev || origin;                 /* only the stretch the finger just travelled counts, so the rope can slip between dots */
          const onLine = seg && distSeg(p, seg, q) < 14 && Math.hypot(p[0] - (origin || seg)[0], p[1] - (origin || seg)[1]) > 24;
          if (!near && !onLine) continue;
          const d = origin ? Math.hypot(p[0] - origin[0], p[1] - origin[1]) : 0;
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best < 0) break;
        lk.pat.push(best); nodeBurst(best); changed = true;
        if (Math.hypot(PN[best][0] - q[0], PN[best][1] - q[1]) < HIT) break;
      }
      return changed;
    };
    const move = e => {
      if (!lk.drawing || (e.pointerId != null && lk.pid != null && e.pointerId !== lk.pid)) return;
      const q = toLocal(e);
      if (absorb(q, lk.prev)) buzz();
      lk.prev = q;
      drawPat(q.join(','));
      if (e.cancelable) e.preventDefault();
    };
    const end = e => {
      if (!lk.drawing) return;
      if (e && e.pointerId != null && lk.pid != null && e.pointerId !== lk.pid) return;
      lk.drawing = false; lk.pid = null;
      const p = lk.pat.slice(); if (rope) rope.drop(); drawPat();
      if (!p.length) return;
      if (p.length < 4) { lk.pat = []; drawPat(); lkErr('Connect at least 4 dots'); return; }
      lkSubmit(p.join('')); lk.pat = [];
    };
    if (window.PointerEvent) {
      box.addEventListener('pointerdown', e => {
        if (box.hidden || e.button > 0) return;
        lk.drawing = true; lk.pid = e.pointerId; lk.pat = []; lk.prev = null; if (rope) rope.begin(); lkErr('');
        try { box.setPointerCapture(e.pointerId); } catch (err) {}
        const q = toLocal(e); if (absorb(q, null)) buzz(); lk.prev = q; drawPat(q.join(','));
        e.preventDefault();
      }, { passive: false });
      box.addEventListener('pointermove', move, { passive: false });
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', end);
    } else {
      box.addEventListener('touchstart', e => { lk.drawing = true; lk.pid = null; lk.pat = []; if (rope) rope.begin(); lkErr(''); move(e.touches[0] ? { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY, cancelable: true, preventDefault() { e.preventDefault(); } } : e); }, { passive: false });
      box.addEventListener('touchmove', e => { const t = e.touches[0]; if (!t) return; move({ clientX: t.clientX, clientY: t.clientY, cancelable: e.cancelable, preventDefault() { e.preventDefault(); } }); }, { passive: false });
      box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
    }
  })();
  $('#lk-x').addEventListener('click', lkClose);
  $('#lk-bio').addEventListener('click', () => N.lockBio());
  window.__bioOk = function () { if (!$('#lockscr').classList.contains('open') || lk.mode !== 'unlock') return; lkClose(); lockPass = true; hideGlance(); };
  function lockMenu() {
    const st = N.lockState();
    if (!st.set) {
      $('#sheet').innerHTML = `<div class="sh"><span class="ri" style="width:44px;height:44px">${ico('lock')}</span><div><b>Launcher lock</b><small>Asked on the Glance screen before home opens</small></div></div><button class="act" data-sa="lk-new-pattern"><span class="ic-wrap">${ico('lock')}</span>Use a pattern</button><button class="act" data-sa="lk-new-pin"><span class="ic-wrap">${ico('lock')}</span>Use a PIN</button>`;
    } else {
      $('#sheet').innerHTML = `<div class="sh"><span class="ri" style="width:44px;height:44px">${ico('lock')}</span><div><b>Launcher lock · ${st.type === 'pin' ? 'PIN' : 'Pattern'}</b><small>Fingerprint shortcut: ${st.bio ? 'on' : st.bioAvail ? 'off' : 'not available'}</small></div></div>`
        + (st.bioAvail ? `<button class="act" data-sa="lk-bio"><span class="ic-wrap">${ico('lock')}</span>${st.bio ? 'Turn fingerprint off' : 'Turn fingerprint on'}</button>` : '')
        + `<button class="act" data-sa="lk-change"><span class="ic-wrap">${ico('lock')}</span>Change pattern or PIN</button><button class="act" data-sa="lk-remove"><span class="ic-wrap">${ico('trash')}</span>Turn lock off</button>`;
    }
    $('#sheet').dataset.p = ''; $('#scrim').classList.add('open'); $('#sheet').classList.add('open');
  }
  function lockSetup(type) {
    const st = N.lockState(); lk.bioWant = st.set ? st.bio : st.bioAvail;
    lkOpen('set1', type, type === 'pin' ? 'Choose a PIN (4–8 digits)' : 'Draw a new pattern', null);
  }
  function lockMenuNew() { $('#sheet').innerHTML = `<div class="sh"><span class="ri" style="width:44px;height:44px">${ico('lock')}</span><div><b>New lock</b></div></div><button class="act" data-sa="lk-new-pattern"><span class="ic-wrap">${ico('lock')}</span>Use a pattern</button><button class="act" data-sa="lk-new-pin"><span class="ic-wrap">${ico('lock')}</span>Use a PIN</button>`; $('#sheet').dataset.p = ''; $('#scrim').classList.add('open'); $('#sheet').classList.add('open'); }
  function lockVerifyThen(title, fn) { const st = N.lockState(); lkOpen('verify', st.type, title, fn); }

  /* while the Glance cover is up and a lock is set, nothing may open an app or notification without unlocking */
  ['launch', 'openNotification'].forEach(k => {
    const f = N[k]; if (typeof f !== 'function') return;
    N[k] = function () {
      if (!$('#glance').classList.contains('gone') && lockOn()) { if (!$('#lockscr').classList.contains('open')) lkOpen('unlock', N.lockState().type, 'Unlock', null); return; }
      return f.apply(N, arguments);
    };
  });

  /* ================= recent apps ================= */
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  /* Dismissed packages stay gone until opened again. Android does not let third-party launchers remove tasks from system recents. */
  if (!cfg.rcGone || typeof cfg.rcGone !== 'object') cfg.rcGone = {};
  function rcDismiss(p) {
    if (!p) return;
    cfg.rcGone[p] = Date.now(); save();
    try { N.killApps(JSON.stringify([p])); } catch (e) {}
  }
  function rcRevive(p) { if (cfg.rcGone && cfg.rcGone[p]) { delete cfg.rcGone[p]; save(); } }
  function renderRecents() {
    const el = $('#rc-body');
    if (!N.hasUsageAccess()) { el.innerHTML = `<div class="pad"><div class="callout">Show the apps you used lately as swipeable cards.<button data-act="usage-access">Allow usage access</button><small>Android calls this “Usage access”. Switch ClinLauncher on in the list. On Android 13+ you may first need App info → ⋮ → “Allow restricted settings”.</small></div></div>`; return; }
    const since = cfg.rcClear || 0, gone = cfg.rcGone || {};
    const list = (N.getRecents() || []).filter(r => {
      if (!(r.t > since) || !S.byPkg[r.p] || cfg.hidden.includes(r.p)) return false;
      const g = gone[r.p]; return !g || r.t > g;
    }).slice(0, 12);
    if (!list.length) { el.innerHTML = `<div class="empty" style="margin:auto">Nothing recent.<br>A clean slate.</div>`; return; }
    el.innerHTML = `<div class="rc-track">${list.map((r, i) => { const a = S.byPkg[r.p]; return `<div class="rc-card" data-rp="${esc(r.p)}"><span class="rx">${String(i + 1).padStart(2, '0')}</span><div class="ri">${iconHTML(a)}</div><div class="rn">${esc(a.l)}</div><div class="rw">${ago(r.t)}</div></div>`; }).join('')}</div><div class="rc-hint">Tap to open · swipe up to close (frees memory)</div>`;
  }
  (function recentsGestures() {
    const box = $('#rc-body'); let card, x0, y0, dy, moved;
    box.addEventListener('touchstart', e => { card = e.target.closest('.rc-card'); if (!card) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dy = 0; moved = false; }, { passive: true });
    box.addEventListener('touchmove', e => { if (!card) return; const dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0; if (dy < -12 && Math.abs(dy) > Math.abs(dx)) { moved = true; card.style.transition = 'none'; card.style.transform = `translateY(${dy}px)`; } }, { passive: true });
    box.addEventListener('touchend', () => {
      if (!card) return; const c = card; card = null; c.style.transition = '';
      if (moved && dy < -90) {
        const p = c.dataset.rp; c.classList.add('gone'); rcDismiss(p);
        setTimeout(() => { c.remove(); if (!$$('#rc-body .rc-card').length) renderRecents(); }, 260); buzz();
      } else { c.style.transform = ''; }
    }, { passive: true });
    box.addEventListener('click', e => {
      const c = e.target.closest('.rc-card'); if (!c || moved) { moved = false; return; }
      rcRevive(c.dataset.rp); close('recents'); launch(c.dataset.rp);
    });
  })();

  /* ================= spotlight / Clin-AI ================= */
  let aiSeq = 0, aiWait = null, ansHTML = '';
  const aiCb = {};
  window.aiRaw = function aiRaw(system, prompt, max) {
    return new Promise(res => {
      const id = 'r' + (++aiSeq); aiCb[id] = res;
      setTimeout(() => { if (aiCb[id]) { delete aiCb[id]; res({ ok: false, error: 'Timed out' }); } }, 120000);
      N.askAIRaw(id, system, prompt, max || 1500);
    });
  }
  /* typo-tolerant app matching: substring first, then edit distance (swaps, missing / extra / wrong letters) on the whole name and on each word */
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
  function dist(a, b) {                                   /* Damerau-Levenshtein */
    const al = a.length, bl = b.length; if (!al) return bl; if (!bl) return al;
    const d = []; for (let i = 0; i <= al; i++) { d[i] = [i]; } for (let j = 1; j <= bl; j++) d[0][j] = j;
    for (let i = 1; i <= al; i++) for (let j = 1; j <= bl; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[al][bl];
  }
  function fuzzyScore(q, label) {                         /* lower is better, Infinity = no match */
    const nq = norm(q), nl = norm(label); if (nq.length < 3 || !nl) return Infinity;
    const words = String(label).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    let best = Math.min(dist(nq, nl), ...words.map(w => dist(nq, w)), dist(nq, nl.slice(0, nq.length)) + 0.5);   /* also a typo'd prefix */
    const lim = nq.length <= 4 ? 1 : nq.length <= 7 ? 2 : 3;
    /* every letter of the query in order (e.g. "whtsapp", "yutube") */
    let k = 0; for (const ch of nl) if (ch === nq[k]) k++; if (k === nq.length && nq.length >= 4) best = Math.min(best, 1.5);
    return best <= lim ? best : Infinity;
  }
  const matchApps = q => {
    q = q.toLowerCase(); const all = visibleApps();
    const hit = all.filter(a => a.l.toLowerCase().includes(q)).sort((a, b) => (b.l.toLowerCase().startsWith(q) - a.l.toLowerCase().startsWith(q)));
    if (hit.length || q.trim().length < 3) return hit;
    return all.map(a => [fuzzyScore(q, a.l), a]).filter(x => x[0] < Infinity).sort((x, y) => x[0] - y[0] || x[1].l.length - y[1].l.length).map(x => x[1]);
  };
  /* "opn whatsap", "oepn camra", "lauch youtub" ... */
  const OPEN_VERBS = ['open', 'launch', 'start', 'run', 'show', 'goto'];
  function openIntent(s) {
    const m = s.trim().match(/^(please\s+|pls\s+|can you\s+|could you\s+|bumble\s*,?\s*)*([a-z]+)\s+(?:to\s+|the\s+|my\s+)?(.+)$/); if (!m) return null;
    let verb = m[2], rest = m[3].replace(/\s+(please|pls|app|now)$/, '');
    if (verb === 'go') verb = 'goto';
    const ok = OPEN_VERBS.some(v => verb === v || (verb.length >= 3 && dist(verb, v) <= (v.length <= 4 ? 1 : 2)));
    return ok && rest ? rest : null;
  }
  function openSpot() { $('#s-q').value = ''; ansHTML = ''; aiWait = null; renderSpot(); setTimeout(() => $('#s-q').focus(), 380); }
  function row(icon, title, sub, attrs) { return `<button class="row" ${attrs}><span class="ri">${icon}</span><span class="rt">${title}${sub ? `<small>${sub}</small>` : ''}</span></button>`; }
  function renderSpot() {
    const q = $('#s-q').value.trim(); let h = '';
    if (!q && !ansHTML) {
      h += `<div class="chips">${['What’s my day?', 'Battery', 'Weather', 'Open Settings'].map(t => `<button class="chip" data-ask="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" data-open="chat">Chat with Bumble</button></div>`;
      h += `<div class="hint">${N.hasAI() ? 'Ask anything. Clin-AI can see a summary of your day to help.' : 'Works offline: apps, maths, your day, and a clumsy friend called Bumble to chat with. Add an AI key in Profile › AI providers for deeper answers.'}</div>`;
    }
    if (q) {
      const apps = matchApps(q).slice(0, 5);
      h += apps.map(a => row(iconHTML(a), esc(a.l), '', `data-p="${esc(a.p)}"`)).join('');
      if (/^(clin\s*)?(settings?|layout|grid|notch|island|icon size|text size|display|spacing)/i.test(q) && !apps.some(a => a.p === SETTINGS_PKG)) h += row(ico('sliders'), 'Clin Settings', 'Layout, icons, text, notch &amp; island', 'data-act="clinset"');
      const c = calc(q); if (c !== null) h += row(ico('calc'), esc(c), 'Calculation', `data-copy="${esc(c)}"`);
      h += row(ico('sparkle'), 'Ask Clin-AI', esc(q), `data-ask="${esc(q)}"`);
      h += row(ico('globe'), 'Search the web', esc(q), `data-web="${esc(q)}"`);
    }
    h += ansHTML;
    $('#s-res').innerHTML = h;
  }
  $('#s-q').addEventListener('input', () => { try { N.stopSpeak(); } catch (e) {} ansHTML = ''; aiWait = null; renderSpot(); });
  $('#s-q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitSpot(); } });
  function submitSpot() {
    const q = $('#s-q').value.trim(); if (!q) return;
    const top = matchApps(q)[0];
    if (top && !q.includes(' ') && top.l.toLowerCase().startsWith(q.toLowerCase())) { launch(top.p); closeAll(); return; }
    ask(q);
  }
  function calc(q) {
    if (!/^[\d\s+\-*/().%^x×÷,]+$/.test(q) || !/\d/.test(q) || !/[+\-*/%^x×÷]/.test(q.replace(/^\s*-/, ''))) return null;
    try {
      const e = q.replace(/,/g, '').replace(/[x×]/g, '*').replace(/÷/g, '/').replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
      const v = Function('"use strict";return (' + e + ')')();
      if (typeof v !== 'number' || !isFinite(v)) return null;
      return '= ' + (Math.round(v * 1e10) / 1e10).toLocaleString(undefined, { maximumFractionDigits: 10 });
    } catch (e) { return null; }
  }
  /* voice: the answer is read aloud by VoxSherpa (if installed) or the system voice, all on-device */
  const speakOut = t => { if (cfg.voice) { try { N.speak(t); } catch (e) {} } };
  const applyVoice = () => { try { N.setVoiceEngine(cfg.voiceEng || 'auto'); } catch (e) {} };
  const VENG = ['auto', 'vox', 'system'];
  const VRL = ['Near', 'Room', 'Far', 'Very far', 'Max'];
  const vstt = () => { try { return N.getPref('vstt') === 'offline' ? 'offline' : 'google'; } catch (e) { return 'google'; } };
  const vrange = () => { try { const n = parseInt(N.getPref('vrange'), 10); return n >= 1 && n <= 5 ? n : 3; } catch (e) { return 3; } };
  function say(t, err, meta) {
    if (!err) speakOut(t);
    const via = meta && meta.via ? `<div class="via">via ${esc(meta.via)}${meta.fallback ? ' · fallback' : ''}</div>` : '';
    ansHTML = `<div class="ans ${err ? 'err' : ''}"><span class="tag">Clin-AI</span>${esc(t).replace(/\n/g, '<br>')}${via}</div>`; renderSpot();
  }
  function localAnswer(q) {
    const s = q.toLowerCase().trim(), d = new Date();
    const oi = openIntent(s);
    if (oi) { const a = matchApps(oi)[0]; if (a) { launch(a.p); closeAll(); return `Opening ${a.l}.`; } return `I couldn’t find an app called “${oi}”. Try the first few letters of its name.`; }
    const c = calc(q); if (c !== null) return q + ' ' + c;
    if (s.length < 40) {
      if (/\btime\b/.test(s)) return `It’s ${fmtClock(d)}.`;
      if (/\b(date|day is it|today)\b/.test(s) && !/(my day|agenda|schedule)/.test(s)) return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) + '.';
      if (/\bbattery\b/.test(s)) return S.battery.level >= 0 ? `Battery is at ${S.battery.level}%${S.battery.charging ? ' and charging' : ''}.` : 'I can’t read the battery here.';
      if (/\bweather|temperature\b/.test(s)) return S.wx ? `${S.wx.temp}° ${cfg.f ? 'F' : 'C'}, ${wmo(S.wx.code)[1].toLowerCase()}.` : 'Allow location access in Profile to see local weather.';
      if (/(my day|agenda|schedule|summary|notifications?|messages?|what.?s up)/.test(s)) { const p = summaryParts(); return p.length ? 'You have ' + p.join(', ') + '.' : 'Your day is calm. No messages, no meetings.'; }
    }
    /* just an app name, maybe misspelled: open it when the match is clear */
    if (!/\s/.test(s) && s.length >= 4) { const a = matchApps(s)[0]; if (a && (norm(a.l) === norm(s) || fuzzyScore(s, a.l) <= 1)) { launch(a.p); closeAll(); return `Opening ${a.l}.`; } }
    return null;
  }
  /* Bumble: the clumsy offline buddy. Used when there is no AI key, or the AI can't be reached. */
  if (window.Buddy) Buddy.ctx = () => {
    const d = new Date();
    return {
      name: cfg.name, time: fmtClock(d), date: d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
      battery: S.battery.level >= 0 ? `Battery is at ${S.battery.level}%${S.battery.charging ? ' and charging' : ''}.` : 'I can’t read the battery here.',
      weather: S.wx ? `${S.wx.temp}° ${cfg.f ? 'F' : 'C'}, ${wmo(S.wx.code)[1].toLowerCase()}.` : 'Allow location access in Profile to see local weather.',
    };
  };
  function sayBuddy(q, note) {
    if (!window.Buddy) return false;
    const r = Buddy.reply(q); speakOut(r.text);
    const chips = r.chips.length ? `<div class="chips">${r.chips.map(t => `<button class="chip" data-ask="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '';
    ansHTML = `<div class="ans"><span class="tag">Bumble</span>${esc(r.text).replace(/\n/g, '<br>')}${note ? `<div class="via">${esc(note)}</div>` : ''}${chips}</div>`; renderSpot();
    return true;
  }
  /* ================= chat: Bumble offline, your AI when online; replies are read aloud ================= */
  const chat = { msgs: [], busy: false };
  window.ninjaCanTalk = () => cfg.ninjaai !== false && N.hasAI() && isOnline();
  const isOnline = () => { try { if (N.getNet() === 'none') return false; } catch (e) {} return navigator.onLine !== false; };
  function chatRender() {
    const l = $('#ch-list'); if (!l) return;
    const lastBot = chat.msgs.length - 1;
    let h = chat.msgs.length ? '' : '<div class="ce">Say hi to Bumble</div>';
    h += chat.msgs.map((m, i) => `<div class="cm ${m.me ? 'me' : 'bot'}"><div class="cb">${esc(m.t).replace(/\n/g, '<br>')}</div>${m.who ? `<div class="cw">${esc(m.who)}</div>` : ''}${!m.me && i === lastBot && m.chips && m.chips.length ? `<div class="chips">${m.chips.map(t => `<button class="chip" data-ask="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}</div>`).join('');
    if (chat.busy) h += '<div class="cm bot"><div class="cb"><span class="think"><i></i><i></i><i></i></span></div></div>';
    l.innerHTML = h; const sc = $('#ch-scroll'); sc.scrollTop = sc.scrollHeight;
    const v = $('#ch-voice'); if (v) v.textContent = cfg.voice ? 'Voice on' : 'Voice off';
  }
  function chatBot(t, who, chips, quiet) { chat.msgs.push({ t, who, chips: chips || [] }); if (chat.msgs.length > 60) chat.msgs.shift(); chat.busy = false; chatRender(); if (!quiet) speakOut(t); }
  function buddyTurn(q, note) {
    if (!window.Buddy) { chatBot('Bumble is not available in this build.', ''); return; }
    const r = Buddy.reply(q); chatBot(r.text, note || 'Bumble', r.chips);
  }
  function chatSend(q) {
    q = String(q || '').trim(); if (!q || chat.busy) return;
    try { N.stopSpeak(); } catch (e) {}
    chat.msgs.push({ me: true, t: q }); $('#ch-q').value = ''; chatRender();
    const l = localAnswer(q); if (l) { chatBot(l, 'Clin'); return; }
    if (N.hasAI() && isOnline()) {
      chat.busy = true; chatRender();
      const hist = chat.msgs.slice(-11, -1).map(m => (m.me ? 'User: ' : 'Assistant: ') + m.t).join('\n');
      const sys = 'You are Clin-AI, a warm, quick friend chatting inside an Android launcher. Reply in plain spoken English with no markdown and no emoji, in at most 3 short sentences unless asked for more, because your answer is read aloud. Phone context (JSON): ' + JSON.stringify(aiContext());
      aiRaw(sys, (hist ? hist + '\n' : '') + 'User: ' + q, 500).then(r => {
        if (r && r.ok && r.text) chatBot(r.text, r.via ? 'via ' + r.via : 'Clin-AI');
        else buddyTurn(q, 'AI unreachable · Bumble answered');
      });
      return;
    }
    buddyTurn(q, N.hasAI() ? 'Offline · Bumble answered' : 'Bumble');
  }
  function openChat() {
    if (!chat.msgs.length && window.Buddy) { const r = Buddy.reply('hello'); chatBot(r.text, 'Bumble', ['Tell me a joke', 'What is a conjunction?', 'Parse: I am tired but happy'], true); } else chatRender();
    setTimeout(() => { try { $('#ch-q').focus(); } catch (e) {} }, 380);
  }
  $('#ch-q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); chatSend(e.target.value); } });
  $('#ch-q').addEventListener('input', () => { try { N.stopSpeak(); } catch (e) {} });
  $('#ch-send').addEventListener('click', () => chatSend($('#ch-q').value));
  $('#ch-voice').addEventListener('click', () => { cfg.voice = !cfg.voice; save(); if (!cfg.voice) { try { N.stopSpeak(); } catch (e) {} } chatRender(); });
  $('#ch-list').addEventListener('click', e => { const k = e.target.closest('[data-ask]'); if (k) chatSend(k.dataset.ask); });

  function aiContext() {
    const o = { now: new Date().toString() };
    if (!cfg.ctx) return o;
    o.battery = S.battery.level; if (S.wx) o.weather = `${S.wx.temp}° ${cfg.f ? 'F' : 'C'} ${wmo(S.wx.code)[1]}`;
    o.events = (S.events || []).slice(0, 8).map(e => `${fmtClock(e.begin)} ${e.title}`);
    o.notifications = S.notifs.slice(0, 8).map(n => `${n.app}: ${n.title} ${n.text}`.slice(0, 160));
    return o;
  }
  function ask(q) {
    const l = localAnswer(q); if (l) { say(l); return; }
    if (!N.hasAI()) {
      if (sayBuddy(q)) return;
      ansHTML = `<div class="ans"><span class="tag">Clin-AI</span>I can open apps, do quick maths and summarise your day offline. To chat about anything, add an AI key in Profile › AI providers.<div class="chips"><button class="chip" data-act="profile">Open Profile</button><button class="chip" data-web="${esc(q)}">Search the web</button></div></div>`;
      renderSpot(); return;
    }
    const id = String(++aiSeq); aiWait = id;
    aiCb[id] = r => { if (aiWait !== id) return; aiWait = null; if (r.ok) say(r.text, false, r); else if (/no connection|timed out/i.test(r.error || '') && sayBuddy(q, 'Offline · Bumble answered')) return; else say('Couldn’t reach the AI: ' + (r.error || 'unknown error'), true); };
    ansHTML = `<div class="ans"><span class="tag">Clin-AI</span><span class="think"><i></i><i></i><i></i></span></div>`; renderSpot();
    N.askAI(id, q, JSON.stringify(aiContext()));
  }
  window.__disRes = t => toast(t);
  window.__ai = function (id, json) {
    const cb = aiCb[id]; delete aiCb[id]; if (!cb) return;
    let r = {}; try { r = JSON.parse(json); } catch (e) {} cb(r);
  };
  $('#s-res').addEventListener('click', e => {
    const a = e.target.closest('[data-p]'); if (a) { launch(a.dataset.p); closeAll(); return; }
    const k = e.target.closest('[data-ask]'); if (k) { $('#s-q').value = k.dataset.ask; ask(k.dataset.ask); return; }
    const w = e.target.closest('[data-web]'); if (w) { N.openUrl('https://www.google.com/search?q=' + encodeURIComponent(w.dataset.web)); return; }
    const c = e.target.closest('[data-copy]'); if (c) { try { navigator.clipboard.writeText(c.dataset.copy.replace(/^=\s*/, '')); toast('Copied'); } catch (x) {} return; }
    const t = e.target.closest('[data-act="profile"]'); if (t) { close('spot'); open('profile'); }
  });

  /* ================= profile ================= */
  const TG = [
    ['theme', 'Night ink', 'Light ink on dark paper'],
    ['flash', 'E‑ink refresh flash', 'A quick panel‑refresh blink on big transitions'],
    ['anim', 'Animated globe', 'Redraws a few frames a second, like an e‑ink panel'],
    ['glance', 'Glance screen after sleep', 'Show the big clock when the screen turns back on'],
    ['f', 'Fahrenheit', 'Use °F for weather'],
    ['kb', 'E‑ink keyboard', 'Use Clin’s own keyboard in launcher fields'],
    ['ninjaai', 'Ninja talks with AI', 'Kage and the townsfolk use your active AI key for their lines (short calls, about one every 90 seconds)'],
    ['ctx', 'Share day context with Clin‑AI', 'Sends notification titles, events and battery with each question to your AI provider'],
  ];
  const val = k => k === 'theme' ? cfg.theme === 'night' : k === 'stick' ? cfg.stick !== false : !!cfg[k];
  const CP = window.ClinPhone || null;
  function accessRow(act, title, sub, on) { return `<button class="it" data-act="${act}"><span class="lt">${title}<small>${sub}</small></span><span class="val">${on ? 'ON' : 'GRANT ›'}</span></button>`; }
  function renderProfile() {
    const hid = cfg.hidden.filter(p => S.byPkg[p]);
    const real = N.real;
    const aiList = N.listAIProfiles(), aiAct = aiList.find(p => p.active);
    $('#pf-body').innerHTML = `
      <div class="set"><label class="it col"><span class="lab">Your name</span><input type="text" id="pf-name" data-kb="name" data-cap="1" data-enter="done" inputmode="none" value="${esc(cfg.name)}" maxlength="24" autocomplete="off"></label>
        <button class="it" data-act="clinset"><span class="lt">Clin Settings<small>Grid, icon size, text, spacing · notch &amp; island</small></span><span class="val">OPEN ›</span></button></div>
      <div class="hd"><h3 style="font-size:.74rem">Look &amp; feel</h3></div>
      <div class="set">${TG.slice(0, 6).map(([k, t, s]) => `<button class="it ${val(k) ? 'on' : ''}" data-set="${k}"><span class="lt">${t}<small>${s}</small></span><span class="sw"></span></button>`).join('')}</div>
      <div class="set"><button class="it" data-act="kvol"><span class="lt">Keyboard volume<small>Key click loudness · tap to change · Off for silent</small></span><span class="val">${kvolLbl()} ›</span></button></div>
      <div class="set"><button class="it ${cfg.csb ? 'on' : ''}" data-set="csb"><span class="lt">Clin status bar<small>Hides Android’s time, network &amp; battery and shows Clin’s own</small></span><span class="sw"></span></button></div>
      <div class="set"><button class="it ${cfg.wpm ? 'on' : ''}" data-set="wpm"><span class="lt">Match phone wallpaper<small>Sets your wallpaper to a still copy of the launcher background (paper, doodles, ink globe) in light and dark, so gaps blend in</small></span><span class="sw"></span></button></div>
      <div class="set"><button class="it" data-act="sbg"><span class="lt">Status bar background<small>Auto follows the theme, or force a solid white or black bar</small></span><span class="val">${(SBG.includes(cfg.sbg) ? cfg.sbg : 'auto').toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it" data-act="sbh"><span class="lt">Status bar height<small>Slim, normal, tall or taller</small></span><span class="val">${sbhOf()[1].toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it ${cfg.stick !== false ? 'on' : ''}" data-set="stick"><span class="lt">Stickman<small>A rugged little guy lives on your home and lock screens. Tap anywhere and he goes there</small></span><span class="sw"></span></button></div>
      <div class="set"><button class="it" data-act="skin"><span class="lt">Stickman skin<small>Ninja, armored hero, web climber, thunder god or green brute · tap to switch</small></span><span class="val">${skinLabel().toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it" data-act="rope"><span class="lt">Rope style<small>How the grapple rope looks: rope, web, chain or energy cord · tap to switch</small></span><span class="val">${ropeLabel().toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it" data-act="swingend"><span class="lt">Swing finish<small>How a grapple ends: let go onto the ledge, or haul up and flip · tap to switch</small></span><span class="val">${endLabel().toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it" data-act="fx"><span class="lt">Background animation<small>Twinkle, ink rain, snowfall, fireflies, waves or comets behind the home screen</small></span><span class="val">${((window.Bg && Bg.fxNames[FXL.includes(cfg.fx) ? cfg.fx : 'off']) || 'Off').toUpperCase()} ›</span></button></div>
      <div class="set"><button class="it ${cfg.season && cfg.season !== 'off' ? 'on' : ''}" data-set="seasonOn"><span class="lt">Season effects<small>Christmas, New Year, Valentine’s, Easter, Independence, Halloween · colours, lights and falling effects · saved across reboot</small></span><span class="sw"></span></button>
        <button class="it" data-act="season" ${!cfg.season || cfg.season === 'off' ? 'disabled style="opacity:.45"' : ''}><span class="lt">Season style<small>Auto follows the calendar date, or force one season</small></span><span class="val">${seasonLabel()} ›</span></button>
        <button class="it ${cfg.sfx !== false ? 'on' : ''}" data-set="sfx" ${!cfg.season || cfg.season === 'off' ? 'disabled style="opacity:.45"' : ''}><span class="lt">Season lights &amp; snow<small>String of lights and the matching falling animation. Colours stay on when this is off</small></span><span class="sw"></span></button></div>
      <div class="set"><button class="it" data-act="ime"><span class="lt">Use as phone keyboard<small>Make the e-ink keyboard your keyboard in every app</small></span><span class="val">${imeLbl()}</span></button></div>
      ${real ? (() => { let ti = { vox: false, engine: 'System voice' }; try { ti = N.ttsInfo(); } catch (e) {} const eng = VENG.includes(cfg.voiceEng) ? cfg.voiceEng : 'auto';
        return `<div class="hd"><h3 style="font-size:.74rem">Voice</h3></div><div class="set"><button class="it ${cfg.voice ? 'on' : ''}" data-set="voice"><span class="lt">AI speaks answers<small>Reads Clin-AI and Bumble replies aloud, fully on-device</small></span><span class="sw"></span></button>
        <button class="it" data-act="voiceeng"><span class="lt">Voice engine<small>${ti.vox ? 'VoxSherpa found: Kokoro / Piper offline voices' : 'VoxSherpa not installed: using the system voice'}</small></span><span class="val">${eng.toUpperCase()} ›</span></button>
        <button class="it" data-act="vstt"><span class="lt">Speech recognition<small>${vstt() === 'google' ? 'Google online: most accurate. Needs internet' : 'Offline: the phone’s own on-device recogniser. Needs its language pack installed'}</small></span><span class="val">${vstt() === 'google' ? 'GOOGLE ONLINE' : 'OFFLINE'} ›</span></button>
        <button class="it" data-act="vrange"><span class="lt">Hearing range<small>How far away it can hear you: ${VRL.map((n, i) => i + 1 === vrange() ? '<b>' + n + '</b>' : n).join(' · ')}. Tap to raise it. Higher also picks up more room noise</small></span><span class="val">${VRL[vrange() - 1].toUpperCase()} ›</span></button>
        <button class="it" data-act="ttsset"><span class="lt">Voice settings<small>${ti.vox ? 'Pick the voice and language inside VoxSherpa or Android' : 'Choose the system voice, or set VoxSherpa as the default engine'}</small></span><span class="val">OPEN ›</span></button>
        <button class="it" data-act="assistset"><span class="lt">Set Clin as digital assistant<small>Pick “ClinLauncher” in Android’s assistant list. Then holding the power button (or the corner swipe) wakes Clin</small></span><span class="val">${(() => { try { return N.assistIsDefault && N.assistIsDefault() ? 'ON' : 'SET ›'; } catch (e) { return 'SET ›'; } })()}</span></button>
        <button class="it" data-act="assistmode"><span class="lt">Assistant gesture opens<small>Command: listens for “call mum”, “text Ada”, “note…”, “open camera”. Note: starts a voice note</small></span><span class="val">${(cfg.assist || 'command') === 'command' ? 'COMMAND' : 'NOTE'} ›</span></button>
        ${ti.vox ? '' : '<button class="it" data-act="voxget"><span class="lt">Get VoxSherpa TTS<small>Free, open source, offline. Install it, then set it as your default TTS engine</small></span><span class="val">GITHUB ›</span></button>'}</div>`; })() : ''}
      ${real ? `<div class="set">${N.hasA11y() ? `<button class="it ${cfg.grec ? 'on' : ''}" data-set="grec"><span class="lt">Gesture for recent apps<small>Swipe up &amp; hold (or the recents button) opens Clin’s Recents instead of Android’s</small></span><span class="sw"></span></button>
        <button class="it ${cfg.shade ? 'on' : ''}" data-set="shade"><span class="lt">Close notification shade<small>When the system notification panel opens, dismiss it and return to Clin (needs Accessibility)</small></span><span class="sw"></span></button>` : `<button class="it" data-act="a11y"><span class="lt">Gesture for recent apps &amp; shade block<small>Needs Accessibility: notices system Recents and the notification shade, reads no screen content</small></span><span class="val">GRANT ›</span></button>`}</div>` : ''}
      <div class="hd"><h3 style="font-size:.74rem">Clin‑AI</h3></div>
      <div class="set">
        <button class="it" data-act="aikeys"><span class="lt">AI providers<small>${aiAct ? 'Active: ' + esc(aiAct.name) + ' · ' + esc(aiAct.model) : 'Add a key to chat with Clin‑AI and draw icons'}</small></span><span class="val">${aiList.length ? aiList.length + (aiList.length === 1 ? ' KEY' : ' KEYS') + ' ›' : 'ADD ›'}</span></button>
        <button class="it ${val('ctx') ? 'on' : ''}" data-set="ctx"><span class="lt">${TG[6][1]}<small>${TG[6][2]}</small></span><span class="sw"></span></button>
      </div>
      <div class="hint" style="margin:-8px 4px 18px">Keys stay on this phone and are only sent to the provider you pick.</div>
      <div class="hd"><h3 style="font-size:.74rem">Access</h3></div>
      <div class="set">
        <button class="it" data-act="home"><span class="lt">Make Clin the default home app<small>Opens Android’s “Home app” setting</small></span><span class="val">OPEN ›</span></button>
        ${real ? accessRow('notif-access', 'Notification access', 'Real notifications &amp; badges', S.access) : ''}
        ${real ? accessRow('cal-perm', 'Calendar', 'Today’s events in the agenda &amp; summary', N.hasPerm('calendar')) : ''}
        ${real ? accessRow('loc-perm', 'Location (approximate)', 'Local weather on the glance screen', N.hasPerm('location')) : ''}
        ${real ? accessRow('write-set', 'Modify system settings', 'Brightness slider &amp; auto‑rotate', S.bright.canWrite) : ''}
        ${real ? `<button class="it" data-act="dnd-access"><span class="lt">Do Not Disturb access<small>Lets the DND tile switch it on and off</small></span><span class="val">OPEN ›</span></button>` : ''}
      </div>
      <div class="hd"><h3 style="font-size:.74rem">Icons</h3></div>
      <div class="set"><button class="it" data-act="iconlist"><span class="lt">Icon studio<small>Paste SVG, pick a glyph, or let Claude draw your icons</small></span><span class="val">${Object.keys(ICONSET).length} CUSTOM ›</span></button></div>
      ${real && N.distressGet ? (() => { const d = N.distressGet() || {}; const ok = d.svc && d.call && d.contacts; return `<div class="hd"><h3 style="font-size:.74rem">Distress gesture</h3></div>
      <div class="set">
        <button class="it ${d.on ? 'on' : ''}" data-act="dison"><span class="lt">Distress call<small>${d.gesture === 'chord' ? 'Hold Volume Up + Volume Down for 2.5 s' : 'Press Volume Down 4 times quickly'}, screen on or off. The phone buzzes 3 times, then calls your contact. Press Volume Up to cancel</small></span><span class="sw"></span></button>
        <label class="it col"><span class="lab">Who to call (spelling slips are fixed)</span><input type="text" id="dis-name" data-kb="dis" data-enter="done" inputmode="none" value="${esc(d.name || 'army man')}" autocomplete="off"></label>
        <button class="it" data-act="disgesture"><span class="lt">Gesture<small>Tap to switch</small></span><span class="val">${d.gesture === 'chord' ? 'HOLD BOTH' : 'VOL ▼ ×4'} ›</span></button>
        <button class="it" data-act="disgrace"><span class="lt">Cancel window<small>Time to press Volume Up after the 3 buzzes</small></span><span class="val">${d.grace > 0 ? d.grace + ' S' : 'OFF'} ›</span></button>
        <button class="it" data-act="distest"><span class="lt">Who would I call?<small id="dis-res">${d.last ? 'Last match: ' + esc(d.last) : 'Checks the saved contacts. Nothing is dialled'}</small></span><span class="val">CHECK ›</span></button>
        <button class="it" data-act="disa11y"><span class="lt">Works with the screen off<small>Needs Clin’s Accessibility service. It only watches the volume keys for this gesture</small></span><span class="val">${d.svc ? 'ON' : 'SET ›'}</span></button>
        <button class="it" data-act="disperm"><span class="lt">Phone &amp; Contacts permission<small>To find the contact and place the call</small></span><span class="val">${d.call && d.contacts ? 'ON' : 'ALLOW ›'}</span></button>
        <button class="it" data-act="discall" id="dis-call"><span class="lt">Test the call now<small>Places a real call to the matched contact. This is not an emergency-services call</small></span><span class="val">CALL ›</span></button>
      </div>`; })() : ''}
      <div class="hd"><h3 style="font-size:.74rem">Privacy</h3></div>
      <div class="set">
        <button class="it" data-act="hidepick"><span class="lt">Hide apps<small>Keep chosen apps out of home, drawer, search &amp; notifications</small></span><span class="val">${N.getPref('pin') ? '›' : hid.length + ' ›'}</span></button>
        <button class="it" data-act="vault"><span class="lt">Open vault<small>Where hidden apps live</small></span><span class="val">OPEN ›</span></button>
        ${real || true ? `<button class="it" data-act="lock-menu"><span class="lt">Launcher lock<small>Pattern or PIN (+ fingerprint) on the Glance screen</small></span><span class="val">${lockOn() ? 'ON ›' : 'SET ›'}</span></button>` : ''}
        <button class="it" data-act="pin-menu"><span class="lt">Vault PIN<small>Ask for a 4-digit PIN before opening the vault</small></span><span class="val">${N.getPref('pin') ? 'ON' : 'SET ›'}</span></button>
      </div>
      <div class="about"><span class="bm-wrap lg" data-brand></span><div class="brand">Clinton Tech</div><div class="eyebrow">Personal Launcher</div><p>Designed &amp; built by Clinton Tech<br>v${esc(N.getVersion())}</p></div>`;
    hydrateIcons($('#pf-body'));
    const dn = $('#dis-name'); if (dn) dn.addEventListener('change', e => { try { N.distressSet({ name: e.target.value }); toast('Saved'); } catch (x) {} });
    $('#pf-name').addEventListener('change', e => { cfg.name = e.target.value.trim() || 'Clinton'; save(); renderGreeting(); });
  }
  $('#pf-body').addEventListener('click', e => {
    const s = e.target.closest('[data-set]');
    if (s) {
      const k = s.dataset.set; buzz();
      if (k === 'theme') {
        cfg.theme = cfg.theme === 'night' ? 'paper' : 'night'; applyTheme();
      } else if (k === 'seasonOn') {
        if (cfg.season && cfg.season !== 'off') {
          cfg.seasonLast = cfg.season; cfg.season = 'off';
        } else {
          cfg.season = (cfg.seasonLast && cfg.seasonLast !== 'off') ? cfg.seasonLast : 'auto';
        }
        applySeason();
      } else {
        cfg[k] = !cfg[k];
        if (k === 'anim') body.classList.toggle('noanim', !cfg.anim);
        if (k === 'f') loadWeather();
        if (k === 'sfx') applySeason();
        if (k === 'grec') { try { N.setGestureRecents(!!cfg.grec); } catch (e) {} }
        if (k === 'shade') { try { N.setShadeBlock(!!cfg.shade); } catch (e) {} }
        if (k === 'voice') { applyVoice(); if (cfg.voice) speakOut('Voice is on.'); else { try { N.stopSpeak(); } catch (e) {} } }
        if (k === 'wpm') { try { N.setWallpaperMatch(!!cfg.wpm); } catch (e) {} syncWallpaper(); }
        if (k === 'csb') { body.classList.toggle('csb', !!cfg.csb); try { N.setStatusHidden(!!cfg.csb); } catch (e) {} renderCsb(); }
      }
      save();
      if (k === 'seasonOn') { renderProfile(); return; }
      s.classList.toggle('on', val(k)); return;
    }
    const u = e.target.closest('[data-unhide]'); if (u) { const up = u.dataset.unhide; pinGuard(() => { cfg.hidden = cfg.hidden.filter(p => p !== up); save(); renderProfile(); renderHome(); }); return; }
    const a = e.target.closest('[data-act]'); if (a) { e.clinHandled = true; act(a.dataset.act); }   // flag it: act() often re-renders this panel, and the document handler below must not run the action a second time
  });



  /* ================= icon studio ================= */
  const SYS_ONE = 'You draw minimalist monoline icons for an e-ink phone launcher. Reply with ONLY one <svg> element and nothing else (no markdown, no explanation). Rules: viewBox="0 0 24 24"; fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"; at most 6 shapes (path, circle, rect, line, polyline, ellipse); one colour only; no text, no gradients, no filters. Use a clear everyday metaphor for what the app does and never copy a company logo. Draw boldly and simply, keeping coordinates between 2 and 22.';
  const SYS_BATCH = 'You draw minimalist monoline icons for an e-ink phone launcher. You get a JSON array of {p: package, l: app name}. Reply with ONLY a JSON object (no markdown) mapping every package name to one SVG string. Each SVG: viewBox="0 0 24 24"; fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"; at most 6 shapes (path, circle, rect, line, polyline, ellipse); one colour; no text, gradients or filters. Use a clear everyday metaphor for what each app does and never copy a company logo. Use single quotes for SVG attribute values so the JSON stays valid.';
  const GLYPH_PICK = ['phone', 'message', 'mail', 'camera', 'image', 'video', 'music', 'phones', 'mic', 'play', 'globe', 'pin', 'car', 'cal', 'clock', 'notes', 'book', 'news', 'folder', 'calc', 'wallet', 'cart', 'bag', 'game', 'heart', 'shield', 'wrench', 'gear', 'home', 'user', 'send', 'insta', 'whatsapp', 'bell', 'sun', 'cloud', 'moon', 'star', 'bolt', 'sparkle', 'compass', 'search', 'wifi', 'bt', 'plane', 'lock', 'bot'];
  let editP = null;

  function iconTag(p) { const o = ICONSET[p]; return o ? (o.t === 'svg' ? (o.src === 'ai' ? 'Claude' : 'Custom') : o.t === 'glyph' ? 'Glyph' : 'Real') : (glyphFor(p, (S.byPkg[p] || {}).l) ? 'Auto' : 'Auto'); }

  function renderIconList() { $('#il-q').value = ''; ilList(''); }
  function ilList(q) {
    q = q.trim().toLowerCase();
    const apps = S.apps.filter(a => !cfg.hidden.includes(a.p) && (!q || a.l.toLowerCase().includes(q)));
    const n = Object.keys(ICONSET).length;
    const todo = S.apps.filter(a => !cfg.hidden.includes(a.p) && !ICONSET[a.p] && !glyphFor(a.p, a.l)).length;
    $('#il-body').innerHTML =
      `<div class="il-actions"><button class="chip" data-il="smart">✦ Smart redraw${todo ? ' · ' + todo : ''}</button><button class="chip" data-il="export">Export pack</button><button class="chip" data-il="import">Import</button>${n ? '<button class="chip" data-il="reset">Reset all</button>' : ''}</div>` +
      `<div class="bar-prog" id="il-prog"><i></i></div><div class="il-status" id="il-status">${n} custom icon${n === 1 ? '' : 's'} · ${todo} app${todo === 1 ? '' : 's'} without a line icon</div>` +
      (apps.map(a => `<button class="row" data-ilp="${esc(a.p)}"><span class="ri">${iconHTML(a)}</span><span class="rt">${esc(a.l)}</span><span class="tag2">${iconTag(a.p)}</span></button>`).join('') || `<div class="empty">No app matches “${esc(q)}”.</div>`);
  }
  $('#il-q').addEventListener('input', e => ilList(e.target.value));
  const ilStatus = t => { const el = $('#il-status'); if (el) el.textContent = t; };
  let smartBusy = false;
  async function smartRedraw() {
    if (smartBusy) return;
    if (!N.hasAI()) { toast('Add an AI key in Profile › AI providers first'); return; }
    const todo = S.apps.filter(a => !cfg.hidden.includes(a.p) && !ICONSET[a.p] && !glyphFor(a.p, a.l));
    if (!todo.length) { toast('Every app already has a line icon'); return; }
    smartBusy = true; const prog = $('#il-prog'); if (prog) prog.style.display = 'block';
    let done = 0, got = 0, err = '';
    for (let i = 0; i < todo.length; i += 8) {
      const batch = todo.slice(i, i + 8); ilStatus(`Drawing ${Math.min(i + 8, todo.length)} of ${todo.length}…`);
      const r = await aiRaw(SYS_BATCH, JSON.stringify(batch.map(a => ({ p: a.p, l: a.l }))), 4000);
      if (!r.ok) { err = r.error; break; }
      try {
        const m = r.text.match(/\{[\s\S]*\}/); const obj = JSON.parse(m ? m[0] : r.text);
        batch.forEach(a => { const clean = svgSafe(obj[a.p]); if (clean) { ICONSET[a.p] = { t: 'svg', v: clean, src: 'ai' }; got++; } });
      } catch (e) { err = 'The AI’s reply could not be read'; }
      done += batch.length; saveIcons(); rerenderIcons();
      const bar = $('#il-prog i'); if (bar) bar.style.width = Math.round(done / todo.length * 100) + '%';
    }
    smartBusy = false; const pr = $('#il-prog'); if (pr) pr.style.display = 'none';
    ilStatus(err ? `Stopped: ${err}` : `Done · ${got} icon${got === 1 ? '' : 's'} drawn`); toast(err ? 'Smart redraw stopped' : `Drew ${got} icons`); buzz();
  }
  $('#il-body').addEventListener('click', e => {
    const r = e.target.closest('[data-ilp]'); if (r) { openEditor(r.dataset.ilp); return; }
    const b = e.target.closest('[data-il]'); if (!b) return; buzz();
    switch (b.dataset.il) {
      case 'smart': smartRedraw(); break;
      case 'export': N.setClipboard(JSON.stringify({ clin: 1, icons: ICONSET })); toast('Icon pack copied to clipboard'); break;
      case 'import': {
        let n = 0;
        try {
          const j = JSON.parse(N.getClipboard ? N.getClipboard() : '{}'); const src = j.icons || {};
          Object.keys(src).forEach(p => { const o = src[p]; if (!o) return; if (o.t === 'svg') { const c = svgSafe(o.v); if (c) { ICONSET[p] = { t: 'svg', v: c, src: o.src }; n++; } } else if (o.t === 'glyph' && window.ICONS[o.v]) { ICONSET[p] = { t: 'glyph', v: o.v }; n++; } else if (o.t === 'real') { ICONSET[p] = { t: 'real' }; n++; } });
        } catch (x) {}
        if (n) { saveIcons(); rerenderIcons(); } toast(n ? `Imported ${n} icons` : 'No icon pack found on the clipboard'); break;
      }
      case 'reset': ICONSET = {}; saveIcons(); rerenderIcons(); toast('All icons reset'); break;
    }
  });

  function openEditor(p) { editP = p; open('iconed'); }
  function edPrev() {
    const a = S.byPkg[editP]; if (!a) return;
    const o = ICONSET[editP];
    $('#ie-prev').innerHTML = `<div class="big-ico">${iconHTML(a)}</div><div class="col"><b>${esc(a.l)}</b><small>${o ? (o.t === 'svg' ? (o.src === 'ai' ? 'Drawn by Claude' : 'Custom SVG') : o.t === 'glyph' ? 'Glyph · ' + o.v : 'Real app icon') : 'Automatic'}</small></div><div class="sm-ico">${iconHTML(a)}</div>`;
    $$('#ie-body [data-gl]').forEach(b => b.classList.toggle('on', !!o && o.t === 'glyph' && o.v === b.dataset.gl));
  }
  function renderEditor() {
    const a = S.byPkg[editP]; if (!a) return; $('#ie-title').textContent = 'Icon · ' + a.l;
    const o = ICONSET[editP];
    $('#ie-body').innerHTML = `
      <div class="ie-prev" id="ie-prev"></div>
      <div class="chips"><button class="chip" data-ie="auto">Automatic</button><button class="chip" data-ie="real">Real app icon</button></div>
      <div class="hd"><h3 style="font-size:.74rem">Built-in glyphs</h3></div>
      <div class="glyphs">${GLYPH_PICK.map(k => `<button data-gl="${k}" aria-label="${k}">${k === 'cal' ? calIcon() : ico(k)}</button>`).join('')}</div>
      <div class="hd" style="margin-top:22px"><h3 style="font-size:.74rem">SVG code</h3></div>
      <div class="set"><label class="it col"><span class="lab">Paste an &lt;svg&gt; or just its shapes</span><textarea id="ie-code" data-kb="code" inputmode="none" rows="6" spellcheck="false" placeholder="&lt;svg viewBox=&quot;0 0 24 24&quot;&gt;…&lt;/svg&gt;"></textarea></label></div>
      <div class="chips"><button class="chip" data-ie="paste">Paste</button><button class="chip" data-ie="apply">Apply SVG</button></div>
      <div class="hd" style="margin-top:22px"><h3 style="font-size:.74rem">Draw with Claude</h3></div>
      <div class="set"><label class="it col"><span class="lab">Style hint (optional)</span><input type="text" id="ie-hint" data-kb="hint" data-enter="done" inputmode="none" placeholder="e.g. tiny rocket, bold, rounded" autocomplete="off"></label></div>
      <div class="chips"><button class="chip" data-ie="ai">✦ Draw icon</button></div>
      <div class="il-status" id="ie-status">${N.hasAI() ? 'Uses your active AI key · sends the app name only.' : 'Add an AI key in Profile › AI providers to enable drawing.'}</div>`;
    edPrev();
  }
  $('#ie-body').addEventListener('click', async e => {
    const g = e.target.closest('[data-gl]');
    if (g) { ICONSET[editP] = { t: 'glyph', v: g.dataset.gl }; saveIcons(); edPrev(); rerenderIcons(); buzz(); return; }
    const b = e.target.closest('[data-ie]'); if (!b) return; buzz(); const st = $('#ie-status');
    switch (b.dataset.ie) {
      case 'auto': delete ICONSET[editP]; saveIcons(); edPrev(); rerenderIcons(); break;
      case 'real': ICONSET[editP] = { t: 'real' }; saveIcons(); edPrev(); rerenderIcons(); break;
      case 'paste': { let c = ''; try { c = N.getClipboard(); } catch (x) {} if (c) { $('#ie-code').value = c; st.textContent = 'Pasted · tap Apply SVG'; } else st.textContent = 'Clipboard is empty'; break; }
      case 'apply': {
        const clean = svgSafe($('#ie-code').value);
        if (!clean) { st.textContent = 'That doesn’t look like a valid SVG. Only simple shapes are allowed.'; break; }
        ICONSET[editP] = { t: 'svg', v: clean, src: 'user' }; saveIcons(); edPrev(); rerenderIcons(); st.textContent = 'Applied'; if (window.Kb) Kb.hide(); break;
      }
      case 'ai': {
        if (!N.hasAI()) { st.textContent = 'Add an AI key in Profile › AI providers first.'; break; }
        const a = S.byPkg[editP], hint = $('#ie-hint').value.trim(); if (window.Kb) Kb.hide(); st.textContent = 'Drawing…'; b.disabled = true;
        const r = await aiRaw(SYS_ONE, `App: ${a.l} (${a.p}). Style hint: ${hint || 'none'}.`, 1200); b.disabled = false;
        if (!r.ok) { st.textContent = 'Couldn’t reach the AI: ' + r.error; break; }
        const clean = svgSafe(r.text); if (!clean) { st.textContent = 'The drawing could not be used. Try again.'; break; }
        ICONSET[editP] = { t: 'svg', v: clean, src: 'ai' }; saveIcons(); edPrev(); rerenderIcons(); st.textContent = 'Done · tap Draw again for another take'; break;
      }
    }
  });

  /* ================= hidden apps: picker, vault, PIN ================= */
  function renderHidePick() { $('#hp-q').value = ''; hpList(''); }
  function hpList(q) {
    q = q.trim().toLowerCase(); const apps = S.apps.filter(a => !q || a.l.toLowerCase().includes(q));
    $('#hp-list').innerHTML = (apps.map(a => `<button class="row ${cfg.hidden.includes(a.p) ? 'on' : ''}" data-hp="${esc(a.p)}"><span class="ri">${iconHTML(a)}</span><span class="rt">${esc(a.l)}</span><span class="sw"></span></button>`).join('')) || `<div class="empty">No app matches “${esc(q)}”.</div>`;
  }
  $('#hp-q').addEventListener('input', e => hpList(e.target.value));
  $('#hp-list').addEventListener('click', e => {
    const r = e.target.closest('[data-hp]'); if (!r) return; const p = r.dataset.hp; buzz();
    const flip = () => {
      if (cfg.hidden.includes(p)) cfg.hidden = cfg.hidden.filter(x => x !== p); else { cfg.hidden.push(p); S.notifs = S.notifs.filter(n => n.pkg !== p); }
      save(); r.classList.toggle('on', cfg.hidden.includes(p)); S.badges = new Set(S.notifs.map(n => n.pkg)); renderHome(); renderDock();
    if (stack.includes('drawer')) drawList($('#d-q').value); if (stack.includes('vault')) renderVault(); if (stack.includes('profile')) renderProfile();
    };
    if (cfg.hidden.includes(p)) pinGuard(() => { flip(); }); else flip();
  });
  function renderVault() {
    const hid = cfg.hidden.map(p => S.byPkg[p]).filter(Boolean);
    $('#vt-title').textContent = 'Vault · ' + hid.length + ' hidden';
    $('#vt-body').innerHTML = hid.length
      ? `<div class="grid4" style="margin-top:14px">${hid.map(a => tile(a, false)).join('')}</div><div class="hint" style="margin-top:22px">Long-press an app to unhide it. Hidden apps stay out of home, the drawer, search and notifications.</div>`
      : `<div class="empty">Nothing hidden yet.<br>Hide apps to keep them out of sight.</div><div class="chips" style="justify-content:center"><button class="chip" data-act="hidepick">Choose apps to hide</button></div>`;
  }
  async function hashPin(p) {
    const str = 'clin.vault:' + p;
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (e) { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'x' + h; }
  }
  let pinCb = null, pinBuf = '';
  $('#pin-pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-d="${d}">${d}</button>`).join('') + '<button class="ghost"></button><button data-d="0">0</button><button data-d="b" aria-label="Delete">⌫</button>';
  function pinDots() { $('#pin-d').innerHTML = [0, 1, 2, 3].map(i => `<i class="${i < pinBuf.length ? 'on' : ''}"></i>`).join(''); }
  function askPin(title, cb) { pinCb = cb; pinBuf = ''; $('#pin-t').textContent = title; $('#pin-e').textContent = ''; pinDots(); open('pin'); }
  function pinError(msg) { pinBuf = ''; pinDots(); $('#pin-e').textContent = msg || 'Wrong PIN'; buzz(); }
  $('#pin-pad').addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (!b) return; buzz(); const d = b.dataset.d;
    if (d === 'b') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 4) pinBuf += d;
    pinDots(); $('#pin-e').textContent = '';
    if (pinBuf.length === 4) { const v = pinBuf, cb = pinCb; setTimeout(() => cb && cb(v), 140); }
  });
  function setPinFlow() {
    askPin('Choose a 4-digit PIN', p1 => askPin('Repeat the PIN', async p2 => {
      if (p1 !== p2) { setPinFlow(); setTimeout(() => pinError('PINs did not match'), 50); return; }
      N.setPref('pin', await hashPin(p1)); close('pin'); toast('Vault PIN set'); if (stack.includes('profile')) renderProfile();
    }));
  }
  function showPinSheet() {
    $('#sheet').innerHTML = `<div class="sh"><span class="ri" style="width:44px;height:44px">${ico('lock')}</span><div><b>Vault PIN</b><small>Protects the hidden-apps vault</small></div></div><button class="act" data-sa="pin-change"><span class="ic-wrap">${ico('lock')}</span>Change PIN</button><button class="act" data-sa="pin-remove"><span class="ic-wrap">${ico('trash')}</span>Remove PIN</button>`;
    $('#sheet').dataset.p = ''; $('#scrim').classList.add('open'); $('#sheet').classList.add('open');
  }
  /* Anything that reveals or unhides an app needs the vault PIN first (when one is set). */
  function pinGuard(cb) {
    if (N.getPref('pin') && !vaultOK) askPin('Enter vault PIN', async p => { if (await hashPin(p) === N.getPref('pin')) { close('pin'); cb(); } else pinError(); });
    else cb();
  }
  function openVault() {
    if (N.getPref('pin') && !vaultOK) {
      askPin('Enter vault PIN', async p => { if (await hashPin(p) === N.getPref('pin')) { vaultOK = true; close('pin'); open('vault'); } else pinError(); });
    } else open('vault');
  }

  /* ================= AI providers ================= */
  const PROVS = [
    ['anthropic', 'Anthropic', 'claude-sonnet-5-5', 'sk-ant-…'],
    ['openai', 'OpenAI', 'gpt-4o-mini', 'sk-…'],
    ['gemini', 'Google Gemini', 'gemini-2.5-flash', 'AIza…'],
    ['openrouter', 'OpenRouter', 'openrouter/auto', 'sk-or-…'],
    ['groq', 'Groq', 'llama-3.1-8b-instant', 'gsk_…'],
    ['custom', 'Custom (OpenAI-compatible)', '', 'Key (optional for local servers)']
  ];
  const provOf = id => PROVS.find(p => p[0] === id) || PROVS[0];
  const AK = { list: [], ed: null, delArm: 0, busy: false };

  function refreshAIViews() {
    if (stack.includes('aikeys')) renderAIKeys();
    if (stack.includes('profile')) renderProfile();
  }
  function renderAIKeys() {
    AK.list = N.listAIProfiles(); const fb = N.getPref('ai_fallback') === '1', n = AK.list.length;
    const rows = AK.list.map((p, i) => `<div class="pf ${p.active ? 'act' : ''} ${p.enabled ? '' : 'off'}">
      <button class="radb" data-ak="active" data-id="${esc(p.id)}" aria-label="Make ${esc(p.name)} the active key"><span class="rad"></span></button>
      <button class="tx" data-ak="edit" data-id="${esc(p.id)}"><b>${esc(p.name)}${p.active ? '<span class="tg">Active</span>' : ''}${p.enabled ? '' : '<span class="tg">Off</span>'}</b><small>${esc(provOf(p.provider)[1])} · ${esc(p.model)}</small><span class="mk">${esc(p.masked)}</span></button>
      <div class="mv"><button data-ak="up" data-id="${esc(p.id)}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${ico('up')}</button><button data-ak="down" data-id="${esc(p.id)}" aria-label="Move down" ${i === n - 1 ? 'disabled' : ''}>${ico('down')}</button></div></div>`).join('');
    $('#ak-body').innerHTML = `
      ${n ? `<div class="pfl" id="ak-list">${rows}</div>` : `<div class="empty" style="padding:34px 20px 22px">No AI keys yet.<br>Add one to chat with Clin‑AI and let it draw icons.</div>`}
      <div class="chips" style="margin-top:0"><button class="chip" data-ak="add">+ Add key</button></div>
      <div class="hd" style="margin-top:18px"><h3 style="font-size:.74rem">Many keys</h3></div>
      <div class="set"><button class="it ${fb ? 'on' : ''}" data-ak="fb"><span class="lt">Auto fallback<small>If the active key fails (401, 429, 5xx or a timeout), try the other enabled keys in this order. The answer says which one replied.</small></span><span class="sw"></span></button></div>
      <div class="ak-note"><span class="ic-wrap">${ico('shield')}</span><span>Keys stay on this phone and are only sent to the provider you pick.</span></div>`;
  }
  $('#ak-body').addEventListener('click', e => {
    const b = e.target.closest('[data-ak]'); if (!b) return; const id = b.dataset.id; buzz();
    switch (b.dataset.ak) {
      case 'add': openAIEdit(null); break;
      case 'edit': openAIEdit(id); break;
      case 'active': { const r = N.setActiveAIProfile(id); if (r.ok) { const p = N.listAIProfiles().find(x => x.id === id); toast('Active: ' + (p ? p.name : 'key')); } refreshAIViews(); break; }
      case 'up': N.moveAIProfile(id, -1); refreshAIViews(); break;
      case 'down': N.moveAIProfile(id, 1); refreshAIViews(); break;
      case 'fb': N.setPref('ai_fallback', N.getPref('ai_fallback') === '1' ? '0' : '1'); renderAIKeys(); break;
    }
  });

  function openAIEdit(id) {
    const p = id ? N.listAIProfiles().find(x => x.id === id) : null;
    AK.ed = p ? { id: p.id, name: p.name, provider: p.provider, model: p.model, baseUrl: p.baseUrl, enabled: p.enabled, masked: p.masked }
      : { id: null, name: '', provider: 'anthropic', model: PROVS[0][2], baseUrl: '', enabled: true, masked: '' };
    AK.delArm = 0; open('aiedit');
  }
  function renderAIEdit() {
    const d = AK.ed; if (!d) return; $('#ae-title').textContent = d.id ? 'Edit key' : 'New key';
    $('#ae-body').innerHTML = `
      <div class="set">
        <label class="it col"><span class="lab">Name</span><input type="text" id="ae-name" data-kb="name" data-cap="1" data-enter="done" inputmode="none" value="${esc(d.name)}" placeholder="${esc(provOf(d.provider)[1])}" maxlength="40" autocomplete="off"></label>
        <div class="it col"><span class="lab">Provider</span><div class="chips" id="ae-prov">${PROVS.map(p => `<button class="chip ${p[0] === d.provider ? 'on' : ''}" data-ae="prov" data-v="${p[0]}">${esc(p[0] === 'custom' ? 'Custom' : p[1])}</button>`).join('')}</div><small class="lab" style="margin:2px 0 0;letter-spacing:.1em;text-transform:none" id="ae-pnote">${d.provider === 'custom' ? 'Any OpenAI-compatible server (/v1/chat/completions).' : ''}</small></div>
        <label class="it col"><span class="lab-row"><span class="lab">API key${d.id ? ' · empty keeps it' : ''}</span><span><button type="button" class="mini" data-ae="paste">Paste</button> ${d.id ? '<button type="button" class="mini" data-ae="copy">Copy saved</button> ' : ''}<button type="button" class="mini" data-ae="show" id="ae-show">Show</button></span></span><input type="password" class="mono" id="ae-key" data-kb="key" data-enter="done" inputmode="none" placeholder="${esc(d.id ? 'Saved ' + d.masked : provOf(d.provider)[3])}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <label class="it col"><span class="lab">Model</span><input type="text" id="ae-model" data-kb="model" data-enter="done" inputmode="none" value="${esc(d.model)}" placeholder="model name" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <label class="it col" id="ae-urlrow" style="${d.provider === 'custom' ? '' : 'display:none'}"><span class="lab">Base URL</span><input type="text" id="ae-url" data-kb="url" data-enter="done" inputmode="none" value="${esc(d.baseUrl)}" placeholder="https://api.example.com/v1" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <button class="it ${d.enabled ? 'on' : ''}" data-ae="enabled"><span class="lt">Enabled<small>Turn off to keep the key but skip it</small></span><span class="sw"></span></button>
      </div>
      <div class="btnrow"><button class="btn pri" data-ae="save">Save</button><button class="btn" data-ae="test" id="ae-test">Test</button>${d.id ? '<button class="btn dng" data-ae="del" id="ae-del">Delete</button>' : ''}</div>
      <div class="test-st" id="ae-st">${d.id ? '' : 'Test saves the key first, then sends a tiny “reply OK” request.'}</div>
      <div class="ak-note"><span class="ic-wrap">${ico('shield')}</span><span>Keys stay on this phone and are only sent to the provider you pick.</span></div>`;
  }
  const aeSt = (t, ok) => { const el = $('#ae-st'); if (el) { el.textContent = t; el.classList.toggle('ok', !!ok); } };
  function aeDraft() {
    const d = AK.ed; d.name = $('#ae-name').value.trim(); d.model = $('#ae-model').value.trim(); d.baseUrl = ($('#ae-url').value || '').trim(); return d;
  }
  /* Saves the form. The key is only sent when something is typed in the key field. Returns the id or null. */
  function aeSave() {
    const d = aeDraft(), key = $('#ae-key').value.trim();
    if (!d.id && !key && d.provider !== 'custom') { aeSt('Paste your API key first.'); return null; }
    const o = { name: d.name, provider: d.provider, model: d.model, baseUrl: d.provider === 'custom' ? d.baseUrl : '', enabled: d.enabled };
    if (d.id) o.id = d.id; if (key) o.key = key;
    const r = N.saveAIProfile(o);
    if (!r.ok) { aeSt(r.error || 'Could not save'); return null; }
    $('#ae-key').value = ''; const p = N.listAIProfiles().find(x => x.id === r.id);
    if (p) { d.id = p.id; d.masked = p.masked; d.name = p.name; d.model = p.model; $('#ae-name').value = p.name; $('#ae-model').value = p.model; $('#ae-key').placeholder = 'Saved ' + p.masked; $('#ae-title').textContent = 'Edit key'; }
    if (window.Kb) Kb.hide(); refreshAIViews(); return r.id;
  }
  $('#ae-body').addEventListener('click', e => {
    const b = e.target.closest('[data-ae]'); if (!b) return; const d = AK.ed; buzz();
    switch (b.dataset.ae) {
      case 'prov': {
        const dr = aeDraft(), old = provOf(dr.provider), pv = provOf(b.dataset.v);
        if (!dr.model || dr.model === old[2]) $('#ae-model').value = pv[2];
        dr.provider = pv[0]; $$('#ae-prov .chip').forEach(c => c.classList.toggle('on', c.dataset.v === pv[0]));
        $('#ae-urlrow').style.display = pv[0] === 'custom' ? '' : 'none';
        $('#ae-name').placeholder = pv[1]; $('#ae-pnote').textContent = pv[0] === 'custom' ? 'Any OpenAI-compatible server (/v1/chat/completions).' : '';
        if (!d.id) $('#ae-key').placeholder = pv[3]; break;
      }
      case 'show': { const k = $('#ae-key'), on = k.type === 'password'; k.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; break; }
      case 'paste': { let t = ''; try { t = (N.getClipboard() || '').trim(); } catch (e) {} if (!t) { toast('Clipboard is empty'); break; } const k = $('#ae-key'); k.value = t; toast('Key pasted. Tap Save'); break; }
      case 'copy': { toast(d.id && N.copyAIKey(d.id) ? 'Key copied' : 'Nothing to copy'); break; }
      case 'enabled': d.enabled = !d.enabled; b.classList.toggle('on', d.enabled); break;
      case 'save': { const id = aeSave(); if (id) { toast('Saved'); close('aiedit'); } break; }
      case 'test': {
        if (AK.busy) return; const id = aeSave(); if (!id) return;
        AK.busy = true; b.disabled = true; aeSt('Testing…');
        const cb = 't' + (++aiSeq); let fin = false;
        const done = r => {
          if (fin) return; fin = true; AK.busy = false; const t = $('#ae-test'); if (t) t.disabled = false;
          if (r.ok) aeSt('Works · ' + (r.ms ? r.ms + ' ms · ' : '') + 'replied “' + String(r.text || 'OK').slice(0, 24) + '”', true);
          else aeSt('Failed · ' + (r.error || 'unknown error'));
          if (!$('#ae-del') && stack.includes('aiedit')) { const row = $('.btnrow'); if (row) row.insertAdjacentHTML('beforeend', '<button class="btn dng" data-ae="del" id="ae-del">Delete</button>'); }
        };
        aiCb[cb] = done; setTimeout(() => { if (aiCb[cb]) { delete aiCb[cb]; done({ ok: false, error: 'Timed out' }); } }, 40000);
        N.testAIProfile(cb, id); break;
      }
      case 'del': {
        if (!AK.delArm) { AK.delArm = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { AK.delArm = 0; const x = $('#ae-del'); if (x) x.textContent = 'Delete'; }, 3000); break; }
        const r = N.deleteAIProfile(d.id); if (r.ok) { toast('Key deleted'); close('aiedit'); refreshAIViews(); } break;
      }
    }
  });

  /* ================= Clin Settings: layout, icons, text ================= */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* Picks columns, rows and icon size so that every pinned app fits as few pages as possible, at a readable size. */
  function smartLayout() {
    const pg = $('#pages'), fs = 16 * (cfg.ui.text / 100);
    const W = pg.clientWidth - 44, H = pg.clientHeight - ($('#dots').childElementCount ? 0 : 18); // keep room for page dots
    const n = Math.max(1, (cfg.pinned || []).filter(p => S.byPkg[p] && !cfg.hidden.includes(p)).length);
    if (!(W > 120 && H > 120)) return { cols: 4, rows: 4, ico: 46, lbl: 100, rgap: 0, igap: 9, pages: Math.ceil(n / 16) };
    let best = null;
    [40, 34].forEach(floor => { if (best) return; // readable first; only go smaller when nothing else fits
      [4, 5, 6].forEach(cols => { for (let rows = 3; rows <= 7; rows++) {
        const cw = W / cols, ch = H / rows, lblH = fs * 0.8 * 1.3;
        const ic = Math.min(cw * 0.62, ch - lblH - 9 - 12, 64);
        if (ic < floor) continue;
        const per = cols * rows, pages = Math.ceil(n / per), empty = pages * per - n;
        const score = pages * 1000 - Math.min(ic, 58) * 10 + empty;
        if (!best || score < best.score) best = { score, cols, rows, ico: Math.round(ic), pages };
      } });
    });
    if (!best) best = { cols: 4, rows: 3, ico: 40, pages: Math.ceil(n / 12) };
    return { cols: best.cols, rows: best.rows, ico: best.ico, lbl: clamp(Math.round(best.ico / 50 * 100), 80, 110), rgap: 0, igap: clamp(Math.round(best.ico / 46 * 9), 6, 12), pages: best.pages };
  }
  const effLayout = () => cfg.ui.smart ? smartLayout() : { cols: cfg.ui.cols, rows: cfg.ui.rows, ico: cfg.ui.ico, lbl: cfg.ui.lbl, rgap: cfg.ui.rgap, igap: cfg.ui.igap };
  /* Writes the CSS variables. A value equal to the stock look is removed, so defaults stay exactly as designed. */
  function applyUI() {
    const u = cfg.ui, r = document.documentElement.style;
    const put = (k, v, def) => { if (String(v) === String(def)) r.removeProperty(k); else r.setProperty(k, v); };
    r.fontSize = u.text === 100 ? '' : u.text + '%';
    const L = effLayout();
    put('--cols', L.cols, 4); put('--rows', L.rows, 4); put('--ico', L.ico + 'px', '46px');
    put('--lbl', (0.8 * L.lbl / 100).toFixed(3) + 'rem', '0.800rem'); put('--rgap', L.rgap + 'px', '0px'); put('--igap', L.igap + 'px', '9px');
    body.classList.toggle('nolbl', !u.labels);
    put('--gs', (u.glance / 100).toFixed(2), '1.00'); // lock screen text & icon scale; padding is never touched
    applyIsland(); return L;
  }
  function fitCheck(L) {
    const pg = $('#pages'), H = pg.clientHeight, fs = 16 * (cfg.ui.text / 100);
    const need = L.rows * (L.ico + (cfg.ui.labels ? fs * L.lbl / 100 * 0.8 * 1.3 : 0) + L.igap * (cfg.ui.labels ? 1 : 0) + L.rgap + 12);
    return H > 0 && need > H + 2 ? 'Too tall for this screen: use fewer rows, smaller icons or less spacing.' : '';
  }
  const SL = [
    ['ico', 'Icon size', 32, 72, 1, v => v + ' px', true],
    ['lbl', 'Label size', 70, 130, 5, v => v + '%', true],
    ['rgap', 'Row spacing', 0, 28, 1, v => v + ' px', true],
    ['igap', 'Icon to label', 2, 16, 1, v => v + ' px', true],
    ['text', 'Interface text', 90, 120, 5, v => v + '%', false],
    ['glance', 'Lock screen width', 70, 100, 5, v => v + '%', false]
  ];
  const chipRow = (key, vals, labels, on, dis) => `<div class="seg">${vals.map((v, i) => `<button class="chip ${String(v) === String(on) ? 'on' : ''}" ${dis ? 'disabled' : ''} data-cs="set" data-k="${key}" data-v="${v}">${esc(labels ? labels[i] : v)}</button>`).join('')}</div>`;
  const swRow = (k, t, s, on) => `<button class="it ${on ? 'on' : ''}" data-cs="tog" data-k="${k}"><span class="lt">${t}<small>${s}</small></span><span class="sw"></span></button>`;
  function sliderHTML(k, label, min, max, step, fmt, smartDis) {
    const L = effLayout(), v = (k === 'text' || !(k in L)) ? cfg.ui[k] : L[k], pct = (v - min) / (max - min) * 100;
    return `<div class="sl ${smartDis && cfg.ui.smart ? 'dis' : ''}" data-sl="${k}" data-min="${min}" data-max="${max}" data-step="${step}"><div class="top"><span>${label}</span><span class="v">${fmt(v)}</span></div><div class="track"><div class="fill" style="width:${pct}%"></div><div class="knob" style="left:${pct}%"></div></div></div>`;
  }
  function csPreview() {
    const L = effLayout(), pins = (cfg.pinned || []).filter(p => S.byPkg[p] && !cfg.hidden.includes(p));
    const per = L.cols * L.rows, pages = Math.max(1, Math.ceil(pins.length / per)), warn = fitCheck(L);
    const sample = pins.slice(0, L.cols * 2).map(p => tile(S.byPkg[p], false)).join('');
    $('#cs-pv').innerHTML = `<div class="cs-pv-cap"><span>Preview</span><span>${L.cols} × ${L.rows} · ${L.ico}px</span></div><div class="page">${sample}</div>`;
    $('#cs-meta').textContent = `${pins.length} app${pins.length === 1 ? '' : 's'} on home · ${per} per page · ${pages} page${pages === 1 ? '' : 's'}${warn ? '\n⚠ ' + warn : ''}`;
    $('#cs-meta').style.whiteSpace = 'pre-line';
  }
  function renderClinSet() {
    const u = cfg.ui, dis = u.smart, isIsl = u.isl === 'island';
    $('#cs-body').innerHTML = `
      <div class="cs-pv" id="cs-pv"></div><div class="cs-meta" id="cs-meta"></div>
      <div class="hd"><h3 style="font-size:.74rem">Layout</h3></div>
      <div class="set">
        ${swRow('smart', 'Smart layout', 'Picks the grid, icon size and spacing that fit your apps and this screen. Updates as you add or hide apps.', u.smart)}
        <div class="it col"><span class="lt">Columns</span>${chipRow('cols', [3, 4, 5, 6], null, u.cols, dis)}</div>
        <div class="it col"><span class="lt">Rows</span>${chipRow('rows', [3, 4, 5, 6, 7], null, u.rows, dis)}</div>
        <div class="it col"><span class="lt">Fit to my apps<small>Copies the smart suggestion into the controls so you can fine-tune it.</small></span><div class="seg"><button class="chip" data-cs="fit" ${dis ? 'disabled' : ''}>Suggest a layout</button></div></div>
      </div>
      <div class="hd"><h3 style="font-size:.74rem">Icons &amp; text</h3></div>
      <div class="set">
        ${SL.map(a => sliderHTML(...a)).join('')}
        ${swRow('labels', 'App labels', 'Show names under icons', u.labels)}
      </div>
      <div class="chips"><button class="chip" data-cs="glance">Preview lock screen</button></div>
      <div class="chips"><button class="chip" data-cs="reset">Reset layout &amp; text</button></div>
      <div class="hd" style="margin-top:22px"><h3 style="font-size:.74rem">Notch &amp; island</h3></div>
      <div class="set">
        <div class="it col"><span class="lt">Style<small>Where new notifications pop up. Notch hangs from the top edge; island floats below it.</small></span>${chipRow('isl', ['off', 'notch', 'island'], ['Off', 'Notch', 'Island'], u.isl)}</div>
        <div class="it col"><span class="lt">Size</span>${chipRow('islSize', ['s', 'm', 'l'], ['Small', 'Medium', 'Large'], u.islSize)}</div>
        <div class="it col"><span class="lt">Animation</span>${chipRow('islAnim', ['pop', 'slide', 'ink'], ['Pop', 'Slide', 'E‑ink'], u.islAnim)}</div>
        <div class="it col"><span class="lt">Stays for</span>${chipRow('islDur', [3, 5, 8], ['3 s', '5 s', '8 s'], u.islDur)}</div>
        ${isIsl ? sliderHTML.apply(null, ['islY', 'Island height', -8, 24, 1, v => (v > 0 ? '+' : '') + v + ' px', false]) : ''}
        ${swRow('islGreet', 'Greet on unlock', 'The island says good morning, afternoon or evening when you swipe up', u.islGreet)}
        ${isIsl ? swRow('islRest', 'Resting pill', 'Keep a small pill on screen between notifications', u.islRest) : ''}
      </div>
      <div class="chips"><button class="chip" data-cs="try">▶ Try it</button></div>
      <div class="hint" style="padding-top:2px">Pops up inside Clin while it is on screen. Android’s own banner for other apps is controlled in Android’s notification settings.</div>`;
    csPreview();
  }
  function csChanged(rerender) {
    save(); renderHome(); renderDock();
    if (rerender) renderClinSet(); else csPreview();
  }
  $('#cs-body').addEventListener('click', e => {
    const b = e.target.closest('[data-cs]'); if (!b) return; buzz(); const u = cfg.ui, k = b.dataset.k;
    switch (b.dataset.cs) {
      case 'set': { let v = b.dataset.v; if (!isNaN(+v) && v !== '') v = +v; u[k] = v; csChanged(true); if (k.startsWith('isl') && k !== 'islDur') setTimeout(() => previewIsl(), 80); break; }
      case 'tog': u[k] = !u[k]; csChanged(true); if (k === 'islRest') applyIsland(); break;
      case 'fit': { const L = smartLayout(); Object.assign(u, { cols: L.cols, rows: L.rows, ico: L.ico, lbl: L.lbl, rgap: L.rgap, igap: L.igap }); csChanged(true); toast(`Suggested ${L.cols} × ${L.rows} · ${L.ico}px icons`); break; }
      case 'reset': Object.assign(u, { smart: false, cols: 4, rows: 4, ico: 46, lbl: 100, rgap: 0, igap: 9, labels: true, text: 100, glance: 100 }); csChanged(true); fitHello(); toast('Layout reset'); break;
      case 'try': previewIsl(); break;
      case 'glance': showGlance(); break;
    }
  });
  (function sliders() {
    const box = $('#cs-body'); let cur = null;
    const val = (sl, x) => {
      const tr = $('.track', sl), r = tr.getBoundingClientRect(), min = +sl.dataset.min, max = +sl.dataset.max, st = +sl.dataset.step;
      const p = clamp((x - r.left) / r.width, 0, 1); return clamp(Math.round((min + p * (max - min)) / st) * st, min, max);
    };
    const paint = (sl, v) => {
      const min = +sl.dataset.min, max = +sl.dataset.max, pct = (v - min) / (max - min) * 100, def = SL.find(a => a[0] === sl.dataset.sl);
      $('.fill', sl).style.width = pct + '%'; $('.knob', sl).style.left = pct + '%';
      $('.v', sl).textContent = def ? def[5](v) : (v > 0 ? '+' : '') + v + ' px';
    };
    box.addEventListener('pointerdown', e => { const tr = e.target.closest('.sl .track'); if (!tr) return; cur = tr.closest('.sl'); if (cur.classList.contains('dis')) { cur = null; return; } tr.setPointerCapture(e.pointerId); move(e); });
    const move = e => { if (!cur) return; const k = cur.dataset.sl, v = val(cur, e.clientX); if (cfg.ui[k] === v) return; cfg.ui[k] = v; paint(cur, v); save(); applyUI(); csPreview(); if (k === 'islY') applyIsland(); };
    box.addEventListener('pointermove', move);
    const end = () => { if (!cur) return; const k = cur.dataset.sl; cur = null; buzz(); renderHome(); if (k === 'text') { fitHello(); renderDock(); } if (k === 'islY') previewIsl(); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  })();

  /* ================= notch / island ================= */
  const ISL = { cur: null, q: [], hideT: 0, seen: {}, down: null };
  function applyIsland() {
    const el = $('#island'), u = cfg.ui; if (!el) return;
    el.dataset.mode = u.isl === 'notch' ? 'notch' : 'island'; el.dataset.size = u.islSize; el.dataset.anim = u.islAnim;
    const st = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 28;
    el.style.setProperty('--isl-top', Math.max(4, st - 22 + u.islY) + 'px');
    if (u.isl === 'off') { clearTimeout(ISL.hideT); ISL.cur = null; ISL.q = []; el.classList.remove('pop', 'rest'); }
    else if (!ISL.cur) el.classList.toggle('rest', u.isl === 'island' && u.islRest);
  }
  function showIsland(it) {
    const el = $('#island'); if (cfg.ui.isl === 'off' || document.hidden) return;
    if (ISL.cur) { ISL.q.push(it); if (ISL.q.length > 5) ISL.q.shift(); $('#isl-n').textContent = '+' + ISL.q.length; return; }
    applyIsland(); ISL.cur = it;
    $('#isl-ic').innerHTML = it.icon; $('#isl-t').textContent = it.title; $('#isl-s').textContent = it.text || '';
    $('#isl-n').textContent = ISL.q.length ? '+' + ISL.q.length : '';
    el.classList.remove('rest'); void el.offsetWidth; el.classList.add('pop'); buzz();
    clearTimeout(ISL.hideT); ISL.hideT = setTimeout(hideIsland, cfg.ui.islDur * 1000);
  }
  function hideIsland() {
    const el = $('#island'); clearTimeout(ISL.hideT); if (!ISL.cur) return;
    el.classList.remove('pop'); ISL.cur = null; el.classList.toggle('rest', cfg.ui.isl === 'island' && cfg.ui.islRest);
    setTimeout(() => { if (!ISL.cur && ISL.q.length) showIsland(ISL.q.shift()); }, 520);
  }
  function greetIsland() {
    const p = summaryParts();
    showIsland({ kind: 'greet', icon: ico('sparkle'), title: greet() + ', ' + cfg.name, text: p.length ? p.join(' · ') : 'Your day is calm today' });
  }
  function previewIsl() {
    if (cfg.ui.isl === 'off') { toast('Notch & island are off'); return; }
    hideIsland(); ISL.q = [];
    setTimeout(() => showIsland({ kind: 'demo', icon: ico('message'), title: 'Alice', text: 'Running 5 min late. On my way!' }), 120);
  }
  window.__notifPosted = function (json) {
    let n; try { n = JSON.parse(json); } catch (e) { return; }
    if (!n || cfg.hidden.includes(n.pkg)) return;
    const sig = (n.key || '') + '|' + (n.text || ''), now = Date.now();
    if (ISL.seen[sig] && now - ISL.seen[sig] < 3500) return; ISL.seen[sig] = now;
    Object.keys(ISL.seen).forEach(k => { if (now - ISL.seen[k] > 20000) delete ISL.seen[k]; });
    showIsland({ kind: 'note', key: n.key, icon: iconHTML(appFor(n)), title: n.title || n.app, text: n.title ? (n.app + ' · ' + (n.text || '')).replace(/ · $/, '') : n.text });
  };
  (function islandTouch() {
    const el = $('#isl-in'); let y0 = 0, moved = 0;
    el.addEventListener('pointerdown', e => { y0 = e.clientY; moved = 0; clearTimeout(ISL.hideT); el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { moved = e.clientY - y0; });
    el.addEventListener('pointerup', () => {
      if (!ISL.cur) return; const it = ISL.cur;
      if (moved < -18) { hideIsland(); return; }
      if (Math.abs(moved) < 10) { hideIsland(); if (it.key) { N.openNotification(it.key); closeAll(); } return; }
      ISL.hideT = setTimeout(hideIsland, 1800);
    });
    el.addEventListener('pointercancel', () => { if (ISL.cur) ISL.hideT = setTimeout(hideIsland, 1800); });
  })();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { ISL.q = []; hideIsland(); } else { imeRead(); try { if (stack[stack.length - 1] === 'profile' || $('#profile.open')) renderProfile(); } catch (e) {} } });
  imeRead(); kvolApply();

  /* ================= actions ================= */
  function act(a) {
    switch (a) {
      case 'notif-access': N.openSystem('notif_access'); break;
      case 'cal-perm': N.requestPerm('calendar'); break;
      case 'voiceeng': cfg.voiceEng = VENG[(VENG.indexOf(cfg.voiceEng) + 1) % VENG.length]; save(); applyVoice(); renderProfile(); if (cfg.voice) speakOut('This is my voice.'); break;
      case 'vstt': try { N.setPref('vstt', vstt() === 'google' ? 'offline' : 'google'); N.setPref('vpipe', ''); } catch (e) {} renderProfile(); break;
      case 'vrange': try { N.setPref('vrange', String(vrange() % 5 + 1)); N.setPref('vpipe', ''); } catch (e) {} renderProfile(); toast('Hearing range: ' + VRL[vrange() - 1]); break;
      case 'ttsset': try { N.openTtsSettings(); } catch (e) {} break;
      case 'assistset': try { N.openAssistSettings(); } catch (e) {} break;
      case 'dison': { const d = N.distressGet(); N.distressSet({ on: !d.on }); renderProfile(); if (!d.on && !(d.svc && d.call && d.contacts)) toast('Now allow the items below so it works with the screen off'); break; }
      case 'disgesture': { const d = N.distressGet(); N.distressSet({ gesture: d.gesture === 'chord' ? 'vol4' : 'chord' }); renderProfile(); break; }
      case 'disgrace': { const d = N.distressGet(); N.distressSet({ grace: d.grace === 2 ? 4 : d.grace === 4 ? 0 : 2 }); renderProfile(); break; }
      case 'distest': { const q = ($('#dis-name') || {}).value || ''; N.distressSet({ name: q }); const r = N.distressTest(q), el = $('#dis-res');
        const txt = r.error ? r.error : (r.list && r.list.length ? (r.ok ? 'Would call ' : 'Closest, but not sure: ') + r.list.map(x => x.n + ' · ' + x.p + ' (' + x.s + '%)').join('  /  ') : 'No contact like “' + q + '”. Check the spelling or save the contact first');
        if (el) el.textContent = txt; toast(r.ok ? 'Match found' : 'No confident match'); break; }
      case 'disa11y': N.openSystem('a11y'); break;
      case 'disperm': try { if (window.ClinPhone) { ClinPhone.ask('contacts'); setTimeout(() => ClinPhone.ask('call'), 1200); } } catch (e) {} break;
      case 'discall': { const b = $('#dis-call'); if (b && !b.dataset.arm) { b.dataset.arm = 1; b.querySelector('.val').textContent = 'TAP AGAIN'; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.querySelector('.val').textContent = 'CALL ›'; } }, 4000); break; }
        toast('Calling…'); N.distressCall(); break; }
      case 'assistmode': cfg.assist = (cfg.assist || 'command') === 'command' ? 'note' : 'command'; save(); renderProfile(); break;
      case 'voxget': N.openUrl('https://github.com/CodeBySonu95/VoxSherpa-TTS/releases'); break;
      case 'kvol': { const i = KV.findIndex(x => x[0] === cfg.kvol); cfg.kvol = KV[(i + 1) % KV.length][0]; save(); kvolApply(); try { N.keyClick(0); } catch (e) {} renderProfile(); break; }
      case 'ime': { if (IME.enabled) N.imePick(); else N.imeEnable(); break; }
      case 'season': {
        const styles = SEAS.filter(x => x !== 'off');
        const cur = styles.includes(cfg.season) ? cfg.season : 'auto';
        const i = styles.indexOf(cur);
        cfg.season = styles[(i + 1) % styles.length];
        cfg.seasonLast = cfg.season;
        save(); applySeason(); renderProfile(); toast(seasonLabel()); break;
      }
      case 'rope': { const i = ROPES.findIndex(x => x[0] === (cfg.rope || 'auto')); cfg.rope = ROPES[(i + 1) % ROPES.length][0]; save(); renderProfile(); toast(ropeLabel()); break; }
      case 'swingend': { const i = ENDS.findIndex(x => x[0] === (cfg.swingEnd || 'drop')); cfg.swingEnd = ENDS[(i + 1) % ENDS.length][0]; save(); renderProfile(); toast(endLabel()); break; }
      case 'skin': { const i = SKINS.findIndex(x => x[0] === (cfg.skin || 'none')); cfg.skin = SKINS[(i + 1) % SKINS.length][0]; save(); try { Stick.setSkin(cfg.skin); } catch (e) {} renderProfile(); toast(skinLabel()); break; }
      case 'fx': { const i = FXL.indexOf(cfg.fx); cfg.fx = FXL[(i + 1) % FXL.length]; cfg.fxChosen = true; save(); applyFx(); renderProfile(); break; }
      case 'sbh': { const i = SBH.findIndex(x => x[0] === sbhOf()[0]); cfg.sbh = SBH[(i + 1) % SBH.length][0]; save(); applySbh(); renderProfile(); break; }
      case 'sbg': cfg.sbg = SBG[(SBG.indexOf(cfg.sbg) + 1) % SBG.length]; save(); applySbg(); renderProfile(); break;
      case 'a11y': N.openSystem('a11y'); toast('Find ClinLauncher under Downloaded or Installed apps and switch it on'); break;
      case 'usage-access': N.openSystem('usage_access'); break;
      case 'rc-clear': {
        const pkgs = (N.getRecents() || []).map(r => r.p).filter(Boolean);
        let n = 0; try { n = N.killApps(JSON.stringify(pkgs)); } catch (e) {}
        const now = Date.now(); cfg.rcClear = now; cfg.rcGone = cfg.rcGone || {};
        pkgs.forEach(p => { cfg.rcGone[p] = now; });
        save(); renderRecents(); toast(n > 0 ? 'Closed ' + n + ' app' + (n > 1 ? 's' : '') + ' and freed memory' : 'Cleared'); break;
      }
      case 'loc-perm': N.requestPerm('location'); break;
      case 'write-set': N.openSystem('write_settings'); break;
      case 'dnd-access': N.openSystem('dnd_access'); break;
      case 'home': N.openSystem('home'); break;
      case 'open-cal': if (S.roles.calendar) N.launch(S.roles.calendar); break;
      case 'profile': close('spot'); open('profile'); break;
      case 'vault': openVault(); break;
      case 'hidepick': pinGuard(() => open('hidepick')); break;
      case 'iconlist': open('iconlist'); break;
      case 'aikeys': open('aikeys'); break;
      case 'clinset': if (stack.includes('spot')) close('spot'); open('clinset'); break;
      case 'lock-menu': lockMenu(); break;
      case 'pin-menu': if (!N.getPref('pin')) setPinFlow(); else showPinSheet(); break;
    }
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]'); if (c) { close(c.dataset.close); return; }
    const o = e.target.closest('[data-open]'); if (o) { open(o.dataset.open); return; }
    const a = e.target.closest('[data-act]'); if (a && !e.clinHandled && !a.closest('#pf-body')) { act(a.dataset.act); return; }
    const t = e.target.closest('.app[data-p]');
    if (t && !sup) { launch(t.dataset.p); if (!isVirtual(t.dataset.p)) setTimeout(closeAll, 250); }
  });
  $('#open-spot').addEventListener('click', () => open('spot'));
  $('#g-wt').addEventListener('click', () => { if (N.real && !N.hasPerm('location')) N.requestPerm('location'); });

  /* ================= app sheet (long-press) ================= */
  function showSheet(p) {
    const a = S.byPkg[p] || VIRTUAL[p]; if (!a) return; const pinned = (cfg.pinned || []).includes(p), hid = cfg.hidden.includes(p), virt = isVirtual(p);
    const act = (k, ic, t) => `<button class="act" data-sa="${k}"><span class="ic-wrap">${ico(ic)}</span>${t}</button>`;
    $('#sheet').innerHTML = `<div class="sh"><span class="ri">${iconHTML(a)}</span><div><b>${esc(a.l)}</b><small>${esc(virt ? 'Built into ClinLauncher' : p)}</small></div></div>` +
      act('open', 'arrowup', 'Open') + (hid ? '' : act('pin', 'pinplus', pinned ? 'Remove from home' : 'Add to home')) +
      (virt ? '' : (hid ? act('unhide', 'eyeoff', 'Unhide app') : act('hide', 'eyeoff', 'Hide app')) + act('icon', 'sparkle', 'Change icon') + act('info', 'info', 'App info') + act('del', 'trash', 'Uninstall'));
    $('#sheet').dataset.p = p; $('#scrim').classList.add('open'); $('#sheet').classList.add('open'); buzz();
  }
  function hideSheet() { $('#scrim').classList.remove('open'); $('#sheet').classList.remove('open'); }
  $('#scrim').addEventListener('click', hideSheet);
  $('#sheet').addEventListener('click', e => {
    const b = e.target.closest('[data-sa]'); if (!b) return; const p = $('#sheet').dataset.p; hideSheet();
    switch (b.dataset.sa) {
      case 'open': launch(p); break;
      case 'pin': cfg.pinned = cfg.pinned || []; if (cfg.pinned.includes(p)) cfg.pinned = cfg.pinned.filter(x => x !== p); else cfg.pinned.push(p); save(); renderHome(); toast(cfg.pinned.includes(p) ? 'Added to home' : 'Removed from home'); break;
      case 'hide': cfg.hidden.push(p); save(); S.notifs = S.notifs.filter(n => n.pkg !== p); S.badges.delete(p); renderHome(); renderDock(); if (stack.includes('drawer')) drawList($('#d-q').value); toast('Hidden · find it in the vault'); break;
      case 'unhide': pinGuard(() => { cfg.hidden = cfg.hidden.filter(x => x !== p); save(); loadState(); renderHome(); renderDock(); if (stack.includes('vault')) renderVault(); toast('Unhidden'); }); break;
      case 'lk-new-pattern': hideSheet(); lockSetup('pattern'); break;
      case 'lk-new-pin': hideSheet(); lockSetup('pin'); break;
      case 'lk-bio': N.lockSetBio(!N.lockState().bio); hideSheet(); toast('Fingerprint shortcut ' + (N.lockState().bio ? 'on' : 'off')); break;
      case 'lk-change': hideSheet(); lockVerifyThen('Enter current ' + (N.lockState().type === 'pin' ? 'PIN' : 'pattern'), () => lockMenuNew()); break;
      case 'lk-remove': hideSheet(); lockVerifyThen('Enter current ' + (N.lockState().type === 'pin' ? 'PIN' : 'pattern'), () => { N.lockClear(); toast('Launcher lock is off'); if (stack.includes('profile')) renderProfile(); }); break;
      case 'pin-change': askPin('Current PIN', async v => { if (await hashPin(v) === N.getPref('pin')) setPinFlow(); else pinError(); }); break;
      case 'pin-remove': askPin('Current PIN', async v => { if (await hashPin(v) === N.getPref('pin')) { N.setPref('pin', ''); close('pin'); toast('Vault PIN removed'); if (stack.includes('profile')) renderProfile(); } else pinError(); }); break;
      case 'icon': openEditor(p); break;
      case 'info': N.appInfo(p); break;
      case 'del': N.uninstall(p); break;
    }
  });

  /* ================= gestures ================= */
  let sup = false, supT; const suppress = () => { sup = true; clearTimeout(supT); supT = setTimeout(() => sup = false, 420); };
  (function longPress() {
    let t, sx, sy;
    document.addEventListener('touchstart', e => {
      const a = e.target.closest('.app[data-p]'); if (!a) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      clearTimeout(t); t = setTimeout(() => { suppress(); showSheet(a.dataset.p); }, 480);
    }, { passive: true });
    document.addEventListener('touchmove', e => { if (t && (Math.abs(e.touches[0].clientX - sx) > 10 || Math.abs(e.touches[0].clientY - sy) > 10)) { clearTimeout(t); t = 0; } }, { passive: true });
    ['touchend', 'touchcancel'].forEach(ev => document.addEventListener(ev, () => { clearTimeout(t); t = 0; }, { passive: true }));
    document.addEventListener('contextmenu', e => e.preventDefault());
  })();

  function swipe(el, h) {
    let x0, y0, t0, ok = false;
    el.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); ok = !(h.skip && h.skip(e)); }, { passive: true });
    el.addEventListener('touchend', e => {
      if (!ok) return; ok = false; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dy) < 70 || Math.abs(dy) < Math.abs(dx) * 1.6 || Date.now() - t0 > 800) return;
      if (dy < 0 && h.up && (!h.upIf || h.upIf())) h.up(); else if (dy > 0 && h.down && (!h.downIf || h.downIf())) h.down();
    }, { passive: true });
  }
  swipe($('#glance'), { up: hideGlance });
  $('#g-foot').addEventListener('click', hideGlance);
  swipe($('#home'), { up: () => open('drawer'), down: () => open('panel'), skip: e => !!e.target.closest('.dock') });
  swipe($('#drawer'), { down: () => close('drawer'), downIf: () => $('#d-scroll').scrollTop <= 2 });
  swipe($('#panel'), { up: () => close('panel'), upIf: () => { const s = $('#p-scroll'); return s.scrollHeight - s.clientHeight - s.scrollTop < 4; } });
  swipe($('#agenda'), { down: () => close('agenda') });
  swipe($('#recents'), { down: () => close('recents'), skip: e => !!e.target.closest('.rc-track') });
  (function twoFinger() { let y0 = null; const h = $('#home'); h.addEventListener('touchstart', e => { y0 = e.touches.length === 2 ? e.touches[0].clientY : null; }, { passive: true }); h.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 < -70) open('recents'); y0 = null; }, { passive: true }); })();

  /* ================= native callbacks ================= */
  window.__openLayer = id => open(id);
  /* Ask for the vault PIN (if one is set) before Clinton Browser opens its media vault. */
  window.__vaultGate = cb => {
    if (N.getPref('pin')) askPin('Enter vault PIN', async p => { if (await hashPin(p) === N.getPref('pin')) { close('pin'); cb(); } else pinError(); });
    else cb();
  };
  window.__back = function () { if ($('#lockscr').classList.contains('open')) { if (lk.mode !== 'unlock') lkClose(); return true; } if ($('#sheet').classList.contains('open')) { hideSheet(); return true; } if (stack[stack.length - 1] === 'browser' && window.Browser && Browser.back()) return true; if (stack.length) { close(stack[stack.length - 1]); return true; } return true; };
  window.__home = function () {
    if (!$('#glance').classList.contains('gone')) return;
    if (stack.length || $('#sheet').classList.contains('open')) { closeAll(); return; }
    const p = $('#pages'); if (p.scrollLeft > 4) p.scrollTo({ left: 0, behavior: 'smooth' });
  };
  window.__screenOff = function () { if (cfg.glance || lockOn()) showGlance(); };
  function refreshAll() {
    loadState(); renderHome(); renderDock(); renderSummary(); renderGlance(); tickClock();
    if (stack.includes('panel')) { renderTiles(); renderNotifs(); setBright(S.bright.pct); }
    if (stack.includes('profile')) renderProfile(); if (stack.includes('agenda')) renderAgenda(); if (stack.includes('recents')) renderRecents();
    loadWeather();
  }
  window.__openRecents = function () { if (!$('#glance').classList.contains('gone')) return; closeAll(); setTimeout(() => open('recents'), 60); };
  window.__resume = function () { refreshAll(); renderCsb(); seasonCheck(); };
  let nt; window.__notifChanged = function () { clearTimeout(nt); nt = setTimeout(() => { S.notifs = vis(N.getNotifications()); S.access = N.hasNotifAccess(); S.badges = new Set(S.notifs.map(n => n.pkg)); renderHome(); renderDock(); renderSummary(); renderGlance(); if (stack.includes('panel')) renderNotifs(); }, 150); };
  let at; window.__appsChanged = function () { clearTimeout(at); at = setTimeout(() => { loadApps(); renderHome(); if (stack.includes('drawer')) drawList($('#d-q').value); }, 500); };

  /* ================= theme + boot ================= */
  function applyTheme() {
    let eff = cfg.theme, sc = null;
    try { if (window.Season) sc = Season.apply(cfg.season, cfg.sfx !== false, cfg.theme); } catch (e) {}
    if (sc) eff = sc.tone;                                   /* a season repaints the whole launcher: red for Christmas, etc. */
    document.documentElement.dataset.theme = eff;
    try { N.setNight(eff === 'night'); } catch (e) {}
    try { N.setPaper(sc ? sc.bg : ''); } catch (e) {}
    applyFx();
    if (window.Bg) Bg.redraw();
    syncWallpaper();
  }
  /* phone wallpaper = a static copy of the launcher background (paper, doodles, ink globe) in the current theme */
  let wpT;
  function syncWallpaper() {
    clearTimeout(wpT);
    if (!cfg.wpm) return;
    wpT = setTimeout(() => { try { if (window.Bg && N.setWallpaperImage) N.setWallpaperImage(Bg.snapshot(), cfg.theme === 'night'); } catch (e) {} }, 700);
  }
  function dismissSplash(force) {
    const sp = $('#splash'); if (!sp) return;
    if (force) { try { sp.remove(); } catch (e) {} return; }
    sp.classList.add('out'); setTimeout(() => { try { sp.remove(); } catch (e) {} }, 500);
  }
  function boot() {
    if (boot.done) return; boot.done = true;
    const q = new URLSearchParams(location.search);
    try {
      hydrateIcons(); body.classList.add('on-home', 'cover'); body.classList.toggle('noanim', !cfg.anim);
      try { seasonSig = window.Season ? Season.resolve(cfg.season) : ''; } catch (e) { seasonSig = ''; }
      try { applyTheme(); } catch (e) {}
      try { loadApps(); } catch (e) {}
      try { loadState(); } catch (e) {}
      try { applyUI(); } catch (e) {}
      try { renderHome(); renderDock(); renderGlance(); tickClock(); } catch (e) {}
      if (q.has('night')) { cfg.theme = 'night'; try { applyTheme(); } catch (e) {} }
      if (q.has('nocover')) { body.classList.remove('cover'); $('#glance').classList.add('gone'); }
      if (q.get('open')) { body.classList.remove('cover'); $('#glance').classList.add('gone'); open(q.get('open')); }
      if (q.get('lock') === 'pattern' || q.get('lock') === 'pin') {
        body.classList.remove('cover'); $('#glance').classList.add('gone');
        const kind = q.get('lock');
        setTimeout(() => lkOpen('set1', kind, kind === 'pin' ? 'Choose a PIN (4–8 digits)' : 'Draw a new pattern', null), 60);
      }
      body.classList.toggle('csb', !!cfg.csb); try { N.setStatusHidden(!!cfg.csb); } catch (e) {}
      try { renderCsb(); applySbg(); applySbh(); applyVoice(); } catch (e) {}
      try { N.setWallpaperMatch(!!cfg.wpm); } catch (e) {}
      setTimeout(syncWallpaper, 1500); try { syncWallpaper(); } catch (e) {}
      try { N.setGestureRecents(!!cfg.grec); } catch (e) {}
      try { if (window.Bg) Bg.init(); applyFx(); } catch (e) {}
      try { Stick.init(() => cfg.stick !== false); } catch (e) {}
      try { N.setPref('season', String(cfg.season || 'auto')); N.setPref('seasonLast', String(cfg.seasonLast || 'auto')); N.setPref('sfx', cfg.sfx === false ? '0' : '1'); N.setPref('fx', String(cfg.fx || 'off')); } catch (e) {}
      try { loadWeather(); } catch (e) {}
      setInterval(tickClock, 1000);
      setInterval(renderCsb, 15000);
      setInterval(() => { try { S.battery = N.getBattery(); renderGlance(); } catch (e) {} }, 60000);
      setInterval(() => { try { S.events = N.getEvents(); renderSummary(); } catch (e) {} }, 300000);
    } catch (e) {
      try { console.error('boot', e); } catch (x) {}
    }
    /* always leave the splash, even if something above failed */
    if (q.has('nosplash')) dismissSplash(true);
    else { setTimeout(() => dismissSplash(false), 900); setTimeout(() => dismissSplash(true), 2200); }
  }
  /* Never wait forever on fonts — some WebViews leave fonts.ready pending. */
  (function startBoot() {
    let fired = false;
    const go = () => { if (fired) return; fired = true; boot(); };
    try {
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(go).catch(go);
      } else go();
    } catch (e) { go(); }
    setTimeout(go, 1200);   /* hard ceiling so the splash cannot stick */
  })();
})();
