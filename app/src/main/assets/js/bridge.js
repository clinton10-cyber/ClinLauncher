/* Native bridge. On the phone this talks to Kotlin (ClinBridge).
   In a desktop browser it falls back to a mock so the UI can be previewed. */
(function () {
  const B = window.ClinBridge;
  const J = (s, d) => { try { const v = JSON.parse(s); return v === null ? d : v; } catch (e) { return d; } };

  if (B) {
    window.Native = {
      real: true,
      getApps: () => J(B.getApps(), []),
      getRoles: () => J(B.getRoles(), {}),
      launch: p => B.launch(p),
      appInfo: p => B.appInfo(p),
      uninstall: p => B.uninstall(p),
      openUrl: u => B.openUrl(u),
      speak: t => B.speak(String(t)), stopSpeak: () => B.stopSpeak(), setVoiceEngine: p => B.setVoiceEngine(String(p)), openTtsSettings: () => B.openTtsSettings(), ttsInfo: () => J(B.ttsInfo(), { vox: false, engine: 'System voice', ready: false }),
      getBattery: () => J(B.getBattery(), { level: -1, charging: false }),
      getVersion: () => B.getVersion(),
      haptic: () => B.haptic(),
      consumeAssist: () => { try { return !!B.consumeAssist(); } catch (e) { return false; } }, assistIsDefault: () => { try { return !!B.assistIsDefault(); } catch (e) { return false; } }, openAssistSettings: () => { try { B.openAssistSettings(); } catch (e) {} },
      voiceInfo: () => J(B.voiceInfo(), { ok: false, offline: false }), voiceStart: (l, c) => B.voiceStart(String(l || ''), !!c), voiceStop: () => B.voiceStop(), voiceSettings: () => B.voiceSettings(),
      saveVideo: (b, n, m) => { try { return !!B.saveVideo(String(b), String(n), String(m)); } catch (e) { return false; } },
      saveImage: (b, n) => { try { return !!B.saveImage(String(b), String(n)); } catch (e) { return false; } },
      vibe: ms => { try { B.vibe(ms | 0); } catch (e) { try { B.haptic(); } catch (e2) {} } },
      setNight: n => B.setNight(!!n), setPaper: c => B.setPaper(c || ''), setStatusBg: m => B.setStatusBg(String(m)), setStatusH: h => B.setStatusH(h | 0), setWallpaperMatch: o => B.setWallpaperMatch(!!o), setWallpaperImage: (b, n) => B.setWallpaperImage(String(b), !!n),
      setStatusHidden: h => B.setStatusHidden(!!h), hasOverlayPerm: () => B.hasOverlayPerm(), hasA11y: () => B.hasA11y(),
      distressGet: () => J(B.distressGet(), {}), distressSet: o => B.distressSet(JSON.stringify(o)), distressTest: q => J(B.distressTest(q || ''), { ok: false, list: [] }), distressCall: () => B.distressCall(), setGestureRecents: o => B.setGestureRecents(!!o), setOverlayBar: (o, b) => B.setOverlayBar(!!o, !!b), getNet: () => B.getNet(),
      getToggles: () => J(B.getToggles(), {}),
      setToggle: (n, on) => B.setToggle(n, !!on),
      getBrightness: () => J(B.getBrightness(), { pct: 50, canWrite: false }),
      setBrightness: p => B.setBrightness(Math.round(p)),
      openSystem: k => B.openSystem(k),
      hasNotifAccess: () => B.hasNotifAccess(),
      getNotifications: () => J(B.getNotifications(), []),
      openNotification: k => B.openNotification(k),
      dismissNotification: k => B.dismissNotification(k),
      dismissAll: () => B.dismissAll(),
      hasPerm: n => B.hasPerm(n),
      requestPerm: n => B.requestPerm(n),
      getEvents: () => J(B.getEvents(), null),
      getRecents: () => J(B.getRecents(), null),
      lockState: () => J(B.lockState(), { set: false }),
      lockSet: (t, s, b) => B.lockSet(t, s, !!b), lockSetBio: o => B.lockSetBio(!!o),
      lockVerify: s => J(B.lockVerify(s), { ok: false, wait: 0 }), lockClear: () => B.lockClear(), lockBio: () => B.lockBio(),
      hasUsageAccess: () => B.hasUsageAccess(),
      getLocation: () => J(B.getLocation(), null),
      getClipboard: () => B.getClipboard(),
      getPref: k => B.getPref(k),
      setPref: (k, v) => B.setPref(k, v),
      askAI: (id, p, c) => B.askAI(id, p, c),
      askAIRaw: (id, sys, p, m) => B.askAIRaw(id, sys, p, m),
      /* AI providers: the full key goes in only via saveAIProfile; everything coming out is masked. */
      hasAI: () => !!B.hasAI(),
      listAIProfiles: () => J(B.listAIProfiles(), []),
      saveAIProfile: o => J(B.saveAIProfile(JSON.stringify(o)), { ok: false, error: 'Could not save' }),
      copyAIKey: id => { try { return !!B.copyAIKey(id); } catch (e) { return false; } },
      deleteAIProfile: id => J(B.deleteAIProfile(id), { ok: false }),
      setActiveAIProfile: id => J(B.setActiveAIProfile(id), { ok: false }),
      moveAIProfile: (id, dir) => J(B.moveAIProfile(id, dir < 0 ? -1 : 1), { ok: false }),
      testAIProfile: (cb, id) => B.testAIProfile(cb, id),
      setClipboard: t => B.setClipboard(t),
      brBounds: (x, y, w, h) => B.brBounds(Math.round(x), Math.round(y), Math.round(w), Math.round(h)), brVisible: v => B.brVisible(!!v),
      brLoad: u => B.brLoad(String(u)), brCmd: (c, a) => B.brCmd(String(c), a | 0), brEval: c => B.brEval(String(c)), brNewTab: (u, i) => B.brNewTab(String(u || ''), !!i), brGray: o => B.brGray(!!o),
      brSave: (id, u, t, d) => B.brSave(String(id), String(u), String(t || ''), String(d || 'vault')),
      mvList: () => J(B.mvList(), []), mvDelete: n => B.mvDelete(String(n)), mvExport: n => B.mvExport(String(n)),
      mvPlay: n => { try { return !!B.mvPlay(String(n)); } catch (e) { return false; } },
    };
    return;
  }

  /* ---------- preview mock ---------- */
  const now = Date.now(), at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
  const names = ['Phone','Messages','Camera','Gallery','Music','Settings','Chrome','WhatsApp','Maps','Calendar','Notes','Calculator','Clock','Files','YouTube','Instagram','Gmail','Play Store','Telegram','Spotify','Photos','Drive','Weather','Wallet','Contacts','Translate'];
  const pk = { Phone:'com.google.android.dialer', Messages:'com.google.android.apps.messaging', Camera:'com.android.camera', Gallery:'com.android.gallery3d', Music:'com.google.android.music', Settings:'com.android.settings', Chrome:'com.android.chrome', WhatsApp:'com.whatsapp', Maps:'com.google.android.apps.maps', Calendar:'com.google.android.calendar', Notes:'com.google.android.keep', Calculator:'com.google.android.calculator', Clock:'com.google.android.deskclock', Files:'com.google.android.documentsui', YouTube:'com.google.android.youtube', Instagram:'com.instagram.android', Gmail:'com.google.android.gm', 'Play Store':'com.android.vending', Telegram:'org.telegram.messenger', Spotify:'com.spotify.music', Photos:'com.google.android.apps.photos', Drive:'com.google.android.apps.docs', Weather:'com.weather', Wallet:'com.google.android.apps.wallet', Contacts:'com.google.android.contacts', Translate:'com.google.android.apps.translate' };
  let mockLock = {};
  const st = { wifi: true, bt: true, torch: false, rotate: false, dnd: true, airplane: false, data: true, hotspot: false };
  let bright = 72, notifs = [
    { key: 'a', pkg: 'com.whatsapp', app: 'WhatsApp', title: 'Alice: Running 5 min late', text: 'On my way!', time: at(9, 28), clearable: true },
    { key: 'b', pkg: 'com.google.android.gm', app: 'Gmail', title: 'Project Docs', text: 'Review attached Q3 budget and share feedback.', time: at(9, 5), clearable: true },
    { key: 'c', pkg: 'com.google.android.calendar', app: 'Calendar', title: 'Team Sync', text: 'Boardroom B | 10:00–10:30am', time: at(10, 0), clearable: true }
  ];
  const q = new URLSearchParams(location.search);
  if (q.has('empty')) notifs = [];
  const roles = { phone: pk.Phone, messages: pk.Messages, camera: pk.Camera, gallery: pk.Gallery, music: pk.Music, settings: pk.Settings, browser: pk.Chrome, maps: pk.Maps, calendar: pk.Calendar, calculator: pk.Calculator, clock: pk.Clock, files: pk.Files, email: pk['Gmail'], contacts: pk.Contacts };
  const ls = {};
  if (q.get('oldkey')) { ls.api_key = q.get('oldkey'); if (q.get('oldmodel')) ls.model = q.get('oldmodel'); }

  /* ---- in-memory AI profiles (mirrors Bridge.kt; keys never leave this closure) ---- */
  const PROV = { anthropic: ['Anthropic', 'claude-sonnet-5-5'], openai: ['OpenAI', 'gpt-4o-mini'], gemini: ['Google Gemini', 'gemini-2.5-flash'], openrouter: ['OpenRouter', 'openrouter/auto'], groq: ['Groq', 'llama-3.1-8b-instant'], custom: ['Custom', ''] };
  let aiList = [], aiActive = '', aiSeq = 0;
  const aiId = () => 'k' + (++aiSeq).toString(16).padStart(4, '0') + Math.random().toString(16).slice(2, 8);
  const maskKey = k => {
    k = (k || '').trim(); if (!k) return 'no key'; if (k.length <= 10) return '••••';
    const h = k.startsWith('sk-ant-') ? 7 : k.startsWith('sk-or-') ? 6 : k.startsWith('sk-') ? 3 : k.startsWith('AIza') ? 4 : k.startsWith('gsk_') ? 4 : 2;
    return k.slice(0, h) + '…' + k.slice(-4);
  };
  const usable = p => !!p.model && (p.provider === 'custom' || !!p.key) && (p.provider !== 'custom' || !!p.baseUrl);
  const activeId = () => aiList.some(p => p.id === aiActive) ? aiActive : ((aiList.find(p => p.enabled) || aiList[0] || {}).id || '');
  const pub = p => ({ id: p.id, name: p.name, provider: p.provider, model: p.model, baseUrl: p.baseUrl, enabled: p.enabled, active: p.id === activeId(), masked: maskKey(p.key) });
  if (ls.api_key !== undefined) { // first-run migration of the old single-key prefs
    const k = (ls.api_key || '').trim();
    if (k) { const p = { id: aiId(), name: 'Default', provider: 'anthropic', key: k, model: (ls.model || '').trim() || PROV.anthropic[1], baseUrl: '', enabled: true }; aiList.push(p); aiActive = p.id; }
    delete ls.api_key; delete ls.model;
  }
  const aiCandidates = () => {
    const ok = aiList.filter(p => p.enabled && usable(p)); if (!ok.length) return [];
    const a = activeId(), first = ok.find(p => p.id === a) || ok[0];
    return ls.ai_fallback === '1' ? [first].concat(ok.filter(p => p.id !== first.id)) : [first];
  };
  // a key containing "bad" answers 401, "limit" answers 429, "down" answers 503; anything else works
  const fake = p => /bad/i.test(p.key) ? { code: 401, msg: '401 · Incorrect API key provided' } : /limit/i.test(p.key) ? { code: 429, msg: '429 · Rate limit reached' } : /down/i.test(p.key) ? { code: 503, msg: '503 · Service unavailable' } : null;
  const aiDone = (cb, o, ms) => setTimeout(() => window.__ai && window.__ai(cb, JSON.stringify(o)), ms || 500);
  const aiRun = (id, makeText, ms) => {
    const list = aiCandidates();
    if (!list.length) return aiDone(id, { ok: false, error: 'No AI key set. Add one in Profile › AI providers.' }, 200);
    let last = '', tried = 0;
    for (let i = 0; i < list.length; i++) {
      tried++; const f = fake(list[i]);
      if (!f) return aiDone(id, { ok: true, text: makeText(list[i]), via: list[i].name, model: list[i].model, fallback: i > 0 }, ms);
      last = f.msg;
    }
    aiDone(id, { ok: false, error: tried > 1 ? last + ' (tried ' + tried + ' keys)' : last }, ms);
  };
  const mockDis = { on: true, name: 'army man', gesture: 'vol4', grace: 2, svc: true, call: true, contacts: true, last: 'Army Man' };
  window.Native = {
    brBounds() {}, brVisible() {}, brCmd() {}, brEval(c) { try { console.log((0, eval)(c)); } catch (e) { console.error(e); } }, brGray() {}, brNewTab(u) { if (u) window.open(u, '_blank'); }, brLoad(u) { window.open(u, '_blank'); },
    brSave() {}, mvList: () => [], mvDelete: () => false, mvExport: () => false, mvPlay: () => false,
    real: false,
    getApps: () => names.map(n => ({ p: pk[n], l: n })).sort((a, b) => a.l.localeCompare(b.l)),
    getRoles: () => roles,
    launch: p => console.log('launch', p), appInfo: p => console.log('info', p), uninstall: p => console.log('uninstall', p),
    openUrl: u => window.open(u, '_blank'),
    getBattery: () => ({ level: 82, charging: false }),
    getVersion: () => '1.0.0-preview',
    speak: t => { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(String(t))); } catch (e) {} }, stopSpeak() { try { speechSynthesis.cancel(); } catch (e) {} }, setVoiceEngine() {}, openTtsSettings() {}, ttsInfo: () => ({ vox: false, engine: 'Browser voice', ready: true }),
    saveVideo(b, n, m) { try { const a = document.createElement('a'); a.href = 'data:' + m + ';base64,' + b; a.download = n; a.click(); } catch (e) {} return true; },
    saveImage(b, n) { try { const a = document.createElement('a'); a.href = 'data:image/jpeg;base64,' + b; a.download = n; a.click(); } catch (e) {} return true; },
    distressGet: () => ({ ...mockDis }), distressSet: o => { Object.assign(mockDis, o); },
    distressTest: q => { const n = String(q || mockDis.name).toLowerCase(); const hit = /ar?m[iy]?\s*m[ae]n|army/.test(n); return hit ? { ok: true, list: [{ n: 'Army Man', p: '0803 555 0199', s: 98 }, { n: 'Armyman Joe', p: '0701 111 0000', s: 81 }] } : { ok: false, list: [] }; },
    distressCall: () => setTimeout(() => window.__disRes && window.__disRes('Calling Army Man'), 500),
    haptic() {}, vibe(ms) { try { navigator.vibrate && navigator.vibrate(ms | 0); } catch (e) {} }, setNight() {}, setStatusBg() {}, setStatusH() {}, setWallpaperMatch() {}, setWallpaperImage() {}, setStatusHidden() {}, hasOverlayPerm: () => true, hasA11y: () => true, setGestureRecents() {}, setShadeBlock() {}, setOverlayBar() {}, getNet: () => 'cell',
    getToggles: () => ({ ...st }), setToggle: (n, on) => { st[n] = on; },
    getBrightness: () => ({ pct: bright, canWrite: true }), setBrightness: p => { bright = p; },
    openSystem: k => console.log('system', k),
    hasNotifAccess: () => true,
    hasUsageAccess: () => true,
    lockState: () => ({ set: !!mockLock.s, type: mockLock.t, bio: mockLock.b, bioAvail: true }),
    lockSet: (t, s, b) => { mockLock = { t, s, b }; }, lockSetBio: o => { mockLock.b = o; },
    lockVerify: s => ({ ok: s === mockLock.s, wait: 0 }), lockClear: () => { mockLock = {}; }, lockBio: () => setTimeout(() => window.__bioOk && window.__bioOk(), 600),
    getRecents: () => ['WhatsApp','Chrome','Gmail','Maps','Camera','Spotify'].map((n, i) => ({ p: pk[n], t: Date.now() - (i * 17 + 3) * 60000 })),
    getNotifications: () => notifs.slice(),
    openNotification: k => console.log('open notif', k),
    dismissNotification: k => { notifs = notifs.filter(n => n.key !== k); },
    dismissAll: () => { notifs = []; },
    hasPerm: () => true, requestPerm() {},
    getEvents: () => [
      { title: 'Team Sync', begin: at(10, 0), end: at(10, 30), loc: 'Boardroom B', allDay: false }
    ],
    getLocation: () => null,
    getClipboard: () => 'sk-ant-preview-key',
    getPref: k => ls[k] || '', setPref: (k, v) => { ls[k] = v; },
    setClipboard: t => { try { navigator.clipboard.writeText(t); } catch (e) {} window.__clip = t; },
    hasAI: () => aiList.some(p => p.enabled && usable(p)),
    listAIProfiles: () => aiList.map(pub),
    saveAIProfile: o => {
      const ex = o.id ? aiList.find(p => p.id === o.id) : null;
      if (o.id && !ex) return { ok: false, error: 'That key no longer exists' };
      const p = ex || { id: aiId(), name: '', provider: 'anthropic', key: '', model: '', baseUrl: '', enabled: true };
      if ('provider' in o) { if (!PROV[o.provider]) return { ok: false, error: 'Unknown provider' }; p.provider = o.provider; }
      if ('key' in o) { const k = String(o.key || '').trim(); if (k.length > 400 || /\s/.test(k)) return { ok: false, error: 'That key looks malformed' }; if (k) p.key = k; }
      if ('name' in o) p.name = String(o.name || '').trim().slice(0, 40);
      if ('model' in o) p.model = String(o.model || '').trim().slice(0, 120);
      if ('baseUrl' in o) p.baseUrl = String(o.baseUrl || '').trim().slice(0, 300);
      if ('enabled' in o) p.enabled = !!o.enabled;
      if (!p.name) p.name = PROV[p.provider][0];
      if (!p.model) p.model = PROV[p.provider][1];
      if (p.provider !== 'custom') p.baseUrl = '';
      else { if (!/^https:\/\//.test(p.baseUrl)) return { ok: false, error: 'Base URL must start with https://' }; if (!p.model) return { ok: false, error: 'Model name is required for a custom provider' }; }
      if (p.provider !== 'custom' && !p.key) return { ok: false, error: 'Add the API key first' };
      if (!ex) aiList.push(p);
      if (!aiList.some(x => x.id === aiActive)) aiActive = p.id;
      return { ok: true, id: p.id };
    },
    copyAIKey: id => { const p = aiList.find(x => x.id === id); if (!p || !p.key) return false; window.__clip = p.key; return true; },
    deleteAIProfile: id => { const n = aiList.length; aiList = aiList.filter(p => p.id !== id); if (aiList.length === n) return { ok: false, error: 'That key no longer exists' }; aiActive = activeId(); return { ok: true }; },
    setActiveAIProfile: id => { const p = aiList.find(x => x.id === id); if (!p) return { ok: false, error: 'That key no longer exists' }; p.enabled = true; aiActive = id; return { ok: true, id }; },
    moveAIProfile: (id, dir) => { const i = aiList.findIndex(p => p.id === id); if (i < 0) return { ok: false }; const j = Math.max(0, Math.min(aiList.length - 1, i + (dir < 0 ? -1 : 1))); if (j !== i) { const t = aiList[i]; aiList[i] = aiList[j]; aiList[j] = t; } return { ok: true, id }; },
    testAIProfile: (cb, id) => {
      const p = aiList.find(x => x.id === id);
      if (!p) return aiDone(cb, { ok: false, error: 'That key no longer exists' }, 100);
      const f = fake(p);
      aiDone(cb, f ? { ok: false, error: f.msg } : { ok: true, text: 'OK', via: p.name, ms: 420 }, 600);
    },
    askAIRaw: (id, sys, p) => setTimeout(() => {
      const one = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>';
      let text = one;
      if (/JSON/.test(sys)) { const o = {}; try { JSON.parse(p).forEach((a, i) => { o[a.p] = i % 2 ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="5"/><path d="M9 12h6M12 9v6"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>'; }); } catch (e) {} text = '```json\n' + JSON.stringify(o) + '\n```'; }
      aiRun(id, () => text, 0);
    }, 600),
    askAI: (id, p) => aiRun(id, pr => 'Preview answer from ' + pr.name + ' (' + pr.model + '). You asked: ' + p, 700),
  };
})();
