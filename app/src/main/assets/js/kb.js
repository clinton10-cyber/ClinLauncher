/* Clin e-ink keyboard: an in-launcher keyboard for the launcher's own text fields.
   Fields opt in with data-kb and inputmode="none" so Android's keyboard stays away. */
(function () {
  const el = document.getElementById('kb'), body = document.body;
  const R = {
    abc: [['q','w','e','r','t','y','u','i','o','p'], ['a','s','d','f','g','h','j','k','l'], ['shift','z','x','c','v','b','n','m','bksp'], ['sym','comma','space','dot','enter']],
    sym: [['1','2','3','4','5','6','7','8','9','0'], ['@','#','$','_','&','-','+','(',')','/'], ['more','*','"',"'",':',';','!','?','bksp'], ['abc','comma','space','dot','enter']],
    more: [['~','`','|','{','}','[',']','<','>','='], ['%','^','\\','€','£','¥','•','°','±','÷'], ['sym','×','§','…','¡','¿','«','»','bksp'], ['abc','comma','space','dot','enter']],
  };
  const LBL = { shift: '⇧', bksp: '⌫', sym: '123', abc: 'ABC', more: '#+=', comma: ',', dot: '.', space: 'clinton tech' };
  let t = null, page = 'abc', shift = 0, startVal = '', lastShift = 0, rep = null, repT = null;
  let clipOpen = false, clips = [], pins = [], sugg = [];
  try { clips = JSON.parse(localStorage.getItem('kb.clips') || '[]') || []; pins = JSON.parse(localStorage.getItem('kb.pins') || '[]') || []; } catch (e) { clips = []; pins = []; }
  const saveClips = () => { try { localStorage.setItem('kb.clips', JSON.stringify(clips)); localStorage.setItem('kb.pins', JSON.stringify(pins)); } catch (e) {} };
  const NOLEARN = { key: 1, url: 1, code: 1, model: 1 };          /* never learn from secret/technical fields */
  const BASE = ('the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did said each tell does set three want air play small end put home read hand port large spell add even land here must big high such follow act why ask men change went light kind off need house picture try again animal point mother world near build self earth father head stand own page should country found answer school grow study still learn plant cover food sun four between state keep eye never last let thought city tree cross farm hard start might story saw far sea draw left late run while press close night real life few north open seem together next white children begin got walk example ease paper group always music those both mark often letter until mile river car feet care second book carry took science eat room friend began idea fish mountain stop once base hear horse cut sure watch color face wood main enough plain girl usual young ready above ever red list though feel talk bird soon body dog family direct pose leave song measure door product black short numeral class wind question happen complete ship area half rock order fire south problem piece told knew pass since top whole king space heard best hour better true during hundred five remember step early hold west ground interest reach fast verb sing listen six table travel less morning ten simple several vowel toward war lay against pattern slow center love person money serve appear road map rain rule govern pull cold notice voice unit power town fine certain fly fall lead cry dark machine note wait plan figure star box noun field rest correct able pound done beauty drive stood contain front teach week final gave green oh quick develop ocean warm free minute strong special mind behind clear tail produce fact street inch multiply nothing course stay wheel full force blue object decide surface deep moon island foot system busy test record boat common gold possible plane stead dry wonder laugh thousand ago ran check game shape equate miss brought heat snow tire bring yes distant fill east paint language among settings weather battery camera messages calendar notes music clock phone contacts browser gallery calculator maps whatsapp email hello thanks please sorry tomorrow today tonight meeting reminder alarm timer flashlight wifi bluetooth brightness volume').split(' ');
  let vocab = [], learned = {};
  /* 20k common words (dict.txt) so real words are not "corrected" and typos have somewhere to land */
  let dict = [], dictSet = new Set(), lastFix = null;
  try { fetch('dict.txt').then(r => r.ok ? r.text() : '').then(x => { dict = x.split('\n').filter(Boolean); dictSet = new Set(dict); }).catch(() => {}); } catch (e) {}
  const known = low => BASE.indexOf(low) >= 0 || (learned[low] || 0) >= 2 || dictSet.has(low) || vocab.indexOf(low) >= 0;
  try { learned = JSON.parse(localStorage.getItem('kb.learn') || '{}') || {}; } catch (e) { learned = {}; }
  function saveLearn() {
    const ks = Object.keys(learned); if (ks.length > 300) ks.sort((a, b) => learned[a] - learned[b]).slice(0, ks.length - 300).forEach(k => delete learned[k]);
    try { localStorage.setItem('kb.learn', JSON.stringify(learned)); } catch (e) {}
  }

  const Kb = window.Kb = { enabled: () => true };
  /* app.js hands over app names so they can be suggested */
  Object.defineProperty(Kb, 'vocab', { set(a) { vocab = []; (a || []).forEach(n => String(n).split(/[^A-Za-z']+/).forEach(w => { if (w.length > 2) vocab.push(w.toLowerCase()); })); } });

  function keyHTML(k) {
    let cls = 'k', label = LBL[k] || k;
    if (k === 'space') cls += ' w4 sp'; else if (k === 'shift' || k === 'bksp') cls += ' w15 fn';
    else if (k === 'sym' || k === 'abc' || k === 'more') cls += ' w16 fn';
    else if (k === 'enter') { if (t && t.tagName === 'TEXTAREA') { cls += ' w16 fn'; label = '↵'; } else { cls += ' w16 go'; label = (t && t.dataset.enter) || 'go'; } }
    if (k === 'shift' && shift) cls += ' on';
    if (page === 'abc' && k.length === 1 && shift) label = k.toUpperCase();
    const ea = x => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<button class="${cls}" data-k="${ea(k)}">${ea(label)}</button>`;
  }
  function render() {
    const body = clipOpen ? clipHTML() : R[page].map(r => `<div class="kr">${r.map(keyHTML).join('')}</div>`).join('');
    el.innerHTML = `<div class="kt"><span class="kbrand">Clinton Tech · Keyboard</span><button data-k="ai">AI</button><button data-k="clip"${clipOpen ? ' class="on"' : ''}>CLIP</button><button data-k="paste">PASTE</button><button data-k="hide" aria-label="Hide keyboard">${ico('down')}</button></div>` +
      (clipOpen ? '' : `<div class="ks">${suggHTML()}</div>`) + body;
  }

  /* ---- suggestions ---- */
  const esc2 = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  function prefixInfo() {
    if (!t) return { pre: '', start: 0 };
    const pos = t.selectionStart == null ? t.value.length : t.selectionStart, m = t.value.slice(0, pos).match(/[A-Za-z']+$/);
    return { pre: m ? m[0] : '', start: m ? pos - m[0].length : pos };
  }
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = [];
    for (let i = 0; i <= a.length; i++) d[i] = [i];
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function bestCorrection(low) {
    if (!low || low.length < 3) return '';
    const lim = low.length >= 6 ? 2 : 1;
    let best = '', bd = 9;
    const pool = Object.keys(learned).filter(w => learned[w] >= 2).concat(BASE, dict, vocab);
    for (const w of pool) {
      if (Math.abs(w.length - low.length) > lim) continue;
      if (w[0] !== low[0] && low.length < 5) continue;
      const x = dist(low, w);
      if (x && x < bd && x <= lim) { bd = x; best = w; }
    }
    return best;
  }
  function computeSugg() {
    const { pre } = prefixInfo(), low = pre.toLowerCase(), out = [];
    const add = w => { if (w && out.indexOf(w) < 0 && w !== low && out.length < 3) out.push(w); };
    if (!low) { Object.keys(learned).filter(w => learned[w] >= 2).sort((a, b) => learned[b] - learned[a]).slice(0, 3).forEach(add); }
    else {
      Object.keys(learned).filter(w => learned[w] >= 2 && w.startsWith(low)).sort((a, b) => learned[b] - learned[a]).forEach(add);
      vocab.filter(w => w.startsWith(low)).forEach(add);
      BASE.filter(w => w.startsWith(low)).sort((a, b) => a.length - b.length).forEach(add);
      for (let i = 0; i < dict.length && out.length < 3; i++) if (dict[i].startsWith(low)) add(dict[i]);
      if (out.length < 3) { const c = bestCorrection(low); if (c) add(c); }
    }
    const cap = pre && pre[0] !== pre[0].toLowerCase();
    sugg = out.map(w => cap ? w[0].toUpperCase() + w.slice(1) : w);
  }
  function suggHTML() {
    computeSugg();
    return [0, 1, 2].map(i => sugg[i] ? `<button class="sg" data-k="sg:${i}">${esc2(sugg[i])}</button>` : '<span class="sg e"></span>').join('');
  }
  function refreshSugg() { const s = el.querySelector('.ks'); if (s && !clipOpen) s.innerHTML = suggHTML(); }
  function applySugg(i) {
    const w = sugg[i]; if (!w || !t) return; const { start } = prefixInfo(), pos = t.selectionStart == null ? t.value.length : t.selectionStart;
    t.setRangeText(w + ' ', start, pos, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); learn(w, 2); refreshSugg();
  }
  function learn(w, n) {
    if (!t || NOLEARN[t.dataset.kb]) return; w = String(w).toLowerCase().replace(/^'+|'+$/g, '');
    if (w.length < 3 || w.length > 24) return; learned[w] = (learned[w] || 0) + (n || 1); saveLearn();
  }
  function learnPrev() { /* called right after a separator was typed */
    if (!t) return; const pos = t.selectionStart == null ? t.value.length : t.selectionStart, m = t.value.slice(0, pos - 1).match(/[A-Za-z']+$/); if (m) learn(m[0]);
  }

  /* ---- clipboard history: kept on the phone between sessions; pinned clips survive CLEAR ---- */
  function pullClip() {
    let c = ''; try { c = Native.getClipboard ? Native.getClipboard() : ''; } catch (e) {}
    c = String(c || '').trim(); if (!c || c.length > 4000) return;
    clips = [c].concat(clips.filter(x => x !== c)).slice(0, 40); saveClips();
  }
  function clipHTML() {
    pullClip();
    const all = pins.concat(clips.filter(x => !pins.includes(x)));
    const items = all.length ? all.map((c, i) => `<div class="cirow"><button class="ci" data-k="ci:${i}">${pins.includes(c) ? '★ ' : ''}${esc2(c.replace(/\s+/g, ' ').slice(0, 90))}</button><button class="cp" data-k="cp:${i}" aria-label="Pin">${pins.includes(c) ? '★' : '☆'}</button><button class="cp" data-k="cx:${i}" aria-label="Delete">✕</button></div>`).join('') : '<div class="ce">Nothing copied yet</div>';
    return `<div class="kclip">${items}</div><div class="kr kcb"><button class="k fn" data-k="clipback">ABC</button><button class="k fn" data-k="clipclear">CLEAR</button></div>`;
  }
  const clipAll = () => pins.concat(clips.filter(x => !pins.includes(x)));
  function setClipOpen(v) { clipOpen = v; render(); document.documentElement.style.setProperty('--kbh', el.offsetHeight + 'px'); }

  function autocorrectWord() {
    if (!t || NOLEARN[t.dataset.kb]) return null;
    const { pre, start } = prefixInfo();
    if (!pre || pre.length < 3 || pre.indexOf("'") >= 0) return null;
    const low = pre.toLowerCase();
    if (known(low)) return null;
    if (/[A-Z]/.test(pre.slice(1))) return null;
    const cap = pre[0] !== pre[0].toLowerCase();
    if (cap) { const before = t.value.slice(0, start).trimEnd(); if (before && !/[.!?\n]$/.test(before)) return null; }   /* a name in the middle of a sentence */
    const c = bestCorrection(low); if (!c) return null;
    const w = cap ? c[0].toUpperCase() + c.slice(1) : c;
    const pos = t.selectionStart == null ? t.value.length : t.selectionStart;
    t.setRangeText(w, start, pos, 'end');
    learn(w);
    return { orig: pre, fixed: w, start };
  }
  function insert(s) {
    if (!t) return;
    const sep = /^[ ,.\n!?;:)]$/.test(s);
    lastFix = null;
    const fix = sep ? autocorrectWord() : null;
    const a = t.selectionStart == null ? t.value.length : t.selectionStart, b = t.selectionEnd == null ? a : t.selectionEnd;
    t.setRangeText(s, a, b, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); if (sep) learnPrev(); refreshSugg();
    if (fix) lastFix = { orig: fix.orig, fixed: fix.fixed, start: fix.start, sep: s, end: t.selectionStart };
  }
  function back() {
    if (!t) return;
    const f = lastFix; lastFix = null;
    if (f && t.selectionStart === f.end && t.selectionEnd === f.end && t.value.slice(f.start, f.end) === f.fixed + f.sep) {
      /* backspace right after an autocorrect puts back exactly what you typed, and it is not corrected again */
      t.setRangeText(f.orig, f.start, f.end, 'end'); learn(f.orig, 2);
      t.dispatchEvent(new Event('input', { bubbles: true })); refreshSugg(); return;
    }
    const a = t.selectionStart, b = t.selectionEnd;
    if (a !== b) t.setRangeText('', a, b, 'end'); else if (a > 0) t.setRangeText('', a - 1, a, 'end'); else return;
    t.dispatchEvent(new Event('input', { bubbles: true })); refreshSugg();
  }

  function enhance() {
    if (!t) return;
    const text = (t.value || '').trim();
    if (!text) return;
    if (!(window.Native && Native.hasAI && Native.hasAI())) {
      try { if (window.toast) toast('Add an AI key in Profile › AI providers'); } catch (e) {}
      return;
    }
    const id = 'enh' + Date.now();
    const sys = 'You are a concise writing helper for a phone keyboard. Rewrite the user text in clear, natural English. Fix grammar and spelling. Keep the same meaning and roughly the same length. No quotes, no markdown, no preamble — reply with only the improved text.';
    try {
      if (window.aiRaw) {
        window.aiRaw(sys, text, 400).then(r => {
          if (r && r.ok && r.text) {
            t.value = r.text.trim();
            t.dispatchEvent(new Event('input', { bubbles: true }));
            try { if (window.toast) toast('Enhanced'); } catch (e) {}
          } else {
            try { if (window.toast) toast('Could not enhance'); } catch (e) {}
          }
        });
        try { if (window.toast) toast('Enhancing…'); } catch (e) {}
      }
    } catch (e) {}
  }
  function press(k) {
    try { Native.haptic(); Native.keyClick && Native.keyClick(k === 'space' ? 1 : k === 'bksp' ? 2 : k === 'enter' ? 3 : 0); } catch (e) {}
    switch (k) {
      case 'shift': { const n = Date.now(); shift = (n - lastShift < 350) ? 2 : (shift ? 0 : 1); lastShift = n; render(); return; }
      case 'sym': case 'abc': case 'more': page = k; render(); return;
      case 'bksp': back(); return;
      case 'space': insert(' '); return;
      case 'comma': insert(','); return;
      case 'dot': insert('.'); return;
      case 'hide': hide(); return;
      case 'ai': enhance(); return;
      case 'clip': setClipOpen(!clipOpen); return;
      case 'clipback': setClipOpen(false); return;
      case 'clipclear': clips = clips.filter(x => pins.includes(x)); saveClips(); render(); return;
      case 'paste': { let c = ''; try { c = Native.getClipboard ? Native.getClipboard() : ''; } catch (e) {} if (c) insert(c.replace(/[\r\n]+/g, ' ').trim()); return; }
      case 'enter': { if (t && t.tagName === 'TEXTAREA') { insert('\n'); return; } const x = t; if (x) x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); if (!(x && x.dataset.keep)) hide(); return; }
      default:
        if (k.startsWith('sg:')) { applySugg(+k.slice(3)); return; }
        if (k.startsWith('cp:')) { const c = clipAll()[+k.slice(3)]; if (c) { pins = pins.includes(c) ? pins.filter(x => x !== c) : [c].concat(pins).slice(0, 20); if (!clips.includes(c)) clips.unshift(c); saveClips(); render(); } return; }
        if (k.startsWith('cx:')) { const c = clipAll()[+k.slice(3)]; if (c) { clips = clips.filter(x => x !== c); pins = pins.filter(x => x !== c); saveClips(); render(); } return; }
        if (k.startsWith('ci:')) { const c = clipAll()[+k.slice(3)]; if (c) { insert(c.replace(/[\r\n]+/g, ' ').trim()); setClipOpen(false); } return; }
        insert(page === 'abc' && shift ? k.toUpperCase() : k);
        if (page === 'abc' && shift === 1) { shift = 0; render(); }
    }
  }

  function show(inp) {
    t = inp; startVal = inp.value; page = 'abc'; clipOpen = false; shift = inp.dataset.cap === '1' && !inp.value ? 1 : 0;
    pullClip(); render(); el.classList.add('open'); body.classList.add('kb');
    document.documentElement.style.setProperty('--kbh', el.offsetHeight + 'px');
    setTimeout(() => { try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 120);
  }
  function hide() {
    stopRep(); const x = t; t = null; el.classList.remove('open'); body.classList.remove('kb');
    if (x) { if (x.value !== startVal) x.dispatchEvent(new Event('change', { bubbles: true })); x.blur(); }
  }
  Kb.hide = hide;

  function startRep() { repT = setTimeout(() => { rep = setInterval(() => press('bksp'), 65); }, 380); }
  function stopRep() { clearTimeout(repT); clearInterval(rep); rep = null; }

  /* long-press a key for accents and related symbols */
  const ALT = { a: 'àáâäãåā', e: 'èéêëēę', i: 'ìíîïī', o: 'òóôöõøō', u: 'ùúûüū', y: 'ýÿ', c: 'çćč', n: 'ñń', s: 'ßśš', z: 'žźż', l: 'ł', d: 'ð', t: 'þ',
    1: '¹½⅓¼', 2: '²⅔', 3: '³¾', 4: '⁴', 5: '⁵', 0: '°∅ⁿ', '.': ',?!:;…', ',': ';:', '-': '_–—•', '/': '\\|', "'": '`´‘’', '"': '“”„«»', '?': '¿', '!': '¡',
    '$': '€£¥¢₦', '&': '§¶', '(': '[{<', ')': ']}>', '+': '±×÷=', '*': '†‡★', '#': '№', '%': '‰', '=': '≠≈≤≥', '_': '‾', ':': ';', '<': '≤«', '>': '≥»', '@': '©®™', '~': '≈', '€': '£¥¢₦$' };
  let cur = null, lpT = null, altEl = null, altSel = 0;
  const altsOf = k => { const a = ALT[k.toLowerCase()]; return !a ? '' : (page === 'abc' && shift ? a.toUpperCase() : a); };
  function hideAlt() { if (altEl) { altEl.remove(); altEl = null; } }
  function altPick(x) {
    if (!altEl) return; const kids = [...altEl.children]; let best = 0, bd = 1e9;
    kids.forEach((c, i) => { const r = c.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2)); if (d < bd) { bd = d; best = i; } });
    altSel = best; kids.forEach((c, i) => c.classList.toggle('on', i === best));
  }
  function showAlt(b, a, x) {
    hideAlt(); altEl = document.createElement('div'); altEl.id = 'kalt';
    altEl.innerHTML = [...a].map(c => '<i>' + c.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</i>').join('');
    document.body.appendChild(altEl);
    const r = b.getBoundingClientRect(), w = altEl.offsetWidth, left = Math.max(4, Math.min(innerWidth - w - 4, r.left + r.width / 2 - w / 2));
    altEl.style.left = left + 'px'; altEl.style.top = Math.max(4, r.top - altEl.offsetHeight - 8) + 'px'; altPick(x);
  }
  function endKey(commit) {
    clearTimeout(lpT); lpT = null; const c = cur; cur = null; stopRep();
    el.querySelectorAll('.dn').forEach(x => x.classList.remove('dn'));
    if (!c) { hideAlt(); return; }
    if (altEl) { const ch = altEl.children[altSel] && altEl.children[altSel].textContent; hideAlt(); if (commit && ch) { insert(ch); if (page === 'abc' && shift === 1) { shift = 0; render(); } } }
    else if (commit && !c.fired) press(c.k);
  }
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k; b.classList.add('dn');
    if (k.length === 1 && altsOf(k)) { cur = { b, k, fired: false }; const x = e.clientX; lpT = setTimeout(() => { if (!cur) return; cur.fired = true; try { Native.haptic(); } catch (er) {} showAlt(b, altsOf(k), x); }, 380); return; }
    press(k); if (k === 'bksp') startRep();
  });
  el.addEventListener('pointermove', e => { if (altEl) altPick(e.clientX); });
  el.addEventListener('pointerup', () => endKey(true));
  ['pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => endKey(false)));
  el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });

  document.addEventListener('focusin', e => {
    const inp = e.target; if (!inp.matches || !inp.matches('input[data-kb],textarea[data-kb]')) return;
    const on = Kb.enabled(), has = inp.getAttribute('inputmode') === 'none';
    if (on !== has) { // flip the field's mode, then re-focus so Android picks it up
      if (on) inp.setAttribute('inputmode', 'none'); else inp.removeAttribute('inputmode');
      inp.blur(); setTimeout(() => inp.focus(), 40); return;
    }
    if (on) show(inp);
  });
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement; if (t && !(a && a.matches && a.matches('input[data-kb],textarea[data-kb]'))) hide();
  }, 90));
})();
