/* ClinLauncher's own Phone, Contacts, Notes and Voice Recorder — they live inside the launcher (no separate installs). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => { try { window.toast ? window.toast(m) : 0; } catch (e) {} };
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Storage is full'); } } };
  const P = window.ClinPhone || null, real = !!P;
  const J = (s, d) => { try { const v = JSON.parse(s); return v === null ? d : v; } catch (e) { return d; } };
  /* preview mocks so the UI works in a desktop browser */
  const mockC = [{ id: 1, n: 'Ada Obi', k: '', p: ['+234 803 111 2222'] }, { id: 2, n: 'Chidi', k: '', p: ['0812 345 6789', '0701 000 1111'] }, { id: 3, n: 'Mum', k: '', p: ['0803 555 0101'] }];
  const mockR = [];
  const T = {
    has: n => real ? P.has(n) : true, ask: n => { if (real) P.ask(n); },
    contacts: () => real ? J(P.contacts(), null) : mockC, calls: () => real ? J(P.calls(), null) : [{ p: '0803 555 0101', n: 'Mum', t: 1, d: Date.now() - 3600e3, s: 120 }, { p: '0812 345 6789', n: '', t: 3, d: Date.now() - 86400e3, s: 0 }],
    call: n => { real ? P.call(String(n)) : toast('Calling ' + n); }, sms: n => { real ? P.sms(String(n)) : toast('Message ' + n); },
    add: (n, p) => { real ? P.addContact(n || '', p || '') : toast('Add contact'); }, edit: c => { real ? P.openContact(c.id, c.k || '') : toast('Edit ' + c.n); },
    recStart: () => real ? P.recStart() : (mockR.t = Date.now(), true), recLevel: () => real ? P.recLevel() : Math.random() * 12000,
    recStop: () => { if (real) return P.recStop(); const f = 'Preview ' + (mockR.length + 1) + '.m4a'; mockR.unshift({ f, t: Date.now(), d: Date.now() - mockR.t, s: 40000 }); return f; },
    recList: () => real ? J(P.recList(), []) : mockR, play: f => real ? P.play(f) : false, playing: () => real ? P.playing() : '', pos: () => real ? P.playPos() : 0, stopPlay: () => { if (real) P.stopPlayback(); },
    del: f => { if (real) P.recDelete(f); else { const i = mockR.findIndex(x => x.f === f); if (i >= 0) mockR.splice(i, 1); } }, ren: (f, t) => real ? P.recRename(f, t) : false
  };
  const IC = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', back: '<path d="M4 6h16M4 12h16"/><path d="M9 7L3 12l6 5" transform="translate(0 0)"/>', del: '<path d="M21 5H9l-6 7 6 7h12z"/><path d="M13 9l4 6M17 9l-4 6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', play: '<path d="M7 4l13 8-13 8z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>', mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', in: '<path d="M7 17L17 7M17 7H9M17 7v8"/>', out: '<path d="M17 7L7 17M7 17h8M7 17V9"/>', miss: '<path d="M6 6l12 12M18 8v-2h-2M6 6v6"/>'
  };
  const svg = k => `<svg class="ic" viewBox="0 0 24 24">${IC[k]}</svg>`;
  const head = (id, title, extra) => `<div class="bar" style="justify-content:space-between"><span class="eyebrow">${title}</span><span class="abtns">${extra || ''}<button class="xbtn" data-close="${id}" aria-label="Close">${svg('x')}</button></span></div>`;
  const dur = ms => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); };
  const when = t => { const d = new Date(t), n = new Date(), same = d.toDateString() === n.toDateString(); return same ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const waitPerm = (n, cb) => { T.ask(n); let k = 0; const iv = setInterval(() => { k++; if (T.has(n)) { clearInterval(iv); cb(); } else if (k > 60) clearInterval(iv); }, 600); };
  const needPerm = (el, n, why, cb) => { el.innerHTML = `<div class="empty">${why}<br><button class="abtn big" id="gp">Allow</button></div>`; $('#gp', el).onclick = () => waitPerm(n, cb); };
  const num = s => String(s || '').replace(/[^0-9+*#]/g, '');

  /* ---------- Phone ---------- */
  let dial = '', ptab = 'pad';
  function phone() {
    const L = $('#aphone');
    L.innerHTML = head('aphone', 'Phone') + `<div class="atabs"><button data-t="pad" class="${ptab === 'pad' ? 'on' : ''}">Keypad</button><button data-t="rec" class="${ptab === 'rec' ? 'on' : ''}">Recents</button></div><div class="ab" id="pbody"></div>`;
    L.querySelectorAll('.atabs button').forEach(b => b.onclick = () => { ptab = b.dataset.t; phone(); });
    ptab === 'pad' ? pad() : recents();
  }
  function pad() {
    const b = $('#pbody');
    const keys = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']];
    b.innerHTML = `<div class="dnum" id="dn">${esc(dial) || '<span class="ph">Enter number</span>'}</div><div class="dname" id="dnm"></div>
      <div class="keys">${keys.map(([k, s]) => `<button data-k="${k}"><b>${k}</b><small>${s}</small></button>`).join('')}</div>
      <div class="drow"><button class="abtn" id="dadd">${svg('plus')} Save</button><button class="callbtn" id="dgo" aria-label="Call">${svg('phone')}</button><button class="abtn" id="dbk" aria-label="Delete">${svg('del')}</button></div>`;
    const upd = () => { $('#dn').innerHTML = esc(dial) || '<span class="ph">Enter number</span>'; const c = (cache || []).find(c => c.p.some(p => num(p) === num(dial) && dial)); $('#dnm').textContent = c ? c.n : ''; };
    if (!cache && T.has('contacts')) cache = T.contacts();
    b.querySelectorAll('.keys button').forEach(k => {
      let t; const v = k.dataset.k;
      k.onclick = () => { if (v === '0' && k._long) { k._long = 0; return; } dial += v; upd(); };
      if (v === '0') { k.addEventListener('touchstart', () => { k._long = 0; t = setTimeout(() => { k._long = 1; dial += '+'; upd(); }, 520); }, { passive: true }); k.addEventListener('touchend', () => clearTimeout(t)); }
    });
    $('#dbk').onclick = () => { dial = dial.slice(0, -1); upd(); };
    let hold; $('#dbk').addEventListener('touchstart', () => { hold = setTimeout(() => { dial = ''; upd(); }, 600); }, { passive: true }); $('#dbk').addEventListener('touchend', () => clearTimeout(hold));
    $('#dgo').onclick = () => { if (!dial) { toast('Enter a number'); return; } if (real && !T.has('call')) { waitPerm('call', () => T.call(dial)); return; } T.call(dial); };
    $('#dadd').onclick = () => { if (dial) T.add('', dial); else toast('Enter a number'); };
    upd();
  }
  function recents() {
    const b = $('#pbody');
    const draw = () => {
      const r = T.calls() || [], cs = cache || [];
      if (!r.length) { b.innerHTML = '<div class="empty">No recent calls.</div>'; return; }
      b.innerHTML = `<div class="alist">${r.map((c, i) => { const nm = c.n || (cs.find(x => x.p.some(p => num(p) === num(c.p))) || {}).n || c.p || 'Unknown'; const k = c.t === 3 || c.t === 5 ? 'miss' : c.t === 2 ? 'out' : 'in';
        return `<div class="arow" data-i="${i}"><span class="ai">${svg(k)}</span><div class="ab1"><b>${esc(nm)}</b><small>${c.t === 3 ? 'Missed' : c.t === 2 ? 'Outgoing' : c.t === 5 ? 'Rejected' : 'Incoming'} · ${when(c.d)}${c.s ? ' · ' + dur(c.s * 1000) : ''}</small></div><button class="ibtn" aria-label="Call">${svg('phone')}</button></div>`; }).join('')}</div>`;
      b.querySelectorAll('.arow').forEach(r2 => r2.querySelector('button').onclick = () => T.call(r[+r2.dataset.i].p));
    };
    if (!T.has('calllog')) return needPerm(b, 'calllog', 'Allow call history to see your recent calls.', () => { if (T.has('contacts') && !cache) cache = T.contacts(); draw(); });
    if (!cache && T.has('contacts')) cache = T.contacts();
    draw();
  }

  /* ---------- Contacts ---------- */
  let cache = null, cq = '';
  function contacts() {
    const L = $('#acontacts');
    L.innerHTML = head('acontacts', 'Contacts', `<button class="xbtn" id="cadd" aria-label="New contact">${svg('plus')}</button>`) + `<div class="asearch"><input id="cq" data-kb="search" data-enter="done" inputmode="none" placeholder="Search contacts" autocomplete="off" value="${esc(cq)}"></div><div class="scroll"><div class="ab" id="cbody"></div></div>`;
    $('#cadd').onclick = () => T.add('', '');
    $('#cq').oninput = e => { cq = e.target.value; list(); };
    const load = () => { cache = T.contacts() || []; list(); };
    if (!T.has('contacts')) return needPerm($('#cbody'), 'contacts', 'Allow contacts so ClinLauncher can show them here.', load);
    load();
  }
  function list() {
    const b = $('#cbody'); if (!b) return; const q = cq.trim().toLowerCase();
    const c = (cache || []).filter(x => !q || x.n.toLowerCase().includes(q) || x.p.some(p => num(p).includes(num(q)) && num(q)));
    if (!c.length) { b.innerHTML = `<div class="empty">${q ? 'No match.' : 'No contacts yet.'}</div>`; return; }
    let h = '', last = '';
    c.forEach((x, i) => { const l = (x.n[0] || '#').toUpperCase().replace(/[^A-Z]/, '#'); if (l !== last) { h += `<div class="alet">${l}</div>`; last = l; }
      h += `<div class="arow" data-i="${i}"><span class="av">${esc((x.n[0] || '?').toUpperCase())}</span><div class="ab1"><b>${esc(x.n || x.p[0])}</b><small>${esc(x.p[0] || '')}${x.p.length > 1 ? ' +' + (x.p.length - 1) : ''}</small></div></div>`; });
    b.innerHTML = h;
    b.querySelectorAll('.arow').forEach(r => r.onclick = () => card(c[+r.dataset.i]));
  }
  function card(c) {
    let s = $('#acard'); if (s) s.remove();
    s = document.createElement('div'); s.id = 'acard'; s.className = 'asheet';
    s.innerHTML = `<div class="ash"><div class="av big">${esc((c.n[0] || '?').toUpperCase())}</div><h3>${esc(c.n)}</h3>${c.p.map(p => `<div class="prow"><span>${esc(p)}</span><span><button class="ibtn" data-m="${esc(p)}" aria-label="Message">${svg('msg')}</button><button class="ibtn" data-c="${esc(p)}" aria-label="Call">${svg('phone')}</button></span></div>`).join('')}<div class="drow"><button class="abtn" id="ced">${svg('edit')} Edit</button><button class="abtn" id="cx">Close</button></div></div>`;
    $('#acontacts').appendChild(s);
    s.onclick = e => { if (e.target === s) s.remove(); };
    s.querySelectorAll('[data-c]').forEach(b => b.onclick = () => T.call(b.dataset.c));
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => T.sms(b.dataset.m));
    $('#ced', s).onclick = () => { s.remove(); T.edit(c); }; $('#cx', s).onclick = () => s.remove();
  }

  /* ---------- Notes ---------- */
  let notes = LS.get('clin.notes', []), cur = null;
  const saveN = () => LS.set('clin.notes', notes);
  const title = n => (n.t.split('\n')[0] || '').trim() || 'New note';
  function notesList() {
    cur = null;
    const L = $('#anotes'), ns = notes.slice().sort((a, b) => (b.pin | 0) - (a.pin | 0) || b.u - a.u);
    L.innerHTML = head('anotes', 'Notes', `<button class="xbtn" id="nvoice" aria-label="Voice note">${svg('mic')}</button><button class="xbtn" id="nadd" aria-label="New note">${svg('plus')}</button>`) + `<div class="scroll"><div class="ab">${ns.length ? '<div class="alist">' + ns.map(n => `<div class="arow" data-id="${n.id}"><div class="ab1"><b>${n.pin ? '• ' : ''}${esc(title(n))}</b><small>${when(n.u)} · ${esc((n.t.split('\n').slice(1).join(' ').trim() || 'No more text').slice(0, 60))}</small></div></div>`).join('') + '</div>' : '<div class="empty">No notes yet.<br>Tap + to write one.</div>'}</div></div>`;
    $('#nadd').onclick = () => edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, true);
    $('#nvoice').onclick = () => edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, false, true);
    L.querySelectorAll('.arow').forEach(r => r.onclick = () => edit(notes.find(n => n.id === r.dataset.id)));
  }
  function edit(n, isNew, dictate) {
    stopDict();
    cur = n; const L = $('#anotes');
    L.innerHTML = `<div class="bar" style="justify-content:space-between"><button class="xbtn" id="nback" aria-label="Back">${svg('x')}</button><span class="abtns"><button class="xbtn" id="nmic" aria-label="Dictate">${svg('mic')}</button><button class="abtn" id="npin">${n.pin ? 'Unpin' : 'Pin'}</button><button class="xbtn" id="ndel" aria-label="Delete">${svg('trash')}</button></span></div><div class="scroll"><div class="ab"><textarea id="nt" class="ntxt" data-kb="note" data-cap="1" inputmode="none" placeholder="Write something…" spellcheck="true">${esc(n.t)}</textarea><div class="nlive" id="nlive"></div><div class="nmeta" id="nm"></div></div></div>`;
    const ta = $('#nt'), meta = () => { $('#nm').textContent = ta.value.trim().split(/\s+/).filter(Boolean).length + ' words · ' + when(n.u); };
    let dirty = !!isNew; meta();
    const commit = () => { if (!ta.value.trim()) { notes = notes.filter(x => x.id !== n.id); } else { n.t = ta.value; n.u = Date.now(); if (!notes.includes(n)) notes.push(n); } saveN(); };
    ta.oninput = () => { n.t = ta.value; n.u = Date.now(); if (!notes.includes(n) && ta.value.trim()) notes.push(n); saveN(); meta(); };
    $('#nback').onclick = () => { stopDict(); commit(); notesList(); };
    const mic = $('#nmic'), live = $('#nlive');
    const setLive = t => { live.textContent = t ? '🎙 ' + t : ''; };
    const addText = t => {
      const f = V().fmt(t); if (!f) return; const v = ta.value;
      ta.value = v + (v && !/\s$/.test(v) ? (/^\n/.test(f) ? '' : ' ') : '') + f; ta.dispatchEvent(new Event('input')); ta.scrollTop = ta.scrollHeight;
    };
    const startDict = () => {
      if (!V().available().ok) { toast('Speech recognition is not available'); return; }
      ta.blur(); mic.classList.add('on'); setLive('Listening…'); dictOn = true;
      V().listen({ cont: true, partial: t => setLive(t), final: t => { setLive('Listening…'); addText(t); },
        error: c => { toast(V().msg(c)); }, end: () => { dictOn = false; if (mic.isConnected) { mic.classList.remove('on'); setLive(''); } } });
    };
    mic.onclick = () => { if (dictOn) V().stop(); else startDict(); };
    if (dictate) setTimeout(startDict, 250);
    $('#npin').onclick = () => { n.pin = n.pin ? 0 : 1; commit(); edit(n); };
    $('#ndel').onclick = () => { notes = notes.filter(x => x.id !== n.id); saveN(); notesList(); toast('Note deleted'); };
    if (isNew && !dictate) setTimeout(() => ta.focus(), 120);
  }

  /* ---- voice notes: live offline dictation ---- */
  let dictOn = false;
  const V = () => window.NVoice || { available: () => ({ ok: false }), listen() {}, stop() {}, fmt: t => t, msg: () => '' };
  function stopDict() { if (dictOn) V().stop(); }
  function addNote(t) { const n = { id: Date.now().toString(36), t, u: Date.now(), pin: 0 }; notes.push(n); saveN(); toast('Note saved'); }
  function voiceNote() { edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, false, true); }
  function callName(q) {
    if (/^[\d\s+*#()-]{3,}$/.test(q)) { const d = num(q); if (real && !T.has('call')) { waitPerm('call', () => T.call(d)); return 'Calling ' + d; } T.call(d); return 'Calling ' + d; }
    if (!T.has('contacts')) { waitPerm('contacts', () => callName(q)); return 'Allow contacts first'; }
    const list = T.contacts() || [], w = q.toLowerCase().replace(/^(my|the)\s+/, '');
    const c = list.find(x => (x.n || '').toLowerCase() === w) || list.find(x => (x.n || '').toLowerCase().startsWith(w)) || list.find(x => (x.n || '').toLowerCase().split(/\s+/).some(p => p === w)) || list.find(x => (x.n || '').toLowerCase().includes(w));
    if (!c || !c.p || !c.p.length) { toast('No contact called “' + q + '”'); return 'No contact “' + q + '”'; }
    const d = num(c.p[0]); if (real && !T.has('call')) { waitPerm('call', () => T.call(d)); return 'Calling ' + c.n; } T.call(d); return 'Calling ' + c.n;
  }

  /* ---------- Voice recorder ---------- */
  let recOn = false, recT0 = 0, iv = 0, bars = [], pl = '', piv = 0;
  function recorder() {
    const L = $('#arec');
    L.innerHTML = head('arec', 'Voice recorder') + `<div class="scroll"><div class="ab"><div class="rtime" id="rt">0:00</div><canvas id="rw" width="600" height="120"></canvas><div class="rctl"><button class="recbtn" id="rb" aria-label="Record"></button></div><div class="rhint" id="rh">Tap to record</div><div id="rl"></div></div></div>`;
    $('#rb').onclick = toggle; paintBtn(); list2(); wave();
  }
  function paintBtn() { const b = $('#rb'); if (!b) return; b.classList.toggle('on', recOn); $('#rh').textContent = recOn ? 'Recording… tap to stop' : 'Tap to record'; }
  function toggle() {
    if (!recOn) {
      if (!T.has('mic')) return waitPerm('mic', toggle);
      T.stopPlay(); pl = ''; if (!T.recStart()) { toast('Could not start recording'); return; }
      recOn = true; recT0 = Date.now(); bars = []; paintBtn();
      iv = setInterval(() => { $('#rt') && ($('#rt').textContent = dur(Date.now() - recT0)); bars.push(Math.min(1, T.recLevel() / 14000)); if (bars.length > 90) bars.shift(); wave(); }, 120);
    } else {
      clearInterval(iv); recOn = false; const f = T.recStop(); paintBtn(); if ($('#rt')) $('#rt').textContent = '0:00'; bars = []; wave();
      toast(f ? 'Saved' : 'Recording too short'); list2();
    }
  }
  function wave() {
    const c = $('#rw'); if (!c) return; const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    const col = getComputedStyle(document.body).getPropertyValue('--ink').trim() || '#121212'; g.fillStyle = col; g.globalAlpha = .9;
    const n = 90, w = c.width / n; for (let i = 0; i < n; i++) { const v = bars[bars.length - n + i] || 0, h = Math.max(3, v * c.height * .95); g.fillRect(i * w + 1, (c.height - h) / 2, w - 3, h); }
  }
  function list2() {
    const el = $('#rl'); if (!el) return; const r = T.recList() || [];
    el.innerHTML = r.length ? '<div class="alist">' + r.map(x => `<div class="arow rrow" data-f="${esc(x.f)}"><button class="ibtn pl" aria-label="Play">${svg(pl === x.f ? 'stop' : 'play')}</button><div class="ab1"><b>${esc(x.f.replace(/\.m4a$/, ''))}</b><small>${when(x.t)} · ${dur(x.d)}</small></div><button class="ibtn rn" aria-label="Rename">${svg('edit')}</button><button class="ibtn dl" aria-label="Delete">${svg('trash')}</button></div>`).join('') + '</div>' : '<div class="empty">No recordings yet.</div>';
    el.querySelectorAll('.rrow').forEach(r2 => {
      const f = r2.dataset.f;
      r2.querySelector('.pl').onclick = () => { const on = T.play(f); pl = on ? f : ''; clearInterval(piv); if (on) piv = setInterval(() => { if (T.playing() !== f) { clearInterval(piv); pl = ''; list2(); } }, 500); list2(); };
      r2.querySelector('.dl').onclick = () => { if (r2.dataset.c) { T.del(f); list2(); } else { r2.dataset.c = 1; r2.querySelector('.dl').innerHTML = '<small style="font-size:.7rem">Sure?</small>'; setTimeout(() => { if (r2.isConnected) { r2.dataset.c = ''; list2(); } }, 2500); } };
      r2.querySelector('.rn').onclick = () => {
        const b = r2.querySelector('.ab1 b'); b.innerHTML = `<input class="rin" data-kb="name" data-enter="done" inputmode="none" value="${esc(f.replace(/\.m4a$/, ''))}" maxlength="40">`; const i = b.querySelector('input'); i.focus(); i.select();
        const done = ok => { if (ok && i.value.trim() && !T.ren(f, i.value)) toast('Could not rename'); list2(); };
        i.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }; i.onblur = () => done(true); i.onclick = e => e.stopPropagation();
      };
    });
  }

  window.NApps = { addNote, voiceNote, callName, render(id) { ({ aphone: phone, acontacts: contacts, anotes: notesList, arec: recorder })[id](); }, leave(id) { if (id === 'arec') { if (recOn) toggle(); T.stopPlay(); clearInterval(piv); pl = ''; } if (id === 'anotes') stopDict(); if (id === 'anotes' && cur) { /* notes autosave on input */ } if (id === 'acontacts') { const s = $('#acard'); if (s) s.remove(); } if (id === 'aphone') dial = ''; } };
})();
