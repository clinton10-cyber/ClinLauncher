/* Voice: offline speech-to-text (Android on-device recogniser) + a local command parser.
   window.NVoice.listen({cont, partial, final, end, error})  -> live transcription
   window.NVoice.run(text)                                   -> "open camera", "call mum", "note buy milk"… */
(function () {
  const N = window.Native, P = window.ClinPhone || null;
  const native = !!(N && N.real && N.voiceStart);
  const WSR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let cb = null, on = false, wsr = null, polling = null, mode = '';
  const hasMic = () => !P || P.has('mic');
  const toast = m => { try { window.toast(m); } catch (e) {} };

  const MSG = {
    nolang: 'This phone has no speech pack for your language. Install Google voice typing and download your language, then try again.',
    offline: 'Speech needs the internet or an offline pack. Connect, then try again.',
    perm: 'Microphone permission is off. Allow it for ClinLauncher in app permissions.',
    nospeech: 'Didn’t catch that. Try again.',
    busy: 'Speech engine is busy. Try again.',
    unavailable: 'Speech recognition is not available on this phone.',
    fail: 'Speech recognition failed. Try again.'
  };

  function ensureMic(go, fail) {
    if (hasMic()) return go();
    try { P.ask('mic'); } catch (e) {}
    clearInterval(polling); let k = 0;
    polling = setInterval(() => { k++; if (hasMic()) { clearInterval(polling); go(); } else if (k > 60) { clearInterval(polling); fail && fail(); } }, 500);
  }
  function done(err) { const c = cb; on = false; cb = null; if (c) { if (err && c.error) c.error(err); if (c.end) c.end(); } }

  const V = {
    api: {}, mode: () => mode,
    available() { if (native) { try { return N.voiceInfo(); } catch (e) { return { ok: false, offline: false }; } } return { ok: !!WSR, offline: false }; },
    isOn: () => on,
    listen(o) {
      if (on) V.stop();
      cb = o || {}; on = true; mode = '';
      ensureMic(() => {
        if (!on) return;
        if (native) { try { N.voiceStart('', !!cb.cont); } catch (e) { done('unavailable'); } return; }
        if (!WSR) { toast(MSG.unavailable); done('unavailable'); return; }
        try {
          wsr = new WSR(); wsr.interimResults = true; wsr.continuous = !!cb.cont; wsr.lang = navigator.language || 'en-US';
          wsr.onresult = e => { let f = '', p = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; (r.isFinal ? (f += r[0].transcript) : (p += r[0].transcript)); } if (p && cb && cb.partial) cb.partial(p); if (f && cb && cb.final) cb.final(f); };
          wsr.onerror = e => { done(e.error === 'no-speech' ? 'nospeech' : e.error === 'not-allowed' ? 'perm' : 'fail'); };
          wsr.onend = () => { if (on) done(); };
          wsr.start();
        } catch (e) { done('fail'); }
      }, () => done('perm'));
    },
    stop() {
      if (!on) return;
      if (native) { try { N.voiceStop(); } catch (e) {} } else { try { wsr && wsr.stop(); } catch (e) {} }
      if (!native) done();
    },
    /* events pushed from Kotlin */
    _ev(t, x) {
      if (t === 'start') mode = x;
      else if (!cb && t !== 'end') return;
      else if (t === 'partial') cb.partial && cb.partial(x);
      else if (t === 'final') cb.final && cb.final(x);
      else if (t === 'error') done(x);
      else if (t === 'end') done();
    },
    msg: c => MSG[c] || MSG.fail,

    /* spoken punctuation + sentence case for dictation */
    fmt(t) {
      let s = String(t || '').trim(); if (!s) return '';
      s = s.replace(/\s+(comma)\b/gi, ',').replace(/\s+(full stop|period)\b/gi, '.').replace(/\s+(question mark)\b/gi, '?').replace(/\s+(exclamation (mark|point))\b/gi, '!')
        .replace(/\b(new line|next line)\b\s*/gi, '\n').replace(/\b(new paragraph)\b\s*/gi, '\n\n');
      return s.charAt(0).toUpperCase() + s.slice(1);
    },

    /* ---------------- commands (all local, no network) ---------------- */
    /* runs a command and speaks the result (call/ask prompts speak for themselves) */
    run(raw) {
      const r = V._run(raw);
      try { if (r && r !== 'Asking' && !/^(Which|Allow|No contact)/.test(r) && V.api.say) V.api.say(r); } catch (e) {}
      return r;
    },
    _run(raw) {
      const A = V.api; let s = String(raw || '').toLowerCase().replace(/[.,!?]+$/g, '').trim();
      s = s.replace(/^(hey|ok|okay)\s+(clin|clinton|launcher)[,\s]*/, '').replace(/^(please|can you|could you|will you)\s+/, '').replace(/\s+please$/, '').trim();
      if (!s) return null; let m;
      if (/^(go )?(home|close|close all|dismiss|exit|cancel)$/.test(s) || /^go back$/.test(s)) { A.closeAll(); return 'Home'; }
      if ((m = s.match(/^(?:take|make|write|add|create|save|new|start)\s+(?:a\s+)?(?:quick\s+)?note(?:\s+(?:that|to self|saying|says|about))?[:,]?\s*(.*)$/) || s.match(/^note(?:\s+(?:that|to self))?[:,]?\s*(.+)$/) || s.match(/^remember(?:\s+that)?\s+(.+)$/))) {
        const t = (m[1] || '').trim(); if (t) { A.addNote(V.fmt(t)); return 'Note saved'; }
        A.voiceNote(); return 'Voice note';
      }
      if (/^(voice note|dictate|dictation|record (?:a )?(?:voice )?note|start (?:a )?voice note)$/.test(s)) { A.voiceNote(); return 'Voice note'; }
      if ((m = s.match(/^(?:turn |switch )?(on|off)(?: the)? (?:torch|flash ?light|light)$/) || s.match(/^(?:turn |switch )?(?:the )?(?:torch|flash ?light) (on|off)$/) || s.match(/^(?:turn |switch )(?:the )?(?:torch|flash ?light|light) (on|off)$/))) { A.torch(m[1] === 'on'); return 'Torch ' + m[1]; }
      if (/^(?:torch|flash ?light)$/.test(s)) { A.torch(null); return 'Torch'; }
      if ((m = s.match(/^(?:turn |switch )?(on|off) do not disturb$/) || s.match(/^(?:turn |switch )?do not disturb (on|off)$/) || s.match(/^(?:turn |switch )(?:on|off)? ?(?:dnd|silent mode)$/))) { if (m[1]) { A.toggle('dnd', m[1] === 'on'); return 'Do not disturb ' + m[1]; } }
      if ((m = s.match(/^brightness\s+(up|down|max|min|\d{1,3})(?:\s*(?:%|percent))?$/) || s.match(/^(?:set )?brightness to\s+(\d{1,3})/))) { return A.brightness(m[1]); }
      if ((m = s.match(/^(?:(?:i )?(?:want|need|wanna) to |let'?s |go ahead and )?(?:call|dial|phone|ring|buzz|video call)\s+(?:to\s+)?(.+)$/) || s.match(/^give\s+(.+?)\s+a\s+(?:call|ring|buzz)$/) || s.match(/^(?:make a )?(?:phone )?call to (.+)$/))) return A.call(m[1].trim());
      if ((m = s.match(/^(?:text|sms|message|msg|send (?:a )?(?:text|message|sms) to|write to)\s+(.+?)(?:\s+(?:saying|that|to say|and say|with)\s+.+)?$/))) return A.text ? A.text(m[1].trim()) : 'Texting is unavailable';
      if ((m = s.match(/^(?:search|google|look up|search for|search the web for|web search)\s+(.+)$/))) { A.web(m[1].trim()); return 'Searching'; }
      if ((m = s.match(/^(?:open|launch|start|run|show(?: me)?|go to)\s+(?:the\s+)?(.+?)(?:\s+app)?$/))) {
        const t = m[1].trim(); const r = A.openApp(t); if (r) return r;
      }
      if (/^(take|snap)\s+(a\s+)?(photo|picture|selfie|video)$/.test(s) || /^(camera|record video)$/.test(s)) return A.openApp('camera');
      A.ask(raw.trim()); return 'Asking';
    }
  };
  window.NVoice = V;
})();
