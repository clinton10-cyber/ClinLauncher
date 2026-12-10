/* Kage's House — a full side-scrolling 2D town of stick people on a day cycle.
   Kage (the launcher ninja) and every townsperson are drawn with the launcher stickman's own rig, so they walk, run, jump,
   sit and wave exactly like him; Kage even wears whichever hero skin is chosen in Settings. Townsfolk are rugged: each one
   has their own battered look. The camera follows Kage; drag to scroll the world, tap the ground to send him there, tap a
   rooftop to make him leap up, tap anyone to chat. NPC lines are canned; "Say hi" asks your active AI key for one short line. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KEY = 'clin.world', HOUR_S = 8, WW = 4100, GR = 1500;     // one world hour = 8 real seconds (a day is ~3 minutes); WW = world width
  const BLD = [
    { id: 'h1', name: 'Obi house', kind: 'house', x: 260, w: 170, h: 104 },
    { id: 'work', name: 'Workshop', kind: 'work', x: 650, w: 240, h: 118 },
    { id: 'h2', name: 'Nwosu house', kind: 'house', x: 1020, w: 170, h: 120 },
    { id: 'cafe', name: 'Cafe', kind: 'cafe', x: 1370, w: 210, h: 100 },
    { id: 'park', name: 'Park', kind: 'park', x: 1900, w: 560, h: 0 },
    { id: 'shop', name: 'Shop', kind: 'shop', x: 2420, w: 220, h: 104 },
    { id: 'h3', name: 'Bello house', kind: 'house', x: 2760, w: 170, h: 112 },
    { id: 'dojo', name: 'Kage\u2019s house', kind: 'ninja', x: 3130, w: 220, h: 134 },
    { id: 'h4', name: 'Eze house', kind: 'house', x: 3470, w: 170, h: 100 },
    { id: 'h5', name: 'Musa house', kind: 'house', x: 3820, w: 170, h: 116 }
  ];
  const BY = {}; BLD.forEach(b => { b.l = b.x - b.w / 2; b.r = b.x + b.w / 2; b.roof = b.kind === 'ninja' ? b.h * .6 : b.h; BY[b.id] = b; });
  const ROSTER = [
    ['Ada', 'barista', 'h1'], ['Chidi', 'worker', 'h1'], ['Mama Ada', 'roamer', 'h1'],
    ['Tunde', 'worker', 'h2'], ['Ngozi', 'clerk', 'h2'], ['Kemi', 'student', 'h2'], ['Dayo', 'student', 'h2'],
    ['Bello', 'clerk', 'h3'], ['Hauwa', 'roamer', 'h3'], ['Sule', 'worker', 'h3'],
    ['Eze', 'worker', 'h4'], ['Amaka', 'barista', 'h4'], ['Ifeanyi', 'student', 'h4'], ['Zainab', 'roamer', 'h4'],
    ['Musa', 'roamer', 'h5'], ['Ola', 'worker', 'h5'], ['Bisi', 'clerk', 'h5'], ['Emeka', 'student', 'h5']
  ];
  const TRAIT = { barista: 'cheerful and chatty', worker: 'tired but proud', clerk: 'sharp with money', student: 'curious and cheeky', roamer: 'easygoing and nosy', ninja: 'a silent ninja with dry humour' };
  const CHAT = ['morning!', 'how far?', 'you don chop?', 'nice day', 'see you later', 'heard the news?', 'lol', 'abeg', 'long time!', 'busy today?', 'where is Kage?', 'careful o', 'wetin dey?', 'ah ah!', 'i dey come'];
  const NOTE = { work: 'at work', cafe: 'at the cafe', shop: 'at the shop', park: 'at the park', dojo: 'at the ninja house' };
  const PLAT = BLD.filter(b => b.kind !== 'park').map(b => ({ b, l: b.l - 4, r: b.r + 4, y: b.roof }));   // rooftops Kage can stand on (height above ground)

  let root, cv, cx, mm, mx, W = 0, H = 0, dpr = 1, raf = 0, last = 0, running = false, ink = '#111', paper = '#eee', ink2 = '#777';
  let T = 7, day = 1, saveT = 0, hudT = 0, chatT = 0, logT = 0, aiBusy = false, aiCool = 0;
  let Zs = 1, VW = 400, VH = 400, GY = 300, cam = 0, free = 0, drag = null;
  let npcs = [], K = null, sel = null, logs = [], poke = null, benches = [];

  const hhmm = t => { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  const log = s => { logs.unshift(hhmm(T) + '  ' + s); if (logs.length > 3) logs.pop(); };
  const dark = t => (t >= 21 || t < 5) ? 1 : t >= 19 ? (t - 19) / 2 : t < 7 ? 1 - (t - 5) / 2 : 0;
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---- people ---- */
  function mk(name, job, home, ninja) {
    return { name, job, home, ninja: !!ninja, x: 0, y: 0, vx: 0, vy: 0, f: 1, s: 'inside', loc: home, dest: home, want: home, t: 0, tx: 0, ph: rnd(0, 6), sp: rnd(40, 56), act: 'stand', pause: 0, cc: rnd(0, 10), blk: -1, bt: 0, say: '', bo: 0,
      sty: Math.floor(rnd(0, 5)), rag: Math.random() < .55, seed: rnd(0, 9), lane: pick([0, 0, 5, 9]), kid: job === 'student', forced: false, air: false, on: null, goal: null, ctl: 0, actT: 0 };
  }
  function wantFor(n, h) {
    if (n.ninja) { if (h >= 23 || h < 5) return 'dojo'; if (h < 7) return 'park'; if (h < 19) return pick(['work', 'cafe', 'shop', 'park', 'h1', 'h2', 'h3', 'h4', 'h5', 'dojo']); return pick(['park', 'park', 'dojo']); }
    if (h >= 22 || h < 7) return n.home;
    if (h >= 12 && h < 13) return pick(['cafe', n.home, 'cafe']);
    if (h < 12 || h < 17) {
      if (n.job === 'worker') return 'work'; if (n.job === 'barista') return 'cafe'; if (n.job === 'clerk') return 'shop'; if (n.job === 'student') return 'park';
      return pick(['park', 'cafe', 'shop', n.home]);
    }
    if (h < 19) return pick(['shop', 'park', 'park', 'cafe', n.home]);
    return pick(['park', 'cafe', n.home, n.home]);
  }
  function spot(id, n) {
    const b = BY[id];
    if (b.kind === 'park') return clamp(b.x + rnd(-b.w * .42, b.w * .42), 30, WW - 30);
    if (n.ninja && id !== 'dojo') return clamp(b.x + (Math.random() < .5 ? -1 : 1) * (b.w * .5 + 22), 30, WW - 30);
    return b.x;
  }
  function leave(n, want) {
    if (n.s === 'inside') { n.x = BY[n.loc].x; n.y = 0; }
    n.dest = want; n.want = want; n.tx = spot(want, n); n.s = 'walk';
    if (Math.random() < .12 && performance.now() - logT > 6000) { logT = performance.now(); log(n.name + ' heads ' + (want === n.home ? 'home' : 'to the ' + BY[want].name.toLowerCase())); }
  }
  function arrive(n) {
    n.loc = n.dest; const b = BY[n.loc];
    if (n.ninja) {
      if (n.loc === 'dojo') { n.s = 'inside'; n.t = rnd(8, 18); }
      else { n.s = 'idle'; n.act = b.kind === 'park' ? 'train' : 'guard'; n.t = rnd(5, 10); }
      return;
    }
    if (b.kind === 'park') { n.s = 'idle'; park(n); n.t = rnd(5, 12); }
    else { n.s = 'inside'; n.t = rnd(7, 16); }
  }
  function park(n) {                                   // pick something to do in the park; sitting means finding a bench
    n.act = pick(['sit', 'stand', 'dance', 'wave', 'stand']);
    if (n.act === 'sit') { n.x = pick(benches) + rnd(-14, 14); n.f = Math.random() < .5 ? 1 : -1; n.lane = 0; }
  }
  function tick(n, dt) {
    if (n.forced) return;
    if (n.bt > 0) { n.bt -= dt; if (n.bt <= 0) n.say = ''; }
    n.cc -= dt;
    if (n.ninja && (n.ctl > 0 || n.air || n.on)) { kage(n, dt); return; }
    if (n.pause > 0) { n.pause -= dt; return; }
    const blk = Math.floor(T / 2);
    if (n.blk !== blk) { n.blk = blk; if (n.s !== 'walk') n.t = Math.min(n.t, rnd(0, 8)); }
    if (n.s === 'inside' || n.s === 'idle') {
      n.t -= dt; if (n.t > 0) return;
      const w = wantFor(n, T);
      if (w !== n.loc) leave(n, w);
      else {
        const b = BY[n.loc];
        if (!n.ninja && b.kind !== 'park') {            // people at work or at home step out for a breather, then go back in
          if (n.s === 'inside' && n.loc !== n.home && Math.random() < .45) { n.s = 'idle'; n.act = pick(['stand', 'wave']); n.x = clamp(b.x + rnd(-b.w * .45, b.w * .45), 30, WW - 30); n.y = 0; n.t = rnd(4, 8); }
          else { n.s = 'inside'; n.t = rnd(6, 14); }
        } else { n.t = rnd(5, 10); if (n.s === 'idle' && !n.ninja && b.kind === 'park') park(n); }
      }
      return;
    }
    if (n.s !== 'walk') return;
    const d = n.tx - n.x, run = n.kid || n.ninja, step = n.sp * (run ? 1.9 : 1) * dt;
    if (Math.abs(d) <= step) { n.x = n.tx; arrive(n); }
    else { n.f = d < 0 ? -1 : 1; n.x += n.f * step; n.ph += dt * (run ? 11 : 8); }
  }

  /* ---- Kage: tap-to-go, with leaps onto rooftops (otherwise he follows the town schedule like everyone else) ---- */
  function kage(k, dt) {
    if (k.air) {
      const py = k.y; k.vy += GR * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.ph += dt * 9;
      if (k.vy > 0) {
        for (const p of PLAT) if (k.x >= p.l && k.x <= p.r && py <= -p.y + 1 && k.y >= -p.y) { k.y = -p.y; k.on = p; k.air = false; k.vx = k.vy = 0; k.pause = .12; return; }
        if (k.y >= 0) { k.y = 0; k.on = null; k.air = false; k.vx = k.vy = 0; k.pause = .12; }
      }
      k.x = clamp(k.x, 20, WW - 20); return;
    }
    if (k.pause > 0) { k.pause -= dt; return; }
    if (k.actT > 0) { k.actT -= dt; if (k.actT <= 0) k.act = 'stand'; return; }
    k.ctl -= dt;
    const p = k.on;
    if (p && (k.x < p.l || k.x > p.r)) { k.on = null; k.air = true; k.vx = k.f * 50; k.vy = 0; return; }       // stepped off the edge
    let g = k.goal;
    if (!g && p && k.ctl <= 0) { g = k.goal = { x: k.x < p.b.x ? p.l - 20 : p.r + 20 }; k.ctl = 1; }          // schedule wants him down from the roof
    if (!g) return;
    let tx = g.x;
    if (g.roof && k.on !== g.roof) tx = clamp(g.x, g.roof.l + 12, g.roof.r - 12);                          // go to the foot of the building
    else if (!g.roof && p) tx = k.x < p.b.x ? p.l - 22 : p.r + 22;                                         // leave the roof by the nearest edge
    const d = tx - k.x, run = Math.abs(d) > 150, step = (run ? 175 : 85) * dt;
    if (Math.abs(d) > Math.max(2, step)) { k.f = d < 0 ? -1 : 1; k.x += k.f * step; k.ph += dt * (run ? 11 : 8); return; }
    k.x = tx;
    if (g.roof && k.on !== g.roof) { k.air = true; k.vx = clamp((g.x - k.x) * 1.2, -80, 80); k.vy = -Math.sqrt(2 * GR * (g.roof.y + 26)); return; }   // leap up
    if (!g.roof && p) return;                                                                                // keeps walking until he drops off
    k.goal = null; k.s = 'idle'; k.act = pick(['wave', 'flex', 'point']); k.actT = rnd(1.2, 2);
  }
  const vis = n => n.s !== 'inside';

  function place(n) {
    const w = wantFor(n, T); n.want = w; n.loc = w; n.dest = w; n.blk = Math.floor(T / 2); const b = BY[w];
    n.x = b.x; n.y = 0;
    if (b.kind === 'park') { n.x = spot(w, n); n.s = 'idle'; if (n.ninja) n.act = 'train'; else park(n); n.t = rnd(2, 9); }
    else { n.s = 'inside'; n.t = rnd(1, 10); }
  }

  /* ---- chats ---- */
  function chats() {
    const out = npcs.filter(n => vis(n) && n.pause <= 0 && n.cc <= 0 && n.act !== 'sit');
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j]; if (Math.abs(a.x - b.x) > 34 || a.cc > 0 || b.cc > 0) continue;
      a.pause = b.pause = 2.6; a.cc = b.cc = rnd(12, 22); a.f = b.x >= a.x ? 1 : -1; b.f = -a.f;
      a.say = pick(CHAT); b.say = pick(CHAT); a.bt = 2.4; b.bt = 2.4; a.bo = 0; b.bo = 14;
      if (Math.random() < .3 && performance.now() - logT > 6000) { logT = performance.now(); log(a.name + ' and ' + b.name + ' stopped to talk'); }
      return;
    }
  }

  /* ---- drawing: everybody goes through the launcher stickman's own rig ---- */
  function actor(n, now) {
    const ctl = n.ninja && !!n.goal && !n.air && n.actT <= 0 && n.pause <= 0;
    const mv = ctl || (n.s === 'walk' && n.pause <= 0 && !n.air);
    const far = ctl ? Math.abs(n.goal.x - n.x) > 150 : Math.abs(n.tx - n.x) > 150;
    const run = mv && (n.ninja ? far : n.kid);
    let anim = 'idle', swing = null, hipO;
    if (n.air) anim = n.vy < 0 ? 'rise' : 'fall';
    else if (mv) anim = run ? 'run' : 'walk';
    else if (n.s === 'idle' || n.actT > 0) {
      const a = n.act;
      if (a === 'sit') { anim = 'sit'; hipO = 12; } else if (a === 'dance') anim = 'dance'; else if (a === 'wave') anim = 'wave'; else if (a === 'flex') anim = 'flex'; else if (a === 'point') anim = 'point';
      else if (a === 'train') { const c = (now / 1000) % 1.3; if (c < .3) swing = { t: c, dur: .3 }; }
    }
    return { x: 0, y: 0, f: n.f, anim, ph: n.ph, rot: 0, st: n.air ? 'air' : 'stand', t: now / 1000, en: 100, swing, hurt: 0, shake: 0, vx: mv ? n.f * 60 : 0, hipO, npc: !n.ninja, sty: n.sty, rag: n.rag, seed: n.seed };
  }
  function figure(n, now) {
    const sc = n.ninja ? 1.02 : n.kid ? .82 : 1, y = GY + (n.ninja ? n.y : n.lane + n.y);
    cx.save(); cx.translate(n.x, y); cx.scale(sc, sc);
    window.Stick.drawActor(cx, actor(n, now), now, { ink, paper, season: n.ninja });
    cx.restore();
    if (n.say && n.bt > 0) bubble(n.x, y - 74 * sc - (n.bo || 0), n.say);
  }
  function bubble(x, y, t) {
    cx.save(); cx.font = '9px ui-monospace,monospace'; const s = t.length > 24 ? t.slice(0, 23) + '\u2026' : t, w = Math.min(150, cx.measureText(s).width + 12);
    cx.fillStyle = paper; cx.strokeStyle = ink; cx.lineWidth = 1.3; cx.beginPath(); cx.roundRect(x - w / 2, y - 15, w, 15, 6); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(x - 3, y); cx.lineTo(x, y + 4); cx.lineTo(x + 3, y); cx.fillStyle = paper; cx.fill(); cx.stroke();
    cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(s, x, y - 7.5); cx.restore();
  }
  function inside(id) { return npcs.filter(n => n.s === 'inside' && n.loc === id).length + (K && K.s === 'inside' && K.loc === id ? 1 : 0); }
  function stroke(c, w) { cx.strokeStyle = c || ink; cx.lineWidth = w || 1.6; cx.stroke(); }
  function drawB(b, now, night) {
    const cnt = inside(b.id), lit = night > .4 && cnt > 0, x = b.l, w = b.w, h = b.h, top = GY - h, dc = b.x;
    cx.save(); cx.strokeStyle = ink; cx.fillStyle = paper; cx.lineWidth = 1.7; cx.lineJoin = 'round'; cx.lineCap = 'round';
    const win = (wx, wy, ww, wh) => { ww = ww || 16; wh = wh || 18; cx.beginPath(); cx.rect(wx, wy, ww, wh); if (lit) { cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; } cx.stroke(); if (!lit) { cx.beginPath(); cx.moveTo(wx + ww / 2, wy); cx.lineTo(wx + ww / 2, wy + wh); cx.moveTo(wx, wy + wh / 2); cx.lineTo(wx + ww, wy + wh / 2); cx.lineWidth = .8; cx.stroke(); cx.lineWidth = 1.7; } };
    if (b.kind === 'park') {
      for (const tx of [b.l + 46, b.l + 128, b.r - 128, b.r - 46]) {             // trees, swaying a little
        const sw = Math.sin(now / 900 + tx) * 2;
        cx.beginPath(); cx.moveTo(tx, GY); cx.lineTo(tx + sw * .3, GY - 54); stroke(ink, 3.4);
        cx.beginPath(); cx.arc(tx + sw, GY - 74, 26, 0, 7); cx.fill(); cx.stroke();
        cx.beginPath(); cx.arc(tx + sw - 9, GY - 78, 6, 4, 6); cx.lineWidth = .9; cx.stroke(); cx.lineWidth = 1.7;
      }
      for (const bx of benches) { cx.beginPath(); cx.moveTo(bx - 20, GY - 12); cx.lineTo(bx + 20, GY - 12); cx.moveTo(bx - 17, GY - 12); cx.lineTo(bx - 17, GY); cx.moveTo(bx + 17, GY - 12); cx.lineTo(bx + 17, GY); cx.moveTo(bx - 20, GY - 24); cx.lineTo(bx + 20, GY - 24); cx.moveTo(bx - 19, GY - 24); cx.lineTo(bx - 19, GY - 12); cx.moveTo(bx + 19, GY - 24); cx.lineTo(bx + 19, GY - 12); stroke(ink, 2); }
      cx.beginPath(); cx.moveTo(b.x, GY); cx.lineTo(b.x, GY - 70); stroke(ink, 2.4); cx.beginPath(); cx.arc(b.x, GY - 76, 5, 0, 7); if (night > .4) { cx.fillStyle = ink; cx.fill(); } cx.stroke();
      cx.fillStyle = ink2; cx.font = '9px ui-monospace,monospace'; cx.textAlign = 'center'; cx.fillText('PARK', b.x, GY + 15);
      cx.restore(); return;
    }
    if (b.kind === 'ninja') {                                                  // lower floor, then a narrow upper floor with a curved tiled roof
      const uw = w * .62, ux = dc - uw / 2, rh = GY - b.roof, ut = rh - 62;
      cx.beginPath(); cx.rect(x, rh, w, b.roof); cx.fill(); cx.stroke();
      cx.beginPath(); cx.rect(x - 8, rh - 6, w + 16, 6); cx.fill(); cx.stroke();                      // lower roof slab (Kage can stand on it)
      cx.beginPath(); cx.rect(ux, ut + 10, uw, rh - 6 - ut - 10); cx.fill(); cx.stroke();
      cx.beginPath(); cx.moveTo(ux - 12, ut + 12); cx.quadraticCurveTo(dc, ut - 22, ux + uw + 12, ut + 12); cx.lineTo(ux - 12, ut + 12); cx.fill(); cx.stroke();
      cx.lineWidth = .8; for (let i = 1; i < 6; i++) { const t = i / 6; cx.beginPath(); cx.moveTo(ux - 12 + (uw + 24) * t, ut + 12); cx.lineTo(ux - 12 + (uw + 24) * t, ut + 12 - Math.sin(t * Math.PI) * 17); cx.stroke(); } cx.lineWidth = 1.7;
      win(dc - 9, ut + 22, 18, 18);
      const px = ux + uw - 6; cx.beginPath(); cx.moveTo(px, ut + 6); cx.lineTo(px, ut - 24); stroke(ink, 2); cx.beginPath(); cx.moveTo(px, ut - 24); cx.lineTo(px + 16 + Math.sin(now / 200) * 2, ut - 19); cx.lineTo(px, ut - 13); cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper;
      win(x + 16, rh + 26, 20, 20); win(x + w - 36, rh + 26, 20, 20);
    } else {
      cx.beginPath(); cx.rect(x, top, w, h); cx.fill(); cx.stroke();
      cx.beginPath(); cx.rect(x - 7, top - 7, w + 14, 7); cx.fill(); cx.stroke();                         // flat zinc roof slab (Kage can stand on it)
      cx.lineWidth = .8; cx.beginPath(); for (let rx = x - 3; rx < x + w + 4; rx += 7) { cx.moveTo(rx, top - 6); cx.lineTo(rx, top - 1); } cx.stroke(); cx.lineWidth = 1.7;
    }
    const dh = Math.min(46, h * .42);
    cx.beginPath(); cx.rect(dc - 10, GY - dh, 20, dh); cx.stroke();                                              // door
    if (b.kind === 'house') {
      win(x + 14, top + 24); win(x + w - 30, top + 24);
      const tx = x + w - 34; cx.fillStyle = paper;                                                          // rooftop water tank on legs
      cx.beginPath(); cx.moveTo(tx - 9, top - 7); cx.lineTo(tx - 9, top - 13); cx.moveTo(tx + 9, top - 7); cx.lineTo(tx + 9, top - 13); cx.stroke();
      cx.beginPath(); cx.rect(tx - 11, top - 33, 22, 20); cx.fill(); cx.stroke(); cx.beginPath(); cx.moveTo(tx - 11, top - 27); cx.lineTo(tx + 11, top - 27); cx.lineWidth = .8; cx.stroke(); cx.lineWidth = 1.7;
    } else if (b.kind === 'work') {
      cx.beginPath(); cx.rect(x + 18, GY - 56, 78, 56); cx.stroke(); cx.lineWidth = .9; cx.beginPath(); for (let ry = GY - 50; ry < GY; ry += 7) { cx.moveTo(x + 18, ry); cx.lineTo(x + 96, ry); } cx.stroke(); cx.lineWidth = 1.7;   // roll-up shutter
      win(x + w - 56, top + 28, 26, 18);
      const cxm = x + w - 30; cx.fillStyle = paper; cx.beginPath(); cx.rect(cxm - 6, top - 38, 12, 31); cx.fill(); cx.stroke();                 // chimney + smoke
      for (let i = 0; i < 3; i++) { const t = ((now / 1400) + i / 3) % 1; cx.globalAlpha = (1 - t) * .7; cx.beginPath(); cx.arc(cxm + t * 14 + Math.sin(now / 400 + i) * 3, top - 42 - t * 34, 3 + t * 5, 0, 7); cx.stroke(); } cx.globalAlpha = 1;
    } else if (b.kind === 'cafe' || b.kind === 'shop') {
      const ay = top + 28; for (let i = 0; i < 7; i++) { const a0 = x - 4 + i * (w + 8) / 7, a1 = x - 4 + (i + 1) * (w + 8) / 7; cx.beginPath(); cx.moveTo(a0, ay); cx.lineTo(a1, ay); cx.lineTo(a1 - 1, ay + 14); cx.lineTo(a0 + 1, ay + 14); cx.closePath(); if (i % 2) { cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; } cx.stroke(); }
      win(x + 14, ay + 22, 26, 24);
      if (b.kind === 'cafe') { for (const tx of [b.r + 22, b.r + 64]) { cx.beginPath(); cx.moveTo(tx - 13, GY - 17); cx.lineTo(tx + 13, GY - 17); cx.moveTo(tx, GY - 17); cx.lineTo(tx, GY); cx.moveTo(tx - 8, GY); cx.lineTo(tx + 8, GY); stroke(ink, 2); } }
      else { for (let i = 0; i < 3; i++) { const bx = b.r + 14 + i * 22; cx.beginPath(); cx.rect(bx, GY - 16, 18, 16); cx.fillStyle = paper; cx.fill(); cx.stroke(); cx.beginPath(); cx.moveTo(bx, GY - 8); cx.lineTo(bx + 18, GY - 8); cx.lineWidth = .8; cx.stroke(); cx.lineWidth = 1.7; } }
    }
    const nm = b.name.toUpperCase(); cx.font = '700 9px ui-monospace,monospace'; const sw = cx.measureText(nm + (cnt ? ' \u00b7 ' + cnt : '')).width + 14, sy = b.kind === 'ninja' ? GY - b.roof + 8 : top + 6;   // sign board
    cx.fillStyle = paper; cx.beginPath(); cx.rect(dc - sw / 2, sy, sw, 14); cx.fill(); cx.stroke();
    cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(nm + (cnt ? ' \u00b7 ' + cnt : ''), dc, sy + 7.5);
    cx.restore();
  }
  function layerHills(par, baseY, amp, seed, dash) {
    cx.beginPath(); for (let sx = 0; sx <= VW + 8; sx += 8) { const wx = sx + cam * par, y = baseY - amp * (Math.sin(wx * .004 + seed) + .55 * Math.sin(wx * .0113 + seed * 2.3) + .5); sx ? cx.lineTo(sx, y) : cx.moveTo(sx, y); }
    cx.strokeStyle = ink2; cx.lineWidth = 1.1; if (dash) cx.setLineDash([3, 4]); cx.stroke(); cx.setLineDash([]);
  }
  function ring(n, y, rx) { cx.save(); cx.strokeStyle = ink; cx.setLineDash([2, 3]); cx.lineWidth = 1; cx.beginPath(); cx.ellipse(n.x, y + 1, rx, 4, 0, 0, 7); cx.stroke(); cx.restore(); }
  function render(now) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    cx.fillStyle = paper; cx.fillRect(0, 0, W, H);
    cx.scale(Zs, Zs);
    const night = dark(T);
    { const pday = T >= 6 && T < 18, p = pday ? (T - 6) / 12 : ((T + 6) % 24) / 12, sx = 30 + p * (VW - 60), sy = GY * .36 - Math.sin(p * Math.PI) * GY * .2;     // sun / moon cross the sky
      cx.save(); cx.strokeStyle = ink; cx.fillStyle = paper; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(sx, sy, 10, 0, 7);
      if (pday) { cx.stroke(); cx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .628 + now / 4000; cx.moveTo(sx + Math.cos(a) * 14, sy + Math.sin(a) * 14); cx.lineTo(sx + Math.cos(a) * 19, sy + Math.sin(a) * 19); } cx.stroke(); }
      else { cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; cx.beginPath(); cx.arc(sx + 6, sy - 2, 8.5, 0, 7); cx.fill(); }
      cx.restore(); }
    if (night > .25) { cx.save(); cx.fillStyle = ink2; cx.globalAlpha = Math.min(1, night * 1.2); for (let i = 0; i < 46; i++) { let sx = (hash(i) * VW * 1.4 - cam * .05) % VW; if (sx < 0) sx += VW; cx.fillRect(sx, 6 + hash(i + 50) * GY * .5, 1.5, 1.5); } cx.restore(); }
    cx.save(); cx.strokeStyle = ink2; cx.lineWidth = 1.1; cx.fillStyle = paper;                              // drifting clouds
    for (let i = 0; i < 5; i++) { const span = VW + 160, cxp = ((hash(i + 9) * span * 2 + now * (.006 + hash(i) * .004) - cam * .12) % span + span) % span - 80, cy = 20 + hash(i + 3) * GY * .3; cx.beginPath(); cx.moveTo(cxp - 24, cy); cx.quadraticCurveTo(cxp - 24, cy - 9, cxp - 12, cy - 8); cx.quadraticCurveTo(cxp - 6, cy - 17, cxp + 6, cy - 10); cx.quadraticCurveTo(cxp + 18, cy - 14, cxp + 22, cy - 3); cx.quadraticCurveTo(cxp + 28, cy, cxp + 22, cy + 1); cx.lineTo(cxp - 24, cy); cx.fill(); cx.stroke(); }
    cx.restore();
    layerHills(.18, GY - 70, 26, 1.3, true); layerHills(.35, GY - 30, 16, 4.1, false);                         // far hills and a distant row of little houses (parallax)
    cx.save(); cx.strokeStyle = ink2; cx.lineWidth = 1; cx.fillStyle = paper;
    for (let k = Math.floor(cam * .55 / 120) - 1; k < Math.floor((cam * .55 + VW) / 120) + 2; k++) { const wx = k * 120 + hash(k) * 40 - cam * .55, hh = 20 + hash(k + 20) * 22, ww = 34 + hash(k + 40) * 22, by = GY - 6; cx.beginPath(); cx.rect(wx, by - hh, ww, hh); cx.fill(); cx.stroke(); cx.beginPath(); cx.moveTo(wx + 5, by - hh + 8); cx.lineTo(wx + 12, by - hh + 8); cx.moveTo(wx + ww - 14, by - hh + 8); cx.lineTo(wx + ww - 7, by - hh + 8); cx.stroke(); }
    cx.restore();
    cx.translate(-cam, 0);
    cx.strokeStyle = ink; cx.lineWidth = 1.7; cx.beginPath(); cx.moveTo(cam - 4, GY); cx.lineTo(cam + VW + 4, GY); cx.stroke();      // street
    cx.strokeStyle = ink2; cx.lineWidth = 1; cx.setLineDash([2, 6]); cx.beginPath(); cx.moveTo(cam - 4, GY + 12); cx.lineTo(cam + VW + 4, GY + 12); cx.stroke(); cx.setLineDash([]);
    cx.fillStyle = ink2; for (let k = Math.floor(cam / 30); k < Math.floor((cam + VW) / 30) + 1; k++) { cx.fillRect(k * 30 + hash(k) * 22, GY + 6 + hash(k + 7) * 3, 2, 1.2); cx.fillRect(k * 30 + hash(k + 3) * 22, GY + 18 + hash(k + 1) * 8, 3, 1.3); }
    for (let lx = 520; lx < WW; lx += 520) { if (lx < cam - 40 || lx > cam + VW + 40) continue; cx.beginPath(); cx.moveTo(lx, GY); cx.lineTo(lx, GY - 62); cx.lineTo(lx + 9, GY - 66); stroke(ink, 2); cx.beginPath(); cx.arc(lx + 11, GY - 64, 3.4, 0, 7); if (night > .35) { cx.fillStyle = ink; cx.fill(); cx.save(); cx.globalAlpha = .16 * night; cx.beginPath(); cx.arc(lx + 11, GY - 62, 26, 0, 7); cx.fill(); cx.restore(); } else cx.stroke(); }   // lamp posts
    BLD.forEach(b => { if (b.r + 80 > cam && b.l - 80 < cam + VW) drawB(b, now, night); });
    const list = npcs.filter(n => vis(n) && n.x > cam - 60 && n.x < cam + VW + 60).sort((a, b) => a.lane - b.lane || a.x - b.x);      // people, back lane first; Kage always on top
    for (const n of list) { figure(n, now); if (sel === n) ring(n, GY + n.lane, 14); }
    if (K && vis(K) && !K.forced) { figure(K, now); if (sel === K) ring(K, GY + K.y, 15); }
    if (K && K.goal && K.ctl > 0) { cx.save(); cx.strokeStyle = ink; cx.lineWidth = 1.3; const gy = K.goal.roof ? GY - K.goal.roof.y : GY, pu = (now / 400) % 1; cx.globalAlpha = 1 - pu; cx.beginPath(); cx.ellipse(K.goal.x, gy, 5 + pu * 9, 2 + pu * 3, 0, 0, 7); cx.stroke(); cx.restore(); }   // where he's headed
    cx.translate(cam, 0); cx.translate(-cam * 1.2, 0); cx.strokeStyle = ink; cx.lineWidth = 1.3;                // foreground grass drifts faster than the street for depth
    for (let k = Math.floor(cam * 1.2 / 70) - 1; k < Math.floor((cam * 1.2 + VW) / 70) + 2; k++) { const gx = k * 70 + hash(k + 5) * 50, gy = Math.min(VH - 6, GY + 38 + hash(k + 11) * Math.max(0, VH - GY - 46)); cx.beginPath(); cx.moveTo(gx - 3, gy); cx.lineTo(gx - 4, gy - 7); cx.moveTo(gx, gy); cx.lineTo(gx, gy - 10); cx.moveTo(gx + 3, gy); cx.lineTo(gx + 5, gy - 6); cx.stroke(); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (night > .05) { cx.save(); cx.fillStyle = ink; cx.globalAlpha = night * .13; cx.fillRect(0, 0, W, H); cx.restore(); }
    minimap();
  }
  function minimap() {
    if (!mx) return; const w = mm.width / dpr, h = mm.height / dpr; mx.setTransform(dpr, 0, 0, dpr, 0, 0); mx.clearRect(0, 0, w, h);
    mx.strokeStyle = ink2; mx.lineWidth = 1; mx.beginPath(); mx.moveTo(0, h - 5); mx.lineTo(w, h - 5); mx.stroke();
    mx.fillStyle = ink2; for (const b of BLD) mx.fillRect(b.l / WW * w, h - 5 - (b.kind === 'park' ? 2 : 6), b.w / WW * w, b.kind === 'park' ? 2 : 6);
    mx.fillStyle = ink; for (const n of npcs) if (vis(n)) mx.fillRect(n.x / WW * w - 1, h - 9, 2, 3);
    if (K && vis(K)) { mx.beginPath(); mx.arc(K.x / WW * w, h - 11, 3, 0, 7); mx.fill(); }
    mx.strokeStyle = ink; mx.lineWidth = 1.4; mx.strokeRect(cam / WW * w, 1, VW / WW * w, h - 3);
  }

  /* ---- DOM ---- */
  function hud() {
    const c = $('#wd-clock'); if (c) c.textContent = 'Day ' + day + ' \u00b7 ' + hhmm(T);
    const k = $('#wd-ninja'); if (k && K) k.textContent = K.forced ? 'Kage is home \u2014 he slipped in from your launcher' : K.s === 'inside' ? 'Kage is asleep in his house' : K.ctl > 0 || K.air ? 'Kage is on your orders' : 'Kage is ' + (K.s === 'walk' ? 'on patrol' : K.act === 'train' ? 'training' : 'keeping watch');
    const l = $('#wd-log'); if (l) l.innerHTML = logs.map(esc).join('<br>') || 'The town is waking up\u2026';
    const fb = $('#wd-follow'); if (fb) fb.classList.toggle('on', free > 0);
    const cd = $('#wd-card');
    if (cd) {
      if (!sel) { cd.classList.remove('on'); } else {
        const n = sel, b = BY[n.loc], st = n.s === 'inside' ? 'inside the ' + b.name.toLowerCase() : n.s === 'walk' ? 'walking to the ' + BY[n.dest].name.toLowerCase() : (NOTE[n.loc] || 'out and about');
        cd.innerHTML = '<div class="wd-n"><b>' + esc(n.name) + '</b><small>' + esc(n.ninja ? 'ninja' : n.job) + ' \u00b7 ' + esc(BY[n.home].name) + '</small></div><div class="wd-s">' + esc(st) + '</div>' + (poke ? '<div class="wd-q">' + esc(poke) + '</div>' : '') + '<div class="wd-b"><button class="chip" data-wd="hi">Say hi</button><button class="chip" data-wd="x">Close</button></div>';
        cd.classList.add('on');
      }
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ t: T, day, ts: Date.now() })); } catch (e) {} }
  function size() {
    const st = $('#wd-stage'); if (!st) return; const r = st.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height - 22);
    dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    mm.width = W * dpr; mm.height = 22 * dpr; mm.style.width = W + 'px'; mm.style.height = '22px';
    Zs = clamp(H / 330, .8, 1.7); VW = W / Zs; VH = H / Zs; GY = Math.round(VH * .74); cam = clamp(cam, 0, Math.max(0, WW - VW));
  }
  function colors() { const cs = getComputedStyle(document.documentElement); ink = (cs.getPropertyValue('--ink') || '#111').trim(); paper = (cs.getPropertyValue('--paper') || '#eee').trim(); ink2 = (cs.getPropertyValue('--ink2') || '#777').trim(); try { window.Stick.refreshLook(); } catch (e) {} }
  function hit(wx, wy) {
    let best = null, bd = 30; const all = npcs.concat(K ? [K] : []);
    for (const n of all) { if (!vis(n) || n.forced) continue; const fy = GY + (n.ninja ? n.y : n.lane + n.y), d = Math.hypot(n.x - wx, fy - 30 - wy); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  function hello(n) {
    const now = Date.now(); if (aiBusy || now < aiCool) return;
    const canAI = window.ninjaCanTalk && window.ninjaCanTalk() && window.aiRaw;
    if (!canAI) { poke = pick(CHAT); n.say = poke; n.bt = 4; hud(); return; }
    aiBusy = true; poke = '\u2026'; hud();
    const where = n.s === 'inside' ? 'inside the ' + BY[n.loc].name : (NOTE[n.loc] || 'out in town');
    window.aiRaw('You are ' + n.name + ', a rugged stick-figure ' + (n.ninja ? 'ninja' : n.job) + ' living in a tiny town of stick people. You are ' + TRAIT[n.ninja ? 'ninja' : n.job] + '. Reply with one short line (max 14 words), plain text, no quotes, no emojis, in character.', 'It is ' + hhmm(T) + '. You are ' + where + '. Someone taps you and says hi.', 60)
      .then(r => { aiBusy = false; aiCool = Date.now() + 3000; if (r && r.ok && r.text) { poke = String(r.text).replace(/["\u201c\u201d*_`#]/g, '').trim().slice(0, 120); n.say = poke; n.bt = 6; } else poke = pick(CHAT); hud(); })
      .catch(() => { aiBusy = false; poke = pick(CHAT); hud(); });
  }
  function tapWorld(sx, sy) {
    const wx = sx / Zs + cam, wy = sy / Zs, n = hit(wx, wy);
    if (n) { if (n !== sel) poke = null; sel = n; hud(); return; }
    if (sel) { sel = null; poke = null; hud(); }
    if (!K || K.forced || K.s === 'inside') return;
    const p = PLAT.find(q => wx >= q.l - 6 && wx <= q.r + 6 && wy < GY - q.y + 16 && wy > GY - q.y - 70);   // tapped a rooftop?
    K.goal = p ? { x: clamp(wx, p.l + 12, p.r - 12), roof: p } : { x: clamp(wx, 20, WW - 20) };
    K.ctl = 20; K.s = 'idle'; K.act = 'stand'; K.actT = 0; K.pause = 0; free = 0; K.say = pick(['on it.', 'going.', 'hai.', 'ok.']); K.bt = 1; K.bo = 0; hud();
  }
  function ptr(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.type === 'pointerdown') { drag = { x, y, cam, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
    else if (e.type === 'pointermove' && drag) {
      if (Math.abs(x - drag.x) > 7) drag.moved = true;
      if (drag.moved) { cam = clamp(drag.cam - (x - drag.x) / Zs, 0, Math.max(0, WW - VW)); free = 7; }
    } else if (e.type === 'pointerup' || e.type === 'pointercancel') { const d = drag; drag = null; if (d && !d.moved && e.type === 'pointerup') tapWorld(x, y); else hud(); }
  }
  function frame(now) {
    if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    T += dt / HOUR_S; if (T >= 24) { T -= 24; day++; log('Day ' + day + ' begins'); }
    const away = !!(window.__stick && window.__stick.inHouse);                  // the launcher ninja slipping into his house icon sends Kage home too
    if (K) {
      if (away && !K.forced) { K.forced = true; K.s = 'inside'; K.loc = 'dojo'; K.dest = 'dojo'; K.goal = null; K.ctl = 0; K.air = false; K.on = null; K.y = 0; K.pause = 0; log('Kage came home through the launcher'); if (sel === K) sel = null; }
      else if (!away && K.forced) { K.forced = false; K.t = rnd(1, 3); K.x = BY.dojo.x; }
    }
    npcs.forEach(n => tick(n, dt)); if (K) tick(K, dt);
    if ((chatT -= dt) <= 0) { chatT = .3; chats(); }
    if ((hudT -= dt) <= 0) { hudT = .5; hud(); }
    if ((saveT -= dt) <= 0) { saveT = 5; save(); }
    if (free > 0 && !drag) free -= dt;                                            // camera follows Kage unless the player has scrolled away
    if (!drag && free <= 0 && K) { const tx = clamp((K.s === 'inside' ? BY[K.loc].x : K.x) + (K.f || 1) * 36 - VW / 2, 0, Math.max(0, WW - VW)); cam += (tx - cam) * Math.min(1, dt * 3.2); }
    render(now);
  }
  function build() {
    root.innerHTML = '<div class="bar" style="justify-content:space-between"><span class="eyebrow">Kage\u2019s house</span><span class="abtns"><button class="xbtn" data-close="stickworld" aria-label="Close"><svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span></div>' +
      '<div id="wd-hud"><span id="wd-clock"></span><span id="wd-ninja"></span></div>' +
      '<div id="wd-stage"><canvas id="wd-cv"></canvas><canvas id="wd-mm"></canvas><button class="chip" id="wd-follow">Follow Kage</button><div id="wd-card"></div></div><div id="wd-log"></div>';
    cv = $('#wd-cv'); cx = cv.getContext('2d'); mm = $('#wd-mm'); mx = mm.getContext('2d');
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) cv.addEventListener(t, ptr);
    mm.addEventListener('pointerdown', e => { const r = mm.getBoundingClientRect(); cam = clamp((e.clientX - r.left) / r.width * WW - VW / 2, 0, Math.max(0, WW - VW)); free = 7; hud(); });
    $('#wd-follow').addEventListener('click', () => { free = 0; sel = null; hud(); });
    $('#wd-card').addEventListener('click', e => { const b = e.target.closest('[data-wd]'); if (!b) return; if (b.dataset.wd === 'x') { sel = null; poke = null; hud(); } else if (sel) hello(sel); });
  }
  const World = {
    start() {
      root = $('#stickworld'); if (!root) return;
      let sv = {}; try { sv = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
      day = sv.day || 1; T = sv.t == null ? 7 : sv.t;
      if (sv.ts) { const adv = Math.min(60 * 60, (Date.now() - sv.ts) / 1000) / HOUR_S; T += adv; while (T >= 24) { T -= 24; day++; } }
      benches = [BY.park.x - 150, BY.park.x + 150];
      build(); colors(); size();
      npcs = ROSTER.map(r => mk(r[0], r[1], r[2])); K = mk('Kage', 'ninja', 'dojo', true); K.sp = 52;
      npcs.forEach(place); place(K); logs = []; sel = null; poke = null; free = 0; cam = clamp(K.x - VW / 2, 0, Math.max(0, WW - VW));
      if (window.__stick && window.__stick.inHouse) { K.forced = true; K.s = 'inside'; K.loc = 'dojo'; log('Kage is home'); }
      running = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); hud();
      addEventListener('resize', World._rs = () => { colors(); size(); });
    },
    stop() { running = false; cancelAnimationFrame(raf); save(); if (World._rs) removeEventListener('resize', World._rs); }
  };
  window.World = World;
})();
