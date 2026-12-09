/* Ninja's House — a little town of stick people living on a day cycle.
   The ninja (Kage) lives in the top-right house. When the launcher ninja slips into his house icon, he's home in here too.
   NPC lines are canned; tap someone and "Say hi" asks your active AI key for one in-character line (one short call, rate-limited). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KEY = 'clin.world', HOUR_S = 8;                      // one world hour = 8 real seconds (a day is ~3 minutes)
  const BLD = [
    { id: 'work', name: 'Workshop', tier: 0, fx: .20, w: .26, kind: 'work' },
    { id: 'cafe', name: 'Cafe', tier: 0, fx: .56, w: .22, kind: 'cafe' },
    { id: 'dojo', name: 'Kage\u2019s house', tier: 0, fx: .86, w: .20, kind: 'ninja' },
    { id: 'h1', name: 'Obi house', tier: 1, fx: .13, w: .18, kind: 'house' },
    { id: 'h2', name: 'Nwosu house', tier: 1, fx: .37, w: .18, kind: 'house' },
    { id: 'shop', name: 'Shop', tier: 1, fx: .64, w: .22, kind: 'shop' },
    { id: 'h3', name: 'Bello house', tier: 1, fx: .88, w: .18, kind: 'house' },
    { id: 'park', name: 'Park', tier: 2, fx: .28, w: .40, kind: 'park' },
    { id: 'h4', name: 'Eze house', tier: 2, fx: .64, w: .18, kind: 'house' },
    { id: 'h5', name: 'Musa house', tier: 2, fx: .87, w: .18, kind: 'house' }
  ];
  const BY = {}; BLD.forEach(b => { BY[b.id] = b; });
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

  let root, cv, cx, W = 0, H = 0, dpr = 1, raf = 0, last = 0, running = false, ink = '#111', paper = '#eee', ink2 = '#777';
  let T = 7, day = 1, saveT = 0, hudT = 0, chatT = 0, logT = 0, aiBusy = false, aiCool = 0;
  let npcs = [], K = null, sel = null, logs = [], poke = null;

  const hhmm = t => { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  const log = s => { logs.unshift(hhmm(T) + '  ' + s); if (logs.length > 3) logs.pop(); };
  const dark = t => (t >= 21 || t < 5) ? 1 : t >= 19 ? (t - 19) / 2 : t < 7 ? 1 - (t - 5) / 2 : 0;

  /* ---- layout ---- */
  const TH = () => (H - 34) / 3;
  const base = i => 20 + TH() * (i + 1) - 8;
  const BH = () => Math.min(130, TH() - 34), Z = () => BH() / 86;     // everything scales with the building height so the town fills tall screens
  function geo() { BLD.forEach(b => { b.cx = b.fx * W; b.bw = b.w * W; }); }

  /* ---- people ---- */
  function mk(name, job, home, ninja) {
    return { name, job, home, ninja: !!ninja, x: 0, tier: 0, f: 1, s: 'inside', loc: home, dest: home, want: home, t: 0, path: [], cl: null, ph: rnd(0, 6), sp: rnd(24, 33), act: 'stand', pause: 0, cc: rnd(0, 10), blk: -1, bt: 0, say: '', sty: Math.floor(rnd(0, 5)), kid: job === 'student', forced: false };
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
    if (b.kind === 'park') return clamp(b.cx + rnd(-b.bw * .42, b.bw * .42), 16, W - 16);
    if (n.ninja && id !== 'dojo') return clamp(b.cx + (Math.random() < .5 ? -1 : 1) * b.bw * .6, 16, W - 16);
    return b.cx;
  }
  function route(n, tx, tt) {
    const p = []; let x = n.x, t = n.tier;
    while (t !== tt) { const sx = x < W / 2 ? 11 : W - 11; p.push({ k: 'w', x: sx }); t += Math.sign(tt - t); p.push({ k: 'c', to: t }); x = sx; }
    p.push({ k: 'w', x: tx }); n.path = p; n.s = 'walk'; n.cl = null;
  }
  function leave(n, want) {
    if (n.s === 'inside') { const b = BY[n.loc]; n.x = b.cx; n.tier = b.tier; }
    n.dest = want; n.want = want; route(n, spot(want, n), BY[want].tier);
    if (Math.random() < .12 && performance.now() - logT > 6000) { logT = performance.now(); log(n.name + ' heads ' + (want === n.home ? 'home' : 'to the ' + BY[want].name.toLowerCase())); }
  }
  function arrive(n) {
    n.loc = n.dest; const b = BY[n.loc]; n.cl = null;
    if (n.ninja) {
      if (n.loc === 'dojo') { n.s = 'inside'; n.t = rnd(8, 18); }
      else { n.s = 'idle'; n.act = b.kind === 'park' ? 'train' : 'guard'; n.t = rnd(5, 10); }
      return;
    }
    if (b.kind === 'park') { n.s = 'idle'; n.act = pick(['sit', 'stand', 'dance', 'wave', 'stand']); n.t = rnd(5, 12); }
    else { n.s = 'inside'; n.t = rnd(7, 16); }
  }
  function tick(n, dt) {
    if (n.forced) return;
    if (n.bt > 0) { n.bt -= dt; if (n.bt <= 0) n.say = ''; }
    n.cc -= dt;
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
          if (n.s === 'inside' && n.loc !== n.home && Math.random() < .45) { n.s = 'idle'; n.act = pick(['stand', 'wave', 'sit']); n.x = clamp(b.cx + rnd(-b.bw * .45, b.bw * .45), 16, W - 16); n.tier = b.tier; n.t = rnd(4, 8); }
          else { n.s = 'inside'; n.t = rnd(6, 14); }
        } else { n.t = rnd(5, 10); if (n.s === 'idle' && !n.ninja && b.kind === 'park') n.act = pick(['sit', 'stand', 'dance', 'wave', 'stand']); }
      }
      return;
    }
    if (n.s !== 'walk') return;
    const st = n.path[0]; if (!st) { arrive(n); return; }
    if (st.k === 'c') {
      if (!n.cl) n.cl = { t: 0, from: n.tier, to: st.to };
      n.cl.t += dt; if (n.cl.t >= .9) { n.tier = st.to; n.cl = null; n.path.shift(); }
      n.ph += dt * 7; return;
    }
    const d = st.x - n.x, step = n.sp * Z() * dt;
    if (Math.abs(d) <= step) { n.x = st.x; n.path.shift(); if (!n.path.length) arrive(n); }
    else { n.f = d < 0 ? -1 : 1; n.x += n.f * step; n.ph += dt * 9; }
  }
  const vis = n => n.s !== 'inside';
  const ny = n => n.cl ? base(n.cl.from) + (base(n.cl.to) - base(n.cl.from)) * (n.cl.t / .9) : base(n.tier);

  function place(n) {
    const w = wantFor(n, T); n.want = w; n.loc = w; n.dest = w; n.blk = Math.floor(T / 2); const b = BY[w];
    n.tier = b.tier; n.x = b.cx;
    if (b.kind === 'park') { n.x = spot(w, n); n.s = 'idle'; n.act = n.ninja ? 'train' : pick(['sit', 'stand', 'dance']); n.t = rnd(2, 9); }
    else { n.s = 'inside'; n.t = rnd(1, 10); }
  }

  /* ---- chats ---- */
  function chats() {
    const out = npcs.filter(n => vis(n) && !n.cl && n.pause <= 0 && n.cc <= 0);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j]; if (a.tier !== b.tier || Math.abs(a.x - b.x) > 26 || a.cc > 0 || b.cc > 0) continue;
      a.pause = b.pause = 2.6; a.cc = b.cc = rnd(12, 22); a.f = b.x >= a.x ? 1 : -1; b.f = -a.f;
      a.say = pick(CHAT); b.say = pick(CHAT); a.bt = 2.4; b.bt = 2.4; a.bo = 0; b.bo = 16;
      if (Math.random() < .3 && performance.now() - logT > 6000) { logT = performance.now(); log(a.name + ' and ' + b.name + ' stopped to talk'); }
      return;
    }
  }

  /* ---- drawing ---- */
  function fig(n, x, y, now) {
    const walking = n.s === 'walk' && n.pause <= 0, sw = walking ? Math.sin(n.ph) * 5 : 0, f = n.f;
    const sit = n.s === 'idle' && n.act === 'sit', dance = n.s === 'idle' && n.act === 'dance', wave = n.s === 'idle' && n.act === 'wave';
    const train = n.ninja && n.s === 'idle' && n.act === 'train', sc = (n.ninja ? 1.1 : n.kid ? .82 : 1) * Z();
    cx.save(); cx.translate(x, y); cx.scale(sc, sc); cx.strokeStyle = ink; cx.lineWidth = 1.7; cx.lineCap = 'round'; cx.lineJoin = 'round';
    cx.beginPath();
    if (sit) { cx.moveTo(0, -6); cx.lineTo(f * 7, -5); cx.lineTo(f * 7, 0); cx.moveTo(0, -17); cx.lineTo(0, -6); }
    else { cx.moveTo(0, -9); cx.lineTo(sw, 0); cx.moveTo(0, -9); cx.lineTo(-sw, 0); cx.moveTo(0, -17); cx.lineTo(0, -9); }
    const sh = -15, bob = dance ? Math.sin(now / 130) * 5 : 0;
    if (dance) { cx.moveTo(0, sh); cx.lineTo(-7, sh - 5 + bob); cx.moveTo(0, sh); cx.lineTo(7, sh - 5 - bob); }
    else if (wave) { cx.moveTo(0, sh); cx.lineTo(f * 7, sh - 7 + Math.sin(now / 110) * 3); cx.moveTo(0, sh); cx.lineTo(-f * 4, sh + 6); }
    else if (train) { const a = Math.sin(now / 160) * 1.1; cx.moveTo(0, sh); cx.lineTo(f * 9 * Math.cos(a), sh + 9 * Math.sin(a) - 2); cx.moveTo(0, sh); cx.lineTo(-f * 4, sh + 6); }
    else { cx.moveTo(0, sh); cx.lineTo(-sw * .8, sh + 7); cx.moveTo(0, sh); cx.lineTo(sw * .8, sh + 7); }
    cx.stroke();
    cx.fillStyle = paper; cx.beginPath(); cx.arc(0, -20.5, 3.7, 0, 7); cx.fill(); cx.stroke();
    cx.beginPath();
    if (n.ninja) { cx.moveTo(-3.7, -21.5); cx.lineTo(3.7, -21.5); cx.moveTo(-f * 3.7, -21.5); cx.lineTo(-f * 9, -20 + Math.sin(now / 150) * 2); cx.moveTo(-f * 2, -16); cx.lineTo(-f * 8, -27); }
    else if (n.sty === 1) { cx.moveTo(-3.8, -22); cx.lineTo(f * 6, -22); }
    else if (n.sty === 2) { cx.moveTo(-2, -24); cx.lineTo(-1, -26.5); cx.moveTo(1, -24); cx.lineTo(2, -26.5); }
    else if (n.sty === 3) { cx.moveTo(f * 1, -20.5); cx.lineTo(f * 3, -20.5); }
    else if (n.sty === 4) { cx.moveTo(-3, -17.2); cx.lineTo(3, -17.2); }
    cx.stroke();
    if (train && Math.sin(now / 160) > .6) { cx.beginPath(); cx.arc(f * 4, sh, 11, -.9, .6, false); cx.stroke(); }
    cx.restore();
    if (n.say && n.bt > 0) bubble(x, y - 32 * sc - (n.bo || 0), n.say);
  }
  function bubble(x, y, t) {
    cx.save(); cx.font = '9px ui-monospace,monospace'; const w = Math.min(120, cx.measureText(t).width + 10), bx = clamp(x - w / 2, 2, W - w - 2);
    cx.fillStyle = paper; cx.strokeStyle = ink; cx.lineWidth = 1.2; cx.beginPath(); cx.roundRect(bx, y - 14, w, 14, 5); cx.fill(); cx.stroke();
    cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t.length > 22 ? t.slice(0, 21) + '\u2026' : t, bx + w / 2, y - 7); cx.restore();
  }
  function inside(id) { return npcs.filter(n => n.s === 'inside' && n.loc === id).length + (K && K.s === 'inside' && K.loc === id ? 1 : 0); }
  function drawB(b, now, night) {
    const by = base(b.tier), h = BH(), x = b.cx - b.bw / 2, w = b.bw, top = by - h, cnt = inside(b.id), lit = night > .4 && cnt > 0;
    cx.save(); cx.strokeStyle = ink; cx.fillStyle = paper; cx.lineWidth = 1.6; cx.lineJoin = 'round'; cx.lineCap = 'round';
    const win = (wx, wy) => { cx.beginPath(); cx.rect(wx, wy, 9, 9); if (lit) { cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; } else cx.stroke(); if (lit) cx.stroke(); };
    if (b.kind === 'park') {
      cx.beginPath(); cx.moveTo(x, by); cx.lineTo(x + w, by); cx.stroke();
      for (const tx of [x + w * .18, x + w * .82]) { cx.beginPath(); cx.moveTo(tx, by); cx.lineTo(tx, by - h * .55); cx.stroke(); cx.beginPath(); cx.arc(tx, by - h * .7, h * .22, 0, 7); cx.fill(); cx.stroke(); }
      cx.beginPath(); cx.moveTo(x + w * .42, by - 7); cx.lineTo(x + w * .62, by - 7); cx.moveTo(x + w * .44, by - 7); cx.lineTo(x + w * .44, by); cx.moveTo(x + w * .6, by - 7); cx.lineTo(x + w * .6, by); cx.stroke();
      cx.beginPath(); cx.moveTo(x + w * .5, by); cx.lineTo(x + w * .5, by - h * .6); cx.stroke(); cx.beginPath(); cx.arc(x + w * .5, by - h * .64, 3, 0, 7); if (night > .4) { cx.fillStyle = ink; cx.fill(); } else cx.stroke();
    } else {
      cx.beginPath(); cx.rect(x, top + h * .28, w, h * .72); cx.fill(); cx.stroke();
      cx.beginPath();
      if (b.kind === 'ninja') { cx.moveTo(x - 5, top + h * .3); cx.quadraticCurveTo(b.cx, top - 8, x + w + 5, top + h * .3); cx.lineTo(x - 5, top + h * .3); }
      else { cx.moveTo(x - 3, top + h * .28); cx.lineTo(b.cx, top); cx.lineTo(x + w + 3, top + h * .28); cx.closePath(); }
      cx.fill(); cx.stroke();
      cx.beginPath(); cx.rect(b.cx - 5, by - h * .36, 10, h * .36); cx.stroke();                                // door
      if (b.kind !== 'cafe' && b.kind !== 'shop') { win(x + 6, top + h * .4); win(x + w - 15, top + h * .4); }
      if (b.kind === 'work') { cx.beginPath(); cx.moveTo(x + w - 10, top + h * .28); cx.lineTo(x + w - 10, top + 2); cx.lineTo(x + w - 4, top + 2); cx.lineTo(x + w - 4, top + h * .24); cx.stroke(); }
      if (b.kind === 'cafe' || b.kind === 'shop') { for (let i = 0; i < 5; i++) { cx.beginPath(); cx.moveTo(x + i * w / 5, top + h * .42); cx.lineTo(x + (i + 1) * w / 5, top + h * .42); cx.lineTo(x + (i + .5) * w / 5, top + h * .54); cx.closePath(); if (i % 2) { cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; } else cx.stroke(); } }
      if (b.kind === 'ninja') { cx.beginPath(); cx.moveTo(b.cx + w * .32, top - 2); cx.lineTo(b.cx + w * .32, top - 14); cx.lineTo(b.cx + w * .32 + 9, top - 11); cx.lineTo(b.cx + w * .32, top - 8); cx.stroke(); }
    }
    cx.fillStyle = ink2; cx.font = '8px ui-monospace,monospace'; cx.textAlign = 'center'; cx.fillText(b.name.toUpperCase() + (cnt && b.kind !== 'park' ? ' \u00b7 ' + cnt : ''), b.cx, by + 14);
    cx.restore();
  }
  function render(now) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    const night = dark(T);
    cx.save(); cx.strokeStyle = ink; cx.fillStyle = paper; cx.lineWidth = 1.5;
    const pday = T >= 6 && T < 18, p = pday ? (T - 6) / 12 : ((T + 6) % 24) / 12, sx = 20 + p * (W - 40), sy = 14 - Math.sin(p * Math.PI) * 6;
    cx.beginPath(); cx.arc(sx, sy, 5, 0, 7); if (pday) { cx.stroke(); for (let i = 0; i < 8; i++) { const a = i * .785; cx.moveTo(sx + Math.cos(a) * 7.5, sy + Math.sin(a) * 7.5); cx.lineTo(sx + Math.cos(a) * 10, sy + Math.sin(a) * 10); } cx.stroke(); } else { cx.fill(); cx.stroke(); cx.beginPath(); cx.arc(sx + 3, sy - 1, 4, 0, 7); cx.fill(); }
    cx.restore();
    for (let i = 0; i < 3; i++) {
      const by = base(i); cx.strokeStyle = ink; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(0, by); cx.lineTo(W, by); cx.stroke();
      cx.setLineDash([2, 5]); cx.strokeStyle = ink2; cx.beginPath(); cx.moveTo(0, by + 4); cx.lineTo(W, by + 4); cx.stroke(); cx.setLineDash([]);
    }
    cx.strokeStyle = ink2; cx.lineWidth = 1;                                               // stairs at both edges
    for (const lx of [11, W - 11]) { cx.beginPath(); cx.moveTo(lx - 4, base(0)); cx.lineTo(lx - 4, base(2)); cx.moveTo(lx + 4, base(0)); cx.lineTo(lx + 4, base(2)); for (let y = base(0); y < base(2); y += 9) { cx.moveTo(lx - 4, y); cx.lineTo(lx + 4, y); } cx.stroke(); }
    BLD.forEach(b => drawB(b, now, night));
    const list = npcs.concat(K ? [K] : []).filter(vis).sort((a, b) => ny(a) - ny(b));
    for (const n of list) { fig(n, n.x, ny(n), now); if (sel === n) { cx.save(); cx.strokeStyle = ink; cx.setLineDash([2, 3]); cx.lineWidth = 1; cx.beginPath(); cx.ellipse(n.x, ny(n) + 1, 11 * Z(), 3.5 * Z(), 0, 0, 7); cx.stroke(); cx.restore(); } }
    if (night > .3) { cx.save(); cx.fillStyle = ink2; for (let i = 0; i < 14; i++) { cx.fillRect((i * 97.3) % W, 22 + (i * 53.7) % 20, 1.4, 1.4); } cx.restore(); }
  }

  /* ---- DOM ---- */
  function hud() {
    const c = $('#wd-clock'); if (c) c.textContent = 'Day ' + day + ' \u00b7 ' + hhmm(T);
    const k = $('#wd-ninja'); if (k && K) k.textContent = K.forced ? 'Kage is home \u2014 he slipped in from your launcher' : K.s === 'inside' ? 'Kage is asleep in his house' : 'Kage is ' + (K.s === 'walk' ? 'on patrol' : K.act === 'train' ? 'training' : 'keeping watch');
    const l = $('#wd-log'); if (l) l.innerHTML = logs.map(esc).join('<br>') || 'The town is waking up\u2026';
    const cd = $('#wd-card');
    if (cd) {
      if (!sel) { cd.classList.remove('on'); } else {
        const n = sel, b = BY[n.loc], now = n.s === 'inside' ? 'inside the ' + b.name.toLowerCase() : n.s === 'walk' ? 'walking to the ' + BY[n.dest].name.toLowerCase() : (NOTE[n.loc] || 'out and about');
        cd.innerHTML = '<div class="wd-n"><b>' + esc(n.name) + '</b><small>' + esc(n.ninja ? 'ninja' : n.job) + ' \u00b7 ' + esc(BY[n.home].name) + '</small></div><div class="wd-s">' + esc(now) + '</div>' + (poke ? '<div class="wd-q">' + esc(poke) + '</div>' : '') + '<div class="wd-b"><button class="chip" data-wd="hi">Say hi</button><button class="chip" data-wd="x">Close</button></div>';
        cd.classList.add('on');
      }
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ t: T, day, ts: Date.now() })); } catch (e) {} }
  function size() {
    const st = $('#wd-stage'); if (!st) return; const r = st.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(260, r.height);
    dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; geo();
  }
  function colors() { const cs = getComputedStyle(document.documentElement); ink = (cs.getPropertyValue('--ink') || '#111').trim(); paper = (cs.getPropertyValue('--paper') || '#eee').trim(); ink2 = (cs.getPropertyValue('--ink2') || '#777').trim(); }
  function hit(x, y) {
    let best = null, bd = 18 * Z(); const all = npcs.concat(K ? [K] : []);
    for (const n of all) { if (!vis(n)) continue; const d = Math.hypot(n.x - x, ny(n) - 11 * Z() - y); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  function hello(n) {
    const now = Date.now(); if (aiBusy || now < aiCool) return;
    const canAI = window.ninjaCanTalk && window.ninjaCanTalk() && window.aiRaw;
    if (!canAI) { poke = pick(CHAT); n.say = poke; n.bt = 4; hud(); return; }
    aiBusy = true; poke = '\u2026'; hud();
    const where = n.s === 'inside' ? 'inside the ' + BY[n.loc].name : (NOTE[n.loc] || 'out in town');
    window.aiRaw('You are ' + n.name + ', a stick-figure ' + (n.ninja ? 'ninja' : n.job) + ' living in a tiny town of stick people. You are ' + TRAIT[n.ninja ? 'ninja' : n.job] + '. Reply with one short line (max 14 words), plain text, no quotes, no emojis, in character.', 'It is ' + hhmm(T) + '. You are ' + where + '. Someone taps you and says hi.', 60)
      .then(r => { aiBusy = false; aiCool = Date.now() + 3000; if (r && r.ok && r.text) { poke = String(r.text).replace(/["\u201c\u201d*_`#]/g, '').trim().slice(0, 120); n.say = poke; n.bt = 6; } else poke = pick(CHAT); hud(); })
      .catch(() => { aiBusy = false; poke = pick(CHAT); hud(); });
  }
  function onTap(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, n = hit(x, y);
    if (n !== sel) poke = null; sel = n; hud();
  }

  function frame(now) {
    if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    T += dt / HOUR_S; if (T >= 24) { T -= 24; day++; log('Day ' + day + ' begins'); }
    // the launcher ninja slipping into his house icon sends Kage home too
    const away = !!(window.__stick && window.__stick.inHouse);
    if (K) {
      if (away && !K.forced) { K.forced = true; K.s = 'inside'; K.loc = 'dojo'; K.dest = 'dojo'; K.path = []; K.cl = null; K.pause = 0; log('Kage came home through the launcher'); if (sel === K) sel = null; }
      else if (!away && K.forced) { K.forced = false; K.t = rnd(1, 3); }
    }
    npcs.forEach(n => tick(n, dt)); if (K) tick(K, dt);
    if ((chatT -= dt) <= 0) { chatT = .3; chats(); }
    if ((hudT -= dt) <= 0) { hudT = .5; hud(); }
    if ((saveT -= dt) <= 0) { saveT = 5; save(); }
    render(now);
  }
  function build() {
    root.innerHTML = '<div class="bar" style="justify-content:space-between"><span class="eyebrow">Kage\u2019s house</span><span class="abtns"><button class="xbtn" data-close="stickworld" aria-label="Close"><svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span></div>' +
      '<div id="wd-hud"><span id="wd-clock"></span><span id="wd-ninja"></span></div>' +
      '<div id="wd-stage"><canvas id="wd-cv"></canvas><div id="wd-card"></div></div><div id="wd-log"></div>';
    cv = $('#wd-cv'); cx = cv.getContext('2d');
    cv.addEventListener('pointerdown', onTap);
    $('#wd-card').addEventListener('click', e => { const b = e.target.closest('[data-wd]'); if (!b) return; if (b.dataset.wd === 'x') { sel = null; poke = null; hud(); } else if (sel) hello(sel); });
  }
  const World = {
    start() {
      root = $('#stickworld'); if (!root) return;
      let sv = {}; try { sv = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
      day = sv.day || 1; T = sv.t == null ? 7 : sv.t;
      if (sv.ts) { const adv = Math.min(60 * 60, (Date.now() - sv.ts) / 1000) / HOUR_S; T += adv; while (T >= 24) { T -= 24; day++; } }
      build(); colors(); size();
      npcs = ROSTER.map(r => mk(r[0], r[1], r[2])); K = mk('Kage', 'ninja', 'dojo', true); K.sp = 36;
      npcs.forEach(place); place(K); logs = []; sel = null; poke = null;
      if (window.__stick && window.__stick.inHouse) { K.forced = true; K.s = 'inside'; K.loc = 'dojo'; log('Kage is home'); }
      running = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); hud();
      addEventListener('resize', World._rs = () => { colors(); size(); });
    },
    stop() { running = false; cancelAnimationFrame(raf); save(); if (World._rs) removeEventListener('resize', World._rs); }
  };
  window.World = World;
})();
