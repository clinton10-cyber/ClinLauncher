/* Ink Run: a tiny one-button game drawn like an e-ink screen (1-bit, chunky pixels, no smooth fades).
   Tap / press space to jump. Colours follow the launcher theme. Best score is kept on the phone. */
(function () {
  'use strict';
  const W = 120, H = 80, GY = 62;                 /* low-res playfield, scaled up crisply */
  let cv, cx, raf = 0, last = 0, acc = 0, st = null, hi = 0, running = false, colPaper = '#f1efe8', colInk = '#121212';
  try { hi = +localStorage.getItem('ink.hi') || 0; } catch (e) {}

  function fresh() { return { y: GY, vy: 0, air: false, obs: [], t: 0, speed: 52, score: 0, over: false, started: false, gap: 60, cloud: [{ x: 30, y: 14 }, { x: 90, y: 26 }], step: 0 }; }
  function colours() { const s = getComputedStyle(document.documentElement); colPaper = s.getPropertyValue('--paper').trim() || colPaper; colInk = s.getPropertyValue('--ink').trim() || colInk; }

  function jump() {
    if (!st) return;
    if (st.over) { if (st.t > 0.5) { st = fresh(); st.started = true; jumpNow(); } return; }
    if (!st.started) st.started = true;
    jumpNow();
  }
  function jumpNow() { if (!st.air) { st.vy = -150; st.air = true; } }

  function spawn() {
    const r = Math.random(), o = { x: W + 4 };
    if (r < 0.55) { o.w = 6 + (Math.random() * 3 | 0); o.h = 8 + (Math.random() * 8 | 0); o.k = 'b'; o.y = GY - o.h; }
    else if (r < 0.8) { o.w = 14; o.h = 8; o.k = 'w'; o.y = GY - 26 - (Math.random() * 6 | 0); }     /* flying: jump under it */
    else { o.w = 4; o.h = 12; o.k = 'b'; o.y = GY - 12; o.twin = true; }
    st.obs.push(o); if (o.twin) st.obs.push({ x: o.x + 8, w: 4, h: 18, k: 'b', y: GY - 18 });
    st.gap = 52 + Math.random() * 46 + st.speed * 0.25;
  }

  function update(dt) {
    if (!st.started) return;
    if (st.over) { st.t += dt; return; }
    st.t += dt; st.step += dt * st.speed;
    st.speed = Math.min(130, 52 + st.t * 2.2);
    st.vy += 520 * dt; st.y += st.vy * dt;
    if (st.y >= GY) { st.y = GY; st.vy = 0; st.air = false; }
    st.score = Math.floor(st.t * 10);
    st.gap -= st.speed * dt;
    if (st.gap <= 0) spawn();
    st.obs.forEach(o => { o.x -= st.speed * dt; });
    st.obs = st.obs.filter(o => o.x + o.w > -2);
    st.cloud.forEach(c => { c.x -= st.speed * dt * 0.2; if (c.x < -16) { c.x = W + 6; c.y = 8 + (Math.random() * 22 | 0); } });
    /* hit-box slightly forgiving */
    const px = 14, pw = 8, py = st.y - 10, ph = 10;
    for (const o of st.obs) if (px + pw - 1 > o.x + 1 && px + 1 < o.x + o.w - 1 && py + ph - 1 > o.y + 1 && py + 1 < o.y + o.h - 1) { st.over = true; st.t = 0; if (st.score > hi) { hi = st.score; try { localStorage.setItem('ink.hi', hi); } catch (e) {} } try { Native.haptic(); } catch (e) {} break; }
  }

  const R = (x, y, w, h) => cx.fillRect(Math.round(x), Math.round(y), w, h);
  /* 3x5 pixel font so text stays razor sharp at this resolution */
  const GL = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', Y: '101101010010010', ' ': '000000000000000' };
  function T(str, x, y, a) {
    str = String(str); const w = str.length * 4 - 1; let cx0 = Math.round(x) - (a === 'right' ? w : a === 'center' ? Math.floor(w / 2) : 0);
    for (const ch of str) { const g = GL[ch] || GL[' ']; for (let i = 0; i < 15; i++) if (g[i] === '1') cx.fillRect(cx0 + (i % 3), Math.round(y) - 5 + ((i / 3) | 0), 1, 1); cx0 += 4; }
  }
  function draw() {
    cx.fillStyle = colPaper; cx.fillRect(0, 0, W, H); cx.fillStyle = colInk;
    st.cloud.forEach(c => { R(c.x, c.y, 10, 2); R(c.x + 2, c.y - 2, 6, 2); });
    /* ground: line plus dithered speckle that scrolls */
    R(0, GY + 1, W, 1);
    for (let i = 0; i < 22; i++) { const gx = ((i * 11 - st.step) % (W + 11) + W + 11) % (W + 11) - 4; R(gx, GY + 4 + (i * 7) % 9, 1 + (i % 3 === 0 ? 2 : 0), 1); }
    /* obstacles */
    st.obs.forEach(o => {
      if (o.k === 'w') { R(o.x + 3, o.y + 3, 8, 2); const f = Math.floor(st.t * 8) % 2; R(o.x, o.y + (f ? 1 : 4), 4, 2); R(o.x + 10, o.y + (f ? 1 : 4), 4, 2); R(o.x + 11, o.y + 2, 3, 1); }
      else { R(o.x, o.y, o.w, o.h); cx.fillStyle = colPaper; R(o.x + 1, o.y + 2, 1, o.h - 4); cx.fillStyle = colInk; }
    });
    /* the ink blot: a solid square with eye and two legs that swap while running */
    const x = 14, y = st.y;
    R(x, y - 10, 8, 8); cx.fillStyle = colPaper; R(x + 5, y - 8, 2, 2); cx.fillStyle = colInk;
    if (st.air || st.over) { R(x + 1, y - 2, 2, 2); R(x + 5, y - 2, 2, 2); }
    else { const f = Math.floor(st.step / 4) % 2; R(x + 1, y - 2, 2, f ? 2 : 1); R(x + 5, y - 2, 2, f ? 1 : 2); }
    T(String(st.score).padStart(5, '0'), W - 3, 9, 'right');
    T('HI ' + String(hi).padStart(5, '0'), W - 3, 18, 'right');
    if (!st.started) { T('INK RUN', W / 2, 30, 'center'); T('TAP TO JUMP', W / 2, 42, 'center'); }
    if (st.over) { R(W / 2 - 31, 24, 62, 24); cx.fillStyle = colPaper; R(W / 2 - 30, 25, 60, 22); cx.fillStyle = colInk; T('GAME OVER', W / 2, 34, 'center'); T('TAP TO RETRY', W / 2, 44, 'center'); }
  }

  /* fixed 30 steps a second, like a slow-refresh panel */
  function frame(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts; acc += dt;
    const stepT = 1 / 30; let n = 0;
    while (acc >= stepT && n < 4) { update(stepT); acc -= stepT; n++; }
    draw();
  }

  window.Ink = {
    start() {
      cv = document.getElementById('ink-cv'); if (!cv) return;
      cx = cv.getContext('2d'); cv.width = W; cv.height = H; cx.imageSmoothingEnabled = false;
      colours(); st = fresh(); running = true; last = performance.now(); acc = 0;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
      if (!cv._b) {
        cv._b = 1;
        const on = e => { e.preventDefault(); jump(); };
        cv.addEventListener('pointerdown', on);
        const stage = document.getElementById('ink-stage'); if (stage) stage.addEventListener('pointerdown', e => { if (e.target !== cv) { e.preventDefault(); jump(); } });
        window.addEventListener('keydown', e => { if (running && (e.code === 'Space' || e.key === 'ArrowUp')) { e.preventDefault(); jump(); } });
      }
    },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
})();
