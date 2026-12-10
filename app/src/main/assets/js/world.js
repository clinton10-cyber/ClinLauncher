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
      sty: Math.floor(rnd(0, 5)), rag: Math.random() < .55, seed: rnd(0, 9), lane: pick([0, 0, 5, 9]), kid: job === 'student', forced: false, air: false, on: null, goal: null, ctl: 0, actT: 0, sti: 0, ist: null, ia: '', sub: null, subT: 0, it: 0, sf: 1, rx: null, cd: 0, itx: 0 };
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
    if (n.s === 'inside') n.x = BY[n.loc].x;
    n.y = 0; n.ist = null; n.rx = null; n.ia = '';
    n.dest = want; n.want = want; n.tx = spot(want, n); n.s = 'walk';
    if (Math.random() < .12 && performance.now() - logT > 6000) { logT = performance.now(); log(n.name + ' heads ' + (want === n.home ? 'home' : 'to the ' + BY[want].name.toLowerCase())); }
  }
  function arrive(n) {
    n.loc = n.dest; const b = BY[n.loc];
    if (n.ninja) {
      if (n.loc === 'dojo') { n.s = 'inside'; n.t = rnd(8, 18); enterIn(n, b); greet(n, b); }
      else { n.s = 'idle'; n.act = b.kind === 'park' ? 'train' : 'guard'; n.t = rnd(5, 10); }
      return;
    }
    if (b.kind === 'park') { n.s = 'idle'; park(n); n.t = rnd(5, 12); }
    else { n.s = 'inside'; n.t = rnd(7, 16); enterIn(n, b); greet(n, b); }
  }
  function park(n) {                                   // pick something to do in the park; sitting means finding a bench
    n.act = pick(['sit', 'stand', 'dance', 'wave', 'stand']);
    if (n.act === 'sit') { n.x = pick(benches) + rnd(-14, 14); n.f = Math.random() < .5 ? 1 : -1; n.lane = 0; }
  }
  function tick(n, dt) {
    if (n.forced) return;
    if (n.bt > 0) { n.bt -= dt; if (n.bt <= 0) n.say = ''; }
    n.cc -= dt;
    if (n.rx) { n.rx.t -= dt; if (n.rx.t <= 0) n.rx = null; else { if (n.rx.face != null) n.f = n.rx.face; n.ph += dt; return; } }
    if (n.ninja && (n.ctl > 0 || n.air || n.on)) { kage(n, dt); return; }
    if (n.s === 'inside') indoor(n, dt);
    if (n.pause > 0) { n.pause -= dt; return; }
    const blk = Math.floor(T / 2);
    if (n.blk !== blk) { n.blk = blk; if (n.s !== 'walk') n.t = Math.min(n.t, rnd(0, 8)); }
    if (n.s === 'inside' || n.s === 'idle') {
      n.t -= dt; if (n.t > 0) return;
      if (n.ia === 'exit') return;
      const w = wantFor(n, T);
      if (w !== n.loc) { if (n.s === 'inside' && view === n.loc) { n.pend = w; n.ist = 'walk'; n.itx = BY[n.loc].x; n.ia = 'exit'; n.rx = null; } else leave(n, w); }
      else {
        const b = BY[n.loc];
        if (!n.ninja && b.kind !== 'park') {            // people at work or at home step out for a breather, then go back in
          if (true) { n.s = 'inside'; n.t = rnd(6, 14); }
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
    else { n.s = 'inside'; n.t = rnd(1, 10); enterIn(n, b); n.x = n.itx; n.ist = 'do'; n.it = rnd(2, 8); n.f = n.sf; }
  }

  /* ---- life inside the buildings: stations, activities, and people reacting to each other ---- */
  // [name, fx along the room, activity, facing]
  const STN = {
    house: [['bed', .2, 'sleep', 1], ['sofa', .46, 'tv', 1], ['table', .8, 'eat', -1], ['stove', .92, 'cook', -1]],
    work: [['bench', .2, 'hammer', 1], ['anvil', .4, 'hammer', 1], ['plans', .74, 'read', 1], ['crate', .88, 'sipsit', -1]],
    cafe: [['counter', .22, 'serve', 1], ['t1', .46, 'sipsit', 1], ['t2', .68, 'sipsit', -1], ['t3', .9, 'sipsit', -1]],
    shop: [['counter', .22, 'serve', 1], ['s1', .5, 'browse', 1], ['s2', .72, 'browse', 1], ['s3', .9, 'browse', 1]],
    ninja: [['mat', .3, 'train', 1], ['tea', .5, 'meditate', 1], ['desk', .66, 'read', -1], ['futon', .84, 'sleep', 1]]
  };
  const JOKE = ['NEPA took light again', 'my wallet on diet', 'jollof wars again lol', 'heat no be small', 'guess who is late', 'chop life o'];
  const ARG = ['you owe me!', 'na lie!', 'not my fault!', 'abeg stop!', 'e don do!'], REPLY = ['no o!', 'i no talk am', 'you dey form', 'calm down!'];
  const SOLO = ['hmm...', 'where my keys?', 'nice day', 'i dey think', 'tea time soon'], GREET = ['welcome!', 'ah, you came', 'how far?', 'oya come in'];
  const SITS = { tv: 1, eat: 1, sipsit: 1 };
  let later = [];
  const everyone = () => K ? npcs.concat(K) : npcs;
  const after = (t, fn) => later.push({ t, fn });
  const stX = (b, i) => b.l + STN[b.kind][i][1] * b.w;
  function occ(b, i, me) { return everyone().some(o => o !== me && o.s === 'inside' && o.loc === b.id && o.sti === i); }
  function pickStn(n, b) {
    const S_ = STN[b.kind], night = T >= 22 || T < 6; let c = S_.map((_, i) => i).filter(i => !occ(b, i, n)); if (!c.length) c = S_.map((_, i) => i);
    if (night) { const bd = c.find(i => S_[i][2] === 'sleep'); if (bd != null) return bd; const sf = c.find(i => S_[i][2] === 'tv'); if (sf != null) return sf; }
    else { c = c.filter(i => S_[i][2] !== 'sleep' || Math.random() < .06); if (!c.length) c = [0]; }
    if (!night) { const want = (b.kind === 'cafe' || b.kind === 'shop') && (n.job === 'barista' || n.job === 'clerk') ? 'serve' : b.kind === 'work' && n.job === 'worker' ? 'hammer' : null; const w = want && c.find(i => S_[i][2] === want); if (w != null && Math.random() < .7) return w; if (n.ninja) { const t = c.find(i => S_[i][2] === 'train'); if (t != null && Math.random() < .6) return t; } }
    return pick(c);
  }
  function setStn(n, b, i) {
    const d = STN[b.kind][i], night = T >= 22 || T < 6;
    n.sti = i; n.itx = stX(b, i); n.ist = 'walk'; n.sf = d[3]; n.ia = (night && d[2] === 'tv') ? 'sleep' : d[2]; n.sub = null; n.subT = rnd(1, 3);
  }
  function enterIn(n, b) { setStn(n, b, pickStn(n, b)); }
  function indoor(n, dt) {
    const b = BY[n.loc]; if (!b || !STN[b.kind]) return;
    if (n.ist == null) { enterIn(n, b); }
    if (n.ist === 'walk') {
      const d = n.itx - n.x, step = (n.kid ? 62 : 46) * dt;
      if (Math.abs(d) <= step) { n.x = n.itx; n.ist = 'do'; n.it = rnd(6, 13); n.f = n.sf || n.f; if (n.ia === 'exit') { leave(n, n.pend); return; } }
      else { n.f = d < 0 ? -1 : 1; n.x += n.f * step; n.ph += dt * 8; }
      return;
    }
    n.ph += dt; n.it -= dt; n.subT -= dt;
    if (n.subT <= 0) { n.subT = rnd(1.4, 3); n.sub = (n.ia === 'sipsit' || n.ia === 'eat') ? (n.sub ? null : 'sip') : null; }
    if (n.ia === 'tv' && Math.random() < dt * .25) { const k = pick(['laugh', 'cheer']); n.rx = { a: k, t: 1.4, face: null, sit: true }; n.say = k === 'cheer' ? pick(['goal!', 'yes!']) : 'hahaha'; n.bt = 1.4; }
    if (n.it <= 0) { const b0 = BY[n.loc]; setStn(n, b0, pickStn(n, b0)); }
  }
  function greet(n, b) {                                               // somebody walks in: the room notices
    const O = everyone().filter(o => o !== n && o.s === 'inside' && o.loc === b.id && !o.forced && o.ia !== 'sleep' && o.ist === 'do');
    if (!O.length) return;
    if (n.ninja) { for (const o of O) { o.rx = { a: 'cheer', t: .8, face: sgn(n.x - o.x) }; o.say = pick(['ah ah!', 'ninja!', 'Kage!']); o.bt = 1.2; o.bo = 0; } return; }
    const g = pick(O), jb = (b.kind === 'cafe' || b.kind === 'shop') ? O.find(o => o.job === 'barista' || o.job === 'clerk') || g : g;
    after(.5, () => { jb.rx = { a: 'wave', t: 1, face: sgn(n.x - jb.x) }; jb.say = pick(GREET); jb.bt = 1.6; jb.bo = 0; });
  }
  const sgn = v => v < 0 ? -1 : 1;
  function say(n, t, d, o) { n.say = t; n.bt = d || 1.8; n.bo = o || 0; }
  function event(b) {
    const O = everyone().filter(o => o.s === 'inside' && o.loc === b.id && !o.forced && o.ist === 'do' && !o.rx && o.ia !== 'sleep');
    if (!O.length) return;
    if (O.length === 1) {
      const a = O[0], r = Math.random();
      if (r < .3) { a.rx = { a: 'cheer', t: 1.1 }; say(a, 'ahh', 1.2); }
      else if (r < .5) { say(a, 'yawn...', 1.6); }
      else if (r < .7 && (b.kind === 'house' || b.kind === 'cafe')) { a.rx = { a: 'dance', t: 3.2 }; say(a, 'la la la', 2.4); }
      else say(a, pick(SOLO), 2);
      return;
    }
    const a = pick(O), c = pick(O.filter(o => o !== a)), fa = sgn(c.x - a.x), r = Math.random(), third = O.filter(o => o !== a && o !== c);
    if (r < .26) {                                                       // a joke, and the room laughs
      a.rx = { a: 'argue', t: 1.6, face: fa }; say(a, pick(JOKE), 2.4);
      after(1.5, () => { for (const o of [c].concat(third.filter(() => Math.random() < .5))) { if (o.rx) continue; o.rx = { a: 'laugh', t: 2.2, face: sgn(a.x - o.x), sit: true }; say(o, pick(['hahaha', 'lol!', 'ah ah ah']), 1.8, 0); } a.rx = { a: 'cheer', t: 1 }; });
    } else if (r < .42) {                                                // a row
      a.rx = { a: 'argue', t: 3, face: fa, sit: true }; say(a, pick(ARG), 1.8);
      after(1.1, () => { c.rx = { a: 'argue', t: 2.2, face: -fa, sit: true }; say(c, pick(REPLY), 1.8); });
      after(3.2, () => { say(a, 'hmph!', 1.4); const b0 = BY[a.loc]; if (a.s === 'inside' && b0 && !a.rx) { let k = (a.sti + 1 + Math.floor(rnd(0, 2))) % STN[b0.kind].length; setStn(a, b0, k); } });
    } else if (r < .56) {                                                // sharing tea
      say(a, 'tea?', 1.4); after(1.2, () => { c.rx = { a: 'sip', t: 2, face: -fa, sit: true }; say(c, 'thanks!', 1.4); a.rx = { a: 'wave', t: .9, face: fa }; });
    } else if (r < .68) {                                                // gossip: a sidles over to c
      if (a.ia !== 'sleep') { a.ist = 'walk'; a.itx = c.x - fa * 18; a.ia = 'gossip'; a.sf = fa; a.it = rnd(3, 5); say(a, 'psst...', 1.6); after(1.8, () => { c.rx = { a: 'cheer', t: .9, face: -fa }; say(c, 'no way!', 1.4); }); }
    } else if (r < .8) {                                                 // high five
      a.rx = { a: 'cheer', t: 1.4, face: fa }; c.rx = { a: 'cheer', t: 1.4, face: -fa }; say(a, 'yes!', 1.2); say(c, 'yes!', 1.2, 14);
    } else if (r < .9 && a.home === c.home) {                            // family hug
      a.rx = { a: 'hug', t: 2.2, face: fa, heart: true }; c.rx = { a: 'hug', t: 2.2, face: -fa, heart: true }; say(a, 'aww', 1.6);
    } else if (third.length) {                                           // everyone gawps at a loud story
      a.rx = { a: 'argue', t: 2, face: fa }; say(a, 'you won\u2019t believe it', 2.2);
      after(1.6, () => { for (const o of O) if (o !== a && !o.rx) { o.rx = { a: 'cheer', t: .9, face: sgn(a.x - o.x) }; say(o, pick(['eh?!', 'ah ah!', 'serious?']), 1.2); } });
    } else { a.rx = { a: 'wave', t: 1, face: fa }; say(a, pick(GREET), 1.6); }
  }
  function evTick(dt) {
    for (const l of later) l.t -= dt;
    const due = later.filter(l => l.t <= 0); later = later.filter(l => l.t > 0); for (const l of due) { try { l.fn(); } catch (e) {} }
    for (const b of BLD) { if (b.kind === 'park') continue; b.ev = (b.ev == null ? rnd(1, 4) : b.ev) - dt; if (b.ev > 0) continue; b.ev = rnd(3.5, 7); event(b); }
  }

  /* ---- chats ---- */
  function chats() {
    const out = npcs.filter(n => vis(n) && !n.rx && n.pause <= 0 && n.cc <= 0 && n.act !== 'sit');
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
    const inn = n.s === 'inside', rx = n.rx, ia = n.ia;
    const ctl = n.ninja && !!n.goal && !n.air && n.actT <= 0 && n.pause <= 0 && !inn;
    const mv0 = ctl || (n.s === 'walk' && n.pause <= 0 && !n.air);
    const far = ctl ? Math.abs(n.goal.x - n.x) > 150 : Math.abs(n.tx - n.x) > 150;
    const run = mv0 && (n.ninja ? far : n.kid);
    let anim = 'idle', swing = null, hipO, rot = 0, sub = null, mv = false;
    if (n.air) anim = n.vy < 0 ? 'rise' : 'fall';
    else if (rx) {
      if (inn && SITS[ia]) { anim = 'sit'; hipO = 12; sub = rx.a === 'dance' || rx.a === 'wave' || rx.a === 'hug' ? null : rx.a; }
      else anim = rx.a;
    } else if (inn) {
      if (n.ist === 'walk') { anim = 'walk'; mv = true; }
      else if (ia === 'sleep') { anim = 'lie'; rot = n.f * 1.5708; hipO = 14; }
      else if (SITS[ia]) { anim = 'sit'; hipO = 12; sub = n.sub; }
      else if (ia === 'meditate') { anim = 'sit'; hipO = 3; }
      else if (ia === 'cook' || ia === 'serve') anim = 'stir';
      else if (ia === 'hammer') anim = 'hammer';
      else if (ia === 'read' || ia === 'browse') anim = 'read';
      else if (ia === 'train') { const c = (now / 1000) % 1.3; if (c < .3) swing = { t: c, dur: .3 }; }
    } else if (mv0) { mv = true; anim = run ? 'run' : 'walk'; }
    else if (n.s === 'idle' || n.actT > 0) {
      const a = n.act;
      if (a === 'sit') { anim = 'sit'; hipO = 12; } else if (a === 'dance') anim = 'dance'; else if (a === 'wave') anim = 'wave'; else if (a === 'flex') anim = 'flex'; else if (a === 'point') anim = 'point';
      else if (a === 'train') { const c = (now / 1000) % 1.3; if (c < .3) swing = { t: c, dur: .3 }; }
    }
    return { x: 0, y: 0, f: n.f, anim, ph: n.ph, rot, sub, st: n.air ? 'air' : 'stand', t: now / 1000, en: 100, swing, hurt: 0, shake: 0, vx: mv && (mv0 || inn) ? n.f * 60 : 0, hipO, npc: !n.ninja, sty: n.sty, rag: n.rag, seed: n.seed };
  }
  const ln = n => n.s === 'inside' ? 0 : n.lane;
  function figure(n, now) {
    const sc = n.ninja ? 1.02 : n.kid ? .82 : 1, y = GY + (n.ninja ? n.y : ln(n) + n.y);
    cx.save(); cx.translate(n.x, y); cx.scale(sc, sc);
    window.Stick.drawActor(cx, actor(n, now), now, { ink, paper, season: n.ninja });
    cx.restore();
    cx.save(); cx.fillStyle = ink; cx.strokeStyle = ink; cx.lineWidth = 1.2;
    if (n.s === 'inside' && n.ia === 'sleep' && !n.rx) { const k = (now / 700) % 3; cx.font = '700 9px ui-monospace,monospace'; cx.textAlign = 'center'; cx.fillText('z', n.x + n.f * 30, y - 24 - k * 5); cx.fillText('Z', n.x + n.f * 38, y - 34 - k * 5); }
    if (n.rx && n.rx.heart) { const hx = n.x, hy = y - 78 - Math.sin(now / 200) * 2; cx.beginPath(); cx.moveTo(hx, hy + 4); cx.bezierCurveTo(hx - 7, hy - 2, hx - 3, hy - 7, hx, hy - 2); cx.bezierCurveTo(hx + 3, hy - 7, hx + 7, hy - 2, hx, hy + 4); cx.fill(); }
    if (n.rx && n.rx.a === 'dance') { for (let i = 0; i < 2; i++) { const t = ((now / 900) + i * .5) % 1, nx = n.x + (i ? 16 : -16), ny = y - 50 - t * 28; cx.globalAlpha = 1 - t; cx.beginPath(); cx.arc(nx, ny, 2.4, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(nx + 2.2, ny); cx.lineTo(nx + 2.2, ny - 9); cx.stroke(); } }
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
  function drawRoom(b, now, night, inView) {
    const cnt = inside(b.id), occ = cnt > 0, x = b.l, w = b.w, h = b.h, top = GY - h, dc = b.x, X = f => x + f * w;
    cx.save(); cx.strokeStyle = ink; cx.fillStyle = paper; cx.lineWidth = 1.7; cx.lineJoin = 'round'; cx.lineCap = 'round';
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
    const fh = b.kind === 'ninja' ? b.roof : h, rt = GY - fh;                      // the room: open at the front like a dolls' house
    const doing = a => everyone().some(n => n.s === 'inside' && n.loc === b.id && n.ist === 'do' && n.ia === a && !n.forced);
    const rect = (rx, ry, rw, rh, fill) => { cx.beginPath(); cx.rect(rx, ry, rw, rh); if (fill !== false) { cx.fillStyle = paper; cx.fill(); } cx.stroke(); };
    const line = (x1, y1, x2, y2, lw) => { cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); stroke(ink, lw || 1.7); };
    const clock = (mx, my) => { cx.beginPath(); cx.arc(mx, my, 7, 0, 7); cx.fillStyle = paper; cx.fill(); cx.stroke(); const ha = (T % 12) / 12 * 6.283 - 1.571, ma = (T % 1) * 6.283 - 1.571; cx.beginPath(); cx.moveTo(mx, my); cx.lineTo(mx + Math.cos(ha) * 3.6, my + Math.sin(ha) * 3.6); cx.moveTo(mx, my); cx.lineTo(mx + Math.cos(ma) * 5.4, my + Math.sin(ma) * 5.4); cx.lineWidth = 1.1; cx.stroke(); cx.lineWidth = 1.7; };
    const lamp = (lx, len) => { line(lx, rt, lx, rt + len, 1.2); cx.beginPath(); cx.moveTo(lx - 9, rt + len + 8); cx.lineTo(lx - 3, rt + len); cx.lineTo(lx + 3, rt + len); cx.lineTo(lx + 9, rt + len + 8); cx.closePath(); cx.fillStyle = paper; cx.fill(); cx.stroke(); if (night > .3 && occ) { cx.save(); cx.globalAlpha = .1; cx.fillStyle = ink; cx.beginPath(); cx.arc(lx, rt + len + 8, 34, 0, 7); cx.fill(); cx.restore(); } };
    const steam = (sx, sy, k) => { cx.save(); cx.lineWidth = 1.1; cx.strokeStyle = ink2; for (let i = 0; i < 3; i++) { const t = ((now / 900) + i / 3) % 1; cx.globalAlpha = (1 - t) * .8; cx.beginPath(); cx.arc(sx + Math.sin(now / 300 + i * 2) * 2.5, sy - t * 16 * (k || 1), 1.6 + t * 2.6, 0, 7); cx.stroke(); } cx.restore(); };
    const chair = (cx0, fc) => { cx.beginPath(); cx.moveTo(cx0 - 6 * fc, GY - 14); cx.lineTo(cx0 + 6 * fc, GY - 14); cx.moveTo(cx0 - 5 * fc, GY - 14); cx.lineTo(cx0 - 5 * fc, GY); cx.moveTo(cx0 + 5 * fc, GY - 14); cx.lineTo(cx0 + 5 * fc, GY); cx.moveTo(cx0 - 6 * fc, GY - 14); cx.lineTo(cx0 - 6 * fc, GY - 30); stroke(ink, 1.5); };
    const dots = (x0, y0, x1, y1, step) => { cx.fillStyle = ink2; for (let yy = y0; yy < y1; yy += step) for (let xx = x0 + ((yy / step | 0) % 2) * step / 2; xx < x1; xx += step) cx.fillRect(xx, yy, 1.2, 1.2); };
    // back wall, wallpaper, wainscot
    cx.beginPath(); cx.rect(x, rt, w, fh); cx.fillStyle = paper; cx.fill();
    dots(x + 8, rt + 14, x + w - 6, GY - 34, 14);
    if (night > .4) { cx.save(); cx.globalAlpha = occ ? .05 : .2; cx.fillStyle = ink; cx.fillRect(x, rt, w, fh); cx.restore(); }
    cx.save(); cx.setLineDash([3, 4]); line(x, GY - 30, x + w, GY - 30, 1); cx.restore();
    if (b.kind === 'house') {
      const sx = X(.46), tvx = X(.64), tbx = X(.8), stx = X(.94), bx = X(.2);
      const wx = X(.34), wy = rt + 20; rect(wx - 11, wy, 22, 28); line(wx, wy, wx, wy + 28, 1); line(wx - 11, wy + 14, wx + 11, wy + 14, 1);
      if (night > .4) { cx.beginPath(); cx.arc(wx - 4, wy + 8, 3, 0, 7); cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper; cx.beginPath(); cx.arc(wx - 2.5, wy + 7, 2.6, 0, 7); cx.fill(); } else { cx.beginPath(); cx.arc(wx + 5, wy + 8, 3, 0, 7); cx.stroke(); }
      cx.beginPath(); cx.moveTo(wx - 14, wy - 2); cx.lineTo(wx - 14, wy + 26); cx.lineTo(wx - 8, wy + 22); cx.lineTo(wx - 8, wy - 2); cx.moveTo(wx + 14, wy - 2); cx.lineTo(wx + 14, wy + 26); cx.lineTo(wx + 8, wy + 22); cx.lineTo(wx + 8, wy - 2); cx.lineWidth = 1.1; cx.stroke(); cx.lineWidth = 1.7;
      clock(X(.55), rt + 18); lamp(X(.5), 14);
      rect(sx - 8, rt + 30, 18, 13); line(sx - 4, rt + 36, sx + 4, rt + 34, 1);                                           // picture over the sofa
      rect(bx - 30, GY - 12, 64, 6); line(bx - 30, GY - 6, bx - 30, GY); line(bx + 34, GY - 6, bx + 34, GY); rect(bx + 34, GY - 32, 5, 26);   // bed
      cx.beginPath(); cx.ellipse(bx + 24, GY - 16, 9, 3.6, 0, 0, 7); cx.fillStyle = paper; cx.fill(); cx.stroke(); cx.save(); cx.setLineDash([3, 3]); line(bx - 26, GY - 9, bx + 12, GY - 9, 1); cx.restore();
      rect(sx - 19, GY - 13, 38, 13); rect(sx - 21, GY - 27, 9, 27); rect(sx + 14, GY - 20, 8, 20); line(sx - 6, GY - 13, sx - 6, GY, 1);                  // sofa
      const on = doing('tv'); rect(tvx - 12, GY - 14, 24, 14); rect(tvx - 10, GY - 36, 20, 22);
      if (on) { cx.save(); cx.fillStyle = ink; cx.globalAlpha = .12 + .1 * Math.sin(now / 90); cx.fillRect(tvx - 8, GY - 34, 16, 18); cx.globalAlpha = 1; cx.strokeStyle = ink; cx.lineWidth = 1; for (let i = 0; i < 4; i++) { const yy = GY - 33 + ((now / 60 + i * 5) % 17); cx.beginPath(); cx.moveTo(tvx - 8, yy); cx.lineTo(tvx - 8 + 16 * hash(Math.floor(now / 100) + i), yy); cx.stroke(); } cx.restore(); } else { line(tvx - 7, GY - 30, tvx - 2, GY - 22, 1); }
      rect(tbx - 12, GY - 22, 24, 4); line(tbx - 9, GY - 18, tbx - 9, GY); line(tbx + 9, GY - 18, tbx + 9, GY); chair(tbx - 22, 1); chair(tbx + 22, -1);   // dining table + chairs
      if (doing('eat')) { cx.beginPath(); cx.arc(tbx - 3, GY - 25, 3, Math.PI, 0); cx.stroke(); steam(tbx - 3, GY - 27, .7); }
      rect(stx - 11, GY - 26, 22, 26); line(stx - 8, GY - 20, stx + 8, GY - 20, 1); cx.beginPath(); cx.arc(stx - 4, GY - 26, 3, 0, 7); cx.arc(stx + 5, GY - 26, 3, 0, 7); cx.lineWidth = 1; cx.stroke(); cx.lineWidth = 1.7;  // stove
      rect(stx - 9, rt + 12, 18, 10); if (doing('cook')) { steam(stx - 4, GY - 30, 1.5); steam(stx + 5, GY - 30, 1.2); }
    } else if (b.kind === 'work') {
      const bx = X(.2), ax = X(.46), fx = X(.6), px = X(.74), crx = X(.92);
      rect(x + 10, rt + 14, 70, 34); for (const [tx0, ty0] of [[18, 22], [32, 22], [46, 22], [60, 22], [24, 36], [40, 36], [56, 36]]) line(x + tx0, rt + ty0, x + tx0, rt + ty0 + 8, 1.2);   // pegboard of tools
      rect(bx - 30, GY - 26, 60, 6); line(bx - 26, GY - 20, bx - 26, GY); line(bx + 26, GY - 20, bx + 26, GY); rect(bx + 14, GY - 34, 8, 8);   // bench + vise
      cx.beginPath(); cx.moveTo(ax - 12, GY - 16); cx.lineTo(ax + 12, GY - 16); cx.lineTo(ax + 7, GY - 10); cx.lineTo(ax + 4, GY - 10); cx.lineTo(ax + 6, GY); cx.lineTo(ax - 6, GY); cx.lineTo(ax - 4, GY - 10); cx.lineTo(ax - 8, GY - 10); cx.closePath(); cx.fillStyle = paper; cx.fill(); cx.stroke();   // anvil
      if (doing('hammer')) { cx.save(); cx.strokeStyle = ink; cx.lineWidth = 1.2; const fr = Math.floor(now / 90); for (let i = 0; i < 5; i++) { const a = hash(fr * 7 + i) * 3.14 + 3.14, d = 5 + hash(fr + i * 3) * 12; cx.beginPath(); cx.moveTo(ax + (i % 2 ? 7 : -7), GY - 17); cx.lineTo(ax + (i % 2 ? 7 : -7) + Math.cos(a) * d, GY - 17 + Math.sin(a) * d); cx.stroke(); } cx.restore(); }
      rect(fx - 13, GY - 30, 26, 30); cx.beginPath(); cx.moveTo(fx - 7, GY - 8); cx.quadraticCurveTo(fx - 3, GY - 22 - Math.sin(now / 90) * 4, fx, GY - 12); cx.quadraticCurveTo(fx + 3, GY - 24 + Math.sin(now / 110) * 4, fx + 7, GY - 8); cx.stroke(); line(fx - 4, rt + 36, fx - 4, GY - 30, 5);   // forge + flue
      rect(px - 20, GY - 22, 40, 4); line(px - 16, GY - 18, px - 16, GY); line(px + 16, GY - 18, px + 16, GY); cx.beginPath(); cx.rect(px - 12, GY - 26, 24, 4); cx.stroke(); line(px - 8, GY - 24, px + 6, GY - 24, .8);   // plans table
      for (let i = 0; i < 3; i++) rect(crx - 10, GY - 14 * (i + 1), 20, 14); line(crx - 10, GY - 7, crx + 10, GY - 7, .8);
      lamp(X(.4), 16); lamp(X(.8), 14); clock(X(.9), rt + 16);
    } else if (b.kind === 'cafe') {
      const cox = X(.18);
      rect(x + 10, rt + 12, 50, 26); cx.font = '700 7px ui-monospace,monospace'; cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('MENU', x + 35, rt + 19); for (let i = 0; i < 3; i++) line(x + 16, rt + 25 + i * 4, x + 54 - i * 6, rt + 25 + i * 4, .9);
      rect(cox - 28, GY - 28, 56, 28); line(cox - 28, GY - 14, cox + 28, GY - 14, 1); rect(cox - 22, GY - 40, 16, 12); rect(cox - 24, GY - 44, 20, 4);                      // counter + espresso machine
      rect(cox + 8, GY - 38, 18, 10); cx.beginPath(); cx.arc(cox + 17, GY - 33, 3, 0, 7); cx.stroke();
      if (doing('serve') || occ) steam(cox - 14, GY - 46, 1.2);
      for (const f of [.48, .7, .9]) { const tx = X(f); line(tx - 13, GY - 20, tx + 13, GY - 20, 2); line(tx, GY - 20, tx, GY); line(tx - 8, GY, tx + 8, GY); chair(tx - 22, 1); if (f < .85) chair(tx + 22, -1); if (occ) steam(tx - 4, GY - 21, .6); }
      for (const f of [.3, .6, .85]) { const hx = X(f); line(hx, rt, hx, rt + 16, 1); cx.beginPath(); cx.arc(hx, rt + 22, 6, 0, 3.14); cx.fillStyle = paper; cx.fill(); cx.stroke(); cx.lineWidth = 1; cx.beginPath(); cx.moveTo(hx - 4, rt + 26); cx.lineTo(hx - 8, rt + 36 + Math.sin(now / 700 + f * 9) * 1.5); cx.moveTo(hx + 4, rt + 26); cx.lineTo(hx + 8, rt + 35 + Math.sin(now / 800 + f * 7) * 1.5); cx.stroke(); cx.lineWidth = 1.7; }
      clock(X(.97) - 12, rt + 18);
      cx.beginPath(); cx.moveTo(x + 4, rt + 6); for (let i = 1; i <= 10; i++) cx.lineTo(x + 4 + (w - 8) * i / 10, rt + 6 + (i % 2 ? 6 : 0) + Math.sin(i) * 1.2); cx.lineWidth = 1; cx.stroke(); cx.lineWidth = 1.7;   // string lights
      if (night > .3) { cx.save(); cx.fillStyle = ink; for (let i = 1; i < 10; i += 2) { cx.beginPath(); cx.arc(x + 4 + (w - 8) * i / 10, rt + 14, 2, 0, 7); cx.fill(); } cx.restore(); }
    } else if (b.kind === 'shop') {
      const cox = X(.17);
      rect(cox - 26, GY - 26, 52, 26); rect(cox - 14, GY - 38, 16, 12); line(cox - 12, GY - 34, cox, GY - 34, 1); rect(cox + 6, GY - 32, 10, 6);                 // counter + till
      for (let r = 0; r < 3; r++) { const sy = GY - 24 - r * 26; line(X(.36), sy, X(.98), sy, 2.4); for (let i = 0; i < 9; i++) { const ix = X(.38) + i * (w * .62 / 9), k = Math.floor(hash(i * 3 + r * 11 + b.x) * 4); cx.beginPath(); if (k === 0) cx.rect(ix, sy - 10, 8, 10); else if (k === 1) { cx.arc(ix + 4, sy - 5, 5, 0, 7); } else if (k === 2) { cx.rect(ix + 2, sy - 14, 5, 14); cx.rect(ix + 3, sy - 17, 3, 3); } else { cx.moveTo(ix, sy); cx.lineTo(ix + 4, sy - 12); cx.lineTo(ix + 8, sy); cx.closePath(); } cx.fillStyle = paper; cx.fill(); cx.stroke(); } }
      line(X(.25), rt, X(.25), rt + 12, 1); cx.save(); cx.translate(X(.25), rt + 12); cx.rotate(Math.sin(now / 700) * .08); rect(-18, 0, 36, 14); cx.font = '700 8px ui-monospace,monospace'; cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('SALE', 0, 7.5); cx.restore();
      lamp(X(.6), 14); clock(X(.33), rt + 16);
    } else if (b.kind === 'ninja') {
      cx.beginPath(); cx.rect(X(.04), GY - 5, w * .5, 5); cx.fillStyle = paper; cx.fill(); cx.stroke(); cx.lineWidth = .9; for (let i = 1; i < 6; i++) line(X(.04) + i * w * .5 / 6, GY - 5, X(.04) + i * w * .5 / 6, GY, .9); cx.lineWidth = 1.7;   // tatami
      const dx0 = X(.12); line(dx0, GY, dx0, GY - 42, 4); line(dx0 - 12, GY - 34, dx0 + 12, GY - 34, 3); line(dx0 - 10, GY - 26, dx0 + 10, GY - 26, 2); cx.beginPath(); cx.arc(dx0, GY - 46, 5, 0, 7); cx.fillStyle = paper; cx.fill(); cx.stroke();    // training dummy
      rect(X(.36), rt + 22, 50, 5); for (let i = 0; i < 3; i++) line(X(.36) + 8 + i * 15, rt + 20, X(.36) + 14 + i * 15, rt + 2, 2.2);                  // sword rack
      line(X(.58), rt, X(.58), rt + 14, 1); rect(X(.58) - 9, rt + 14, 18, 30); line(X(.58) - 4, rt + 24, X(.58) + 4, rt + 24, 1.2); line(X(.58) - 4, rt + 31, X(.58) + 4, rt + 31, 1.2);   // hanging scroll
      lamp(X(.5), 18);
      const dsx = X(.7); rect(dsx - 16, GY - 14, 32, 4); line(dsx - 12, GY - 10, dsx - 12, GY); line(dsx + 12, GY - 10, dsx + 12, GY); cx.beginPath(); cx.arc(dsx + 8, GY - 18, 2.6, 0, 7); cx.stroke(); cx.beginPath(); cx.moveTo(dsx + 8, GY - 21); cx.lineTo(dsx + 8 + Math.sin(now / 130) * 1.2, GY - 26); cx.stroke();   // low desk + candle
      const fu = X(.84); rect(fu - 28, GY - 8, 56, 8); cx.beginPath(); cx.ellipse(fu + 20, GY - 11, 8, 3, 0, 0, 7); cx.fillStyle = paper; cx.fill(); cx.stroke();        // futon
      line(X(.96), GY, X(.96), GY - 40, 2.4); for (let i = 0; i < 3; i++) { cx.beginPath(); cx.moveTo(X(.96), GY - 14 - i * 12); cx.lineTo(X(.96) + 8, GY - 20 - i * 12); cx.stroke(); }   // bamboo
    }
    // side walls + roof slab
    cx.beginPath(); cx.moveTo(x, GY); cx.lineTo(x, rt); cx.moveTo(x + w, GY); cx.lineTo(x + w, rt); stroke(ink, 3);
    if (inView) { cx.restore(); return; }
    if (b.kind === 'ninja') {                                                  // closed upper floor with a curved tiled roof
      const uw = w * .62, ux = dc - uw / 2, ut = rt - 62;
      cx.beginPath(); cx.rect(x - 8, rt - 6, w + 16, 6); cx.fillStyle = paper; cx.fill(); cx.stroke();
      cx.beginPath(); cx.rect(ux, ut + 10, uw, rt - 6 - ut - 10); cx.fill(); cx.stroke();
      cx.beginPath(); cx.moveTo(ux - 12, ut + 12); cx.quadraticCurveTo(dc, ut - 22, ux + uw + 12, ut + 12); cx.lineTo(ux - 12, ut + 12); cx.fill(); cx.stroke();
      cx.lineWidth = .8; for (let i = 1; i < 6; i++) { const t = i / 6; cx.beginPath(); cx.moveTo(ux - 12 + (uw + 24) * t, ut + 12); cx.lineTo(ux - 12 + (uw + 24) * t, ut + 12 - Math.sin(t * Math.PI) * 17); cx.stroke(); } cx.lineWidth = 1.7;
      rect(dc - 9, ut + 24, 18, 18); const px = ux + uw - 6; line(px, ut + 6, px, ut - 24, 2); cx.beginPath(); cx.moveTo(px, ut - 24); cx.lineTo(px + 16 + Math.sin(now / 200) * 2, ut - 19); cx.lineTo(px, ut - 13); cx.fillStyle = ink; cx.fill(); cx.fillStyle = paper;
    } else {
      cx.beginPath(); cx.rect(x - 7, top - 7, w + 14, 7); cx.fillStyle = paper; cx.fill(); cx.stroke();                         // flat zinc roof slab (Kage can stand on it)
      cx.lineWidth = .8; cx.beginPath(); for (let rx = x - 3; rx < x + w + 4; rx += 7) { cx.moveTo(rx, top - 6); cx.lineTo(rx, top - 1); } cx.stroke(); cx.lineWidth = 1.7;
      if (b.kind === 'house') { const tx = x + w - 34; cx.beginPath(); cx.moveTo(tx - 9, top - 7); cx.lineTo(tx - 9, top - 13); cx.moveTo(tx + 9, top - 7); cx.lineTo(tx + 9, top - 13); cx.stroke(); cx.beginPath(); cx.rect(tx - 11, top - 33, 22, 20); cx.fillStyle = paper; cx.fill(); cx.stroke(); }
      else if (b.kind === 'work') { const cxm = x + w - 30; cx.beginPath(); cx.rect(cxm - 6, top - 38, 12, 31); cx.fillStyle = paper; cx.fill(); cx.stroke(); for (let i = 0; i < 3; i++) { const t = ((now / 1400) + i / 3) % 1; cx.globalAlpha = (1 - t) * .7; cx.beginPath(); cx.arc(cxm + t * 14 + Math.sin(now / 400 + i) * 3, top - 42 - t * 34, 3 + t * 5, 0, 7); cx.stroke(); } cx.globalAlpha = 1; }
      else { cx.beginPath(); for (let i = 0; i < 7; i++) { const a0 = x - 4 + i * (w + 8) / 7, a1 = x - 4 + (i + 1) * (w + 8) / 7; cx.moveTo(a0, top); cx.lineTo(a1, top); cx.lineTo(a1 - 1, top + 8); cx.lineTo(a0 + 1, top + 8); cx.lineTo(a0, top); } cx.stroke(); for (let i = 1; i < 7; i += 2) { const a0 = x - 4 + i * (w + 8) / 7, a1 = x - 4 + (i + 1) * (w + 8) / 7; cx.fillStyle = ink; cx.fillRect(a0, top, a1 - a0, 8); } }   // striped valance
    }
    const nm = b.name.toUpperCase() + (cnt ? ' \u00b7 ' + cnt : ''); cx.font = '700 9px ui-monospace,monospace'; const sw = cx.measureText(nm).width + 14, sy = b.kind === 'ninja' ? rt - 86 : top - 24;   // sign on the roof
    cx.fillStyle = paper; cx.beginPath(); cx.rect(dc - sw / 2, sy, sw, 14); cx.fill(); cx.stroke();
    cx.fillStyle = ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(nm, dc, sy + 7.5);
    cx.restore();
  }
  function drawFacade(b, now, night) {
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
  function drawB(b, now, night) { if (b.kind === 'park') drawRoom(b, now, night, false); else drawFacade(b, now, night); }
  /* ---- stepping inside: every house is its own full-screen room ---- */
  let view = null, iv = { Zi: 1, ox: 0, fl: 0 };
  function renderInterior(now) {
    const b = BY[view], night = dark(T), fh = b.kind === 'ninja' ? b.roof : b.h;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); cx.fillStyle = paper; cx.fillRect(0, 0, W, H);
    const Zi = Math.min(W / b.w, (H * .6) / fh), fl = H - Math.max(58, H * .15), sGY = GY, sZs = Zs;
    const vw = W / Zi, ox = (vw - b.w) / 2; iv = { Zi, ox, fl };
    Zs = Zi; GY = fl / Zi;
    cx.scale(Zi, Zi); cx.translate(-b.l + ox, 0);
    const x0 = b.l - ox, x1 = b.r + ox, rt = GY - fh, vh = H / Zi;
    cx.save(); cx.strokeStyle = ink2; cx.lineWidth = 1; cx.beginPath(); cx.rect(x0 - 2, -2, vw + 4, rt + 2); cx.clip();     // the roof structure above the ceiling
    cx.beginPath(); for (let k = -vh; k < vw + vh; k += 9) { cx.moveTo(x0 + k, rt); cx.lineTo(x0 + k + vh, rt - vh); } cx.stroke(); cx.restore();
    cx.beginPath(); cx.moveTo(x0, rt); cx.lineTo(x1, rt); cx.stroke(); cx.lineWidth = 1.7;
    drawRoom(b, now, night, true);
    cx.fillStyle = ink2; cx.strokeStyle = ink; cx.lineWidth = 1.2;                                                  // floor and doormat
    cx.fillStyle = paper; cx.fillRect(x0, GY, vw, vh - GY); cx.beginPath(); cx.moveTo(x0, GY); cx.lineTo(x1, GY); cx.stroke();
    cx.lineWidth = .9; cx.strokeStyle = ink2; cx.beginPath(); for (let k = 1; k < 5; k++) { const yy = GY + k * k * 1.7; cx.moveTo(x0, yy); cx.lineTo(x1, yy); } cx.stroke();
    cx.strokeStyle = ink; cx.lineWidth = 1.4; cx.beginPath(); cx.rect(b.x - 18, GY + 5, 36, 9); cx.stroke(); cx.fillStyle = ink2; cx.font = '6px ui-monospace,monospace'; cx.textAlign = 'center'; cx.fillText('WELCOME', b.x, GY + 12);
    const list = everyone().filter(n => n.s === 'inside' && n.loc === view && !n.forced).sort((a, c) => a.x - c.x);
    for (const n of list) { figure(n, now); if (sel === n) ring(n, GY, 15); }
    GY = sGY; Zs = sZs;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (night > .05) { cx.save(); cx.fillStyle = ink; cx.globalAlpha = night * .1; cx.fillRect(0, 0, W, H); cx.restore(); }
  }
  function openView(id) { view = id; sel = null; poke = null; free = 0; const bk = $('#wd-back'); if (bk) bk.classList.add('on'); hud(); }
  function closeView() { view = null; sel = null; poke = null; const bk = $('#wd-back'); if (bk) bk.classList.remove('on'); hud(); }
  function tapInterior(sx, sy) {
    const b = BY[view], wx = sx / iv.Zi - iv.ox + b.l, wy = sy / iv.Zi; let best = null, bd = 34;
    for (const n of everyone()) { if (n.s !== 'inside' || n.loc !== view || n.forced) continue; const d = Math.hypot(n.x - wx, iv.fl / iv.Zi - 30 - wy); if (d < bd) { bd = d; best = n; } }
    if (best) { if (best !== sel) poke = null; sel = best; } else { sel = null; poke = null; }
    hud();
  }
  function layerHills(par, baseY, amp, seed, dash) {
    cx.beginPath(); for (let sx = 0; sx <= VW + 8; sx += 8) { const wx = sx + cam * par, y = baseY - amp * (Math.sin(wx * .004 + seed) + .55 * Math.sin(wx * .0113 + seed * 2.3) + .5); sx ? cx.lineTo(sx, y) : cx.moveTo(sx, y); }
    cx.strokeStyle = ink2; cx.lineWidth = 1.1; if (dash) cx.setLineDash([3, 4]); cx.stroke(); cx.setLineDash([]);
  }
  function ring(n, y, rx) { cx.save(); cx.strokeStyle = ink; cx.setLineDash([2, 3]); cx.lineWidth = 1; cx.beginPath(); cx.ellipse(n.x, y + 1, rx, 4, 0, 0, 7); cx.stroke(); cx.restore(); }
  function render(now) {
    if (view) return renderInterior(now);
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
    const c = $('#wd-clock'); if (c) c.textContent = 'Day ' + day + ' \u00b7 ' + hhmm(T) + (view ? ' \u00b7 ' + BY[view].name : '');
    const k = $('#wd-ninja'); if (k && K) k.textContent = K.forced ? 'Kage is home \u2014 he slipped in from your launcher' : K.s === 'inside' ? 'Kage is asleep in his house' : K.ctl > 0 || K.air ? 'Kage is on your orders' : 'Kage is ' + (K.s === 'walk' ? 'on patrol' : K.act === 'train' ? 'training' : 'keeping watch');
    const l = $('#wd-log'); if (l) l.innerHTML = logs.map(esc).join('<br>') || (view ? 'Tap anyone to chat.' : 'Tap a house to go inside.');
    const fb = $('#wd-follow'); if (fb) fb.classList.toggle('on', free > 0 && !view);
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
    if (view) return tapInterior(sx, sy);
    const wx = sx / Zs + cam, wy = sy / Zs, n = hit(wx, wy);
    if (n) { if (n !== sel) poke = null; sel = n; hud(); return; }
    if (sel) { sel = null; poke = null; hud(); }
    if (!K || K.forced) return;
    const p = PLAT.find(q => wx >= q.l - 6 && wx <= q.r + 6 && wy < GY - q.y + 16 && wy > GY - q.y - 70);   // tapped a rooftop?
    if (!p) { const bd = BLD.find(q => q.kind !== 'park' && wx >= q.l && wx <= q.r && wy > GY - q.roof + 10 && wy < GY - 10); if (bd) { openView(bd.id); return; } }   // tapped a house: go in
    K.goal = p ? { x: clamp(wx, p.l + 12, p.r - 12), roof: p } : { x: clamp(wx, 20, WW - 20) };
    K.ctl = 20; K.s = 'idle'; K.ist = null; K.ia = ''; K.rx = null; K.act = 'stand'; K.actT = 0; K.pause = 0; free = 0; K.say = pick(['on it.', 'going.', 'hai.', 'ok.']); K.bt = 1; K.bo = 0; hud();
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
      else if (!away && K.forced) { K.forced = false; K.t = rnd(1, 3); K.x = BY.dojo.x; enterIn(K, BY.dojo); }
    }
    npcs.forEach(n => tick(n, dt)); if (K) tick(K, dt);
    evTick(dt);
    if (K && !K.forced && K.s !== 'inside' && (K.ctl > 0 || K.s === 'walk')) for (const n of npcs) { n.cd -= dt; if (n.s !== 'inside' && !n.rx && n.cd <= 0 && Math.abs(n.x - K.x) < 60) { n.cd = rnd(18, 30); n.rx = { a: 'wave', t: 1, face: sgn(K.x - n.x) }; say(n, pick(['Kage!', 'ninja!', 'ah ah!', 'oya!']), 1.4); } }
    if ((chatT -= dt) <= 0) { chatT = .3; chats(); }
    if ((hudT -= dt) <= 0) { hudT = .5; hud(); }
    if ((saveT -= dt) <= 0) { saveT = 5; save(); }
    if (view) { render(now); return; }
    if (free > 0 && !drag) free -= dt;                                            // camera follows Kage unless the player has scrolled away
    if (!drag && free <= 0 && K) { const tx = clamp((K.s === 'inside' ? BY[K.loc].x : K.x) + (K.f || 1) * 36 - VW / 2, 0, Math.max(0, WW - VW)); cam += (tx - cam) * Math.min(1, dt * 3.2); }
    render(now);
  }
  function build() {
    root.innerHTML = '<div class="bar" style="justify-content:space-between"><span class="eyebrow">Kage\u2019s house</span><span class="abtns"><button class="xbtn" data-close="stickworld" aria-label="Close"><svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span></div>' +
      '<div id="wd-hud"><span id="wd-clock"></span><span id="wd-ninja"></span></div>' +
      '<div id="wd-stage"><canvas id="wd-cv"></canvas><canvas id="wd-mm"></canvas><button class="chip" id="wd-follow">Follow Kage</button><button class="chip" id="wd-back">Back to street</button><div id="wd-card"></div></div><div id="wd-log"></div>';
    cv = $('#wd-cv'); cx = cv.getContext('2d'); mm = $('#wd-mm'); mx = mm.getContext('2d');
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) cv.addEventListener(t, ptr);
    mm.addEventListener('pointerdown', e => { const r = mm.getBoundingClientRect(); cam = clamp((e.clientX - r.left) / r.width * WW - VW / 2, 0, Math.max(0, WW - VW)); free = 7; hud(); });
    $('#wd-follow').addEventListener('click', () => { free = 0; sel = null; hud(); });
    $('#wd-back').addEventListener('click', closeView);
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
      view = null; running = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); hud();
      addEventListener('resize', World._rs = () => { colors(); size(); });
    },
    stop() { running = false; cancelAnimationFrame(raf); save(); if (World._rs) removeEventListener('resize', World._rs); }
  };
  window.World = World;
})();
