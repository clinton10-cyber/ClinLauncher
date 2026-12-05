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

  const Kb = window.Kb = { enabled: () => true };

  function keyHTML(k) {
    let cls = 'k', label = LBL[k] || k;
    if (k === 'space') cls += ' w4 sp'; else if (k === 'shift' || k === 'bksp') cls += ' w15 fn';
    else if (k === 'sym' || k === 'abc' || k === 'more') cls += ' w16 fn';
    else if (k === 'enter') { if (t && t.tagName === 'TEXTAREA') { cls += ' w16 fn'; label = '↵'; } else { cls += ' w16 go'; label = (t && t.dataset.enter) || 'go'; } }
    if (k === 'shift' && shift) cls += ' on';
    if (page === 'abc' && k.length === 1 && shift) label = k.toUpperCase();
    return `<button class="${cls}" data-k="${k}">${label.replace(/&/, '&amp;').replace(/</, '&lt;')}</button>`;
  }
  function render() {
    el.innerHTML = `<div class="kt"><span class="kbrand">Clinton Tech · Keyboard</span><button data-k="paste">PASTE</button><button data-k="hide" aria-label="Hide keyboard">${ico('down')}</button></div>` +
      R[page].map(r => `<div class="kr">${r.map(keyHTML).join('')}</div>`).join('');
  }

  function insert(s) {
    if (!t) return; const a = t.selectionStart == null ? t.value.length : t.selectionStart, b = t.selectionEnd == null ? a : t.selectionEnd;
    t.setRangeText(s, a, b, 'end'); t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function back() {
    if (!t) return; const a = t.selectionStart, b = t.selectionEnd;
    if (a !== b) t.setRangeText('', a, b, 'end'); else if (a > 0) t.setRangeText('', a - 1, a, 'end'); else return;
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function press(k) {
    try { Native.haptic(); } catch (e) {}
    switch (k) {
      case 'shift': { const n = Date.now(); shift = (n - lastShift < 350) ? 2 : (shift ? 0 : 1); lastShift = n; render(); return; }
      case 'sym': case 'abc': case 'more': page = k; render(); return;
      case 'bksp': back(); return;
      case 'space': insert(' '); return;
      case 'comma': insert(','); return;
      case 'dot': insert('.'); return;
      case 'hide': hide(); return;
      case 'paste': { let c = ''; try { c = Native.getClipboard ? Native.getClipboard() : ''; } catch (e) {} if (c) insert(c.replace(/[\r\n]+/g, ' ').trim()); return; }
      case 'enter': { if (t && t.tagName === 'TEXTAREA') { insert('\n'); return; } const x = t; if (x) x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); hide(); return; }
      default:
        insert(page === 'abc' && shift ? k.toUpperCase() : k);
        if (page === 'abc' && shift === 1) { shift = 0; render(); }
    }
  }

  function show(inp) {
    t = inp; startVal = inp.value; page = 'abc'; shift = inp.dataset.cap === '1' && !inp.value ? 1 : 0;
    render(); el.classList.add('open'); body.classList.add('kb');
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

  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const b = e.target.closest('[data-k]'); if (!b) return;
    b.classList.add('dn'); press(b.dataset.k); if (b.dataset.k === 'bksp') startRep();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, e => {
    stopRep(); const b = e.target.closest && e.target.closest('.dn'); if (b) b.classList.remove('dn'); else el.querySelectorAll('.dn').forEach(x => x.classList.remove('dn'));
  }));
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
