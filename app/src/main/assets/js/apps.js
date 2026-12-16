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
  /* A note is text plus optional voice clips (n.a). A clip is recorded as audio on the phone; once there is a
     network connection it is converted to text and added to the note. Clip status: q waiting, w converting,
     d added to the note, e no speech found, f failed, u converting not supported on this Android version. */
  let notes = LS.get('clin.notes', []), cur = null;
  notes.forEach(n => (n.a || []).forEach(c => { if (c.s === 'w') c.s = 'q'; }));
  const saveN = () => LS.set('clin.notes', notes);
  const title = n => (n.t.split('\n')[0] || '').trim() || (n.a && n.a.length ? 'Voice note' : 'New note');
  const keep = n => !!(n.t.trim() || (n.a && n.a.length));
  const waiting = n => (n.a || []).filter(c => c.s === 'q' || c.s === 'w').length;
  const online = () => { try { const x = window.Native, s = x && x.real && x.getNet ? x.getNet() : ''; return s ? s !== 'none' : navigator.onLine; } catch (e) { return navigator.onLine; } };
  const fmt = t => { const s = String(t || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };

  const NAu = window.ClinNoteAudio || null, mockN = { t: 0, busy: false };
  const NA = {
    can: () => NAu ? NAu.canTranscribe() : true,
    start: id => NAu ? NAu.start(id) : (mockN.t = Date.now(), true),
    stop: () => NAu ? NAu.stop() : Math.max(1000, Date.now() - mockN.t),
    play: id => NAu ? NAu.play(id) : false, playing: () => NAu ? NAu.playing() : '', stopPlay: () => { if (NAu) NAu.stopPlayback(); },
    del: id => { if (NAu) NAu.remove(id); }, busy: () => NAu ? NAu.busy() : mockN.busy,
    run: (id, from) => {
      if (NAu) return NAu.transcribe(id, '', from | 0);
      mockN.busy = true; setTimeout(() => { mockN.busy = false; tx(id, 'part', JSON.stringify({ i: 0, t: 'preview text from a voice clip' })); tx(id, 'done', ''); }, 1500); return true;
    }
  };

  function notesList() {
    cur = null;
    const L = $('#anotes'), ns = notes.slice().sort((a, b) => (b.pin | 0) - (a.pin | 0) || b.u - a.u);
    const sub = n => waiting(n) ? (online() ? 'Converting voice to text' : 'Waiting for network') : (n.t.split('\n').slice(1).join(' ').trim() || 'No more text');
    L.innerHTML = head('anotes', 'Notes', `<button class="xbtn" id="nvoice" aria-label="Voice note">${svg('mic')}</button><button class="xbtn" id="nadd" aria-label="New note">${svg('plus')}</button>`) + `<div class="scroll"><div class="ab">${ns.length ? '<div class="alist">' + ns.map(n => `<div class="arow" data-id="${n.id}"><div class="ab1"><b>${n.pin ? '• ' : ''}${esc(title(n))}</b><small>${when(n.u)} · ${esc(sub(n).slice(0, 60))}</small></div></div>`).join('') + '</div>' : '<div class="empty">No notes yet.<br>Tap + to write one.</div>'}</div></div>`;
    $('#nadd').onclick = () => edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, true);
    $('#nvoice').onclick = () => edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, false, true);
    L.querySelectorAll('.arow').forEach(r => r.onclick = () => edit(notes.find(n => n.id === r.dataset.id)));
    pump();
  }
  function edit(n, isNew, rec) {
    stopRec();
    cur = n; const L = $('#anotes');
    L.innerHTML = `<div class="bar" style="justify-content:space-between"><button class="xbtn" id="nback" aria-label="Back">${svg('x')}</button><span class="abtns"><button class="xbtn" id="nmic" aria-label="Record voice">${svg('mic')}</button><button class="abtn" id="nundo" ${n.bak ? '' : 'hidden'}>Undo</button><button class="abtn" id="npin">${n.pin ? 'Unpin' : 'Pin'}</button><button class="xbtn" id="ndel" aria-label="Delete">${svg('trash')}</button></span></div><div class="scroll"><div class="ab"><div class="nmodes" id="nmodes"><button data-m="note">Note</button><button data-m="speaker">Speaker</button><button data-m="points">Points</button></div><div class="nacts"><button class="abtn" id="nai">Make sense</button><button class="abtn" id="npng">PNG</button></div><textarea id="nt" class="ntxt" data-kb="note" data-cap="1" inputmode="none" placeholder="Write something…" spellcheck="true">${esc(n.t)}</textarea><div class="nlive" id="nlive"></div><div class="nclips" id="nclips"></div><div class="nmeta" id="nm"></div></div></div>`;
    const ta = $('#nt'), meta = () => { $('#nm').textContent = ta.value.trim().split(/\s+/).filter(Boolean).length + ' words · ' + when(n.u); };
    meta(); renderClips(n);
    const commit = () => { n.t = ta.value; if (!keep(n)) { notes = notes.filter(x => x.id !== n.id); } else { n.u = Date.now(); if (!notes.includes(n)) notes.push(n); } saveN(); };
    ta.oninput = () => { n.t = ta.value; n.u = Date.now(); if (!notes.includes(n) && keep(n)) notes.push(n); saveN(); meta(); };
    $('#nback').onclick = () => { stopRec(); NA.stopPlay(); commit(); notesList(); };
    $('#nmic').onclick = () => { if (nrOn) stopRec(); else startRec(n); };
    const paintModes = () => document.querySelectorAll('#nmodes button').forEach(b => b.classList.toggle('on', b.dataset.m === nmode));
    document.querySelectorAll('#nmodes button').forEach(b => b.onclick = () => { nmode = b.dataset.m; LS.set('clin.nmode', nmode); paintModes(); });
    paintModes();
    $('#nai').onclick = async () => {
      const txt = ta.value.trim();
      if (!txt) { toast('Write or record something first'); return; }
      if (txt.length > 24000) { toast('Too long for one pass. Split the note first'); return; }
      if (!window.aiRaw || !(window.Native && Native.hasAI && Native.hasAI())) { toast('Add an AI key in Profile › AI providers first'); return; }
      const b = $('#nai'); b.disabled = true; b.textContent = 'Working';
      const r = await window.aiRaw(AI_MODES[nmode] + AI_COMMON, txt, 6000);
      b.disabled = false; b.textContent = 'Make sense';
      if (!$('#nt') || cur !== n) return;
      if (!r || !r.ok || !String(r.text || '').trim()) { toast((r && r.error) || 'The AI did not answer'); return; }
      n.bak = ta.value; ta.value = String(r.text).trim(); ta.dispatchEvent(new Event('input'));
      const u = $('#nundo'); if (u) u.hidden = false;
    };
    $('#npng').onclick = async () => {
      const txt = ta.value.trim(); if (!txt) { toast('Nothing to export yet'); return; }
      const b = $('#npng'); b.disabled = true;
      try { const k = await exportPng(n.id, txt, p => { b.textContent = 'Page ' + p; }); toast(k ? 'Saved ' + k + (k > 1 ? ' pages' : ' page') + ' to Pictures' : 'Could not save the image'); }
      catch (e) { toast('Could not make the image'); }
      b.disabled = false; b.textContent = 'PNG';
    };
    $('#nundo').onclick = () => { if (n.bak == null) return; ta.value = n.bak; n.bak = null; ta.dispatchEvent(new Event('input')); $('#nundo').hidden = true; };
    $('#npin').onclick = () => { n.pin = n.pin ? 0 : 1; commit(); edit(n); };
    $('#ndel').onclick = () => { stopRec(); NA.stopPlay(); (n.a || []).forEach(c => NA.del(c.id)); notes = notes.filter(x => x.id !== n.id); saveN(); notesList(); toast('Note deleted'); };
    if (rec) setTimeout(() => startRec(n), 250);
    else if (isNew) setTimeout(() => ta.focus(), 120);
  }

  /* AI modes for a rough recording: note, speaker, points. Every result ends with a summary. */
  const AI_COMMON = ' The text is Nigerian English, Nigerian Pidgin, or a mix of both, and nothing else. Keep each part in the language it was spoken in: keep Pidgin as Pidgin and English as English, never translate Pidgin into standard English, and fix Pidgin spelling to the usual Nigerian Pidgin spelling. Write the summary in the same language as most of the text. Write plain text only: no markdown, no asterisks, no hash signs. The text is a rough speech-to-text recording, so expect mistakes, misheard words, filler, repeats and broken sentences, and work out what was meant. Never invent facts, names, numbers or dates. Finish with a blank line, then a line "Summary:" and then 2 to 4 short sentences that sum up the whole text. Reply with the result only, no commentary.';
  const AI_MODES = {
    note: 'Turn the text into clear, well-organised notes. Correct errors, join broken sentences and drop filler and repeats, but keep every fact, name, number and date. Group related things under short headings that end with a colon, and put details on short lines that start with "- ".',
    speaker: 'The recording may include a crowd or background voices such as chatter, side conversations, audience noise and people talking over the speaker. Keep only what the speaker or speakers said and leave out the crowd and background talk. If two or more speakers can be told apart, start their lines with "Speaker 1:", "Speaker 2:" and so on. If there is one speaker, write the speech as plain paragraphs with no labels. Correct mistakes so it reads clearly and keep the speaker\'s meaning and wording. If you cannot tell whether a line belongs to the speaker or the crowd, keep it.',
    points: 'Pull out what matters. Write a line "Topic: " followed by the topic in a few words. Then a line "Key points:" followed by short lines that start with "- ". Then a line "Assignments:" followed by short lines that start with "- " for every assignment, homework, task, deadline, reading or thing someone has to do, with who and when if it was said. If there are several topics, repeat that block for each one. Leave out the Assignments part if there are none.'
  };
  let nmode = LS.get('clin.nmode', 'note'); if (!AI_MODES[nmode]) nmode = 'note';
  /* ---- PNG export: the note written by hand on A4 notebook paper, one image per page ---- */
  const PW = 1654, PH = 2339, GY = 62, TX = 250, RX = PW - 96, Y0 = 124, INK = '24,36,96', HFONT = "'Caveat Note','Segoe Print','Bradley Hand',cursive";
  const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const lastRule = Math.floor((PH - 90 - Y0) / GY);

  function layoutHand(ctx, text) {
    const out = [];
    const pushBlank = () => { if (out.length && !out[out.length - 1].blank) out.push({ blank: true }); };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line) { pushBlank(); continue; }
      const bullet = /^[-•*]\s+/.test(line), body = bullet ? line.replace(/^[-•*]\s+/, '') : line;
      const head = !bullet && ((/:$/.test(line) && line.length <= 70) || (/^topic:/i.test(line) && line.length <= 90));
      if (head) pushBlank();
      const size = head ? 54 : 46; ctx.font = (head ? '600 ' : '400 ') + size + 'px ' + HFONT;
      const sp = size * 0.3, x0 = TX + (bullet ? 46 : 0), max = RX - x0;
      const ws = body.split(/\s+/).map(t => ({ t, w: ctx.measureText(t).width }));
      let cur = [], w = 0, first = true;
      const flush = () => { out.push({ head, size, x0, words: cur, bullet: bullet && first, sp }); cur = []; w = 0; first = false; };
      for (const wd of ws) {
        if (cur.length && w + sp + wd.w > max) flush();
        cur.push(wd); w += (cur.length > 1 ? sp : 0) + wd.w;
      }
      if (cur.length) flush();
    }
    while (out.length && out[out.length - 1].blank) out.pop();
    return out;
  }
  function paperBg(ctx, r) {
    const g = ctx.createRadialGradient(PW / 2, PH / 2, PH * 0.2, PW / 2, PH / 2, PH * 0.75);
    g.addColorStop(0, '#fcfaf2'); g.addColorStop(1, '#f1ecdc'); ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 7000; i++) { ctx.fillStyle = 'rgba(' + (110 + r() * 40 | 0) + ',' + (95 + r() * 30 | 0) + ',70,' + (0.025 + r() * 0.04).toFixed(3) + ')'; ctx.fillRect(r() * PW, r() * PH, 1 + r() * 1.6, 1 + r() * 1.2); }
    const sh = ctx.createLinearGradient(0, 0, 46, 0); sh.addColorStop(0, 'rgba(0,0,0,0.07)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, 46, PH);
    ctx.lineWidth = 2.4;
    for (let i = 0; i <= lastRule; i++) { const y = Y0 + i * GY; ctx.strokeStyle = 'rgba(92,136,196,' + (0.46 + r() * 0.08).toFixed(2) + ')'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(PW, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(206,64,64,0.78)'; ctx.lineWidth = 2.6;
    [210, 217].forEach(x => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, PH); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(206,64,64,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PW - 66, 0); ctx.lineTo(PW - 66, PH); ctx.stroke();
    [0.17, 0.5, 0.83].forEach(f => {
      const hg = ctx.createRadialGradient(86, PH * f, 4, 86, PH * f, 27); hg.addColorStop(0, '#9a968a'); hg.addColorStop(0.8, '#b9b5a8'); hg.addColorStop(1, '#d6d1c2');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(86, PH * f, 26, 0, 7); ctx.fill();
    });
  }
  function inkWord(ctx, s, x, y, size, weight, r) {
    ctx.save(); ctx.translate(x, y + (r() - 0.5) * 3.4); ctx.rotate((r() - 0.5) * 0.04);
    ctx.font = weight + ' ' + (size * (0.965 + r() * 0.07)).toFixed(1) + 'px ' + HFONT;
    ctx.fillStyle = 'rgba(' + INK + ',' + (0.82 + r() * 0.15).toFixed(2) + ')'; ctx.shadowColor = 'rgba(' + INK + ',0.35)'; ctx.shadowBlur = 1.3;
    ctx.fillText(s, 0, 0); ctx.restore();
  }
  function wobble(ctx, x1, x2, y, r, wdt) {
    ctx.save(); ctx.strokeStyle = 'rgba(' + INK + ',0.7)'; ctx.lineWidth = wdt; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y + (r() - 0.5) * 3);
    for (let x = x1; x < x2; x += 50) ctx.quadraticCurveTo(x + 25, y + (r() - 0.5) * 5, Math.min(x + 50, x2), y + (r() - 0.5) * 3);
    ctx.stroke(); ctx.restore();
  }
  function drawHandPage(cv, lines, pg, total, dateStr, seed) {
    const ctx = cv.getContext('2d'), r = rng(seed + pg * 7919);
    paperBg(ctx, r);
    const date = total > 1 ? dateStr + '    ' + pg + '/' + total : dateStr;
    ctx.font = '400 40px ' + HFONT; const dw = ctx.measureText(date).width;
    inkWord(ctx, date, RX - dw, Y0 - 11, 40, 400, r);
    lines.forEach((ln, k) => {
      if (ln.blank) return;
      const base = Y0 + (k + 1) * GY - 11 + Math.sin(k * 0.55 + seed % 7) * 1.6;
      let x = ln.x0 + (r() - 0.5) * 6, x00 = x;
      ln.words.forEach((w, i) => { if (i) x += ln.sp * (0.85 + r() * 0.5); inkWord(ctx, w.t, x, base, ln.size, ln.head ? 600 : 400, r); x += w.w; });
      if (ln.head) wobble(ctx, x00, x, base + 9, r, 2.6);
      if (ln.bullet) wobble(ctx, ln.x0 - 34, ln.x0 - 14, base - 16, r, 3.4);
    });
  }
  /* Saves the note as one or more A4 PNG pages. Returns the number of pages saved. */
  async function exportPng(id, text, progress) {
    try { await Promise.all([document.fonts.load("400 46px 'Caveat Note'", text), document.fonts.load("600 54px 'Caveat Note'", text)]); } catch (e) {}
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
    const all = layoutHand(cv.getContext('2d'), text), per = lastRule, pages = [];
    for (let i = 0; i < all.length; i += per) pages.push(all.slice(i, i + per));
    pages.forEach(p => { while (p.length && p[0].blank) p.shift(); });
    const d = new Date(), dateStr = d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    let ok = 0;
    for (let k = 0; k < pages.length; k++) {
      if (progress) progress((k + 1) + '/' + pages.length);
      await new Promise(r => setTimeout(r, 30));
      cv.getContext('2d').clearRect(0, 0, PW, PH);
      drawHandPage(cv, pages[k], k + 1, pages.length, dateStr, hashS(id));
      const url = cv.toDataURL('image/png'), name = 'note_' + stamp + '_p' + (k + 1) + '.png';
      if (NAu && NAu.savePng) { if (NAu.savePng(url.slice(url.indexOf(',') + 1), name)) ok++; }
      else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); ok++; }
    }
    return ok;
  }

  /* ---- voice clips: record now, convert to text when there is a network ---- */
  let nrOn = false, nrNote = null, nrId = '', nrT0 = 0, nrIv = 0, npiv = 0, txCur = null;
  function startRec(n) {
    if (nrOn) return;
    if (!T.has('mic')) return waitPerm('mic', () => startRec(n));
    NA.stopPlay();
    const id = n.id + '-' + Date.now().toString(36);
    if (!NA.start(id)) { toast('Could not start recording'); return; }
    nrOn = true; nrNote = n; nrId = id; nrT0 = Date.now();
    const m = $('#nmic'); if (m) m.classList.add('on');
    const ta = $('#nt'); if (ta) ta.blur();
    nrIv = setInterval(() => { const l = $('#nlive'); if (l) l.textContent = 'Recording ' + dur(Date.now() - nrT0); }, 250);
  }
  function stopRec() {
    if (!nrOn) return;
    clearInterval(nrIv); nrOn = false;
    const n = nrNote, id = nrId; nrNote = null;
    const ms = NA.stop();
    const m = $('#nmic'); if (m) m.classList.remove('on');
    const l = $('#nlive'); if (l) l.textContent = '';
    if (!ms) { toast('Recording too short'); return; }
    (n.a || (n.a = [])).push({ id, d: ms, s: NA.can() ? 'q' : 'u', p: 0, x: '', k: 0 });
    n.u = Date.now(); if (!notes.includes(n)) notes.push(n); saveN();
    refresh(); pump();
  }
  const STAT = { q: () => online() ? 'Converting soon' : 'Waiting for network', w: () => 'Converting to text', d: () => 'Added to note', e: () => 'No speech found', f: () => 'Could not convert. Tap to retry', u: () => 'Add an AI key in Profile to convert this' };
  const refresh = () => { if (cur && $('#nclips')) renderClips(cur); };
  function renderClips(n) {
    const el = $('#nclips'); if (!el) return; const cs = n.a || [];
    el.innerHTML = cs.length ? '<div class="alist">' + cs.map(c => `<div class="arow rrow" data-c="${esc(c.id)}"><button class="ibtn pl" aria-label="Play">${svg(NA.playing() === c.id ? 'stop' : 'play')}</button><div class="ab1"><b>Voice clip</b><small>${dur(c.d)} · ${esc(STAT[c.s] ? STAT[c.s]() : '')}</small></div><button class="ibtn dl" aria-label="Delete clip">${svg('trash')}</button></div>`).join('') + '</div>' : '';
    el.querySelectorAll('.rrow').forEach(r => {
      const c = cs.find(x => x.id === r.dataset.c); if (!c) return;
      r.querySelector('.pl').onclick = () => { const on = NA.play(c.id); clearInterval(npiv); if (on) npiv = setInterval(() => { if (NA.playing() !== c.id) { clearInterval(npiv); renderClips(n); } }, 500); renderClips(n); };
      r.querySelector('.ab1').onclick = () => { if (c.s === 'f') { c.s = 'q'; c.k = 0; c.r = 0; saveN(); renderClips(n); pump(); } };
      r.querySelector('.dl').onclick = () => {
        if (r.dataset.x) { NA.del(c.id); n.a = cs.filter(x => x !== c); if (!keep(n) && cur !== n) notes = notes.filter(x => x !== n); saveN(); renderClips(n); toast('Clip deleted'); }
        else { r.dataset.x = 1; r.querySelector('.dl').innerHTML = '<small style="font-size:.7rem">Sure?</small>'; setTimeout(() => { if (r.isConnected) renderClips(n); }, 2500); }
      };
    });
  }
  function appendText(n, raw) {
    const f = fmt(raw); if (!f) return;
    const ta = cur === n ? $('#nt') : null;
    if (ta) { const v = ta.value; ta.value = v + (v && !/\s$/.test(v) ? '\n' : '') + f; ta.dispatchEvent(new Event('input')); ta.scrollTop = ta.scrollHeight; }
    else { const v = n.t; n.t = v + (v && !/\s$/.test(v) ? '\n' : '') + f; n.u = Date.now(); saveN(); }
  }
  const allClips = () => { const o = []; notes.forEach(n => (n.a || []).forEach(c => o.push({ n, c }))); return o; };
  /* starts the next waiting clip when there is a network connection and the converter is free */
  function pump() {
    if (txCur || !online() || NA.busy()) return;
    const j = allClips().find(x => (x.c.s === 'q' || (x.c.s === 'u' && NA.can())) && !(x.c.r > Date.now())); if (!j) return;
    j.c.s = 'w'; txCur = j.c.id; saveN(); refresh();
    if (!NA.run(j.c.id, j.c.p | 0)) { j.c.s = 'q'; j.c.r = Date.now() + 15000; txCur = null; saveN(); refresh(); }
  }
  function tx(id, type, text) {
    const j = allClips().find(x => x.c.id === id);
    if (type === 'part') {
      if (j) { try { const o = JSON.parse(text); j.c.x = ((j.c.x || '') + ' ' + (o.t || '')).trim(); j.c.p = o.i + 1; saveN(); } catch (e) {} }
      return;
    }
    if (txCur === id) txCur = null;
    if (j) {
      const c = j.c;
      if (type === 'done') { const t = (c.x || '').trim(); c.x = ''; c.s = t ? 'd' : 'e'; if (t) { appendText(j.n, t); toast('Voice clip added to note'); } }
      else if (text === 'network') { c.s = 'q'; c.r = Date.now() + 20000; }
      else if (text === 'unsupported') c.s = 'u';
      else { c.k = (c.k | 0) + 1; if (c.k >= 3) c.s = 'f'; else { c.s = 'q'; c.r = Date.now() + 30000; } }
      saveN(); refresh();
    }
    pump();
  }
  setInterval(pump, 15000); setTimeout(pump, 3000);
  window.addEventListener('online', pump);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pump(); });

  function addNote(t) { const n = { id: Date.now().toString(36), t, u: Date.now(), pin: 0 }; notes.push(n); saveN(); toast('Note saved'); }
  function voiceNote() { edit({ id: Date.now().toString(36), t: '', u: Date.now(), pin: 0 }, false, true); }
  /* ---------- calling / texting by name (typo + sound tolerant) ---------- */
  const VX = () => window.NVoice || { available: () => ({ ok: false }), listen() {}, stop() {}, isOn: () => false };
  const sayOut = t => { try { const A = window.NVoice && NVoice.api; if (A && A.say) A.say(t); } catch (e) {} };
  function reach(c, how, number) {
    const d = num(number || (c.p && c.p[0]) || '');
    if (!d) { toast('No number for ' + c.n); return 'No number for ' + c.n; }
    if (how === 'text') { T.sms(d); return 'Texting ' + c.n; }
    if (real && !T.has('call')) waitPerm('call', () => T.call(d)); else T.call(d);
    return 'Calling ' + c.n;
  }
  function findAndReach(q, how) {
    q = String(q || '').trim().replace(/^(?:the\s+)?(?:phone\s+|mobile\s+)?(?:number|no\.?)\s+(?=[\d+(])/i, '');
    if (/^[\d\s+*#()-]{3,}$/.test(q)) { const d = num(q); if (how === 'text') { T.sms(d); return 'Texting ' + d; } if (real && !T.has('call')) { waitPerm('call', () => T.call(d)); return 'Calling ' + d; } T.call(d); return 'Calling ' + d; }
    if (!T.has('contacts')) { waitPerm('contacts', () => findAndReach(q, how)); return 'Allow contacts first'; }
    const list = (T.contacts() || []).filter(c => c.p && c.p.length), F = window.NFuzzy;
    const d = F ? F.decide(q, list) : { act: 'none', list: [] };
    if (d.act === 'call') return reach(d.list[0].c, how);
    if (d.act === 'ask') { choose(d.list.map(x => x.c), how); return 'Which one?'; }
    toast('No contact like “' + q + '”'); sayOut('I could not find ' + q); return 'No contact like “' + q + '”';
  }
  const callName = q => findAndReach(q, 'call'), textName = q => findAndReach(q, 'text');

  let pickEl = null;
  function closePick() { if (pickEl) { pickEl.remove(); pickEl = null; } try { if (VX().isOn && VX().isOn()) VX().stop(); } catch (e) {} }
  function choose(cands, how) {
    closePick(); const verb = how === 'text' ? 'Message' : 'Call';
    const el = pickEl = document.createElement('div'); el.className = 'vpick';
    el.innerHTML = `<div class="vp-card"><div class="eyebrow">${verb} · did you mean…</div><div class="vp-list">${cands.map((c, i) => `<button class="vp-row" data-i="${i}"><span class="vp-n">${i + 1}</span><span class="vp-t">${esc(c.n)}<small>${esc(c.p[0])}${c.p.length > 1 ? ' +' + (c.p.length - 1) : ''}</small></span></button>`).join('')}</div><div class="vp-hint">Say “yes”, “first”, “second” or “cancel”</div><button class="abtn" id="vp-x">Cancel</button></div>`;
    document.body.appendChild(el);
    el.onclick = e => { const b = e.target.closest('.vp-row'); if (b) { const c = cands[+b.dataset.i]; closePick(); toast(reach(c, how)); } else if (e.target === el || e.target.id === 'vp-x') closePick(); };
    const q = cands.length === 1 ? `Did you mean ${cands[0].n}?` : `Did you mean ${cands[0].n}, or ${cands[1].n}?`;
    sayOut(q);
    setTimeout(() => listenPick(cands, how), 900 + q.length * 60);
  }
  function listenPick(cands, how) {
    if (!pickEl || !VX().available().ok) return;
    const take = i => { const c = cands[i]; closePick(); if (c) { const r = reach(c, how); toast(r); sayOut(r); } };
    VX().listen({
      cont: false,
      final: t => {
        const s = String(t || '').toLowerCase();
        if (/\b(cancel|stop|never ?mind|forget it|none|no one)\b/.test(s)) { closePick(); sayOut('Okay'); return; }
        if (/\b(no|nope|nah)\b/.test(s) && cands.length === 1) { closePick(); sayOut('Okay'); return; }
        if (/\b(2|two|second|2nd)\b/.test(s)) return take(1); if (/\b(3|three|third|3rd)\b/.test(s)) return take(2); if (/\b(4|four|fourth|4th)\b/.test(s)) return take(3);
        if (/\b(1|one|first|1st|yes|yeah|yep|yup|correct|right|sure|ok|okay|that one|call|him|her)\b/.test(s)) return take(0);
        const F = window.NFuzzy; if (F) { const d = F.decide(s, cands); if (d.act === 'call') return take(cands.indexOf(d.list[0].c)); }
        setTimeout(() => { if (pickEl) listenPick(cands, how); }, 400);                      // didn't understand: listen once more
      },
      error: () => {}, end: () => {}
    });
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

  window.NApps = { addNote, voiceNote, callName, textName, _tx: tx, render(id) { ({ aphone: phone, acontacts: contacts, anotes: notesList, arec: recorder })[id](); }, leave(id) { if (id === 'arec') { if (recOn) toggle(); T.stopPlay(); clearInterval(piv); pl = ''; } if (id === 'anotes') { stopRec(); NA.stopPlay(); clearInterval(npiv); } if (id === 'anotes' && cur) { /* notes autosave on input */ } if (id === 'acontacts') { const s = $('#acard'); if (s) s.remove(); } if (id === 'aphone') dial = ''; } };
})();
