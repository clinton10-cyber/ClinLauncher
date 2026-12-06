/* Ink Games: five tiny one-thumb games drawn like an e-ink screen (1-bit, chunky pixels, no smooth fades).
   Ink Run, Ink Flap, Ink Snake, Ink Bricks, Ink Pairs. Colours follow the launcher theme; best scores stay on the phone. */
(function () {
  'use strict';
  let cv, cx, raf = 0, last = 0, acc = 0, running = false, cur = null, g = null, colPaper = '#f1efe8', colInk = '#121212';
  const hiOf = id => { try { return +localStorage.getItem(id === 'run' ? 'ink.hi' : 'ink.hi.' + id) || 0; } catch (e) { return 0; } };
  const setHi = (id, v) => { try { localStorage.setItem(id === 'run' ? 'ink.hi' : 'ink.hi.' + id, v); } catch (e) {} };
  const buzz = () => { try { Native.haptic(); } catch (e) {} };
  const rnd = n => Math.random() * n | 0;
  const R = (x, y, w, h) => cx.fillRect(Math.round(x), Math.round(y), w, h);
  const clearR = (x, y, w, h) => { cx.fillStyle = colPaper; R(x, y, w, h); cx.fillStyle = colInk; };
  /* 3x5 pixel font so text stays razor sharp at this resolution */
  const GL = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', Y: '101101010010010', ' ': '000000000000000', F: '111100110100100', X: '101101010101101', Z: '111001010100111', '-': '000000111000000', ':': '000010000010000', '.': '000000000000010' };
  function T(str, x, y, a) {
    str = String(str); const w = str.length * 4 - 1; let cx0 = Math.round(x) - (a === 'right' ? w : a === 'center' ? Math.floor(w / 2) : 0);
    for (const ch of str) { const g = GL[ch] || GL[' ']; for (let i = 0; i < 15; i++) if (g[i] === '1') cx.fillRect(cx0 + (i % 3), Math.round(y) - 5 + ((i / 3) | 0), 1, 1); cx0 += 4; }
  }

  const num = (n, l) => String(n).padStart(l || 5, '0');
  function box(W, text1, text2) { const w = Math.max(text1.length, text2.length) * 4 + 6; R(W / 2 - w / 2, 24, w, 24); clearR(W / 2 - w / 2 + 1, 25, w - 2, 22); T(text1, W / 2, 34, 'center'); T(text2, W / 2, 44, 'center'); }
  function hud(W, score, id) { T(num(score), W - 3, 9, 'right'); T('HI ' + num(Math.max(g.hi, score)), W - 3, 18, 'right'); }
  function finish(score) { g.over = true; g.t = 0; if (score > g.hi) { g.hi = score; setHi(cur.id, score); } buzz(); }

  /* ============ 1. INK RUN: tap to jump over blocks, under birds ============ */
  const run = {
    id: 'run', name: 'Ink Run', desc: 'Tap to jump', w: 120, h: 80,
    init() {
      Object.assign(g, { y: 62, vy: 0, air: false, obs: [], speed: 52, gap: 60, cloud: [{ x: 30, y: 14 }, { x: 90, y: 26 }], step: 0, score: 0 });
    },
    down() { if (g.over) { if (g.t > 0.5) restart(); return; } g.started = true; if (!g.air) { g.vy = -150; g.air = true; } },
    update(dt) {
      if (!g.started || g.over) { if (g.over) g.t += dt; return; }
      g.t += dt; g.step += dt * g.speed; g.speed = Math.min(130, 52 + g.t * 2.2);
      g.vy += 520 * dt; g.y += g.vy * dt; if (g.y >= 62) { g.y = 62; g.vy = 0; g.air = false; }
      g.score = Math.floor(g.t * 10); g.gap -= g.speed * dt;
      if (g.gap <= 0) {
        const r = Math.random(), o = { x: 124 };
        if (r < 0.55) { o.w = 6 + rnd(3); o.h = 8 + rnd(8); o.k = 'b'; o.y = 62 - o.h; }
        else if (r < 0.8) { o.w = 14; o.h = 8; o.k = 'w'; o.y = 36 - rnd(6); }
        else { o.w = 4; o.h = 12; o.k = 'b'; o.y = 50; g.obs.push({ x: o.x + 8, w: 4, h: 18, k: 'b', y: 44 }); }
        g.obs.push(o); g.gap = 52 + Math.random() * 46 + g.speed * 0.25;
      }
      g.obs.forEach(o => { o.x -= g.speed * dt; }); g.obs = g.obs.filter(o => o.x + o.w > -2);
      g.cloud.forEach(c => { c.x -= g.speed * dt * 0.2; if (c.x < -16) { c.x = 126; c.y = 8 + rnd(22); } });
      const px = 14, pw = 8, py = g.y - 10, ph = 10;
      for (const o of g.obs) if (px + pw - 1 > o.x + 1 && px + 1 < o.x + o.w - 1 && py + ph - 1 > o.y + 1 && py + 1 < o.y + o.h - 1) { finish(g.score); break; }
    },
    draw() {
      g.cloud.forEach(c => { R(c.x, c.y, 10, 2); R(c.x + 2, c.y - 2, 6, 2); });
      R(0, 63, 120, 1);
      for (let i = 0; i < 22; i++) { const gx = ((i * 11 - g.step) % 131 + 131) % 131 - 4; R(gx, 66 + (i * 7) % 9, 1 + (i % 3 === 0 ? 2 : 0), 1); }
      g.obs.forEach(o => {
        if (o.k === 'w') { R(o.x + 3, o.y + 3, 8, 2); const f = Math.floor(g.t * 8) % 2; R(o.x, o.y + (f ? 1 : 4), 4, 2); R(o.x + 10, o.y + (f ? 1 : 4), 4, 2); R(o.x + 11, o.y + 2, 3, 1); }
        else { R(o.x, o.y, o.w, o.h); clearR(o.x + 1, o.y + 2, 1, o.h - 4); }
      });
      const x = 14, y = g.y; R(x, y - 10, 8, 8); clearR(x + 5, y - 8, 2, 2);
      if (g.air || g.over) { R(x + 1, y - 2, 2, 2); R(x + 5, y - 2, 2, 2); } else { const f = Math.floor(g.step / 4) % 2; R(x + 1, y - 2, 2, f ? 2 : 1); R(x + 5, y - 2, 2, f ? 1 : 2); }
      hud(120, g.score);
      if (!g.started) { T('INK RUN', 60, 30, 'center'); T('TAP TO JUMP', 60, 42, 'center'); }
    },
  };

  /* ============ 2. INK FLAP: tap to flap through the gaps ============ */
  const flap = {
    id: 'flap', name: 'Ink Flap', desc: 'Tap to flap', w: 120, h: 80,
    init() { Object.assign(g, { y: 36, vy: 0, pipes: [], gap: 0, score: 0, step: 0, passed: 0 }); },
    down() { if (g.over) { if (g.t > 0.5) restart(); return; } g.started = true; g.vy = -105; },
    update(dt) {
      if (!g.started || g.over) { if (g.over) g.t += dt; else g.y = 36 + Math.sin(performance.now() / 260) * 3; return; }
      g.t += dt; g.vy += 330 * dt; g.y += g.vy * dt; g.step += dt * 40;
      g.gap -= 40 * dt;
      if (g.gap <= 0) { g.pipes.push({ x: 124, top: 12 + rnd(30), got: false }); g.gap = 52; }
      g.pipes.forEach(p => { p.x -= 40 * dt; if (!p.got && p.x + 8 < 22) { p.got = true; g.score++; } });
      g.pipes = g.pipes.filter(p => p.x > -12);
      if (g.y > 74 || g.y < 0) finish(g.score);
      for (const p of g.pipes) if (22 + 6 > p.x && 22 - 2 < p.x + 10 && (g.y - 3 < p.top || g.y + 3 > p.top + 26)) { finish(g.score); break; }
    },
    draw() {
      R(0, 77, 120, 1); for (let i = 0; i < 12; i++) R(((i * 11 - g.step) % 131 + 131) % 131 - 4, 78 + (i % 2), 3, 1);
      g.pipes.forEach(p => { R(p.x, 0, 10, p.top); R(p.x - 1, p.top - 3, 12, 3); R(p.x, p.top + 26, 10, 77 - p.top - 26); R(p.x - 1, p.top + 26, 12, 3); clearR(p.x + 2, 0, 1, p.top - 3); clearR(p.x + 2, p.top + 30, 1, 46 - p.top); });
      const y = Math.round(g.y); R(19, y - 3, 7, 6); clearR(23, y - 2, 2, 2); R(26, y - 1, 2, 2); const w = g.started && Math.floor(performance.now() / 140) % 2; R(17, y + (w ? -3 : 1), 4, 2);
      T(num(g.score, 3), 60, 9, 'center'); T('HI ' + num(Math.max(g.hi, g.score), 3), 117, 9, 'right');
      if (!g.started) { T('INK FLAP', 60, 30, 'center'); T('TAP TO FLAP', 60, 44, 'center'); }
    },
  };

  /* ============ 3. INK SNAKE: tap left / right half to turn ============ */
  const COLS = 20, ROWS = 13, C = 6;
  const snake = {
    id: 'snake', name: 'Ink Snake', desc: 'Tap left or right to turn', w: 120, h: 80,
    init() { Object.assign(g, { body: [{ x: 6, y: 6 }, { x: 5, y: 6 }, { x: 4, y: 6 }], dir: 0, next: 0, tick: 0, food: null, score: 0, turns: [] }); snake.food(); },
    food() { let f; do { f = { x: rnd(COLS), y: rnd(ROWS) }; } while (g.body.some(b => b.x === f.x && b.y === f.y)); g.food = f; },
    down(x) {
      if (g.over) { if (g.t > 0.5) restart(); return; }
      if (!g.started) g.started = true;
      g.turns.push(x < 60 ? -1 : 1); if (g.turns.length > 2) g.turns.shift();     /* left = anticlockwise, right = clockwise, relative to the snake */
    },
    update(dt) {
      if (!g.started || g.over) { if (g.over) g.t += dt; return; }
      g.t += dt; g.tick += dt; const iv = Math.max(0.07, 0.2 - g.score * 0.004);
      if (g.tick < iv) return; g.tick = 0;
      if (g.turns.length) g.dir = (g.dir + g.turns.shift() + 4) % 4;
      const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][g.dir], h = g.body[0], n = { x: h.x + d[0], y: h.y + d[1] };
      if (n.x < 0 || n.y < 0 || n.x >= COLS || n.y >= ROWS || g.body.some(b => b.x === n.x && b.y === n.y)) { finish(g.score); return; }
      g.body.unshift(n);
      if (n.x === g.food.x && n.y === g.food.y) { g.score++; snake.food(); buzz(); } else g.body.pop();
    },
    draw() {
      for (let i = 0; i <= COLS; i++) for (let j = 0; j <= ROWS; j++) R(i * C, j * C, 1, 1);               /* dotted grid */
      R(g.food.x * C + 1, g.food.y * C + 2, 4, 2); R(g.food.x * C + 2, g.food.y * C + 1, 2, 4);
      g.body.forEach((b, i) => { R(b.x * C + 1, b.y * C + 1, 5, 5); if (i === 0) clearR(b.x * C + 3, b.y * C + 2, 1, 1); });
      T(num(g.score, 3), 118, 78, 'right');
      if (!g.started) { box(120, 'INK SNAKE', 'TAP L OR R TO TURN'); }
      if (g.over) box(120, 'GAME OVER', 'SCORE ' + g.score);
    },
    noBox: true,
  };

  /* ============ 4. INK BRICKS: drag to move the paddle ============ */
  const bricks = {
    id: 'bricks', name: 'Ink Bricks', desc: 'Drag to move the paddle', w: 120, h: 80,
    init() {
      const br = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 10; c++) br.push({ x: 2 + c * 11.6, y: 12 + r * 6, alive: true });
      Object.assign(g, { px: 60, bx: 60, by: 60, vx: 40, vy: -62, br, lives: 3, score: 0, stuck: true, speed: 1 });
    },
    move(x) { g.px = Math.max(10, Math.min(110, x)); },
    down(x) { if (g.over) { if (g.t > 0.5) restart(); return; } g.started = true; if (x != null) g.px = Math.max(10, Math.min(110, x)); if (g.stuck) { g.stuck = false; g.vx = (Math.random() < 0.5 ? -1 : 1) * 38; g.vy = -62; } },
    update(dt) {
      if (g.over) { g.t += dt; return; } if (!g.started) return;
      if (g.stuck) { g.bx = g.px; g.by = 71; return; }
      g.t += dt; g.bx += g.vx * g.speed * dt; g.by += g.vy * g.speed * dt;
      if (g.bx < 1) { g.bx = 1; g.vx = Math.abs(g.vx); } if (g.bx > 118) { g.bx = 118; g.vx = -Math.abs(g.vx); } if (g.by < 11) { g.by = 11; g.vy = Math.abs(g.vy); }
      if (g.vy > 0 && g.by >= 70 && g.by <= 75 && Math.abs(g.bx - g.px) <= 11) { g.vy = -Math.abs(g.vy); g.vx = (g.bx - g.px) * 5; g.by = 70; }
      for (const b of g.br) if (b.alive && g.bx + 1 > b.x && g.bx < b.x + 11 && g.by + 1 > b.y && g.by < b.y + 5) { b.alive = false; g.vy = -g.vy; g.score += 10; g.speed = Math.min(1.7, g.speed + 0.012); break; }
      if (g.by > 80) { g.lives--; g.stuck = true; g.speed = Math.max(1, g.speed - 0.2); if (g.lives <= 0) finish(g.score); }
      if (!g.br.some(b => b.alive)) { g.score += 50; bricks.init2(); }
    },
    init2() { const keep = { lives: g.lives, score: g.score }; bricks.init(); Object.assign(g, keep, { started: true }); },
    draw() {
      g.br.forEach(b => { if (b.alive) R(b.x, b.y, 10, 4); });
      R(g.px - 10, 75, 20, 3); R(g.bx, g.by, 2, 2);
      T(num(g.score, 4), 3, 9); for (let i = 0; i < g.lives; i++) R(118 - i * 5, 5, 3, 3);
      if (!g.started) box(120, 'INK BRICKS', 'DRAG TO PLAY');
      else if (g.stuck && !g.over) T('TAP TO LAUNCH', 60, 58, 'center');
      if (g.over) box(120, 'GAME OVER', 'SCORE ' + g.score);
    },
    noBox: true,
  };

  /* ============ 5. INK PAIRS: flip two cards, find the matches ============ */
  const PW = 24, PH = 17, PG = 4;
  const pairs = {
    id: 'pairs', name: 'Ink Pairs', desc: 'Find the matching pictures', w: 120, h: 80,
    init() {
      const a = []; for (let i = 0; i < 6; i++) a.push(i, i); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
      Object.assign(g, { cards: a.map(v => ({ v, up: false, done: false })), pick: [], lock: 0, moves: 0, score: 0, started: true });
    },
    down(x, y) {
      if (g.over) { if (g.t > 0.7) restart(); return; } if (g.lock > 0) return;
      const c = Math.floor((x - 2) / (PW + PG)), r = Math.floor((y - 6) / (PH + PG)); if (c < 0 || c > 3 || r < 0 || r > 2) return;
      const k = g.cards[r * 4 + c]; if (!k || k.up || k.done) return; k.up = true; g.pick.push(k); buzz();
      if (g.pick.length === 2) { g.moves++; if (g.pick[0].v === g.pick[1].v) { g.pick.forEach(p => { p.done = true; }); g.pick = []; if (g.cards.every(p => p.done)) { const sc = Math.max(10, 100 - g.moves * 6); g.score = sc; finish(sc); } } else g.lock = 0.7; }
    },
    update(dt) { if (g.over) { g.t += dt; return; } if (g.lock > 0) { g.lock -= dt; if (g.lock <= 0) { g.pick.forEach(p => { p.up = false; }); g.pick = []; } } },
    icon(v, x, y) {                                                       /* six little 12x9 pictures */
      const bx = x + 6, by = y + 4;
      if (v === 0) { R(bx - 4, by - 4, 8, 8); clearR(bx - 2, by - 2, 4, 4); }                               /* square */
      else if (v === 1) { for (let i = 0; i < 5; i++) R(bx - i, by - 4 + i * 2, i * 2 + 1, 2); }                /* triangle */
      else if (v === 2) { R(bx - 1, by - 4, 3, 9); R(bx - 4, by - 1, 9, 3); }                                  /* plus */
      else if (v === 3) { for (let i = 0; i < 8; i++) { R(bx - 4 + i, by - 4 + i, 1, 1); R(bx + 3 - i, by - 4 + i, 1, 1); } }  /* cross */
      else if (v === 4) { R(bx - 4, by - 1, 9, 1); R(bx - 4, by + 2, 9, 1); R(bx - 4, by - 4, 9, 1); }          /* bars */
      else { R(bx - 3, by - 4, 7, 1); R(bx - 4, by - 3, 9, 6); R(bx - 3, by + 3, 7, 1); clearR(bx - 1, by - 1, 3, 3); } /* disc */
    },
    draw() {
      g.cards.forEach((k, i) => {
        const x = 2 + (i % 4) * (PW + PG), y = 6 + ((i / 4) | 0) * (PH + PG);
        if (k.done) { R(x, y + PH - 1, PW, 1); pairs.icon(k.v, x + 6, y + 4); }
        else if (k.up) { R(x, y, PW, PH); clearR(x + 1, y + 1, PW - 2, PH - 2); pairs.icon(k.v, x + 6, y + 4); }
        else { R(x, y, PW, PH); clearR(x + 1, y + 1, PW - 2, PH - 2); for (let a = 2; a < PW - 2; a += 2) for (let b = 2; b < PH - 2; b += 2) if (((a + b) / 2) % 2 === 0) R(x + a, y + b, 1, 1); }
      });
      T('MOVES ' + g.moves, 118, 78, 'right'); if (g.hi) T('BEST ' + g.hi, 3, 78);
      if (g.over) box(120, 'ALL PAIRED', 'SCORE ' + g.score);
    },
    noBox: true,
  };

  const GAMES = [run, flap, snake, bricks, pairs];

  /* ============ shell: menu + loop ============ */
  function restart() { const keep = g.hi; g = { hi: keep, t: 0, over: false, started: false }; cur.init(); }
  function colours() { const s = getComputedStyle(document.documentElement); colPaper = s.getPropertyValue('--paper').trim() || colPaper; colInk = s.getPropertyValue('--ink').trim() || colInk; }
  function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cur.w, (e.clientY - r.top) / r.height * cur.h]; }
  function frame(ts) {
    if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts; acc += dt; let n = 0;
    while (acc >= 1 / 30 && n < 4) { cur.update(1 / 30); acc -= 1 / 30; n++; }
    cx.fillStyle = colPaper; cx.fillRect(0, 0, cur.w, cur.h); cx.fillStyle = colInk; cur.draw();
    if (g.over && !cur.noBox) { box(cur.w, 'GAME OVER', 'TAP TO RETRY'); }
  }
  function showMenu() {
    running = false; cancelAnimationFrame(raf); cur = null;
    const st = document.getElementById('ink-stage'); if (!st) return;
    st.classList.remove('playing'); document.getElementById('ink-title').textContent = 'Ink Games';
    document.getElementById('ink-menu').innerHTML = GAMES.map((m, i) => `<button class="ink-card" data-ink="${m.id}"><span class="ink-n">${String(i + 1).padStart(2, '0')}</span><span class="ink-t">${m.name}<small>${m.desc}${hiOf(m.id) ? ' · best ' + hiOf(m.id) : ''}</small></span><span class="ink-go">›</span></button>`).join('');
  }
  function play(id) {
    cur = GAMES.find(m => m.id === id) || GAMES[0]; cv = document.getElementById('ink-cv'); cx = cv.getContext('2d');
    cv.width = cur.w; cv.height = cur.h; cx.imageSmoothingEnabled = false; colours();
    g = { hi: hiOf(cur.id), t: 0, over: false, started: false }; cur.init();
    const st = document.getElementById('ink-stage'); st.classList.add('playing'); document.getElementById('ink-title').textContent = cur.name;
    running = true; last = performance.now(); acc = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function wire() {
    if (wire.done) return; wire.done = true;
    const st = document.getElementById('ink-stage'); cv = document.getElementById('ink-cv');
    document.getElementById('ink-menu').addEventListener('click', e => { const b = e.target.closest('[data-ink]'); if (b) { buzz(); play(b.dataset.ink); } });
    cv.addEventListener('pointerdown', e => { e.preventDefault(); if (!cur) return; const p = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (x) {} cur.down && cur.down(p[0], p[1]); });
    cv.addEventListener('pointermove', e => { if (!cur || !cur.move) return; e.preventDefault(); cur.move(pos(e)[0]); });
    st.addEventListener('pointerdown', e => { if (cur && e.target !== cv && e.target.closest('.ink-play') && cur.down && cur.id !== 'bricks' && cur.id !== 'pairs') { e.preventDefault(); cur.down(e.clientX < innerWidth / 2 ? 0 : 119, 40); } });
    document.getElementById('ink-back').addEventListener('click', () => { if (cur) { showMenu(); } else if (window.Ink && Ink.onExit) Ink.onExit(); });
    window.addEventListener('keydown', e => { if (!running || !cur) return; if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); cur.down && cur.down(60, 40); } else if (e.key === 'ArrowLeft') cur.down && cur.down(0, 40); else if (e.key === 'ArrowRight') cur.down && cur.down(119, 40); });
  }
  window.Ink = {
    start() { wire(); showMenu(); },
    stop() { running = false; cancelAnimationFrame(raf); cur = null; },
    playing: () => !!cur,
    back() { if (cur) { showMenu(); return true; } return false; },
  };
})();
