/* Stickman · lives on the home and lock (glance) screens.
 * Every text line and icon is solid ground for him. Tap anywhere and he goes there by any means:
 * walk, run, jump, climb a wall, shout for a ladder, or strap on the jetpack. Idle, he does his own thing.
 */
(() => {
  'use strict';
  const cv = document.createElement('canvas'); cv.id = 'stick'; document.body.appendChild(cv);
  const cx = cv.getContext('2d');
  const $ = s => document.querySelector(s);
  let W = 0, H = 0, dpr = 1, plats = [], ground = 0, ink = '#111', paper = '#eee', enabled = () => true;
  let scope = '', running = false, last = 0, acc = 0, platT = 0, gate = 0, shown = false;
  const GR = 2300, LEG = 25;
  // every launcher-owned screen he's allowed to roam: scope name -> its root element
  const STAGE = { home: '#home', drawer: '#drawer', recents: '#recents', chat: '#chat', ink: '#ink', iconlist: '#iconlist', lockscr: '#lockscr', glance: '#glance' };
  let prop = null; // null | 'gun' | 'knife' — cosmetic only, set via Stick.setProp()
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------------- the stickman ---------------- */
  const S = {
    x: 0, y: 0, vx: 0, vy: 0, f: 1, st: 'air', t: 0, ph: 0, on: null, goal: null, job: null, ladder: null,
    parts: [], say: null, rot: 0, spin: 0, idle: 0, lazy: 0, anim: 'idle', peak: 0, mark: null, cl: null, jt: null, act: null, stuck: 0, hurt: 0
  };
  window.__stick = S;

  function say(txt, ms) { S.say = { txt, until: performance.now() + (ms || 1300) }; }
  function puff(x, y, n, spd, up) { for (let i = 0; i < n; i++) S.parts.push({ k: 'd', x, y, vx: rnd(-spd, spd), vy: -rnd(0, up || spd * .6), life: rnd(.3, .6), t: 0, r: rnd(1.5, 3.2) }); }

  /* ---------------- the world: solid text + icons ---------------- */
  function visible(el) {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05;
  }
  function collect() {
    const root = $(STAGE[scope] || '#home'); const out = [];
    if (!root) return out;
    const add = (r, tag) => {
      if (r.width < 9 || r.height < 6) return;
      const l = clamp(r.left, 0, W), rr = clamp(r.right, 0, W); if (rr - l < 9 || r.top < 8 || r.top > H - 6) return;
      out.push({ l, r: rr, t: r.top, b: r.bottom, k: tag });
    };
    // text, line by line
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const rg = document.createRange(); let n, c = 0;
    while ((n = tw.nextNode()) && c < 160) {
      const p = n.parentElement; if (!p || p.closest('#stick,script,style') || !visible(p)) continue;
      rg.selectNodeContents(n); for (const r of rg.getClientRects()) { add(r, 't'); c++; }
    }
    // icons, logos, boxes
    root.querySelectorAll('.ico,.bm-wrap,.ic-wrap,svg,img,.dock,.search,.glance-card,.wi,.dots i').forEach(el => {
      if (el.closest('svg') && el.tagName !== 'svg') return;
      if (el.closest('#stick') || !visible(el)) return;
      add(el.getBoundingClientRect(), 'i');
    });
    // dedupe near-identical tops
    out.sort((a, b) => a.t - b.t || a.l - b.l);
    const res = []; for (const p of out) { const q = res[res.length - 1]; if (q && Math.abs(q.t - p.t) < 3 && p.l <= q.r + 6) { q.r = Math.max(q.r, p.r); q.l = Math.min(q.l, p.l); } else res.push(p); }
    return res;
  }
  function refresh() {
    plats = collect(); ground = H - 3;
    plats.push({ l: -50, r: W + 50, t: ground, b: H + 50, k: 'g' });
    if (S.on) { // keep riding the thing he stands on (pages scroll, layout shifts)
      const m = under(S.x, S.y - 40, 46); if (m && Math.abs(m.t - S.y) < 46) { S.on = m; if (S.st === 'stand') S.y = m.t; } else if (S.st === 'stand') { S.on = null; S.st = 'air'; S.t = 0; S.peak = S.y; }
    }
  }
  // highest surface at or below y0 (within span) that contains x
  function under(x, y0, span) {
    let best = null;
    for (const p of plats) { if (x < p.l - 3 || x > p.r + 3 || p.t < y0 - 1) continue; if (span != null && p.t > y0 + span) continue; if (!best || p.t < best.t) best = p; }
    return best;
  }
  const platFor = (x, y) => { // the surface a goal foot point belongs to
    let best = null, bd = 1e9;
    for (const p of plats) { if (x < p.l - 12 || x > p.r + 12) continue; const d = Math.abs(p.t - y); if (d < bd) { bd = d; best = p; } }
    return best;
  };

  /* ---------------- goals & the brain ---------------- */
  function setGoal(px, py, src) {
    // inside / on a solid thing -> stand on top of it; in open air -> fly there
    let tgt = null;
    for (const p of plats) { if (p.k === 'g') continue; if (px >= p.l - 6 && px <= p.r + 6 && py >= p.t - 8 && py <= p.b + 8) { if (!tgt || (p.r - p.l) < (tgt.r - tgt.l)) tgt = p; } }
    if (tgt) S.goal = { x: clamp(px, tgt.l + 4, tgt.r - 4), y: tgt.t, air: false, src };
    else {
      const fl = under(px, py, 9999);
      if (fl && fl.t - py < 70) S.goal = { x: px, y: fl.t, air: false, src };
      else S.goal = { x: px, y: py + 28, air: true, src };
    }
    S.mark = { x: px, y: py, t: 0 }; S.job = null; S.idle = 0; S.lazy = 0; S.stuck = 0; S.goalT = 0;
    if (S.st === 'stand' || S.st === 'act') { S.st = 'stand'; S.act = null; }
  }

  function jumpTo(vx, vy) { S.vx = vx; S.vy = vy; S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; puff(S.x, S.y, 4, 60); }
  const jumpV = h => -Math.sqrt(2 * GR * (h + 26));
  function startJet(x, y, plat) { S.st = 'jet'; S.jt = { x, y, plat, t: 0, hover: 0 }; S.on = null; S.t = 0; say('JETS!', 900); }
  function callLadder(x, tp) {
    S.st = 'call'; S.t = 0; S.f = x >= S.x ? 1 : -1; say('LADDER!', 1100);
    S.ladder = { x, top: tp.t, bot: S.y, p: 0, st: 'drop', tp };
    S.cl = { kind: 'ladder', x, y1: tp.t, tp };
  }
  function wallClimb(x, side, tp) { S.st = 'climb'; S.t = 0; S.f = side; S.cl = { kind: 'wall', x, y1: tp.t, tp, side }; S.vx = S.vy = 0; S.x = x; }

  function think() { // grounded, nothing to do right now -> decide how to progress toward the goal
    const g = S.goal; if (!g) return;
    const cur = S.on || platFor(S.x, S.y); const dx = g.x - S.x;
    if (g.air) { startJet(g.x, g.y, null); return; }
    const tp = platFor(g.x, g.y);
    if (!tp) { S.goal = null; return; }
    const dy = S.y - g.y;                              // + = goal is higher
    const run = Math.abs(dx) > 220 || g.src === 'tap' && Math.abs(dx) > 120;
    const sp = run ? 250 : 105;
    const onSame = cur === tp || (cur && Math.abs(cur.t - tp.t) < 4 && g.x >= cur.l - 3 && g.x <= cur.r + 3);
    S.stuck += 1;
    if (S.stuck > 7) { startJet(g.x, g.y - 16, tp); S.stuck = 0; return; }   // by all means
    if (onSame) {
      if (Math.abs(dx) < 4) { arrive(); return; }
      S.job = { kind: 'walk', x: g.x, sp, then: arrive }; return;
    }
    if (!cur) { startJet(g.x, g.y - 16, tp); return; }
    const overlapL = Math.max(cur.l, tp.l), overlapR = Math.min(cur.r, tp.r), overlap = overlapR - overlapL;
    const gap = overlap > 0 ? 0 : (tp.l > cur.r ? tp.l - cur.r : cur.l - tp.r);
    const dir = tp.l >= cur.r ? 1 : tp.r <= cur.l ? -1 : Math.sign(dx) || 1;
    if (dy > 6) {                                        // goal is higher
      if (dy <= 78 && gap <= 130) {
        if (overlap > 14) { const x = clamp(g.x, overlapL + 6, overlapR - 6); S.job = { kind: 'walk', x, sp: 130, then: () => jumpTo(rnd(-10, 10), jumpV(dy)) }; }
        else { const x = dir > 0 ? cur.r - 4 : cur.l + 4; S.job = { kind: 'walk', x: x - dir * (gap > 60 ? 40 : 6), sp: 260, then: () => { S.f = dir; jumpTo(dir * clamp(gap * 2.2 + 120, 150, 330), jumpV(dy)); } }; }
        return;
      }
      if (dy <= 360 && overlap > 22) {                   // call a ladder (or free-climb the short ones)
        const x = clamp(g.x, overlapL + 10, overlapR - 10);
        S.job = { kind: 'walk', x, sp: 150, then: () => callLadder(x, tp) }; return;
      }
      if (dy <= 260 && gap <= 40 && cur.k !== 'x') {     // free-climb the side of the thing
        const x = dir > 0 ? cur.r - 3 : cur.l + 3; const side = dir;
        if (gap < 40) { S.job = { kind: 'walk', x: dir > 0 ? Math.min(cur.r - 3, tp.l - 5) : Math.max(cur.l + 3, tp.r + 5), sp: 150, then: () => wallClimb(S.x, side, tp) }; return; }
      }
      startJet(g.x, g.y - 16, tp); return;
    }
    if (dy < -6) {                                       // goal is lower
      const h = -dy;
      if (h > 520) { startJet(g.x, g.y - 16, tp); return; }
      if (overlap > 14 && g.x >= cur.l && g.x <= cur.r) { S.job = { kind: 'walk', x: clamp(g.x, cur.l + 3, cur.r - 3), sp, then: () => { S.st = 'air'; S.on = null; S.t = 0; S.peak = S.y; } }; return; }
      const ex = dx > 0 ? cur.r + 4 : cur.l - 4;
      S.job = { kind: 'walk', x: ex, sp, then: () => { S.vx = Math.sign(dx) * 70; S.st = 'air'; S.on = null; S.t = 0; S.peak = S.y; } }; return;
    }
    // same height, other platform: leap the gap or fly
    if (gap <= 140) { const x = dir > 0 ? cur.r - 2 : cur.l + 2; S.job = { kind: 'walk', x: x - dir * 50, sp: 270, then: () => { S.f = dir; jumpTo(dir * clamp(gap * 2.4 + 120, 190, 360), jumpV(8)); } }; return; }
    startJet(g.x, g.y - 16, tp);
  }
  function arrive() {
    const g = S.goal; S.goal = null; S.job = null; S.stuck = 0;
    if (g && g.src === 'tap') { const r = Math.random(); S.st = 'act'; S.t = 0; S.act = r < .4 ? 'point' : r < .7 ? 'flex' : 'wave'; S.actT = rnd(1.2, 2); if (S.mark) S.f = S.mark.x >= S.x ? 1 : -1; if (r < .3) say(pick(['here.', 'got it.', 'easy.', 'made it'])); }
  }

  function idleAct(dt) {
    S.idle += dt; S.lazy += dt;
    if (S.idle < S.next) return; S.idle = 0; S.next = rnd(1.0, 3.2);
    if (S.lazy > 14 && Math.random() < .6) { S.st = 'act'; S.t = 0; S.act = 'sleep'; S.actT = 1e9; return; }
    const r = Math.random();
    if (r < .52) {                                       // wander somewhere new
      const c = plats.filter(p => p.k !== 'g' && p.t > 40 && p.t < H - 20); const q = c.length && Math.random() < .8 ? pick(c) : null;
      if (q) S.goal = { x: rnd(q.l + 4, q.r - 4), y: q.t, air: false, src: 'wander' };
      else S.goal = { x: rnd(30, W - 30), y: ground, air: false, src: 'wander' };
      S.stuck = 0; S.goalT = 0;
    } else if (r < .62) { S.st = 'act'; S.act = 'wave'; S.actT = 1.6; S.t = 0; }
    else if (r < .72) { S.st = 'act'; S.act = 'dance'; S.actT = rnd(2, 3.5); S.t = 0; }
    else if (r < .82) { S.st = 'act'; S.act = 'sit'; S.actT = rnd(3, 6); S.t = 0; }
    else if (r < .92) { S.spin = S.f * 12; jumpTo(S.f * 40, jumpV(70)); S.flip = true; }
    else if (r < .96) { S.st = 'act'; S.act = 'flex'; S.actT = 1.6; S.t = 0; say(pick(['rugged.', 'hmph.', 'still here.'])); }
    else { S.f = -S.f; S.vx = S.f * 260; S.job = { kind: 'sprint', t: 1.1 }; }
  }

  /* ---------------- physics / state machine ---------------- */
  function update(dt) {
    S.t += dt; S.ph += dt;
    if (S.mark) { S.mark.t += dt; if (S.mark.t > 1.2) S.mark = null; }
    if (S.goal) { S.goalT = (S.goalT || 0) + dt; if (S.goalT > 14 && S.st === 'stand') { startJet(S.goal.x, S.goal.y - 16, platFor(S.goal.x, S.goal.y)); S.goalT = 0; } }
    switch (S.st) {
      case 'stand': {
        S.rot = 0; S.anim = 'idle';
        if (!S.job && S.goal) think();
        if (S.job && S.job.kind === 'sprint') { S.job.t -= dt; S.x += S.vx * dt; S.anim = 'run'; S.ph += dt * 12; if (S.job.t <= 0 || S.x < 14 || S.x > W - 14) { S.job = null; S.vx = 0; } edge(); break; }
        if (S.job && S.job.kind === 'walk') {
          const j = S.job, d = j.x - S.x, step = j.sp * dt;
          if (Math.abs(d) <= Math.max(step, 2)) { S.x = j.x; S.job = null; S.vx = 0; if (j.then) j.then(); }
          else { S.f = Math.sign(d); S.x += S.f * step; S.vx = S.f * j.sp; S.anim = j.sp > 180 ? 'run' : 'walk'; S.ph += dt * (j.sp > 180 ? 13 : 8.5); }
          edge();
        } else if (!S.goal) idleAct(dt);
        if (S.st === 'stand' && S.on) S.y = S.on.t;
        break;
      }
      case 'act': {
        S.anim = S.act; S.rot = 0; if (S.on) S.y = S.on.t;
        if (S.act === 'dance') S.ph += dt * 6;
        if (S.t > S.actT) { S.st = 'stand'; S.act = null; S.idle = 0; S.next = rnd(.6, 2); }
        break;
      }
      case 'call': {        // shout for a ladder, wait for it to drop
        S.anim = 'call'; if (S.ladder) S.ladder.p = Math.min(1, S.t / .55);
        if (S.t > .7) { S.st = 'climb'; S.t = 0; S.x = S.cl.x; S.f = 1; }
        break;
      }
      case 'climb': {
        const c = S.cl; S.anim = 'climb'; S.ph += dt * 9; S.x = c.x + (c.kind === 'wall' ? c.side * 3 : 0);
        S.y -= 92 * dt; S.vx = S.vy = 0;
        if (S.y <= c.y1 + 2) { S.y = c.y1; S.st = 'pull'; S.t = 0; S.f = c.kind === 'wall' ? c.side : (S.goal && S.goal.x < S.x ? -1 : 1); }
        break;
      }
      case 'pull': {
        S.anim = 'pull'; if (S.cl && S.cl.kind === 'wall') S.x += S.f * 38 * dt;
        if (S.t > .4) { S.st = 'stand'; S.on = platFor(S.x, S.y); if (S.ladder) { S.ladder.st = 'retract'; S.ladder.t = 0; } S.cl = null; S.stuck = 0; }
        break;
      }
      case 'jet': {
        const j = S.jt; j.t += dt; S.anim = 'jet';
        const dx = j.x - S.x, dy = j.y - S.y, d = Math.hypot(dx, dy);
        const want = Math.min(520, d * 4.2), ux = d > 1 ? dx / d : 0, uy = d > 1 ? dy / d : 0;
        let ax = clamp((ux * want - S.vx) * 7, -3600, 3600), ay = clamp((uy * want - S.vy) * 7, -3600, 3600);
        S.vx += ax * dt; S.vy += ay * dt; S.x += S.vx * dt; S.y += S.vy * dt;
        S.f = Math.abs(S.vx) > 20 ? Math.sign(S.vx) : S.f; S.rot = clamp(S.vx / 1400, -.45, .45) * S.f * S.f;
        if (Math.random() < .9) S.parts.push({ k: 'f', x: S.x - S.f * 7, y: S.y - 19, vx: -S.vx * .1 + rnd(-30, 30), vy: 160 + rnd(0, 90), life: rnd(.18, .34), t: 0, r: rnd(2, 4.2) });
        if (d < 9) { if (j.plat) { S.vx = S.vy = 0; S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; } else { j.hover += dt; S.vx *= .8; S.vy *= .8; if (j.hover > 1.4) { S.st = 'air'; S.peak = S.y; S.t = 0; S.goal = null; say('whoa', 700); } } }
        if (j.t > 8) { S.st = 'air'; S.peak = S.y; }
        S.x = clamp(S.x, 10, W - 10); S.y = clamp(S.y, 40, H);
        break;
      }
      case 'roll': {
        S.anim = 'roll'; S.rot += S.f * 14 * dt; S.x += S.f * 130 * Math.max(0, 1 - S.t / .55) * dt;
        S.x = clamp(S.x, 10, W - 10); if (S.t > .55) { S.rot = 0; S.st = 'stand'; S.on = platFor(S.x, S.y); S.idle = 0; S.next = .5; }
        edge(); break;
      }
      case 'land': {
        S.anim = 'land'; S.rot = 0; if (S.t > .24) { S.st = 'stand'; }
        break;
      }
      case 'air': {
        S.anim = S.vy < 0 ? 'rise' : 'fall';
        S.vy += GR * dt;
        // steer toward the goal while airborne, a little
        if (S.goal && S.job == null) { const d = S.goal.x - S.x; S.vx += clamp(d * 2, -1, 1) * 700 * dt; S.vx = clamp(S.vx, -340, 340); }
        else S.vx *= (1 - dt * .4);
        if (S.spin) { S.rot += S.spin * dt; } else S.rot *= (1 - dt * 6);
        const py = S.y; S.x += S.vx * dt; S.y += S.vy * dt;
        if (S.vy < 0) S.peak = S.y;
        // big fall braking with the jets
        if (S.vy > 1000) { S.vy = Math.max(S.vy - 5200 * dt, 900); S.parts.push({ k: 'f', x: S.x - S.f * 7, y: S.y - 19, vx: rnd(-30, 30), vy: 200, life: .25, t: 0, r: 3 }); S.anim = 'jet'; }
        S.x = clamp(S.x, 10, W - 10);
        if (S.vy >= 0) {
          let hit = null;
          for (const p of plats) { if (S.x < p.l - 3 || S.x > p.r + 3) continue; if (py <= p.t + 1 && S.y >= p.t) { if (!hit || p.t < hit.t) hit = p; } }
          if (hit) land(hit);
        }
        break;
      }
    }
  }
  function edge() { // walking off the end of a platform
    if (S.st !== 'stand' || !S.on) return;
    const p = S.on; if (S.x < p.l - 3 || S.x > p.r + 3) { S.on = null; S.st = 'air'; S.t = 0; S.peak = S.y; S.job = null; S.vx = S.f * 80; }
  }
  function land(p) {
    const fall = S.y - S.peak, v = S.vy; S.y = p.t; S.on = p; S.vy = 0; S.spin = 0; S.flip = false;
    puff(S.x, S.y, v > 600 ? 10 : 5, v > 600 ? 130 : 70);
    S.t = 0; S.rot = 0;
    if (fall > 230 || v > 900) { S.st = 'roll'; S.vx = 0; S.hurt = 1; if (v > 1100) say(pick(['ow.', 'oof.', 'tch.']), 900); }
    else if (v > 560) { S.st = 'land'; S.vx = 0; }
    else { S.st = 'stand'; S.vx = 0; }
  }

  /* ---------------- drawing ---------------- */
  const dir = (a, f) => [Math.sin(a) * f, Math.cos(a)];
  function poseFor() {
    const t = S.ph, a = S.anim, P = { lean: .06 + Math.sin(performance.now() / 700) * .015, tilt: 0, hip: LEG, aU: [.18, -.12], aE: [.45, .3], lT: [.06, -.06], lK: [0, 0], sit: false };
    const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
    switch (a) {
      case 'walk': P.lean = .12; P.aU = [-.7 * sw, -.7 * sw2]; P.aE = [.5, .5]; P.lT = [.62 * sw, .62 * sw2]; P.lK = [Math.max(0, Math.cos(t)) * .9, Math.max(0, Math.cos(t + Math.PI)) * .9]; P.hip = LEG - Math.abs(Math.cos(t)) * 1.5; break;
      case 'run': P.lean = .38; P.tilt = -.05; P.aU = [-1.05 * sw, -1.05 * sw2]; P.aE = [1.45, 1.45]; P.lT = [.95 * sw, .95 * sw2]; P.lK = [.35 + Math.max(0, Math.cos(t)) * 1.5, .35 + Math.max(0, Math.cos(t + Math.PI)) * 1.5]; P.hip = LEG - 2 - Math.abs(Math.cos(t)) * 3; break;
      case 'rise': P.lean = .1; P.aU = [2.5, 2.2]; P.aE = [.3, .5]; P.lT = [.7, -.15]; P.lK = [1.2, .6]; break;
      case 'fall': P.lean = .0; P.aU = [1.5 + Math.sin(t * 14) * .3, -1.4 + Math.sin(t * 14 + 1) * .3]; P.aE = [.3, .3]; P.lT = [.35 + Math.sin(t * 12) * .2, -.3 - Math.sin(t * 12) * .2]; P.lK = [.4, .6]; break;
      case 'land': P.lean = .5; P.hip = LEG - 11; P.aU = [.9, .6]; P.aE = [.6, .6]; P.lT = [1.0, .6]; P.lK = [1.7, 1.4]; break;
      case 'roll': P.lean = 1.1; P.hip = LEG - 9; P.aU = [.8, .7]; P.aE = [2, 2]; P.lT = [1.5, 1.3]; P.lK = [2.4, 2.2]; P.tilt = .5; break;
      case 'jet': P.lean = .2; P.aU = [.55, -.5]; P.aE = [.25, .25]; P.lT = [.3 + Math.sin(t * 10) * .08, -.15]; P.lK = [.35, .15]; break;
      case 'call': P.lean = -.12; P.aU = [2.2, 2.4]; P.aE = [1.3, -1.1]; P.tilt = -.3; break;
      case 'climb': { const q = Math.sin(t), q2 = Math.sin(t + Math.PI); P.lean = .02; P.aU = [2.5 + q * .35, 2.5 + q2 * .35]; P.aE = [.2, .2]; P.lT = [.7 + q2 * .5, .7 + q * .5]; P.lK = [1.1 - q2 * .5, 1.1 - q * .5]; P.hip = LEG - 2; P.tilt = -.25; break; }
      case 'pull': { const k = Math.min(1, S.t / .4); P.lean = .35 - k * .3; P.aU = [1.2 - k * 1.2, .9 - k]; P.aE = [.8, .6]; P.lT = [.5 + (1 - k) * .6, -.1]; P.lK = [1 - k * .7, .5]; P.hip = LEG - 8 * (1 - k); break; }
      case 'wave': P.lean = 0; P.aU = [2.7, .12]; P.aE = [Math.sin(S.t * 14) * .6 + .7, .3]; P.tilt = .1; break;
      case 'point': P.lean = .1; P.aU = [1.55, .1]; P.aE = [.05, .3]; break;
      case 'flex': P.lean = 0; P.aU = [1.6, 1.6]; P.aE = [2.3 + Math.sin(S.t * 8) * .15, 2.3 + Math.sin(S.t * 8) * .15]; P.lT = [.2, -.2]; break;
      case 'dance': { const s = Math.sin(t * 2); P.lean = s * .2; P.aU = [1.9 * Math.max(0, s) + .3, 1.9 * Math.max(0, -s) + .3]; P.aE = [.6, .6]; P.lT = [.35 * s, -.35 * s]; P.lK = [.3, .3]; P.hip = LEG - 1 - Math.abs(s) * 3; P.tilt = s * .2; break; }
      case 'sit': P.lean = .12; P.hip = 3; P.aU = [.3, -.1]; P.aE = [.9, .5]; P.lT = [1.45, 1.52]; P.lK = [1.35, 1.45]; P.sit = true; break;
      case 'sleep': P.lean = .55; P.tilt = .5; P.hip = 3; P.aU = [.5, .3]; P.aE = [.8, .8]; P.lT = [1.4, 1.5]; P.lK = [1.3, 1.45]; P.sit = true; break;
    }
    if (S.hurt > 0 && a === 'stand') P.lean += .1;
    return P;
  }
  function seg(a, b) { cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); }
  function drawFigure() {
    const f = S.f, P = poseFor();
    const hip = [S.x, S.y - P.hip];
    cx.save();
    if (S.rot) { cx.translate(hip[0], hip[1] - 12); cx.rotate(S.rot); cx.translate(-hip[0], -(hip[1] - 12)); }
    const up = (len, ang) => [Math.sin(ang) * f * len, -Math.cos(ang) * len];
    const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
    const nk = add(hip, up(20, P.lean)), sh = add(hip, up(17, P.lean)), hd = add(nk, up(9.5, P.lean + P.tilt));
    const arm = i => { const e = add(sh, mul(dir(P.aU[i], f), 11)), h = add(e, mul(dir(P.aU[i] + P.aE[i], f), 10.5)); return [e, h]; };
    const leg = i => { const k = add(hip, mul(dir(P.lT[i], f), 13)), ft = add(k, mul(dir(P.lT[i] - P.lK[i], f), 13)); return [k, ft]; };
    function mul(v, s) { return [v[0] * s, v[1] * s]; }
    cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = ink; cx.fillStyle = ink;
    // jetpack on his back
    if (S.anim === 'jet' || S.st === 'jet') {
      const bx = hip[0] - f * 6, by = hip[1] - 17;
      cx.save(); cx.translate(bx, by); cx.rotate(P.lean * f * .0); cx.fillRect(-4, -8, 8, 17); cx.fillStyle = paper; cx.fillRect(-1.5, -5, 3, 6); cx.restore(); cx.fillStyle = ink;
    }
    cx.lineWidth = 3.8;
    cx.beginPath(); const ab = arm(1), lb = leg(1); seg(sh, ab[0]); seg(ab[0], ab[1]); seg(hip, lb[0]); seg(lb[0], lb[1]); seg(lb[1], [lb[1][0] + 4.5 * f, lb[1][1]]); cx.stroke();
    cx.lineWidth = 4.4; cx.beginPath(); seg(hip, nk); cx.stroke();
    cx.lineWidth = 3.8; cx.beginPath(); const lf = leg(0), af = arm(0); seg(hip, lf[0]); seg(lf[0], lf[1]); seg(lf[1], [lf[1][0] + 4.5 * f, lf[1][1]]); seg(sh, af[0]); seg(af[0], af[1]); cx.stroke();
    // fists
    cx.beginPath(); cx.arc(af[1][0], af[1][1], 2.6, 0, 7); cx.arc(ab[1][0], ab[1][1], 2.6, 0, 7); cx.fill();
    // cosmetic prop in the front hand — just a silhouette, purely decorative, never affects gameplay
    if (prop === 'gun' || prop === 'knife') {
      cx.save(); cx.translate(af[1][0], af[1][1]); cx.rotate(Math.atan2(af[1][1] - af[0][1], af[1][0] - af[0][0]));
      if (prop === 'gun') { cx.fillRect(0, -1.6, 11 * f, 3.2); cx.fillRect(0, -1.6, 4.5 * f, -4); }
      else { cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(9 * f, -1.5); cx.lineTo(9 * f, 1.5); cx.closePath(); cx.fill(); }
      cx.restore();
    }
    // head
    cx.lineWidth = 3.2; cx.fillStyle = paper; cx.beginPath(); cx.arc(hd[0], hd[1], 7.6, 0, 7); cx.fill(); cx.stroke();
    cx.fillStyle = ink;
    // headband + flapping tails
    const hb = P.lean + P.tilt, tilt = hb * f; cx.lineWidth = 3;
    const bl = add(hd, [-Math.cos(tilt) * 7.4 * f * -1 * -1, -Math.sin(tilt) * 7.4 * -1 + -2.5]), br = add(hd, [Math.cos(tilt) * 7.4 * f * 0 + 7.4 * f, -2.5]);
    cx.beginPath(); cx.moveTo(hd[0] - 7.4 * f, hd[1] - 2.5); cx.lineTo(hd[0] + 7.4 * f, hd[1] - 2.5); cx.stroke();
    const fl = Math.sin(performance.now() / 70) * (2 + Math.min(6, Math.abs(S.vx) / 50 + (S.st === 'air' ? 3 : 0)));
    cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(hd[0] - 7.2 * f, hd[1] - 2.5); cx.lineTo(hd[0] - 13 * f, hd[1] - 1 + fl); cx.moveTo(hd[0] - 7.2 * f, hd[1] - 2.5); cx.lineTo(hd[0] - 12 * f, hd[1] - 5 - fl * .6); cx.stroke();
    // face: determined eye, scar, stubble
    cx.beginPath(); cx.arc(hd[0] + 3.2 * f, hd[1] + .8, 1.15, 0, 7); cx.fill();
    cx.lineWidth = 1.8; cx.beginPath(); cx.moveTo(hd[0] + 1.2 * f, hd[1] - .9); cx.lineTo(hd[0] + 5.6 * f, hd[1] + .1); cx.stroke();   // brow
    cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(hd[0] - 3.5 * f, hd[1] + 2); cx.lineTo(hd[0] - 1 * f, hd[1] + 5.2); cx.stroke();                 // scar
    if (S.anim === 'sleep') { cx.fillStyle = paper; cx.beginPath(); cx.arc(hd[0] + 3.2 * f, hd[1] + .8, 1.8, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(hd[0] + 1.5 * f, hd[1] + .8); cx.lineTo(hd[0] + 5 * f, hd[1] + .8); cx.stroke(); }
    cx.restore();
    return hd;
  }
  function text(txt, x, y, size) { cx.font = '700 ' + size + 'px ui-monospace,Menlo,monospace'; cx.textAlign = 'center'; cx.fillText(txt, x, y); }
  function render(now) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    // ladder
    const L = S.ladder;
    if (L) {
      const top = L.top, bot = L.bot, len = (bot - top) * (L.st === 'retract' ? Math.max(0, 1 - L.t / .5) : L.p), y1 = top + len, w = 13;
      cx.save(); cx.strokeStyle = ink; cx.lineWidth = 3; cx.lineCap = 'round'; cx.beginPath();
      cx.moveTo(L.x - w, top); cx.lineTo(L.x - w, y1); cx.moveTo(L.x + w, top); cx.lineTo(L.x + w, y1);
      for (let y = top + 10; y < y1; y += 14) { cx.moveTo(L.x - w, y); cx.lineTo(L.x + w, y); }
      cx.stroke(); cx.fillStyle = ink; cx.fillRect(L.x - w - 4, top - 3, 2 * w + 8, 4); cx.restore();
    }
    // wall-climb grip marks are implicit; target marker
    if (S.mark) { const m = S.mark, k = m.t / 1.2; cx.save(); cx.strokeStyle = ink; cx.globalAlpha = 1 - k; cx.lineWidth = 2; cx.beginPath(); cx.arc(m.x, m.y, 8 + k * 26, 0, 7); cx.moveTo(m.x - 7, m.y - 7); cx.lineTo(m.x + 7, m.y + 7); cx.moveTo(m.x + 7, m.y - 7); cx.lineTo(m.x - 7, m.y + 7); cx.stroke(); cx.restore(); }
    // shadow
    if (S.on && (S.st === 'stand' || S.st === 'act' || S.st === 'land')) { cx.save(); cx.strokeStyle = ink; cx.globalAlpha = .35; cx.lineWidth = 2; cx.setLineDash([3, 4]); cx.beginPath(); cx.moveTo(S.x - 14, S.y + 1.5); cx.lineTo(S.x + 14, S.y + 1.5); cx.stroke(); cx.restore(); }
    // particles
    for (const p of S.parts) { cx.save(); cx.globalAlpha = Math.max(0, 1 - p.t / p.life); cx.fillStyle = ink; cx.strokeStyle = ink; if (p.k === 'f') { cx.beginPath(); cx.moveTo(p.x - p.r, p.y); cx.lineTo(p.x + p.r, p.y); cx.lineTo(p.x, p.y + p.r * 3.4); cx.closePath(); cx.fill(); } else { cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.stroke(); } cx.restore(); }
    const hd = drawFigure();
    // speech / zzz
    cx.fillStyle = ink;
    if (S.anim === 'sleep') { const k = (now / 600) % 3; text('z', hd[0] + 14 * S.f, hd[1] - 12 - k * 4, 11); text('Z', hd[0] + 22 * S.f, hd[1] - 22 - k * 4, 13); }
    if (S.say && now < S.say.until) {
      const tw = S.say.txt.length * 7.2 + 14, bx = clamp(hd[0], tw / 2 + 4, W - tw / 2 - 4), by = hd[1] - 30;
      cx.fillStyle = paper; cx.strokeStyle = ink; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(bx - tw / 2, by - 12, tw, 20, 7); cx.fill(); cx.stroke();
      cx.fillStyle = ink; text(S.say.txt, bx, by + 2.5, 11);
    }
  }

  /* ---------------- loop ---------------- */
  function tickParts(dt) {
    for (const p of S.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'd') p.vy += 500 * dt; }
    S.parts = S.parts.filter(p => p.t < p.life);
    if (S.ladder && S.ladder.st === 'retract') { S.ladder.t += dt; if (S.ladder.t > .5) S.ladder = null; }
    if (S.hurt > 0) S.hurt -= dt;
  }
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  function which() {
    if (!enabled() || document.hidden) return '';
    const g = $('#glance');
    if (g && !g.classList.contains('gone')) {
      const lock = $('#lockscr');
      return (lock && lock.classList.contains('open')) ? 'lockscr' : 'glance';
    }
    // ask app.js which overlay is actually on top, instead of polling every .layer's class
    const top = window.ClinStack ? window.ClinStack.top() : '';
    if (!top) return 'home';
    return STAGE[top] ? top : '';   // an overlay we don't roam (settings, vault PIN, etc.) just hides him
  }
  function look() { const cs = getComputedStyle(document.documentElement); ink = (cs.getPropertyValue('--ink') || '#111').trim() || '#111'; paper = (cs.getPropertyValue('--paper') || '#eee').trim() || '#eee'; }
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    if (now - gate > 250) {            // cheap checks a few times a second
      gate = now; const w = which();
      if (w !== scope) { const was = scope; scope = w; cv.style.visibility = w ? 'visible' : 'hidden'; if (w) { look(); size(); refresh(); spawn(was === ''); } }
      if (scope && now - platT > 330) { platT = now; look(); refresh(); }
    }
    if (!scope) { last = now; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; acc += dt;
    if (acc < 1 / 36) return; const step = Math.min(acc, .05); acc = 0;
    update(step); tickParts(step); render(now);
  }
  function spawn(first) {
    // drop in from the top, rugged entrance
    S.x = rnd(40, W - 40); S.y = -30; S.vx = 0; S.vy = 200; S.st = 'air'; S.on = null; S.goal = null; S.job = null; S.ladder = null; S.cl = null; S.jt = null; S.next = rnd(.8, 2); S.idle = 0; S.lazy = 0; S.peak = S.y; S.rot = 0;
    if (!first) say('back.', 900);
  }
  addEventListener('pointerdown', e => {
    if (!scope || e.target.closest && e.target.closest('#kb,#sheet,#island')) return;
    const x = e.clientX, y = e.clientY;
    // poke him
    if (Math.abs(x - S.x) < 22 && y > S.y - 62 && y < S.y + 6 && S.st !== 'jet') { say(pick(['hey!', 'oi.', 'what?', 'busy.']), 900); if (S.st === 'stand' || S.st === 'act') { S.spin = S.f * 12; jumpTo(0, jumpV(60)); S.flip = true; } return; }
    setGoal(x, y, 'tap');
  }, true);
  addEventListener('resize', () => { size(); refresh(); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  // recompute scope the instant a screen opens/closes, instead of waiting up to 250ms for the next poll
  addEventListener('clin:layer', () => { gate = 0; platT = 0; });

  window.Stick = {
    init(en) { enabled = en || enabled; size(); look(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } },
    enable() { gate = 0; },
    setProp(p) { prop = (p === 'gun' || p === 'knife') ? p : null; },
    state: S
  };
})();
