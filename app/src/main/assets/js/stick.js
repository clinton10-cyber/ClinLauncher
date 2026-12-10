/* Stickman · a ninja that lives on the home + lock (glance) screens.
 * Every text line and icon is solid ground for him. Tap anywhere and he goes there by any means:
 * walk, run, jump, wall-jump, climb, shout for a ladder, or fire his grappling hook.
 * Rival stickmen keep showing up with unpredictable moves (dashes, vanishes, shuriken, leaps) and he hunts them down.
 * Fighting wears him out: at zero energy he collapses and lies at the bottom of the screen until he recovers.
 * Drawn in the OPPOSITE colour of the text and layered BEHIND the text. The phone buzzes on his big moments.
 */
(() => {
  'use strict';
  const cv = document.createElement('canvas'); cv.id = 'stick'; document.body.appendChild(cv);
  let cx = cv.getContext('2d');
  const $ = s => document.querySelector(s);
  let W = 0, H = 0, dpr = 1, plats = [], solids = [], ground = 0, ink = '#111', paper = '#eee', opp = '#eee', enabled = () => true;
  let scope = '', running = false, last = 0, acc = 0, platT = 0, gate = 0, behind = false;
  const GR = 2300, LEG = 25, OFF = 37, AR = 26.5;   // OFF: hip-pivot height above feet; AR: raised hand above that pivot
  // every launcher-owned screen he's allowed to roam: scope name -> its root element
  const STAGE = { home: '#home', drawer: '#drawer', recents: '#recents', chat: '#chat', ink: '#ink', iconlist: '#iconlist', panel: '#panel', agenda: '#agenda', spot: '#spot', aphone: '#aphone', acontacts: '#acontacts', anotes: '#anotes', arec: '#arec', browser: '#browser', profile: '#profile', iconed: '#iconed', hidepick: '#hidepick', clinset: '#clinset', lockscr: '#lockscr', glance: '#glance' };
  let prop = null; // null | 'gun' | 'knife' — cosmetic only, set via Stick.setProp()
  let buzzOn = true, lastBuzz = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sgn = v => v < 0 ? -1 : 1;

  /* ---------------- the ninja ---------------- */
  const S = {
    x: 0, y: 0, vx: 0, vy: 0, f: 1, st: 'air', t: 0, ph: 0, on: null, goal: null, job: null, ladder: null,
    parts: [], say: null, rot: 0, spin: 0, idle: 0, lazy: 0, anim: 'idle', peak: 0, mark: null, cl: null, jt: null, act: null, stuck: 0, hurt: 0,
    en: 100, swing: null, atkCd: 0, dodgeCd: 0, wall: null, wallCd: 0, wallT: 0, wallSteer: null, wallIntent: 0, hops: 0,
    shake: 0, huntT: 0, tapHold: 0, kills: 0, lying: false, tiredGo: false, tgt: null, next: 1
  };
  let E = [], PR = [], foeT = 4, fid = 0;   // rival stickmen, flying shuriken
  window.__stick = S;

  /* ---- his voice: lines come from the user's own AI key (one short call, rate-limited); canned lines are the fallback ---- */
  const VOICE = 'You are a tiny stick-figure ninja living inside a phone launcher. Speak as him: one short line, max 9 words, lowercase, dry humour, no emojis, no quotes, no markdown.';
  let aiBusy = false, aiNext = performance.now() + 30000, pokeT = 0, houseT = performance.now() + 70000;
  const canAI = () => { try { return !!(window.ninjaCanTalk && window.ninjaCanTalk() && window.aiRaw); } catch (e) { return false; } };
  function aiSay(why) {
    if (aiBusy || !canAI()) return false; aiBusy = true;
    const ctx = 'Energy: ' + (S.en < 25 ? 'exhausted' : S.en < 60 ? 'tired' : 'fresh') + '. Rivals beaten: ' + S.kills + '. Screen: ' + scope + '. Local time: ' + new Date().toTimeString().slice(0, 5) + '. Right now: ' + why + '.';
    window.aiRaw(VOICE, ctx, 40).then(r => {
      aiBusy = false;
      if (r && r.ok && r.text) { let t = String(r.text).replace(/["\u201c\u201d*_`#]/g, '').replace(/\s+/g, ' ').trim(); if (t.length > 48) t = t.slice(0, 46).replace(/\s+\S*$/, '') + '\u2026'; if (t && !S.inHouse) { say(t, 3800); buzz(12); } }
    }).catch(() => { aiBusy = false; });
    return true;
  }
  function houseEl() { return document.querySelector('#home [data-p="clin:house"] .ico'); }
  function enterHouse() {
    S.inHouse = { t: 0, dur: rnd(9, 16), x: S.x, y: S.y }; S.st = 'stand'; S.goal = null; S.job = null; S.vx = S.vy = 0; S.swing = null; S.act = null;
    puff(S.x, S.y, 6, 70); buzz(25); S.x = -999;
    const el = houseEl(); if (el) el.classList.add('house-lit');
  }
  function leaveHouse(quiet) {
    const h = S.inHouse; if (!h) return; S.inHouse = null;
    document.querySelectorAll('.house-lit').forEach(e => e.classList.remove('house-lit'));
    if (quiet) return;
    S.x = h.x; S.y = h.y - 2; S.st = 'air'; S.vx = 0; S.vy = -120; S.on = null; S.peak = S.y; S.next = 1; S.idle = 0; S.lazy = 0;
    puff(S.x, S.y, 6, 70); buzz(20); say(pick(['back.', 'slept. kinda.', 'all quiet in there.']), 1300);
  }
  function say(txt, ms) { S.say = { txt, until: performance.now() + (ms || 1300) }; }
  function puff(x, y, n, spd, up) { for (let i = 0; i < n; i++) S.parts.push({ k: 'd', x, y, vx: rnd(-spd, spd), vy: -rnd(0, up || spd * .6), life: rnd(.3, .6), t: 0, r: rnd(1.5, 3.2) }); }
  // phone vibration (real motor through the native bridge; browser fallback for desktop preview)
  function buzz(ms) {
    const n = performance.now(); if (!buzzOn || !scope || n - lastBuzz < 45) return; lastBuzz = n;
    try { if (window.Native && Native.vibe) Native.vibe(ms | 0); else if (navigator.vibrate) navigator.vibrate(ms | 0); } catch (e) {}
  }

  /* ---------------- the world: solid text + icons ---------------- */
  function visible(el) {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05;
  }
  function collect() {
    const root = $(STAGE[scope] || '#home'); const out = []; solids = [];
    if (!root) return out;
    const add = (r, tag, solid) => {
      if (r.width < 9 || r.height < 6) return;
      const l = clamp(r.left, 0, W), rr = clamp(r.right, 0, W); if (rr - l < 9 || r.top < 8 || r.top > H - 6) return;
      out.push({ l, r: rr, t: r.top, b: r.bottom, k: tag, n: 1 });
      if (solid) solids.push({ l, r: rr, t: r.top, b: r.bottom });      // things he cannot walk through
    };
    // text, line by line
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const rg = document.createRange(); let n, c = 0;
    while ((n = tw.nextNode()) && c < 160) {
      const p = n.parentElement; if (!p || p.closest('#stick,script,style') || !visible(p)) continue;
      rg.selectNodeContents(n); for (const r of rg.getClientRects()) { add(r, 't'); c++; }
    }
    // icons, logos, boxes
    root.querySelectorAll('.ico,.bm-wrap,.ic-wrap,svg,img,.dock,.search,.glance-card,.wi,.dots i,.rc-card').forEach(el => {
      if (el.closest('svg') && el.tagName !== 'svg') return;
      if (el.closest('#stick') || !visible(el)) return;
      if (el.matches('.dots i')) return;                                   // page dots: not solid, not standable
      add(el.getBoundingClientRect(), el.matches('.rc-card,.dock,.search,.glance-card') ? 'c' : 'i', true);   // boxes keep a standable outline; bare icons only count as part of a cluster
    });
    // merge neighbouring platforms on the same row so he never falls into a crack between close apps
    out.sort((a, b) => a.t - b.t || a.l - b.l);
    const res = [];
    for (const p of out) {
      let merged = false;
      for (const q of res) {
        const ii = p.k === 'i' && q.k === 'i', tol = ii ? 14 : 5, gp = ii ? 80 : 22;      // app icons fuse into one ledge per row
        if (Math.abs(q.t - p.t) < tol && p.l <= q.r + gp && p.r >= q.l - gp) {
          q.r = Math.max(q.r, p.r); q.l = Math.min(q.l, p.l); q.b = Math.max(q.b, p.b); q.t = Math.min(q.t, p.t); q.n += p.n; merged = true; break;
        }
      }
      if (!merged) res.push({ l: p.l, r: p.r, t: p.t, b: p.b, k: p.k, n: p.n });
    }
    return res.filter(p => p.k !== 'i' || p.n >= 2);                      // a lone icon is not a place to stand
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
    // stick to the platform he's already on if it still covers him — stops jitter in gaps between close apps
    if (S.on && x >= S.on.l - 2 && x <= S.on.r + 2 && S.on.t >= y0 - 1 && (span == null || S.on.t <= y0 + span)) return S.on;
    for (const p of plats) { if (x < p.l - 3 || x > p.r + 3 || p.t < y0 - 1) continue; if (span != null && p.t > y0 + span) continue; if (!best || p.t < best.t) best = p; }
    return best;
  }
  const platFor = (x, y) => { // the surface a goal foot point belongs to
    let best = null, bd = 1e9;
    for (const p of plats) { if (x < p.l - 12 || x > p.r + 12) continue; const d = Math.abs(p.t - y); if (d < bd) { bd = d; best = p; } }
    return best;
  };

  /* ---------------- layering: opposite colour, BEHIND the text ---------------- */
  // The canvas sits just under the screen he's on. That screen's own paper background goes see-through and the
  // canvas paints the paper itself, so every letter and icon is drawn over him.
  function layer() {
    document.querySelectorAll('[data-stickunder]').forEach(e => e.removeAttribute('data-stickunder'));
    behind = false; cv.style.zIndex = '';
    document.body.classList.toggle('stick-on', !!scope);
    const root = scope && $(STAGE[scope]); if (!root) return;
    let z = 0;
    for (let el = root; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const v = parseInt(getComputedStyle(el).zIndex, 10); if (!isNaN(v)) z = v;
      if (scope !== 'home') el.setAttribute('data-stickunder', '');
    }
    cv.style.zIndex = String(Math.max(2, (z || 5) - 1));
    behind = scope !== 'home';   // home is already see-through to the wallpaper layers below
  }

  /* ---- collision: icons and boxes are solid. Low things he hops over, things with headroom he bends under, tall walls he ropes over ---- */
  const BODY = 64, CROUCHH = 50;
  function probe(nx) {                                  // what a body standing at nx would run into at this height
    if (S.y > ground - 4) return null;                  // the floor lane is open
    let crouch = false;
    for (const o of solids) {
      if (nx + 5 <= o.l || nx - 5 >= o.r) continue;
      if (o.b <= S.y - BODY || o.t >= S.y - 4) continue;
      if (o.b <= S.y - CROUCHH) { crouch = true; continue; }          // enough headroom if he bends
      if (S.x + 5 > o.l && S.x - 5 < o.r) continue;                   // already inside it: the watchdog sorts that out
      return { o, block: true };
    }
    return crouch ? { crouch: true } : null;
  }
  function bump(o, dir, sp) {
    S.bumpCd = .9; const h = S.y - o.t;
    if (h <= (skin === 'brute' ? 110 : 78)) {                         // low enough: vault it
      const dxe = dir > 0 ? o.l - S.x : S.x - o.r, ta = Math.sqrt(2 * (h + 26) / GR);
      S.f = dir; say(pick(['hup.', 'hop.', 'up.']), 600); jumpTo(dir * clamp((Math.max(0, dxe) + 12) / Math.max(.12, ta * 1.1), 90, 330), jumpV(h));
    } else {                                                          // a wall: rope over it
      const gx = clamp(dir > 0 ? o.r + 18 : o.l - 18, 20, W - 20); S.job = null; S.f = dir; startJet(gx, S.y - 16, platFor(gx, S.y));
    }
  }

  // ---------------- goals & the brain ----------------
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
    if (src !== 'hunt') { S.mark = { x: px, y: py, t: 0 }; S.idle = 0; S.lazy = 0; S.stuck = 0; }
    S.job = null; S.goalT = 0;
    if (S.st === 'stand' || S.st === 'act') { S.st = 'stand'; S.act = null; }
    if (S.st === 'jet' && S.goal && src !== 'hunt') { S.jt = { x: S.goal.x, y: S.goal.y - 16, plat: S.goal.air ? null : platFor(S.goal.x, S.goal.y), t: 0, hover: 0, L: null, fly: skin === 'armor' || skin === 'thunder' }; say('new way!', 700); }   // tapped while holding the rope: swing to the new spot
  }

  function jumpTo(vx, vy) { S.vx = clamp(vx, -330, 330); S.vy = vy; S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; S.en -= .5; puff(S.x, S.y, 4, 60); buzz(10); }
  const jumpV = h => -Math.sqrt(2 * GR * (h + 26));
  function startJet(x, y, plat) { if (skin === 'brute') { bruteLeap(x, y); return; } S.st = 'jet'; S.jt = { x, y, plat, t: 0, hover: 0, L: null, fly: skin === 'armor' || skin === 'thunder' }; if (Math.abs(x - S.x) > 14) { S.f = x > S.x ? 1 : -1; turnT = performance.now(); } S.on = null; S.t = 0; say(skin === 'armor' ? 'thrusters' : skin === 'thunder' ? 'STORM!' : skin === 'web' ? 'thwip!' : 'hook!', 900); buzz(30); }
  function callLadder(x, tp) {
    S.st = 'call'; S.t = 0; S.f = x >= S.x ? 1 : -1; say('LADDER!', 1100);
    S.ladder = { x, top: tp.t, bot: S.y, p: 0, st: 'drop', tp };
    S.cl = { kind: 'ladder', x, y1: tp.t, tp };
  }
  function wallClimb(x, side, tp) { S.st = 'climb'; S.t = 0; S.f = side; S.cl = { kind: 'wall', x, y1: tp.t, tp, side }; S.vx = S.vy = 0; S.x = x; }

  /* ---- wall cling + wall jumps (screen edges), free-climb up the sides of tall things ---- */
  function wallGrab(px) {
    if (skin === 'brute' && !(S.goal && S.goal.y < S.y - 20)) return false;   // too heavy to cling unless he's really going up
    let w = null;
    if (S.x <= 11 && S.vx <= 0 && S.y > 70 && S.y < ground - 10) w = { x: 9, side: -1 };
    else if (S.x >= W - 11 && S.vx >= 0 && S.y > 70 && S.y < ground - 10) w = { x: W - 9, side: 1 };
    if (w) {
      S.st = 'wall'; S.wall = w; S.x = w.x; S.vx = S.vy = 0; S.t = 0; S.f = w.side; S.rot = 0; S.spin = 0; S.flip = false; S.wallIntent = 0; S.wallFly = false;
      S.wallT = rnd(.08, .22); S.on = null; puff(w.x, S.y - 10, 4, 60); buzz(14); return true;
    }
    // sides of tall boxes (icons, cards): grab and shimmy up when he's heading higher
    for (const p of plats) {
      if (p.k === 'g' || p.b - p.t < 34 || S.y < p.t + 12 || S.y > p.b - 6) continue;
      const side = px <= p.l && S.x >= p.l - 1 ? 1 : px >= p.r && S.x <= p.r + 1 ? -1 : 0;
      if (!side) continue;
      if (!(S.goal && S.goal.y < S.y - 20) && Math.random() > .3) continue;
      S.x = side > 0 ? p.l - 4 : p.r + 4; wallClimb(S.x, side, p); puff(S.x, S.y - 10, 3, 50); buzz(12); return true;
    }
    return false;
  }
  function wallKick(w, hop) {
    S.st = 'air'; S.t = 0; S.wall = null; S.on = null; S.peak = S.y; S.hops++; S.en -= .4; S.spin = 0;
    puff(w.x, S.y - 10, 5, 80); buzz(18);
    if (hop) {   // dramatic: backflip clean across the screen and stick the OPPOSITE wall, higher up
      const g = S.goal, ox = w.side < 0 ? W - 9 : 9, T = Math.abs(ox - S.x) / 430;
      const gain = Math.min(g ? clamp(S.y - g.y + 20, 110, 280) : 210, Math.max(0, S.y - 110));
      S.f = -w.side; S.vx = -w.side * 430; S.vy = -(gain / T + .5 * GR * T); S.wallSteer = null; S.wallFly = true; S.wallCd = .15;
      S.spin = S.f * Math.PI * 2 / T; S.flip = true; puff(w.x, S.y - 10, 8, 120); buzz(32);
    }
    else {
      const g = S.goal, up = g ? S.y - g.y : 0;
      S.f = -w.side; S.wallSteer = null; S.wallFly = false; S.wallCd = .25;
      S.vx = -w.side * (g ? 260 + clamp(Math.abs(g.x - S.x) * .3, 0, 110) : 230);
      S.vy = jumpV(Math.max(0, up));
      if (Math.random() < .5) { S.spin = -w.side * 12; S.flip = true; }
    }
  }

  function think() { // grounded, nothing to do right now -> decide how to progress toward the goal
    const g = S.goal; if (!g) return;
    const cur = S.on || platFor(S.x, S.y); const dx = g.x - S.x;
    if (g.air) { startJet(g.x, g.y, null); return; }
    const tp = platFor(g.x, g.y);
    if (!tp) { S.goal = null; return; }
    const dy = S.y - g.y;                              // + = goal is higher
    const run = Math.abs(dx) > 220 || (g.src === 'tap' || g.src === 'hunt') && Math.abs(dx) > 120;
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
      // ninja way up: run at the screen edge, wall-jump up it, leap off at the top
      const eside = S.x < W / 2 ? -1 : 1, eDist = eside < 0 ? S.x : W - S.x;
      if (dy > 100 && dy <= 800 && eDist < 200 && Math.random() < .75) {
        const wx = clamp(eside < 0 ? 12 : W - 12, cur.l + 3, cur.r - 3);
        S.hops = 0;
        S.job = { kind: 'walk', x: wx, sp: 250, then: () => { S.f = eside; S.wallIntent = eside; jumpTo(eside * 300, jumpV(10)); } }; return;
      }
      if (dy <= 360 && overlap > 22) {                   // call a ladder (or free-climb the short ones)
        const x = clamp(g.x, overlapL + 10, overlapR - 10);
        S.job = { kind: 'walk', x, sp: 150, then: () => callLadder(x, tp) }; return;
      }
      if (dy <= 260 && gap <= 40 && cur.k !== 'x') {     // free-climb the side of the thing
        const side = dir;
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
    if (g && g.src === 'tired') { faint(); return; }
    if (g && g.src === 'house') { const el = houseEl(); if (el && Math.abs(S.x - g.x) < 46) enterHouse(); return; }
    if (g && g.src === 'tap') { const r = Math.random(); S.st = 'act'; S.t = 0; S.act = r < .4 ? 'point' : r < .7 ? 'flex' : 'wave'; S.actT = rnd(1.2, 2); if (S.mark) S.f = S.mark.x >= S.x ? 1 : -1; if (r < .3) say(pick(['here.', 'got it.', 'easy.', 'made it'])); }
  }

  function idleAct(dt) {
    S.idle += dt; S.lazy += dt;
    if (S.idle < S.next) return; S.idle = 0; S.next = rnd(1.0, 3.2);
    if (S.lazy > 9 && Math.random() < .6 && S.on && S.on.r - S.on.l > 130) { startSleep(); return; }
    if (scope === 'home' && performance.now() > houseT && Math.random() < .35) {
      const el = houseEl();
      if (el && visible(el)) { const b = el.getBoundingClientRect(); houseT = performance.now() + rnd(150000, 260000); S.goal = { x: clamp(b.left + b.width / 2, 20, W - 20), y: b.top, air: false, src: 'house' }; S.stuck = 0; S.goalT = 0; say('home time.', 1200); return; }
    }
    const r = Math.random();
    if (r < .52) {                                       // wander somewhere new
      const c = plats.filter(p => p.k !== 'g' && p.t > 40 && p.t < H - 20); const q = c.length && Math.random() < .8 ? pick(c) : null;
      if (q) S.goal = { x: rnd(q.l + 4, q.r - 4), y: q.t, air: false, src: 'wander' };
      else S.goal = { x: rnd(30, W - 30), y: ground, air: false, src: 'wander' };
      S.stuck = 0; S.goalT = 0;
    } else if (r < .60) { S.st = 'act'; S.act = 'wave'; S.actT = 1.6; S.t = 0; }
    else if (r < .68) { S.st = 'act'; S.act = 'dance'; S.actT = rnd(2, 3.5); S.t = 0; }
    else if (r < .76) { S.st = 'act'; S.act = 'sit'; S.actT = rnd(3, 6); S.t = 0; }
    else if (r < .86) { S.spin = S.f * 12; jumpTo(S.f * 40, jumpV(70)); S.flip = true; }
    else if (r < .93) { startSwing(); }                  // kata
    else if (r < .96) { S.st = 'act'; S.act = 'flex'; S.actT = 1.6; S.t = 0; say(pick(['rugged.', 'hmph.', 'still here.'])); }
    else { S.f = -S.f; S.vx = S.f * 260; S.job = { kind: 'sprint', t: 1.1 }; }
  }

  /* ---------------- energy, tiredness, collapse ---------------- */
  function faint() {
    S.st = 'faint'; S.t = 0; S.goal = null; S.job = null; S.on = null; S.swing = null; S.cl = null; S.jt = null; S.wall = null; S.wallSteer = null; S.wallIntent = 0; S.wallFly = false;
    S.lying = false; S.vx = 0; S.vy = Math.max(0, S.vy); S.rot = 0; S.act = null; S.en = Math.max(0, S.en);
    say('...', 1100); buzz(110);
  }
  /* bedtime, step by step: unfold the bed, sit on it, lie back, sleep (blanket, breathing, zzz), wake, sit up, stretch, stand, fold the bed away */
  function startSleep() {
    const p = S.on; S.x = clamp(S.x, Math.max(58, p.l + 52), Math.min(W - 58, p.r - 52));
    S.st = 'act'; S.act = 'sleep'; S.t = 0; S.f = Math.random() < .5 ? 1 : -1; S.hs = -S.f; S.sleepT = rnd(9, 15); S.actT = 3.9 + S.sleepT + .6; S.bedK = 0; S.rk = 0; S.job = null; S.goal = null; S.vx = 0; S.asleep = false;
    say('bedtime.', 900);
  }
  function sleepStep() {
    const t = S.t, T = S.sleepT, hs = S.hs, ez = k => k * k * (3 - 2 * k), c01 = k => Math.max(0, Math.min(1, k));
    S.hipO = undefined; S.asleep = false; S.rk = 0;
    if (t < .6) { S.bedK = ez(c01(t / .6)); S.anim = 'idle'; S.rot = 0; }
    else if (t < 1.5) { S.bedK = 1; S.anim = 'sit'; S.rot = 0; S.hipO = 14; }
    else if (t < 2.3) { S.bedK = 1; S.anim = 'recline'; S.rk = ez(c01((t - 1.5) / .8)); S.rot = hs * 1.5708 * S.rk; S.hipO = 14; }
    else if (t < 2.3 + T) { S.bedK = 1; S.anim = 'lie'; S.rot = hs * 1.5708; S.hipO = 14; S.asleep = true; S.rk = 1; }
    else if (t < 3.0 + T) { S.bedK = 1; S.anim = 'recline'; S.rk = ez(1 - c01((t - 2.3 - T) / .7)); S.rot = hs * 1.5708 * S.rk; S.hipO = 14; if (!S.yawn) { S.yawn = true; say('mm... morning?', 1200); } }
    else if (t < 3.9 + T) { S.bedK = 1; S.anim = 'sit'; S.rot = 0; S.hipO = 14; }
    else { S.bedK = 1 - ez(c01((t - 3.9 - T) / .6)); S.anim = 'flex'; S.rot = 0; S.yawn = false; }
  }
  function getUp() {
    S.st = 'act'; S.act = 'flex'; S.actT = 1.1; S.t = 0; S.rot = 0; S.lying = false; S.tiredGo = false; S.en = Math.max(S.en, 45);
    S.on = platFor(S.x, S.y); S.next = 1; say(pick(['ok.', 'again.', 'round two.']), 1000); buzz(35);
  }
  function energy(dt) {
    let d = 0;
    switch (S.st) {
      case 'stand': d = S.anim === 'run' ? -2 : S.anim === 'walk' ? -.3 : 5; break;
      case 'act': d = (S.act === 'sit' || S.act === 'sleep') ? 14 : 5; break;
      case 'jet': d = -3.5; break; case 'climb': d = -1.6; break; case 'wall': d = -1; break; case 'hang': d = -1.5; break;
      case 'faint': return;
    }
    S.en = clamp(S.en + d * dt, 0, 100);
    if (S.en <= 0) { faint(); return; }
    if (S.en > 45) S.tiredGo = false;
    if (S.en < 16 && !S.tiredGo && (S.st === 'stand' || (S.st === 'act' && S.act !== 'sleep'))) { S.tiredGo = true; setGoal(rnd(40, W - 40), ground - 1, 'tired'); say('so tired...', 1200); }
  }

  /* ---------------- rivals ---------------- */
  function mkFoe(x, y) {
    return { id: ++fid, x, y, vx: 0, vy: 0, f: x < W / 2 ? 1 : -1, st: 'air', t: 0, ph: rnd(0, 6), on: null, anim: 'idle', rot: 0, spin: 0, hp: Math.random() < .3 ? 3 : 2, hurt: 0,
      aiT: rnd(.4, 1), atkCd: rnd(.8, 1.6), swing: null, mv: null, taunt: null, say: null, peak: y, dt: 0 };
  }
  function spawnFoe() {
    if (E.filter(e => e.st !== 'dead').length >= (Math.random() < .2 ? 3 : 2)) return;
    const sky = Math.random() < .55, side = Math.random() < .5 ? -1 : 1;
    const e = sky ? mkFoe(rnd(40, W - 40), -30) : mkFoe(side < 0 ? 14 : W - 14, ground);
    if (sky) e.vy = 220;
    else { e.st = 'stand'; e.on = plats.find(p => p.k === 'g') || null; e.f = -side; puff(e.x, e.y - 18, 9, 110); }
    if (Math.random() < .5) e.say = { txt: pick(['hah', 'ninja?', 'boo.', 'mine now', 'hey']), until: performance.now() + 1000 };
    E.push(e);
  }
  function foeHop(e, vx, h) { e.vx = clamp(vx, -300, 300); e.vy = jumpV(h); e.st = 'air'; e.on = null; e.peak = e.y; puff(e.x, e.y, 3, 50); }
  function ring(x, y, g, life) { S.parts.push({ k: 'r', x, y, vx: 0, vy: 0, life: life || .45, t: 0, r: 5, g: g || 90 }); }
  /* ---- skin effects: coloured sparks, rings, lightning ---- */
  function spark(x, y, n, spd, c, gr, down) { for (let i = 0; i < n; i++) S.parts.push({ k: 'o', c, gr: gr || 0, x, y, vx: rnd(-spd, spd), vy: down ? rnd(spd * .3, spd) : -rnd(0, spd * .6), life: rnd(.22, .5), t: 0, r: rnd(1.4, 3) }); }
  function ringc(x, y, c, g, life) { S.parts.push({ k: 'r', c, x, y, vx: 0, vy: 0, life: life || .45, t: 0, r: 5, g: g || 120 }); }
  function zap(x, y) {                                   // a bolt from the top of the screen to a point
    const pts = [[x + rnd(-16, 16), -10]], n = 9; for (let i = 1; i < n; i++) pts.push([x + rnd(-13, 13) * (1 - i / n), -10 + (y - 22 + 10) * i / n]); pts.push([x, y - 22]);
    S.parts.push({ k: 'z', pts, c: '#8fd0ff', life: .32, t: 0, x: 0, y: 0, vx: 0, vy: 0 });
    S.parts.push({ k: 'z', pts: pts.map(q => [q[0] + rnd(-3, 3), q[1]]), c: '#fff6b0', life: .22, t: 0, x: 0, y: 0, vx: 0, vy: 0 });
    spark(x, y - 20, 10, 230, '#ffe36b'); ringc(x, y - 2, '#8fd0ff', 130); S.flash = .16; buzz(40);
  }
  function smash(big) {                                  // brute: ground-pounding area hit around him
    const rage = S.en < 35, cx0 = big ? S.x : S.x + S.f * 26, R = big ? 120 : 92;
    ringc(cx0, S.y - 2, '#7be36b', 160, .55); ringc(cx0, S.y - 2, '#c9f2b8', 90, .4); spark(cx0, S.y - 4, big ? 16 : 10, 220, '#6e7f5a', 500); S.shake = Math.max(S.shake, big ? 4.5 : 3); buzz(big ? 70 : 50);
    for (const e of E) { if (e.st === 'dead' || e.vn) continue; const dx = e.x - cx0; if (Math.abs(dx) < R && Math.abs(e.y - S.y) < 56) hurtFoe(e, rage ? 3 : 2, 1.6, sgn(dx || S.f)); }
  }
  function bruteLeap(x, y) {                             // brute: a huge ballistic jump to where you tapped
    const dx = x - S.x, dy = y - S.y, T = .75 + Math.min(.55, Math.hypot(dx, dy) / 1100);
    S.vx = clamp(dx / T, -700, 700); S.vy = (dy - .5 * GR * T * T) / T; S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; S.job = null; S.spin = 0; S.leap = true;
    if (Math.abs(dx) > 14) S.f = dx > 0 ? 1 : -1; say('SMASH!', 800); puff(S.x, S.y, 8, 120); ringc(S.x, S.y - 2, '#7be36b', 110); S.shake = 2; buzz(40);
  }
  // dramatic teleport: smoke ring, fade out, gone for a beat, then a light streak and a shockwave as he lands — often right behind the ninja, blade already swinging
  function foeVanish(e) {
    const c = plats.filter(p => p.k !== 'g' && p.t > 60 && p.t < H - 20 && p.r - p.l > 30);
    const near = c.filter(p => Math.abs(p.t - S.y) < 260);
    const p = near.length && Math.random() < .7 ? pick(near) : c.length ? pick(c) : null;
    const v = { t: 0, amb: S.st !== 'faint' && Math.random() < .5, x: p ? rnd(p.l + 6, p.r - 6) : rnd(30, W - 30), y: p ? p.t : ground };
    e.vn = v; e.mv = null; e.swing = null; e.taunt = null;
    ring(e.x, e.y - 20, 110, .5); puff(e.x, e.y - 20, 12, 130); buzz(18);
  }
  function foeReappear(e) {
    const v = e.vn; let x = v.x, y = v.y;
    if (v.amb && (S.st === 'stand' || S.st === 'act' || S.st === 'land')) { x = clamp(S.x - S.f * 34, 14, W - 14); y = S.y; }   // ambush from behind
    e.x = x; e.y = y; e.vx = e.vy = 0; e.st = 'stand'; e.vn = null; e.mv = null;
    e.on = under(x, y - 6, 16);
    ring(x, y - 20, 140, .45); puff(x, y - 10, 10, 150, 240);
    S.parts.push({ k: 'l', x, y: y - 90, vx: 0, vy: 0, life: .3, t: 0, h: 90 });
    buzz(28);
    if (v.amb && S.st !== 'faint') { e.f = sgn(S.x - x); e.swing = { t: 0, dur: .3, hit: false }; e.atkCd = 1.5; e.say = { txt: 'behind you', until: performance.now() + 800 }; }
  }
  function foeClimb(e) {
    const c = plats.filter(p => p.k !== 'g' && p.t < e.y - 20 && p.t > e.y - 140 && Math.abs((p.l + p.r) / 2 - e.x) < 150 && p.r - p.l > 20);
    if (!c.length) { foeHop(e, rnd(-60, 60), 80); return; }
    const p = pick(c), cxm = clamp(e.x, p.l + 6, p.r - 6); foeHop(e, (cxm - e.x) / .55, e.y - p.t + 8); e.f = sgn(cxm - e.x);
  }
  function foeStar(e) {
    e.f = sgn(S.x - e.x); e.mv = null; e.swing = { t: 0, dur: .34, hit: false, star: true };
  }
  function foeDecide(e) {
    e.aiT = rnd(.3, 1.0);
    if (S.st === 'faint') {                                    // taunt the fallen
      if (Math.random() < .5) e.taunt = { a: pick(['flex', 'dance', 'wave']), t: rnd(1, 2) }; else e.mv = { dir: pick([-1, 1]), sp: 70, t: rnd(.4, 1) };
      return;
    }
    const dx = S.x - e.x, ad = Math.abs(dx), dir = sgn(dx), dy = S.y - e.y, r = Math.random();
    if (ad < 64 && Math.abs(dy) < 40) {                        // in each other's face: anything goes
      if (r < .22) e.mv = { dir: -dir, sp: 380, t: .26 };      // dash back
      else if (r < .42) { foeHop(e, dir * 170, 70); e.spin = dir * 12; }   // leap over him
      else if (r < .56) foeVanish(e);
      else if (r < .78) e.mv = { dir, sp: 430, t: .18 };       // lunge
      return;
    }
    if (dy < -40 && r < .5) { foeClimb(e); return; }           // he's above: get up there
    if (r < .22) e.mv = { dir, sp: rnd(90, 150), t: rnd(.5, 1.2) };
    else if (r < .34) e.mv = { dir, sp: 390, t: .3 };
    else if (r < .44) e.mv = { dir: -dir, sp: rnd(90, 160), t: rnd(.4, .9) };
    else if (r < .56) foeHop(e, rnd(-1, 1) * 200, rnd(40, 110));
    else if (r < .66) foeVanish(e);
    else if (r < .82 && ad > 80) foeStar(e);
    else e.mv = { dir: pick([-1, 1]), sp: 100, t: rnd(.3, .8) };
  }
  function foeUpdate(e, dt) {
    e.t += dt; e.ph += dt; if (e.hurt > 0) e.hurt -= dt; e.atkCd -= dt;
    if (e.vn) { e.vn.t += dt; if (e.vn.t >= .6) foeReappear(e); return; }
    if (e.st === 'dead') { e.dt += dt; e.anim = 'lie'; e.rot = e.f * 1.5708 * Math.min(1, e.dt / .22); if (e.dt > 1.4) e.gone = true; return; }
    if (e.swing) {
      const w = e.swing; w.t += dt;
      if (w.star) { if (!w.hit && w.t > .17) { w.hit = true; const ax = S.x - e.x, ay = (S.y - 24) - (e.y - 24), d = Math.hypot(ax, ay) || 1; PR.push({ x: e.x + e.f * 10, y: e.y - 24, vx: ax / d * 430, vy: ay / d * 430, rot: 0, from: 'foe', life: 2.2 }); } }
      else if (!w.hit && w.t > .15) { w.hit = true; if (S.st !== 'faint' && (S.x - e.x) * e.f > -10 && Math.abs(S.x - e.x) < 54 && Math.abs(S.y - e.y) < 40) hurtNinja(9, e.x); }
      if (w.t > w.dur) e.swing = null;
    }
    if (e.st === 'air') {
      e.anim = e.vy < 0 ? 'rise' : 'fall'; e.vy += GR * dt; const py = e.y; e.x += e.vx * dt; e.y += e.vy * dt; e.x = clamp(e.x, 10, W - 10);
      if (e.spin) e.rot += e.spin * dt; else e.rot *= (1 - dt * 6);
      if (e.vy >= 0) { let hit = null; for (const p of plats) { if (e.x < p.l - 3 || e.x > p.r + 3) continue; if (py <= p.t + 1 && e.y >= p.t) { if (!hit || p.t < hit.t) hit = p; } } if (hit) { e.y = hit.t; e.on = hit; e.vy = 0; e.vx = 0; e.st = 'stand'; e.spin = 0; e.rot = 0; e.t = 0; puff(e.x, e.y, 4, 60); } }
      return;
    }
    // standing: stay glued to whatever is under him (pages scroll)
    const m = under(e.x, e.y - 6, 16);
    if (m) { e.on = m; e.y = m.t; } else { e.st = 'air'; e.on = null; e.t = 0; e.peak = e.y; return; }
    e.rot = 0; e.aiT -= dt;
    if (e.taunt) { e.anim = e.taunt.a; e.taunt.t -= dt; if (e.taunt.a === 'dance') e.ph += dt * 6; if (e.taunt.t <= 0) e.taunt = null; }
    else if (e.mv) {
      const v = e.mv; v.t -= dt; e.f = v.dir; e.x += v.dir * v.sp * dt; e.anim = v.sp > 200 ? 'run' : 'walk'; e.ph += dt * (v.sp > 200 ? 13 : 8.5);
      e.x = clamp(e.x, Math.max(12, m.l + 3), Math.min(W - 12, m.r - 3)); if (v.t <= 0) e.mv = null;
    } else e.anim = 'idle';
    if (S.st !== 'faint' && e.atkCd <= 0 && !e.swing && Math.abs(S.x - e.x) < 40 && Math.abs(S.y - e.y) < 36) { e.f = sgn(S.x - e.x); e.mv = null; e.swing = { t: 0, dur: .3, hit: false }; e.atkCd = rnd(.9, 1.8); }
    if (e.aiT <= 0 && !e.swing) foeDecide(e);
  }
  function hurtFoe(e, dmg, kb, dir) {
    const k = kb || 1; e.hp -= (dmg == null ? 1 : dmg); e.hurt = .3; e.swing = null; e.mv = null; puff(e.x, e.y - 22, 7, 140); buzz(28);
    if (e.hp <= 0) {
      e.st = 'dead'; e.dt = 0; e.vx = e.vy = 0; puff(e.x, e.y - 20, 16, 200, 260); buzz(75); S.kills++; S.en = Math.min(100, S.en + 3);
      say(pick(['clean.', 'next.', 'gone.', 'one less.']), 900); return;
    }
    e.vx = (dir || S.f) * 240 * k; e.vy = -280 * (k > 1 ? 1.15 : 1); e.st = 'air'; e.on = null; e.t = 0; e.peak = e.y; e.aiT = .3;
  }
  function hurtNinja(d, fx) {
    if (S.st === 'faint') return;
    S.en -= d * .5; S.shake = 3.2; S.hurt = .5; S.swing = null; puff(S.x, S.y - 22, 8, 150); buzz(80);
    const k = sgn(S.x - fx);
    if (S.st === 'stand' || S.st === 'act' || S.st === 'land') { S.vx = k * 170; S.vy = -260; S.st = 'air'; S.on = null; S.t = 0; S.peak = S.y; S.job = null; S.act = null; }
    else if (S.st === 'air') S.vx += k * 120;
    if (Math.random() < .4) say(pick(['tch.', 'ugh.', 'hn.']), 700);
  }

  /* ---------------- ninja combat ---------------- */
  let faceT = 0;   // facing hysteresis: ignore tiny offsets and flip at most every .45s, so foes/stars drifting past can't make him spin back and forth
  function face(dx) {
    if (Math.abs(dx) < 14) return true;
    const f = dx < 0 ? -1 : 1; if (f === S.f) return true;
    const n = performance.now(); if (n - faceT < 450) return false;
    faceT = n; S.f = f; return true;
  }
  let turnT = 0;   // movement facing: deadzone is the caller's job; this just stops him flipping more than once every .32s
  function turn(dir) {
    if (!dir || dir === S.f) return;
    const n = performance.now(); if (n - turnT < 320) return;
    turnT = n; S.f = dir;
  }
  function startSwing() {
    const d = { armor: [.18, .3, .5], web: [.14, .15, .3], thunder: [.3, .5, .8], brute: [.36, .6, .9] }[skin] || [.22, .3, .55];
    S.swing = { t: 0, dur: d[0], hit: false }; S.atkCd = rnd(d[1], d[2]); S.en -= .4;
  }
  function meleeHit(e) {
    if (skin === 'armor') { hurtFoe(e, 1, 1.1); spark(e.x, e.y - 22, 9, 190, '#7df9ff'); ringc(e.x, e.y - 22, '#7df9ff', 80, .3); }
    else if (skin === 'web') { hurtFoe(e, 1, .8); spark(e.x, e.y - 22, 6, 150, '#ff4455'); ringc(e.x, e.y - 22, '#ff4455', 70, .28); }
    else if (skin === 'thunder') { hurtFoe(e, 2, 1.5); zap(e.x, e.y); }
    else hurtFoe(e);
  }
  function slashHit() {
    if (skin === 'brute') { smash(false); return; }
    const reach = skin === 'thunder' ? 58 : skin === 'web' ? 46 : skin === 'armor' ? 42 : 52;
    for (const e of E) { if (e.st === 'dead' || e.vn) continue; const dx = (e.x - S.x) * S.f; if (dx > -12 && dx < reach && Math.abs(e.y - S.y) < 44) meleeHit(e); }
    for (const p of PR) if (p.from === 'foe') { const dx = (p.x - S.x) * S.f; if (dx > -12 && dx < reach + 10 && Math.abs(p.y - (S.y - 22)) < 34) { p.vx *= -1.3; p.vy = rnd(-60, 60); p.from = 'ninja'; puff(p.x, p.y, 5, 90); buzz(20); } }
  }
  function strike(dt) {
    if (S.cast) { S.cast.t += dt; if (S.cast.t > S.cast.dur) S.cast = null; }
    if (skin === 'brute' && S.en < 35 && Math.random() < dt * 14) spark(S.x + rnd(-10, 10), S.y - rnd(5, 42), 1, 30, '#7be36b');          // rage aura
    else if (skin === 'thunder' && Math.random() < dt * 3) spark(S.x + rnd(-12, 12), S.y - rnd(0, 46), 1, 40, '#ffe36b');                 // static crackle
    if (S.swing) { const w = S.swing; w.t += dt; if (!w.hit && w.t > (skin === 'brute' ? .2 : skin === 'thunder' ? .14 : .07)) { w.hit = true; slashHit(); } if (w.t > w.dur) S.swing = null; return; }
    if (S.atkCd > 0) return;
    const ok = S.st === 'stand' || S.st === 'act' || S.st === 'air' || S.st === 'jet' || S.st === 'land'; if (!ok) return;
    for (const p of PR) if (p.from === 'foe' && Math.abs(p.x - S.x) < 36 && Math.abs(p.y - (S.y - 22)) < 28) { if (face(p.x - S.x)) { startSwing(); return; } }   // swat the star away
    for (const e of E) { if (e.st === 'dead' || e.vn) continue; const dx = e.x - S.x; if (Math.abs(dx) < 46 && Math.abs(e.y - S.y) < 40) { if (!face(dx)) continue; if (S.st === 'act') { S.st = 'stand'; S.act = null; } startSwing(); return; } }
    skinRanged();
  }
  function skinRanged() {                              // each hero's long-range move
    if (!skin || skin === 'brute' || S.atkCd > 0 || S.en < 8) return;
    if (skin === 'thunder' && PR.some(p => p.kind === 'ham')) return;
    const e = nearestFoe(); if (!e) return;
    const dx = e.x - S.x, ad = Math.abs(dx), lo = skin === 'thunder' ? 120 : 70, hi = skin === 'thunder' ? 330 : 280;
    if (Math.abs(e.y - S.y) > 60 || ad < lo || ad > hi || !face(dx)) return;
    const f = S.f, hx = S.x + f * 12, hy = S.y - 28; if (S.st === 'act') { S.st = 'stand'; S.act = null; }
    if (skin === 'armor') { PR.push({ kind: 'rep', x: hx, y: hy, vx: f * 640, vy: 0, rot: 0, from: 'ninja', life: 1.2 }); ringc(hx, hy, '#7df9ff', 60, .3); spark(hx, hy, 6, 120, '#7df9ff'); S.atkCd = rnd(.5, .8); }
    else if (skin === 'web') { PR.push({ kind: 'web', x: hx, y: hy, vx: f * 720, vy: 0, rot: 0, from: 'ninja', life: 1, ox: hx, oy: hy }); S.atkCd = rnd(.7, 1.1); say('thwip!', 600); }
    else if (skin === 'thunder') { PR.push({ kind: 'ham', x: hx, y: hy, vx: f * 600, vy: -40, rot: 0, from: 'ninja', life: 3 }); S.atkCd = rnd(1.4, 2); say('THUNDER!', 700); }
    S.cast = { t: 0, dur: .28 }; S.en -= .6; buzz(18);
  }
  function nearestFoe() { let b = null, bd = 1e9; for (const e of E) { if (e.st === 'dead' || e.vn) continue; const d = Math.abs(e.x - S.x) + Math.abs(e.y - S.y) * .7; if (d < bd) { bd = d; b = e; } } return b; }
  function hunt(dt) {
    if (S.tapHold > 0) { S.tapHold -= dt; return; }
    if (!E.length || S.en < 16 || (S.st === 'act' && S.act === 'sleep')) return;
    if (S.st !== 'stand' && S.st !== 'act' && S.st !== 'air' && S.st !== 'wall') return;
    S.huntT -= dt; if (S.huntT > 0) return; S.huntT = rnd(.35, .65);
    const e = nearestFoe(); if (!e) return; S.tgt = e;
    if (S.st === 'act') { S.st = 'stand'; S.act = null; }
    const dx = e.x - S.x, ad = Math.abs(dx), same = Math.abs(e.y - S.y) < 30;
    // unpredictable ninja moves: dash-slash, vault at him, backflip and come again
    if (S.st === 'stand' && same && ad > 30 && ad < 170 && Math.random() < .3 && (!S.job || S.job.kind === 'walk')) {
      const r = Math.random(); S.f = sgn(dx);
      if (r < .4) { S.job = { kind: 'sprint', t: .35 }; S.vx = S.f * 320; }
      else if (r < .7) { S.spin = S.f * 12; S.flip = true; jumpTo(S.f * ad * 1.6, jumpV(70 + rnd(0, 40))); }
      else { S.spin = -S.f * 12; S.flip = true; jumpTo(-S.f * 150, jumpV(90)); }
      return;
    }
    if (S.st === 'stand' && same && ad < 40) { face(dx); return; }   // toe to toe — let the blade talk
    const fl = e.st === 'air' ? under(e.x, e.y, 9999) : null;
    if (!S.huntSide || ad > 50) S.huntSide = sgn(dx);                  // pick a side of the foe and stick to it until he is clearly past
    const gy = fl ? fl.t - 2 : e.y - 2, gx = same && ad > 40 ? e.x - S.huntSide * 26 : e.x;
    if (S.goal && S.goal.src === 'hunt' && Math.abs(S.goal.x - gx) < 30 && Math.abs(S.goal.y - gy) < 30) return;   // foe only drifted: keep the current goal
    setGoal(gx, gy, 'hunt');
  }
  function dodge() {
    if (S.dodgeCd > 0 || S.st !== 'stand' || S.swing) return;
    for (const p of PR) if (p.from === 'foe' && Math.abs(p.x - S.x) < 120 && Math.abs(p.x - S.x) > 40 && (S.x - p.x) * p.vx > 0 && Math.abs(p.y - (S.y - 22)) < 28) { S.dodgeCd = skin === 'web' ? .45 : 1; if (skin === 'web') { S.spin = S.f * 12; S.flip = true; } jumpTo(0, jumpV(skin === 'web' ? 90 : 60)); return; }
  }
  function shotStep(p, dt) {
    if (p.kind === 'ham') {                            // thrown hammer: flies out, then returns to his hand, hitting everyone on the way
      p.tt = (p.tt || 0) + dt;
      if (p.tt > .42) { const ax = S.x - p.x, ay = (S.y - 24) - p.y, d = Math.hypot(ax, ay) || 1; p.vx = ax / d * 560; p.vy = ay / d * 560; if (d < 18) { p.life = 0; spark(S.x, S.y - 24, 6, 120, '#ffe36b'); } }
      if (Math.random() < .7) spark(p.x, p.y, 1, 45, '#ffe36b');
      for (const e of E) if (e.st !== 'dead' && !e.vn && !(p.hit && p.hit.includes(e.id)) && Math.abs(p.x - e.x) < 17 && p.y > e.y - 48 && p.y < e.y + 4) { (p.hit = p.hit || []).push(e.id); hurtFoe(e, 1, 1.3, sgn(p.vx)); zap(e.x, e.y); }
      return;
    }
    if (p.kind === 'rep' && Math.random() < .8) spark(p.x - p.vx * dt * 2, p.y, 1, 30, '#7df9ff');
    for (const e of E) if (e.st !== 'dead' && !e.vn && Math.abs(p.x - e.x) < 12 && p.y > e.y - 42 && p.y < e.y - 2) {
      p.life = 0;
      if (p.kind === 'rep') { hurtFoe(e, 1, 1, sgn(p.vx)); spark(e.x, e.y - 22, 10, 200, '#7df9ff'); ringc(e.x, e.y - 22, '#7df9ff', 90, .3); }
      else if (p.kind === 'web') { e.vx = sgn(S.x - e.x) * 280; e.vy = -150; e.st = 'air'; e.on = null; e.t = 0; e.peak = e.y; e.aiT = .5; e.hurt = .25; ringc(e.x, e.y - 22, '#ff4455', 60, .3); spark(e.x, e.y - 22, 6, 120, '#ff4455'); }
      else hurtFoe(e);
      break;
    }
  }
  function updPR(dt) {
    for (const p of PR) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 20;
      if (p.from === 'foe' && S.st !== 'faint' && Math.abs(p.x - S.x) < 11 && p.y > S.y - 42 && p.y < S.y - 2) { p.life = 0; hurtNinja(8, p.x - sgn(p.vx) * 20); }
      else if (p.from === 'ninja') shotStep(p, dt);
      if (p.x < -20 || p.x > W + 20 || p.y > H + 20 || p.y < -20) p.life = 0;
    }
    PR = PR.filter(p => p.life > 0);
  }

  /* ---------------- physics / state machine ---------------- */
  /* ---------------- never stuck: a watchdog that frees him (and the rivals) wherever they are ---------------- */
  const WD = { x: 0, y: 0, t: 0, still: 0, st: '', stT: 0, embed: 0, goal: null, goalAge: 0, n: 0 };
  window.__stickWD = WD;
  // longest he may stay in one move before it counts as stuck (seconds)
  const WD_LIMIT = { air: 5, jet: 8, climb: 10, wall: 10, call: 6, pull: 5, hang: 6, slide: 4, roll: 4, land: 2.5, stand: 1e9, act: 1e9, faint: 1e9 };
  const MOVING = { air: 1, jet: 1, climb: 1, wall: 1, call: 1, pull: 1, hang: 1, slide: 1, roll: 1, land: 1 };

  // a safe place to stand near x: the nearest solid top that is on screen and has room above it, else the floor
  function freeSpot(x) {
    x = clamp(isFinite(x) ? x : W / 2, 26, W - 26);
    let best = null, bd = 1e9;
    for (const p of plats) {
      if (p.k === 'g' || x < p.l + 6 || x > p.r - 6 || p.t < 90 || p.t > ground - 10) continue;
      let blocked = false;
      for (const q of plats) { if (q !== p && q.k !== 'g' && x > q.l && x < q.r && q.t < p.t && q.b > p.t - 34 && q.t > p.t - 60 - 0) { blocked = true; break; } }
      if (blocked) continue;
      const d = Math.abs(p.t - (isFinite(S.y) ? S.y : ground));
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd < 200) return { x, y: best.t, p: best };
    return { x, y: ground, p: plats[plats.length - 1] };
  }

  function unstick(why) {
    const sp = freeSpot(S.x);
    S.x = sp.x; S.y = sp.y; S.vx = 0; S.vy = 0; S.rot = 0; S.spin = 0; S.peak = S.y;
    S.st = 'stand'; S.t = 0; S.on = sp.p; S.goal = null; S.job = null; S.cl = null; S.jt = null; S.act = null;
    S.swing = null; S.wall = null; S.wallSteer = null; S.lying = false; S.stuck = 0; S.goalT = 0; S.hops = 0; S.tgt = null; S.tiredGo = false;
    if (S.ladder) { S.ladder.st = 'retract'; S.ladder.t = 0; }
    puff(S.x, S.y, 8, 110);
    say(['oops', 'wrong turn', 'okay, that was stuck', 'found my feet'][WD.n++ % 4], 1200);
    WD.t = 0; WD.still = 0; WD.stT = 0; WD.embed = 0; WD.x = S.x; WD.y = S.y; WD.st = S.st; WD.goalAge = 0;
  }

  function watchdog(dt) {
    if (S.st === 'faint') { WD.still = 0; WD.st = S.st; WD.stT = 0; return; }
    // 1. impossible positions
    if (!isFinite(S.x) || !isFinite(S.y) || !isFinite(S.vx) || !isFinite(S.vy) || S.x < -40 || S.x > W + 40 || S.y > H + 30 || S.y < -140) { unstick('lost'); return; }
    // 2. stuck inside an icon or a line of text: stand on top of it
    if (S.st === 'stand' || S.st === 'air' || S.st === 'land' || S.st === 'slide' || S.st === 'roll') {
      let inside = null;
      for (const p of plats) { if (p.k !== 'g' && S.x > p.l + 3 && S.x < p.r - 3 && S.y > p.t + 9 && S.y < p.b - 3) { inside = p; break; } }
      if (inside) {
        WD.embed += dt;
        if (WD.embed > .25) {
          const sp = freeSpot(S.x); const top = inside.t;
          if (top > 90 && !plats.some(q => q !== inside && q.k !== 'g' && S.x > q.l && S.x < q.r && q.t < top && q.b > top - 34 && q.t > top - 60)) { S.y = top; S.on = inside; S.vy = 0; S.peak = S.y; if (S.st !== 'stand') { S.st = 'stand'; S.t = 0; } }
          else { S.x = sp.x; S.y = sp.y; S.on = sp.p; S.vy = 0; S.vx = 0; S.st = 'stand'; S.t = 0; S.peak = S.y; }
          S.job = null; WD.embed = 0;
        }
      } else WD.embed = 0;
    } else WD.embed = 0;
    // 3. one move that never ends
    if (S.st === WD.st) WD.stT += dt; else { WD.st = S.st; WD.stT = 0; }
    if (WD.stT > (WD_LIMIT[S.st] || 30)) { unstick('slow'); return; }
    // 4. trying to go somewhere but not getting anywhere
    WD.t += dt;
    if (WD.t >= .5) {
      const moved = Math.hypot(S.x - WD.x, S.y - WD.y), wants = S.goal || S.job || MOVING[S.st];
      if (wants && moved < 3 && S.st !== 'act' && !S.swing) WD.still += WD.t; else WD.still = 0;
      WD.x = S.x; WD.y = S.y; WD.t = 0;
      if (WD.still > 4.5) { unstick('still'); return; }
    }
    // 5. a goal that cannot be reached is dropped after a while
    if (S.goal !== WD.goal) { WD.goal = S.goal; WD.goalAge = 0; } else if (S.goal) WD.goalAge += dt;
    if (S.goal && WD.goalAge > 24) { S.goal = null; S.job = null; S.goalT = 0; WD.goalAge = 0; say('never mind', 1100); }
    // the rival stickmen get the same care
    for (const e of E) {
      if (e.st === 'dead' || e.vn) continue;
      const w = e.wd || (e.wd = { x: e.x, y: e.y, t: 0, still: 0, st: e.st, stT: 0 });
      const lost = !isFinite(e.x) || !isFinite(e.y) || e.x < -60 || e.x > W + 60 || e.y > H + 30 || e.y < -160;
      w.t += dt; if (e.st === w.st) w.stT += dt; else { w.st = e.st; w.stT = 0; }
      if (w.t >= .5) { const mv = Math.hypot(e.x - w.x, e.y - w.y); if ((e.mv || e.st !== 'stand') && mv < 3 && !e.swing) w.still += w.t; else w.still = 0; w.x = e.x; w.y = e.y; w.t = 0; }
      if (lost || w.still > 6 || (e.st !== 'stand' && w.stT > 14)) {
        e.x = clamp(isFinite(e.x) ? e.x : W / 2, 24, W - 24); e.y = ground - 2; e.vx = 0; e.vy = 0; e.mv = null; e.on = null; e.swing = null; e.st = 'air'; e.t = 0; e.peak = e.y; e.rot = 0; e.spin = 0;
        w.still = 0; w.stT = 0; w.st = e.st;
      }
    }
  }

  /* ---- the grapple rope: a verlet chain pinned to the hook and to his raised hand, so it sags when slack and whips when he swings ---- */
  function ropeStep(j, dt) {
    const N = 12, hx = S.x + AR * Math.sin(S.rot), hy = (S.y - OFF) - AR * Math.cos(S.rot);
    let r = j.rp;
    if (!r) { r = j.rp = []; for (let i = 0; i <= N; i++) { const k = i / N, x = j.ax + (hx - j.ax) * k, y = j.ay + (hy - j.ay) * k; r.push({ x, y, px: x, py: y }); } }
    r[0].x = j.ax; r[0].y = j.ay; r[N].x = hx; r[N].y = hy;
    const g = 1300 * dt * dt;
    for (let i = 1; i < N; i++) { const p = r[i], vx = (p.x - p.px) * .975, vy = (p.y - p.py) * .975; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g; }
    const seg = Math.max(.5, j.L) / N;
    for (let it = 0; it < 10; it++) for (let i = 0; i < N; i++) {
      const a = r[i], b = r[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .001, df = (d - seg) / d;
      if (i === 0) { b.x -= dx * df; b.y -= dy * df; } else if (i + 1 === N) { a.x += dx * df; a.y += dy * df; }
      else { a.x += dx * df * .5; a.y += dy * df * .5; b.x -= dx * df * .5; b.y -= dy * df * .5; }
    }
  }
  function update(dt) {
    if (S.inHouse) { S.inHouse.t += dt; if (S.inHouse.t > S.inHouse.dur) leaveHouse(); return; }
    watchdog(dt);
    { const nw = performance.now(); if (nw > aiNext && !S.swing && (S.st === 'stand' || (S.st === 'act' && S.act !== 'sleep'))) { aiNext = nw + rnd(80000, 130000); aiSay(S.st === 'act' ? 'doing ' + S.act : 'standing around'); } }
    S.crouch = Math.max(0, (S.crouch || 0) - dt); S.bumpCd = (S.bumpCd || 0) - dt;
    S.t += dt; S.ph += dt; S.wallCd -= dt; S.atkCd -= dt; S.dodgeCd -= dt;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 9);
    if (S.mark) { S.mark.t += dt; if (S.mark.t > 1.2) S.mark = null; }
    if (S.goal) { S.goalT = (S.goalT || 0) + dt; if (S.goalT > 14 && S.st === 'stand') { startJet(S.goal.x, S.goal.y - 16, platFor(S.goal.x, S.goal.y)); S.goalT = 0; } }
    const tire = S.en < 22 ? .7 : 1;
    if (S.st !== 'air') { S.inAir = false; S.leap = false; }
    switch (S.st) {
      case 'stand': {
        S.rot = 0; S.anim = 'idle';
        if (!S.job && S.goal) think();
        if (S.job && S.job.kind === 'sprint') { S.job.t -= dt; { const pr = probe(S.x + sgn(S.vx) * (Math.abs(S.vx * dt) + 6)); if (pr && pr.block) { S.job = null; S.vx = 0; if (S.bumpCd <= 0) bump(pr.o, sgn(S.vx || S.f), 260); break; } } S.x += S.vx * dt; S.anim = 'run'; S.ph += dt * 12; if (S.job.t <= 0 || S.x < 14 || S.x > W - 14) { S.job = null; S.vx = 0; } edge(); break; }
        if (S.job && S.job.kind === 'walk') {
          const j = S.job, d = j.x - S.x, step = j.sp * tire * dt;
          if (Math.abs(d) <= Math.max(step, 2)) { S.x = j.x; S.job = null; if (j.sp > 180 && Math.random() < .2) { slip(S.f, j.sp); break; } S.vx = 0; if (j.then) j.then(); }
          else if (j.sp > 180 && Math.random() < dt * .06) { slip(Math.sign(d), j.sp); break; }
          else {
            const wd = Math.sign(d); if (Math.abs(d) > 10) turn(wd);
            const pr = probe(S.x + wd * (step + 6)), cr = probe(S.x);
            if ((pr && pr.crouch) || (cr && cr.crouch)) S.crouch = .25;
            if (pr && pr.block) { if (S.bumpCd <= 0) { bump(pr.o, wd, j.sp); break; } S.vx = 0; S.anim = 'idle'; }
            else { const kk = S.crouch > 0 ? .55 : 1; S.x += wd * step * kk; S.vx = wd * j.sp * kk; S.anim = S.crouch > 0 ? 'crouch' : j.sp > 180 ? 'run' : 'walk'; S.ph += dt * (j.sp > 180 ? 13 : 8.5) * tire * kk; }
          }
          edge();
        } else if (!S.goal) idleAct(dt);
        { const cr = probe(S.x); if (cr && cr.crouch) S.crouch = .25; }          // ceiling too low to stand up straight
        if (S.crouch > 0 && S.anim === 'idle') S.anim = 'crouch';
        if (S.st === 'stand' && S.on) S.y = S.on.t;
        dodge();
        break;
      }
      case 'act': {
        if (S.act === 'sleep') sleepStep(); else { S.anim = S.act; S.rot = 0; S.hipO = undefined; }
        if (S.on) S.y = S.on.t;
        if (S.act === 'dance') S.ph += dt * 6;
        if (S.t > S.actT) { S.st = 'stand'; S.act = null; S.idle = 0; S.next = rnd(.6, 2); S.hipO = undefined; S.bedK = 0; S.asleep = false; }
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
      case 'wall': {
        const w = S.wall; S.anim = 'wall'; S.x = w.x; S.rot = 0; S.vx = S.vy = 0;
        if (S.t < S.wallT) { S.y += 14 * dt; break; }
        const g = S.goal, up = g ? S.y - g.y : 0;
        if (g && up > 105) wallKick(w, true);               // keep hopping up the wall
        else if (g) wallKick(w, false);                     // high enough: leap across to the goal
        else if (S.hops < 4 && Math.random() < .6) wallKick(w, true);   // show off
        else {                                              // out of reasons to stay: slide down, let go
          S.y += 70 * dt; if (S.t > S.wallT + 1.2 || S.y >= ground) { if (S.y >= ground - 2) { S.y = ground; S.peak = ground; land(plats[plats.length - 1]); } else wallKick(w, false); }
        }
        break;
      }
      case 'faint': {
        S.on = null; S.vx = 0;
        if (!S.lying) {
          S.anim = 'fall'; S.vy += GR * dt; S.y += S.vy * dt; S.rot += S.f * 7 * dt;
          if (S.y >= ground) { S.y = ground; S.vy = 0; S.lying = true; S.t = 0; S.rot = S.f * 1.5708; puff(S.x, S.y, 10, 130); buzz(60); }
        } else {
          S.anim = 'lie'; S.rot = S.f * 1.5708; S.en = Math.min(100, S.en + 5.5 * dt);
          if (S.en >= 75 || S.t > 22) getUp();
        }
        break;
      }
      case 'jet': {          // grappling hook: the hook flies out, bites, then a winch reels the rope in while gravity swings him on it
        const j = S.jt; j.t += dt; S.anim = 'jet';
        if (j.fly) {                                   // armour / storm flight: smooth thrust toward the spot, glowing trail
          const fx = j.x - S.x, fy = j.y - S.y, fd = Math.hypot(fx, fy), want = Math.min(430, fd * 3.6), ux = fd > 1 ? fx / fd : 0, uy = fd > 1 ? fy / fd : 0;
          S.vx += clamp((ux * want - S.vx) * 5, -2400, 2400) * dt; S.vy += clamp((uy * want - S.vy) * 5, -2400, 2400) * dt; S.x += S.vx * dt; S.y += S.vy * dt;
          if (Math.abs(fx) > 24) turn(Math.sign(fx));
          S.rot += (clamp(S.vx / 1400, -.45, .45) - S.rot) * Math.min(1, dt * 10);
          if (skin === 'armor') { spark(S.x - S.f * 2 + rnd(-3, 3), S.y - 1, 2, 110, '#7df9ff', 0, true); spark(S.x + rnd(-3, 3), S.y + 1, 1, 90, '#ffb347', 0, true); }
          else { spark(S.x + rnd(-6, 6), S.y - rnd(4, 40), 2, 110, '#ffe36b'); if (Math.random() < dt * 3) zap(S.x, S.y); }
          if (fd < 12) { if (j.plat) { S.vx *= .3; S.vy = 0; S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; S.rot = 0; } else { j.hover += dt; S.vx *= .8; S.vy *= .8; if (j.hover > 1.4) { S.st = 'air'; S.peak = S.y; S.t = 0; S.goal = null; } } }
          if (j.t > 8) { S.st = 'air'; S.peak = S.y; }
          S.x = clamp(S.x, 10, W - 10); S.y = clamp(S.y, 40, H);
          break;
        }
        const HK = .16;
        if (j.ay == null) { j.ax = j.x; j.ay = j.plat ? Math.max(16, j.y - 55) : j.y; }   // anchor sits above a platform so he hangs and lets go onto it
        const ax = j.ax, ay = j.ay, ddx = ax - S.x;
        if (Math.abs(ddx) > 24) turn(Math.sign(ddx));                     // face the anchor; never flip from swing velocity
        const rt = Math.atan2(ax - S.x, -(ay - (S.y - OFF)));             // body axis points up the rope
        if (j.t < HK) { const hold = Math.max(0, 1 - 8 * dt); S.vx *= hold; S.vy *= hold; S.rot += (rt - S.rot) * Math.min(1, dt * 14); break; }   // hook still in flight
        if (j.L == null) { j.L = Math.max(8, Math.hypot(ax - S.x, ay - (S.y - OFF)) - AR); S.vx += sgn(ddx) * 90; }
        const minL = j.plat ? 0 : 36;
        j.L = Math.max(minL, j.L - Math.min(j.L > 220 ? 320 : 230, (j.t - HK) * 520) * dt);   // winch spools up smoothly
        S.vy += GR * dt;
        const dmp = Math.max(0, 1 - .5 * dt); S.vx *= dmp; S.vy *= dmp;
        { const sp = Math.hypot(S.vx, S.vy); if (sp > 900) { S.vx *= 900 / sp; S.vy *= 900 / sp; } }   // cap swing speed
        S.x += S.vx * dt; S.y += S.vy * dt;
        {                                                                 // he hangs from one raised hand: the pivot is held at rope length from the anchor
          const qx = ax - S.x, qy = ay - (S.y - OFF), d = Math.hypot(qx, qy), Lc = j.L + AR;
          if (d > Lc && d > .001) { const ux = qx / d, uy = qy / d; S.x = ax - ux * Lc; S.y = ay - uy * Lc + OFF; const vr = S.vx * ux + S.vy * uy; if (vr < 0) { S.vx -= vr * ux; S.vy -= vr * uy; } }
          S.rot = Math.atan2(ax - S.x, -(ay - (S.y - OFF)));
        }
        ropeStep(j, dt);
        const reeled = j.L <= minL + .5;
        if (reeled) {
          if (j.plat) { const wb = skin === 'web'; if (swingEnd === 'flip') { S.vx = clamp((j.x - S.x) * 3, -260, 260); S.vy = Math.min(S.vy, 60) - 400; S.spin = S.f * 12; S.flip = true; puff(S.x, S.y - 30, 4, 80); }   // haul himself up and flip onto the ledge
          else { S.vx = wb ? clamp(S.vx * 1.25, -460, 460) : clamp(S.vx, -330, 330); S.vy = wb ? Math.min(S.vy, 60) - 160 : Math.min(S.vy, 60); } S.st = 'air'; S.on = null; S.peak = S.y; S.t = 0; S.rot = 0; }
          else { j.hover += dt; if (j.hover > 1.4) { S.st = 'air'; S.peak = S.y; S.t = 0; S.goal = null; S.rot = 0; say('whoa', 700); } }
        }
        if (j.t > 8) { S.st = 'air'; S.peak = S.y; S.rot = 0; }
        if (S.x < 10 || S.x > W - 10) { S.x = clamp(S.x, 10, W - 10); S.vx = 0; }
        if (S.y > H) { S.y = H; S.vy = Math.min(0, S.vy); }
        if (S.y < 40) { S.y = 40; S.vy = Math.max(0, S.vy); }
        break;
      }
      case 'slide': {          // slipped / tumbled: lying, skidding along the floor, bouncing off walls
        const k = S.slide; k.t += dt; S.x += S.vx * dt;
        if (S.on) S.y = S.on.t;
        if (k.kind === 'slip' && k.t < .3) { S.anim = 'slip'; S.rot = -S.f * (k.t / .3) * 1.5708; S.ph += dt * 14; }
        else {
          S.anim = 'lie'; S.rot = (k.kind === 'slip' ? -1 : 1) * S.f * 1.5708;
          const fr = Math.min(Math.abs(S.vx), 820 * dt); S.vx -= Math.sign(S.vx) * fr;
          if (Math.abs(S.vx) > 40 && Math.random() < dt * 14) S.parts.push({ k: 'd', x: S.x - Math.sign(S.vx) * 16, y: S.y - 1, vx: rnd(-20, 20), vy: -rnd(10, 40), life: .35, t: 0, r: rnd(1.2, 2.4) });
        }
        if (S.x < 16 || S.x > W - 16) {                 // the wall stops him dead; hard hits bounce him back
          const side = S.x < 16 ? -1 : 1; S.x = side < 0 ? 16 : W - 16;
          if (Math.abs(S.vx) > 70) { S.vx = -S.vx * .42; puff(S.x, S.y - 8, 6, 90); buzz(30); } else S.vx = 0;
        }
        if (S.on && (S.x < S.on.l - 4 || S.x > S.on.r + 4)) { S.on = null; S.st = 'air'; S.t = 0; S.peak = S.y; S.spin = 0; break; }   // slid off the edge
        if (Math.abs(S.vx) < 8) { S.vx = 0; k.rest = (k.rest || 0) + dt; if (k.rest > (k.wait || (k.wait = rnd(.7, 1.5)))) { S.rot = 0; S.st = 'stand'; S.on = platFor(S.x, S.y); S.idle = 0; S.next = .4; S.en = Math.max(0, S.en - 3); say(pick(['ow.', 'still good.', 'ok. ok.']), 900); } }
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
      case 'hang': {          // caught a ledge with one hand-over-hand grip, then hauls himself up
        const c = S.hg; c.t += dt; S.vx = S.vy = 0; S.rot = 0; S.ph += dt * 5;
        if (c.t < .7) { S.anim = 'hang'; S.x = c.x; S.y = c.p.t + 63; }
        else { const k = Math.min(1, (c.t - .7) / .4); S.anim = 'pull'; S.t = k * .4; S.x = c.x + c.side * 16 * k; S.y = c.p.t + 63 * (1 - k);
          if (k >= 1) { S.y = c.p.t; S.on = c.p; S.st = 'stand'; S.hg = null; S.idle = 0; S.next = .5; S.hurt = 0; say(pick(['got it.', 'not today.', 'nice grip.']), 900); } }
        break;
      }
      case 'air': {
        if (!S.inAir) { S.inAir = true; S.fid = (S.fid || 0) + 1; S.brace = false; }
        S.anim = S.vy < 0 ? 'rise' : S.brace ? 'brace' : 'fall';
        S.vy += GR * dt;
        if (S.wallFly) { if (Math.random() < .7) S.parts.push({ k: 'd', x: S.x, y: S.y - 20, vx: rnd(-20, 20), vy: rnd(-20, 20), life: .35, t: 0, r: rnd(1.5, 3) }); }   // locked-in flip, trailing dust
        else if (S.wallIntent) { S.vx = clamp(S.vx + S.wallIntent * 500 * dt, -340, 340); }                         // running at a wall
        else if (S.wallSteer) { S.vx = clamp(S.vx + clamp((S.wallSteer.x - S.x) * 2.2, -1, 1) * 1500 * dt, -300, 300); }   // curving back to the wall
        else if (S.goal && S.job == null && !S.leap) { const d = S.goal.x - S.x; S.vx += clamp(d * 2, -1, 1) * 700 * dt; S.vx = clamp(S.vx, -340, 340); }
        else S.vx *= (1 - dt * .4);
        if (S.spin) { S.rot += S.spin * dt; } else S.rot *= (1 - dt * 6);
        const py = S.y, px = S.x; S.x += S.vx * dt; S.y += S.vy * dt;
        if (S.vy < 0) S.peak = S.y;
        const hitW = S.x < 10 || S.x > W - 10;
        S.x = clamp(S.x, 10, W - 10);
        const goingDown = !!S.goal && S.goal.y > S.y + 12;               // heading to something lower: never grab anything on the way down
        if (S.wallCd <= 0 && S.en > 3 && !goingDown && wallGrab(px)) break;
        if (S.vy > 160 && S.t > .2 && S.en > 6 && !S.wallFly && !goingDown && !S.leap && skin !== 'brute' && ledgeCatch()) break;
        S.brace = S.vy > 620 && !!under(S.x, S.y, 95) && S.en > 2; if (S.brace) S.anim = 'brace';
        if (hitW && Math.abs(S.vx) > 150 && !S.wallFly) { S.vx = -S.vx * .5; S.spin = -Math.sign(S.vx) * 6; puff(S.x, S.y - 18, 5, 80); buzz(15); }
        if (S.vy >= 0) {
          let hit = null;
          for (const p of plats) { if (S.x < p.l - 3 || S.x > p.r + 3) continue; if (py <= p.t + 1 && S.y >= p.t) { if (!hit || p.t < hit.t) hit = p; } }
          if (hit) land(hit);
        }
        break;
      }
    }
    energy(dt); strike(dt); hunt(dt);
    // rivals
    if (S.st !== 'faint' && scope) { foeT -= dt; if (foeT <= 0) { foeT = rnd(16, 32); spawnFoe(); } }
    for (const e of E) foeUpdate(e, dt);
    E = E.filter(e => !e.gone);
    updPR(dt);
  }
  function ledgeCatch() {           // falling past the end of something: try to grab the lip of it
    const hy = S.y - 63;
    for (const p of plats) {
      if (p.k === 'g' || p.fid === S.fid || Math.abs(hy - p.t) > 14 + S.vy * .03) continue;
      const left = S.x > p.l - 24 && S.x < p.l + 6, right = S.x < p.r + 24 && S.x > p.r - 6;
      if (!left && !right) continue;
      p.fid = S.fid; if (Math.random() < .35) continue;          // not every time: he's good, not perfect
      const side = left ? 1 : -1, x = left ? p.l - 4 : p.r + 4;
      S.st = 'hang'; S.hg = { p, side, x, t: 0 }; S.f = side; S.x = x; S.vx = S.vy = 0; S.spin = 0; S.rot = 0; S.t = 0; say('gotcha!', 700); buzz(25); puff(x, p.t, 4, 50);
      return true;
    }
    return false;
  }
  function slip(dir, sp) {
    S.st = 'slide'; S.slide = { t: 0, kind: 'slip' }; S.f = dir || S.f; S.vx = S.f * Math.max(170, sp * .9); S.job = null; S.t = 0;
    say(pick(['whoa!', 'ahh!', 'oops']), 900); buzz(28); puff(S.x, S.y, 5, 70);
  }
  function edge() { // walking off the end of a platform
    if (S.st !== 'stand' || !S.on) return;
    const p = S.on; if (S.x < p.l - 3 || S.x > p.r + 3) { S.on = null; S.st = 'air'; S.t = 0; S.peak = S.y; S.job = null; S.vx = S.f * 80; }
  }
  function land(p) {
    const fall = S.y - S.peak, v = S.vy;
    if (S.brace && v > 620) {                                    // saw it coming: tucks and rolls it out, no bounce, no sprawl
      S.brace = false; S.bnc = 0; S.y = p.t; S.on = p; S.vy = 0; S.spin = 0; S.rot = 0; S.t = 0; S.st = 'roll'; S.vx = 0; puff(S.x, S.y, 8, 120); buzz(30); say(pick(['roll it out', 'caught it', 'landed.']), 800); return;
    }
    if (v > 700 && (S.bnc || 0) < 2) {            // bounce: each hop loses most of the energy
      S.bnc = (S.bnc || 0) + 1; S.y = p.t - .5; S.vy = -v * .38; S.vx *= .8; S.spin = S.f * 5; puff(S.x, p.t, 6, 90); buzz(20); return;
    }
    S.bnc = 0; S.y = p.t; S.on = p; S.vy = 0; S.spin = 0; S.flip = false; S.wallSteer = null; S.wallIntent = 0; S.wallFly = false; S.hops = 0;
    puff(S.x, S.y, v > 600 ? 10 : 5, v > 600 ? 130 : 70);
    S.t = 0; S.rot = 0; S.leap = false;
    if (skin === 'brute' && v > 450) smash(true);
    else if (skin === 'thunder' && v > 700) { zap(S.x, S.y); }
    else if (skin === 'armor' && v > 700) { ringc(S.x, S.y - 2, '#7df9ff', 120); spark(S.x, S.y - 4, 8, 160, '#7df9ff', 400); }
    if (!skin && (v > 1050 || fall > 380)) { S.st = 'slide'; S.slide = { t: 0, kind: 'sprawl' }; S.f = S.vx >= 0 ? 1 : -1; S.vx = clamp(S.vx * 1.1, -260, 260); S.hurt = 1; buzz(60); say(pick(['ow.', 'oof.', 'tch.']), 900); }
    else if (!skin && (fall > 230 || v > 900)) { S.st = 'roll'; S.vx = 0; S.hurt = 1; buzz(45); if (v > 1100) say(pick(['ow.', 'oof.', 'tch.']), 900); }
    else if (v > 560) { S.st = 'land'; S.vx = 0; buzz(22); }
    else { S.st = 'stand'; S.vx = 0; }
  }

  /* ---------------- drawing ---------------- */
  const dir = (a, f) => [Math.sin(a) * f, Math.cos(a)];
  function poseFor(o) {
    const t = o.ph, a = o.anim, P = { lean: .06 + Math.sin(performance.now() / 700) * .015, tilt: 0, hip: LEG, aU: [.18, -.12], aE: [.45, .3], lT: [.06, -.06], lK: [0, 0], sit: false };
    const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
    switch (a) {
      case 'walk': P.lean = .12; P.aU = [-.7 * sw, -.7 * sw2]; P.aE = [.5, .5]; P.lT = [.62 * sw, .62 * sw2]; P.lK = [Math.max(0, Math.cos(t)) * .9, Math.max(0, Math.cos(t + Math.PI)) * .9]; P.hip = LEG - Math.abs(Math.cos(t)) * 1.5; break;
      case 'run': P.lean = .38; P.tilt = -.05; P.aU = [-1.05 * sw, -1.05 * sw2]; P.aE = [1.45, 1.45]; P.lT = [.95 * sw, .95 * sw2]; P.lK = [.35 + Math.max(0, Math.cos(t)) * 1.5, .35 + Math.max(0, Math.cos(t + Math.PI)) * 1.5]; P.hip = LEG - 2 - Math.abs(Math.cos(t)) * 3; break;
      case 'rise': P.lean = .1; P.aU = [2.5, 2.2]; P.aE = [.3, .5]; P.lT = [.7, -.15]; P.lK = [1.2, .6]; break;
      case 'fall': P.lean = .0; P.aU = [1.5 + Math.sin(t * 14) * .3, -1.4 + Math.sin(t * 14 + 1) * .3]; P.aE = [.3, .3]; P.lT = [.35 + Math.sin(t * 12) * .2, -.3 - Math.sin(t * 12) * .2]; P.lK = [.4, .6]; break;
      case 'land': P.lean = .5; P.hip = LEG - 11; P.aU = [.9, .6]; P.aE = [.6, .6]; P.lT = [1.0, .6]; P.lK = [1.7, 1.4]; break;
      case 'crouch': { const m = Math.abs(o.vx || 0) > 20 ? 1 : 0; P.lean = .5; P.hip = LEG - 11; P.aU = [.9 + sw * .3 * m, .7 + sw2 * .3 * m]; P.aE = [.9, .9]; P.lT = [1.0 + .4 * sw * m, 1.0 + .4 * sw2 * m]; P.lK = [1.7, 1.5]; break; }
      case 'hammer': { const k = .5 + .5 * Math.sin(t * 7); P.lean = .2; P.aU = [2.6 - 2.3 * k, .9]; P.aE = [.3, .8]; P.lT = [.15, -.15]; break; }
      case 'stir': { P.lean = .12; P.aU = [1.1 + Math.sin(t * 8) * .15, .4]; P.aE = [.7 + Math.sin(t * 8 + 1) * .2, .6]; break; }
      case 'read': { P.lean = .1; P.tilt = .25; P.aU = [1.05, .95]; P.aE = [1.35, 1.4]; break; }
      case 'cheer': { const b = Math.abs(Math.sin(t * 9)); P.lean = 0; P.hip = LEG - b * 3; P.aU = [2.7 + Math.sin(t * 12) * .2, 2.55 + Math.sin(t * 12 + 1) * .2]; P.aE = [.25, .3]; P.lT = [.2, -.2]; break; }
      case 'laugh': { const s2 = Math.sin(t * 20); P.lean = -.18 + s2 * .05; P.tilt = -.25; P.hip = LEG - 1.5 + Math.abs(s2) * 1.5; P.aU = [1.3, .6]; P.aE = [.7, .6]; break; }
      case 'argue': { P.lean = .22; P.aU = [1.55 + Math.sin(t * 10) * .4, .5]; P.aE = [.1, .5]; P.tilt = .05; break; }
      case 'sip': { const k = .5 + .5 * Math.sin(t * 3); P.lean = .05; P.aU = [1.6 + .5 * k, .3]; P.aE = [.6 + 1.2 * k, .5]; break; }
      case 'hug': { P.lean = .25; P.aU = [1.7, 1.5]; P.aE = [.5, .5]; break; }
      case 'brace': P.lean = .35; P.hip = LEG - 4; P.aU = [1.2, 1.0]; P.aE = [.9, .9]; P.lT = [.5, .15]; P.lK = [1.2, .9]; P.tilt = .15; break;
      case 'hang': { const w = Math.sin(t * 2); P.lean = 0; P.aU = [3.0, 2.85]; P.aE = [.05, .05]; P.lT = [.15 + w * .1, -.1 + w * .1]; P.lK = [.3, .2]; P.hip = LEG; P.tilt = -.1; break; }
      case 'slip': P.lean = -.75; P.hip = LEG - 7; P.aU = [2.4 + Math.sin(t) * .3, 2.0 - Math.sin(t) * .3]; P.aE = [.3, .4]; P.lT = [1.35, 1.05]; P.lK = [.3, .7]; P.tilt = -.2; break;
      case 'roll': P.lean = 1.1; P.hip = LEG - 9; P.aU = [.8, .7]; P.aE = [2, 2]; P.lT = [1.5, 1.3]; P.lK = [2.4, 2.2]; P.tilt = .5; break;
      case 'jet': if (o.jt && !o.jt.fly) { const sv = Math.sin(t * 3); P.lean = 0; P.tilt = 0; P.hip = LEG; P.aU = [Math.PI, -.55 + sv * .12]; P.aE = [0, .45]; P.lT = [.28 + sv * .08, -.12 - sv * .06]; P.lK = [.55, .75]; break; }   // one hand on the rope, body hanging, free arm and legs trailing
        P.lean = .2; P.aU = [.55, -.5]; P.aE = [.25, .25]; P.lT = [.3 + Math.sin(t * 10) * .08, -.15]; P.lK = [.35, .15]; break;
      case 'wall': P.lean = .28; P.aU = [2.7, 2.45]; P.aE = [.25, .25]; P.lT = [.95, .5]; P.lK = [1.35, .9]; P.hip = LEG - 3; break;
      case 'call': P.lean = -.12; P.aU = [2.2, 2.4]; P.aE = [1.3, -1.1]; P.tilt = -.3; break;
      case 'climb': { const q = Math.sin(t), q2 = Math.sin(t + Math.PI); P.lean = .02; P.aU = [2.5 + q * .35, 2.5 + q2 * .35]; P.aE = [.2, .2]; P.lT = [.7 + q2 * .5, .7 + q * .5]; P.lK = [1.1 - q2 * .5, 1.1 - q * .5]; P.hip = LEG - 2; P.tilt = -.25; break; }
      case 'pull': { const k = Math.min(1, o.t / .4); P.lean = .35 - k * .3; P.aU = [1.2 - k * 1.2, .9 - k]; P.aE = [.8, .6]; P.lT = [.5 + (1 - k) * .6, -.1]; P.lK = [1 - k * .7, .5]; P.hip = LEG - 8 * (1 - k); break; }
      case 'wave': P.lean = 0; P.aU = [2.7, .12]; P.aE = [Math.sin(o.t * 14) * .6 + .7, .3]; P.tilt = .1; break;
      case 'point': P.lean = .1; P.aU = [1.55, .1]; P.aE = [.05, .3]; break;
      case 'flex': P.lean = 0; P.aU = [1.6, 1.6]; P.aE = [2.3 + Math.sin(o.t * 8) * .15, 2.3 + Math.sin(o.t * 8) * .15]; P.lT = [.2, -.2]; break;
      case 'dance': { const s = Math.sin(t * 2); P.lean = s * .2; P.aU = [1.9 * Math.max(0, s) + .3, 1.9 * Math.max(0, -s) + .3]; P.aE = [.6, .6]; P.lT = [.35 * s, -.35 * s]; P.lK = [.3, .3]; P.hip = LEG - 1 - Math.abs(s) * 3; P.tilt = s * .2; break; }
      case 'sit': P.lean = .12; P.hip = o.hipO != null ? o.hipO : 3; P.aU = [.3, -.1]; P.aE = [.9, .5]; P.lT = [1.45, 1.52]; P.lK = [1.35, 1.45]; P.sit = true; break;
      case 'sleep': P.lean = .55; P.tilt = .5; P.hip = 3; P.aU = [.5, .3]; P.aE = [.8, .8]; P.lT = [1.4, 1.5]; P.lK = [1.3, 1.45]; P.sit = true; break;
      case 'lie': P.lean = 0; P.tilt = 0; P.hip = o.hipO != null ? o.hipO : 5; P.aU = [.55, -.35]; P.aE = [.5, .4]; P.lT = [.12, -.14]; P.lK = [.15, .25]; break;
      case 'idle': if (o.en !== undefined && o.en < 25) { P.lean = .3; P.aU = [.12, .05]; P.aE = [.25, .2]; } break;   // hunched, panting
    }
    if (a === 'sit' && o.sub) {                                  // seated: arms still do things
      const k = o.sub;
      if (k === 'sip') { const q = .5 + .5 * Math.sin(t * 3); P.aU = [1.6 + .5 * q, .3]; P.aE = [.6 + 1.2 * q, .5]; }
      else if (k === 'laugh') { P.lean = -.1; P.tilt = -.25; P.aU = [1.3, .6]; P.aE = [.7, .6]; }
      else if (k === 'cheer') { P.aU = [2.7 + Math.sin(t * 12) * .2, 2.55 + Math.sin(t * 12 + 1) * .2]; P.aE = [.25, .3]; }
      else if (k === 'argue') { P.aU[0] = 1.55 + Math.sin(t * 10) * .4; P.aE[0] = .1; P.lean = .2; }
      else if (k === 'read') { P.aU = [1.05, .95]; P.aE = [1.35, 1.4]; P.tilt = .25; }
    }
    if (o.swing && !o.swing.star) { const k = clamp(o.swing.t / o.swing.dur, 0, 1); P.aU[0] = 2.9 - 2.4 * k; P.aE[0] = .25; P.lean = Math.max(P.lean, .08 + .3 * k); }
    else if (o.swing && o.swing.star) { const k = clamp(o.swing.t / .17, 0, 1); P.aU[0] = 2.6 - 1.1 * k; P.aE[0] = .2; }
    if (o.cast) { P.aU[0] = 1.55; P.aE[0] = .05; P.lean = Math.max(P.lean, .1); }
    if (a === 'recline') {              // blend sitting -> lying
      const A = poseFor(Object.assign({}, o, { anim: 'sit' })), B = poseFor(Object.assign({}, o, { anim: 'lie' })), k = o.rk || 0, L = (x, y) => x + (y - x) * k;
      P.lean = L(A.lean, B.lean); P.tilt = L(A.tilt, B.tilt); P.hip = L(A.hip, B.hip);
      for (const key of ['aU', 'aE', 'lT', 'lK']) P[key] = [L(A[key][0], B[key][0]), L(A[key][1], B[key][1])];
    }
    if (a === 'lie') {                 // lying against a wall: the end that meets it folds up
      const hs = Math.sign(o.rot) || 1, hx = o.x + hs * 30, fx = o.x - hs * 30;
      const ov = x => Math.max(0, Math.min(1, ((8 - x) > 0 ? 8 - x : x - (W - 8)) / 24));
      const bh = ov(hx), bf = ov(fx);
      if (bh > 0) { P.lean = -1.25 * bh; P.tilt = -.4 * bh; P.aU = [.9 * bh + .55, -.35]; P.aE = [1.2 * bh + .5, .4]; }
      if (bf > 0) { P.lT = [-.95 * bf + .12, -.7 * bf - .14]; P.lK = [1.5 * bf + .15, 1.2 * bf + .25]; }
    }
    if (o.hurt > 0 && a === 'idle') P.lean += .1;
    if (o.npc && a !== 'lie') P.lean += .09;                      // rugged: a bit hunched
    return P;
  }
  function seg(a, b) { cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); }
  // fill colour = opposite of the text; outline = the text colour, so he reads on any theme. Rivals are the reverse (solid, text-coloured).
  function stroke2(body, edge, w) { cx.save(); cx.strokeStyle = body; cx.lineWidth = w * wMul + .8; cx.stroke(); cx.restore(); }
  function dressUp(hd, f, now) {      // what he wears for the season
    const x = hd[0], y = hd[1], sw = Math.sin(now / 160);
    cx.save(); cx.lineJoin = 'round'; cx.lineCap = 'round';
    const tri = (pts, fill) => { cx.fillStyle = fill; cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i][0], pts[i][1]); cx.closePath(); cx.fill(); };
    if (outfit === 'christmas') {
      tri([[x - 8 * f, y - 5], [x + 8.5 * f, y - 5], [x - 7 * f, y - 22 + sw]], '#d62839');
      cx.strokeStyle = '#fff'; cx.lineWidth = 3.2; cx.beginPath(); cx.moveTo(x - 8.6 * f, y - 5); cx.lineTo(x + 9 * f, y - 5); cx.stroke();
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x - 7.5 * f, y - 22 + sw, 2.8, 0, 7); cx.fill();
    } else if (outfit === 'newyear') {
      tri([[x - 5 * f, y - 6.5], [x + 6 * f, y - 6.5], [x + .5 * f, y - 23]], '#f6c945');
      cx.fillStyle = '#ff5c9a'; cx.beginPath(); cx.arc(x + .5 * f, y - 24, 2.4, 0, 7); cx.fill();
      cx.strokeStyle = '#ff5c9a'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(x - 3 * f, y - 10); cx.lineTo(x + 3.5 * f, y - 14); cx.stroke();
    } else if (outfit === 'valentine') {
      const hy = y - 17 + sw * 1.2; cx.fillStyle = '#e8336d'; cx.beginPath(); cx.moveTo(x, hy + 5); cx.bezierCurveTo(x - 9, hy - 2, x - 3, hy - 8, x, hy - 2); cx.bezierCurveTo(x + 3, hy - 8, x + 9, hy - 2, x, hy + 5); cx.fill();
    } else if (outfit === 'easter') {
      for (const k of [-1, 1]) { const bx = x + k * 3.5 - 2 * f, tilt = k * .22 + sw * .05; cx.save(); cx.translate(bx, y - 7); cx.rotate(tilt); cx.fillStyle = '#f2f0ea'; cx.strokeStyle = '#444'; cx.lineWidth = 1.2; cx.beginPath(); cx.ellipse(0, -9, 3.2, 10, 0, 0, 7); cx.fill(); cx.stroke(); cx.fillStyle = '#f2a7c3'; cx.beginPath(); cx.ellipse(0, -9, 1.4, 7, 0, 0, 7); cx.fill(); cx.restore(); }
    } else if (outfit === 'independence') {                      // green-white-green band and a little flag
      cx.lineWidth = 3; cx.strokeStyle = '#0a9a4c'; cx.beginPath(); cx.moveTo(x - 7.4 * f, y - 2.5); cx.lineTo(x + 7.4 * f, y - 2.5); cx.stroke();
      const px = x - 9 * f, py = y - 8; cx.strokeStyle = '#555'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(px, py + 8); cx.lineTo(px, py - 12); cx.stroke();
      const fx0 = f > 0 ? px - 13 : px, fw = 13;
      for (let i = 0; i < 3; i++) { cx.fillStyle = i === 1 ? '#fff' : '#0a9a4c'; cx.fillRect(fx0 + i * fw / 3, py - 12 + sw * .6, fw / 3 + .6, 8); }
      cx.strokeStyle = '#333'; cx.lineWidth = .8; cx.strokeRect(fx0, py - 12 + sw * .6, fw, 8);
    } else if (outfit === 'halloween') {
      tri([[x - 9 * f, y - 5], [x + 9 * f, y - 5], [x - 1 * f, y - 25 + sw]], '#2a1a35');
      cx.strokeStyle = '#2a1a35'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x - 12 * f, y - 5); cx.lineTo(x + 12 * f, y - 5); cx.stroke();
      cx.strokeStyle = '#ff8a2a'; cx.lineWidth = 2.2; cx.beginPath(); cx.moveTo(x - 6.5 * f, y - 8.5); cx.lineTo(x + 6 * f, y - 8.5); cx.stroke();
    }
    cx.restore();
  }
  /* ---- hero skins (original designs, cosmetic only) ---- */
  const SK = { armor: '#c4161c', web: '#d11a2a', thunder: '#8d99ab', brute: '#3e9b3a' };
  let wMul = 1, bladeSkin = '';
  function skinHead(hd, f, now, sk) {
    const x = hd[0], y = hd[1], sw = Math.sin(now / 160);
    cx.save(); cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (sk === 'armor') {                         // gold faceplate with glowing eye slits
      cx.fillStyle = '#f2b134'; cx.beginPath(); cx.ellipse(x + 1.6 * f, y + .8, 4.9, 5.8, 0, 0, 7); cx.fill();
      cx.shadowColor = '#7df9ff'; cx.shadowBlur = 5; cx.strokeStyle = '#e8fbff'; cx.lineWidth = 1.8;
      cx.beginPath(); cx.moveTo(x + .4 * f, y - .6); cx.lineTo(x + 5.4 * f, y - .6); cx.stroke();
    } else if (sk === 'web') {                    // mask with web lines and white lenses
      cx.strokeStyle = 'rgba(20,5,8,.6)'; cx.lineWidth = .8; cx.beginPath();
      for (const a of [-1.2, -.4, .4, 1.2, 2]) { cx.moveTo(x + 2 * f, y); cx.lineTo(x + 2 * f + Math.cos(a) * 7.4 * f, y + Math.sin(a) * 7.4); }
      cx.stroke(); cx.beginPath(); cx.arc(x + 2 * f, y, 3.6, 0, 7); cx.stroke();
      cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = .9;
      for (const dy of [-1.4, 2]) { cx.beginPath(); cx.ellipse(x + 3.8 * f, y + dy, 2.7, 1.4, f * .35, 0, 7); cx.fill(); cx.stroke(); }
    } else if (sk === 'thunder') {                // winged steel helmet
      cx.fillStyle = '#d5dbe5'; cx.beginPath(); cx.arc(x, y, 7.6, Math.PI, 0); cx.closePath(); cx.fill();
      cx.fillStyle = '#f2f0ea'; cx.strokeStyle = '#555'; cx.lineWidth = .9;
      for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(x + k * 6.8, y - 3); cx.lineTo(x + k * 15, y - 10 + sw * k); cx.lineTo(x + k * 11, y - 3.5); cx.lineTo(x + k * 8, y - 7); cx.closePath(); cx.fill(); cx.stroke(); }
      cx.fillStyle = '#111'; cx.beginPath(); cx.arc(x + 3.2 * f, y + 1.2, 1.2, 0, 7); cx.fill();
      cx.strokeStyle = '#111'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(x + 1 * f, y - .6); cx.lineTo(x + 5.6 * f, y - .2); cx.stroke();
    } else if (sk === 'brute') {                  // angry brow, big white eye
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x + 3.4 * f, y + .6, 2, 0, 7); cx.fill();
      cx.fillStyle = '#111'; cx.beginPath(); cx.arc(x + 4 * f, y + .8, 1, 0, 7); cx.fill();
      cx.strokeStyle = '#143d12'; cx.lineWidth = 2.2; cx.beginPath(); cx.moveTo(x + .2 * f, y - 3.6); cx.lineTo(x + 6.2 * f, y - 1.2); cx.stroke();
      cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(x + 1.5 * f, y + 4.4); cx.lineTo(x + 5.2 * f, y + 4.2); cx.stroke();
    }
    cx.restore();
  }
  // a katana: long tapered blade with a light edge line so it reads on any background, plus a crossguard
  function blade(h, ang, f, len, body, det) {
    if (bladeSkin === 'armor' || bladeSkin === 'web' || bladeSkin === 'brute') return;
    if (bladeSkin === 'thunder' && PR.some(p => p.kind === 'ham')) return;
    if (bladeSkin === 'thunder') {                 // war hammer: wooden shaft, steel head
      const d = dir(ang, f), tip = [h[0] + d[0] * len * .85, h[1] + d[1] * len * .85], nx = -d[1], ny = d[0];
      cx.save(); cx.lineCap = 'round'; cx.lineJoin = 'round';
      cx.strokeStyle = '#6b4a2b'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(h[0], h[1]); cx.lineTo(tip[0], tip[1]); cx.stroke();
      cx.fillStyle = '#b9c2cf'; cx.strokeStyle = '#333'; cx.lineWidth = 1.3; cx.beginPath();
      cx.moveTo(tip[0] + nx * 6 - d[0] * 5, tip[1] + ny * 6 - d[1] * 5); cx.lineTo(tip[0] + nx * 6 + d[0] * 5, tip[1] + ny * 6 + d[1] * 5);
      cx.lineTo(tip[0] - nx * 6 + d[0] * 5, tip[1] - ny * 6 + d[1] * 5); cx.lineTo(tip[0] - nx * 6 - d[0] * 5, tip[1] - ny * 6 - d[1] * 5); cx.closePath(); cx.fill(); cx.stroke();
      cx.restore(); return;
    }
    const d = dir(ang, f), tip = [h[0] + d[0] * len, h[1] + d[1] * len], nx = -d[1], ny = d[0];
    cx.save(); cx.lineCap = 'round';
    cx.strokeStyle = body; cx.lineWidth = 3.4; cx.beginPath(); cx.moveTo(h[0], h[1]); cx.lineTo(tip[0], tip[1]); cx.stroke();
    cx.strokeStyle = det; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(h[0] + d[0] * 6, h[1] + d[1] * 6); cx.lineTo(tip[0] - d[0] * 3, tip[1] - d[1] * 3); cx.stroke();
    cx.strokeStyle = body; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(h[0] + d[0] * 4 + nx * 5, h[1] + d[1] * 4 + ny * 5); cx.lineTo(h[0] + d[0] * 4 - nx * 5, h[1] + d[1] * 4 - ny * 5); cx.stroke();
    cx.restore();
  }
  /* ---- townsfolk: same rig as the hero, but each one is weathered in their own way (torn headband, battered cap, wild hair, eye patch, ragged scarf) ---- */
  function npcHead(o, hd, nk, sh, hip, f, now, body) {
    const x = hd[0], y = hd[1], k = (o.sty || 0) % 5, fl = Math.sin(now / 150 + (o.seed || 0)) * 2;
    cx.save(); cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (o.rag) { cx.strokeStyle = body; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(sh[0] - 5, sh[1] + 1); cx.lineTo(hip[0] - 7, hip[1] + 4); for (let i = 0; i < 5; i++) cx.lineTo(hip[0] - 7 + (i + .5) * 2.8, hip[1] + (i % 2 ? 4 : 8)); cx.lineTo(hip[0] + 7, hip[1] + 4); cx.lineTo(sh[0] + 5, sh[1] + 1); cx.stroke(); }   // ragged tunic, jagged hem
    cx.fillStyle = paper; cx.strokeStyle = paper;
    cx.lineWidth = 1.7; cx.beginPath(); cx.moveTo(x + 1.2 * f, y - 2.4); cx.lineTo(x + 5.6 * f, y - 1.2); cx.stroke();      // heavy brow
    if (k !== 3) { cx.beginPath(); cx.arc(x + 3.5 * f, y + .4, 1.05, 0, 7); cx.fill(); }
    cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x - 2 * f, y - 4.5); cx.lineTo(x - 4.2 * f, y + 1.5); cx.stroke();          // old scar
    for (const [dx, dy] of [[1, 4], [3, 4.6], [5, 3.9], [-1, 4.4]]) cx.fillRect(x + dx * f - .4, y + dy, .9, .9);           // stubble
    if (k === 0) {                                  // torn headband, frayed tails
      cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(x - 7.2 * f, y - 3.4); cx.lineTo(x + 7.2 * f, y - 3.4); cx.stroke();
      cx.strokeStyle = body; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x - 7 * f, y - 3.4); cx.lineTo(x - 12 * f, y - 1.5 + fl); cx.lineTo(x - 10 * f, y - 4 + fl); cx.moveTo(x - 7 * f, y - 3.4); cx.lineTo(x - 13 * f, y - 6 - fl * .6); cx.stroke();
    } else if (k === 1) {                           // battered cap with a stitch and a hole
      cx.fillStyle = body; cx.strokeStyle = body; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(x, y - 1.2, 8, Math.PI, 0); cx.lineTo(x + 11 * f, y - 1.6); cx.lineTo(x - 8, y - 1.6); cx.closePath(); cx.fill(); cx.stroke();
      cx.strokeStyle = paper; cx.lineWidth = 1; cx.setLineDash([2, 2]); cx.beginPath(); cx.moveTo(x - 6, y - 5); cx.lineTo(x + 6, y - 5.4); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = paper; cx.beginPath(); cx.moveTo(x - 6 * f, y - 8.4); cx.lineTo(x - 4.4 * f, y - 5.6); cx.lineTo(x - 3.6 * f, y - 8.8); cx.fill();
    } else if (k === 2) {                           // wild, uncombed hair
      cx.strokeStyle = body; cx.lineWidth = 1.9; cx.beginPath();
      for (let i = 0; i < 7; i++) { const a = -2.9 + i * .47, r0 = 7.2, r1 = 11.5 + (i % 3) * 2 + Math.sin(now / 200 + i) * .6; cx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); cx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); }
      cx.stroke();
    } else if (k === 3) {                           // eye patch on a strap
      cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(x - 7.4 * f, y - 3.6); cx.lineTo(x + 7.4 * f, y + .6); cx.stroke();
      cx.beginPath(); cx.ellipse(x + 3.6 * f, y + .1, 2.8, 2.4, 0, 0, 7); cx.fill();
    } else {                                        // ragged scarf at the neck, tails flapping
      cx.strokeStyle = body; cx.lineWidth = 3.6; cx.beginPath(); cx.moveTo(nk[0] - 4.5, nk[1] + 1); cx.lineTo(nk[0] + 4.5, nk[1] + 1); cx.stroke();
      cx.lineWidth = 2; cx.beginPath(); cx.moveTo(nk[0] - 4 * f, nk[1] + 1); cx.lineTo(nk[0] - 12 * f, nk[1] + 3 + fl); cx.lineTo(nk[0] - 10 * f, nk[1] + 5.5 + fl); cx.moveTo(nk[0] - 4 * f, nk[1] + 2); cx.lineTo(nk[0] - 11 * f, nk[1] + 8 - fl * .6); cx.stroke();
    }
    cx.restore();
  }
  function drawFigure(o, foe, now) {
    const npc = !!o.npc, sk = (!foe && !npc && skin && SK[skin]) ? skin : ''; wMul = sk === 'brute' ? 1.45 : 1; bladeSkin = sk;
    const f = o.f, P = poseFor(o), body = sk ? SK[sk] : opp, edge = body, det = paper;
    const lie = o.anim === 'lie';
    let sx = 0, sy = 0;
    // vibration: tired tremble, hit shock, battle-ready jitter, breathing while he's out cold
    const amp = foe ? (o.hurt > 0 ? 2.4 : o.swing ? .7 : 0) : Math.max(o.shake, (o.en < 25 && o.st !== 'faint') ? 1.1 : 0, o.swing ? .5 : 0, lie ? .45 : 0);
    if (amp) { sx = (Math.random() - .5) * 2 * amp; sy = (Math.random() - .5) * 2 * amp; }
    if (lie && !foe) sy += Math.sin(now / 260) * .8;
    const hip = [o.x + sx, o.y - P.hip + sy];
    cx.save();
    if (o.rot) { const pv = lie ? hip : [hip[0], hip[1] - 12]; cx.translate(pv[0], pv[1]); cx.rotate(o.rot); cx.translate(-pv[0], -pv[1]); }
    const up = (len, ang) => [Math.sin(ang) * f * len, -Math.cos(ang) * len];
    const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
    const mul = (v, s) => [v[0] * s, v[1] * s];
    const nk = add(hip, up(20, P.lean)), sh = add(hip, up(17, P.lean)), hd = add(nk, up(9.5, P.lean + P.tilt));
    const arm = i => { const e = add(sh, mul(dir(P.aU[i], f), 11)), h = add(e, mul(dir(P.aU[i] + P.aE[i], f), 10.5)); return [e, h]; };
    const leg = i => { const k = add(hip, mul(dir(P.lT[i], f), 13)), ft = add(k, mul(dir(P.lT[i] - P.lK[i], f), 13)); return [k, ft]; };
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    // katana strapped on his back
    const armed = !npc && !lie && o.st !== 'faint' && E.some(e => e.st !== 'dead');     // blade drawn whenever there's a fight on
    if (sk === 'thunder' && !lie) {              // red cape streaming behind him
      const fl = Math.sin(now / 90) * (2 + Math.min(8, Math.abs(o.vx) / 40 + (o.st === 'air' ? 3 : 0))), c0 = add(sh, [-f * 1, 1]), c1 = add(hip, [-f * (18 + fl), 17 + fl * .4]), c2 = add(hip, [-f * 3, 12]);
      cx.save(); cx.fillStyle = '#c8232c'; cx.strokeStyle = '#7a1218'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(c0[0], c0[1]); cx.quadraticCurveTo(c0[0] - f * (14 + fl), c0[1] + 4, c1[0], c1[1]); cx.lineTo(c2[0], c2[1]); cx.closePath(); cx.fill(); cx.stroke(); cx.restore();
    }
    if (!foe && !npc && !o.swing && !armed && !lie && !sk) {   // otherwise: a long, clearly visible katana across his back
      const b0 = add(hip, up(4, P.lean)), b1 = add(b0, [-f * 17, -34]), hl = add(b0, [-f * 13.5, -27]);
      cx.beginPath(); seg(b0, b1); stroke2(body, edge, 3);
      cx.beginPath(); seg(hl, b1); stroke2(body, edge, 5.2);                                      // wrapped hilt
      cx.save(); cx.strokeStyle = det; cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(hl[0] + f * 1.5, hl[1] + 2.5); cx.lineTo(b1[0] - f * 1.5, b1[1] - 2.5); cx.stroke(); cx.restore();
    }
    cx.beginPath(); const ab = arm(1), lb = leg(1); seg(sh, ab[0]); seg(ab[0], ab[1]); seg(hip, lb[0]); seg(lb[0], lb[1]); seg(lb[1], [lb[1][0] + 4.5 * f, lb[1][1]]); stroke2(body, edge, 3.8);
    cx.beginPath(); seg(hip, nk); stroke2(body, edge, 4.4);
    cx.beginPath(); const lf = leg(0), af = arm(0); seg(hip, lf[0]); seg(lf[0], lf[1]); seg(lf[1], [lf[1][0] + 4.5 * f, lf[1][1]]); seg(sh, af[0]); seg(af[0], af[1]); stroke2(body, edge, 3.8);
    if (sk === 'brute') { cx.fillStyle = '#6b3fa0'; cx.beginPath(); cx.moveTo(hip[0] - 5.5, hip[1] - 3); cx.lineTo(hip[0] + 5.5, hip[1] - 3); cx.lineTo(hip[0] + 7.5, hip[1] + 8); cx.lineTo(hip[0] - 7.5, hip[1] + 8); cx.closePath(); cx.fill(); }
    if (sk === 'armor') { const c = add(hip, up(12.5, P.lean)); cx.save(); cx.shadowColor = '#7df9ff'; cx.shadowBlur = 7; cx.fillStyle = '#8ff3ff'; cx.strokeStyle = '#f2b134'; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(c[0], c[1], 2.7, 0, 7); cx.fill(); cx.stroke(); cx.restore(); }
    // fists
    cx.fillStyle = sk === 'armor' ? '#f2b134' : body; cx.strokeStyle = edge; cx.lineWidth = 1.6;
    for (const h of [af[1], ab[1]]) { cx.beginPath(); cx.arc(h[0], h[1], 2.7, 0, 7); cx.fill(); cx.stroke(); }
    if (!foe && sk) {
      const glow = (q, r, c) => { cx.save(); cx.shadowColor = c; cx.shadowBlur = 10; cx.fillStyle = c; cx.beginPath(); cx.arc(q[0], q[1], r, 0, 7); cx.fill(); cx.restore(); };
      if (sk === 'armor' && (o.cast || o.swing)) glow(af[1], 4, '#7df9ff');
      if (o.st === 'jet' && o.jt && o.jt.fly) for (const q of [lf[1], lb[1]]) glow(q, 3.4, sk === 'armor' ? '#7df9ff' : '#ffe36b');
      if (sk === 'web' && PR.some(p => p.from === 'foe' && Math.hypot(p.x - o.x, p.y - o.y) < 170)) {   // spider-sense tingle
        cx.save(); cx.strokeStyle = opp; cx.lineWidth = 1.8; cx.lineCap = 'round';
        for (const a of [-.8, 0, .8]) { cx.beginPath(); cx.moveTo(hd[0] + Math.sin(a) * 12, hd[1] - Math.cos(a) * 12); cx.lineTo(hd[0] + Math.sin(a) * 18, hd[1] - Math.cos(a) * 18); cx.stroke(); } cx.restore();
      }
    }
    // blade + slash arc while swinging
    if (o.swing && !o.swing.star) {
      const k = clamp(o.swing.t / o.swing.dur, 0, 1), a1 = P.aU[0] + P.aE[0];
      blade(af[1], a1, f, foe ? 30 : 38, body, det);
      if (k > .08 && (!sk || sk === 'thunder' || sk === 'brute')) for (const [r, w, al] of [[44, 3.6, .9], [33, 2, .5]]) {   // wide double slash trail
        cx.beginPath(); for (let i = 0; i <= 10; i++) { const a = 2.9 - (2.9 - P.aU[0]) * (i / 10), d = dir(a, f); const px = sh[0] + d[0] * r, py = sh[1] + d[1] * r; i ? cx.lineTo(px, py) : cx.moveTo(px, py); }
        cx.save(); cx.globalAlpha = al * (1 - k * .5); stroke2(body, edge, w); cx.restore();
      }
    } else if (armed && !lie && o.st !== 'faint' && !o.swing && !(foe && o.vn)) {       // ready stance: sword in hand
      blade(af[1], P.aU[0] + P.aE[0] - .5, f, foe ? 26 : 32, body, det);
    }
    // cosmetic prop in the front hand (ninja only) — just a silhouette, purely decorative, never affects gameplay
    if (!foe && !npc && (prop === 'gun' || prop === 'knife')) {
      cx.save(); cx.translate(af[1][0], af[1][1]); cx.rotate(Math.atan2(af[1][1] - af[0][1], af[1][0] - af[0][0])); cx.fillStyle = edge;
      if (prop === 'gun') { cx.fillRect(0, -1.6, 11 * f, 3.2); cx.fillRect(0, -1.6, 4.5 * f, -4); }
      else { cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(9 * f, -1.5); cx.lineTo(9 * f, 1.5); cx.closePath(); cx.fill(); }
      cx.restore();
    }
    // head
    cx.lineWidth = 3.2; cx.fillStyle = body; cx.strokeStyle = edge; cx.beginPath(); cx.arc(hd[0], hd[1], sk === 'brute' ? 8.6 : 7.6, 0, 7); cx.fill(); cx.stroke();
    if (foe) {   // masked rival: solid head, a slit of light for the eyes, no headband
      cx.strokeStyle = paper; cx.lineWidth = 2.2; cx.beginPath(); cx.moveTo(hd[0] + 1 * f, hd[1] - 1.5); cx.lineTo(hd[0] + 6.2 * f, hd[1] - .5); cx.stroke();
      cx.fillStyle = paper; cx.beginPath(); cx.arc(hd[0] + 3.6 * f, hd[1] - 1, 1, 0, 7); cx.fill();
    } else if (npc) { npcHead(o, hd, nk, sh, hip, f, now, body);
    } else {
      if (sk) skinHead(hd, f, now, sk); else {
      // headband (light across the dark head) + flapping tails
      cx.fillStyle = det; cx.strokeStyle = det;
      cx.lineWidth = 3; cx.beginPath(); cx.moveTo(hd[0] - 7.4 * f, hd[1] - 2.5); cx.lineTo(hd[0] + 7.4 * f, hd[1] - 2.5); cx.stroke();
      cx.strokeStyle = body;
      const fl = Math.sin(now / 70) * (2 + Math.min(6, Math.abs(o.vx) / 50 + (o.st === 'air' ? 3 : 0)));
      cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(hd[0] - 7.2 * f, hd[1] - 2.5); cx.lineTo(hd[0] - 13 * f, hd[1] - 1 + fl); cx.moveTo(hd[0] - 7.2 * f, hd[1] - 2.5); cx.lineTo(hd[0] - 12 * f, hd[1] - 5 - fl * .6); cx.stroke();
      // face: determined eye, scar
      cx.fillStyle = det; cx.strokeStyle = det; cx.beginPath(); cx.arc(hd[0] + 3.2 * f, hd[1] + .8, 1.15, 0, 7); cx.fill();
      cx.lineWidth = 1.8; cx.beginPath(); cx.moveTo(hd[0] + 1.2 * f, hd[1] - .9); cx.lineTo(hd[0] + 5.6 * f, hd[1] + .1); cx.stroke();
      cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(hd[0] - 3.5 * f, hd[1] + 2); cx.lineTo(hd[0] - 1 * f, hd[1] + 5.2); cx.stroke();
      }
      if (outfit && !sk && !npc) dressUp(hd, f, now);
      if (o.anim === 'sleep' || lie) { cx.fillStyle = body; cx.beginPath(); cx.arc(hd[0] + 3.2 * f, hd[1] + .8, 1.8, 0, 7); cx.fill(); cx.strokeStyle = det; cx.beginPath(); cx.moveTo(hd[0] + 1.5 * f, hd[1] + .8); cx.lineTo(hd[0] + 5 * f, hd[1] + .8); cx.stroke(); }
    }
    cx.restore();
    return lie ? [o.x + f * 28, o.y - 8] : hd;
  }
  function text(txt, x, y, size) { cx.font = '700 ' + size + 'px ui-monospace,Menlo,monospace'; cx.textAlign = 'center'; cx.fillText(txt, x, y); }
  function bubble(o, hd, now) {
    if (!o.say || now >= o.say.until) return;
    const tw = o.say.txt.length * 7.2 + 14, bx = clamp(hd[0], tw / 2 + 4, W - tw / 2 - 4), by = Math.max(16, hd[1] - 30);
    cx.fillStyle = paper; cx.strokeStyle = ink; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(bx - tw / 2, by - 12, tw, 20, 7); cx.fill(); cx.stroke();
    cx.fillStyle = ink; text(o.say.txt, bx, by + 2.5, 11);
  }
  function shot(p) {
    cx.save(); cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (p.kind === 'rep') {                              // repulsor bolt
      const m = Math.hypot(p.vx, p.vy) || 1, tx = p.x - p.vx / m * 16, ty = p.y - p.vy / m * 16;
      cx.shadowColor = '#7df9ff'; cx.shadowBlur = 10; cx.strokeStyle = '#7df9ff'; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(p.x, p.y); cx.stroke();
      cx.shadowBlur = 0; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(p.x, p.y); cx.stroke();
    } else if (p.kind === 'web') {                       // web shot with its strand
      cx.strokeStyle = '#111'; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(p.ox, p.oy); cx.lineTo(p.x, p.y); cx.stroke();
      cx.strokeStyle = '#f6f6f6'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(p.ox, p.oy); cx.lineTo(p.x, p.y); cx.stroke();
      cx.fillStyle = '#f6f6f6'; cx.strokeStyle = '#111'; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(p.x, p.y, 3.6, 0, 7); cx.fill(); cx.stroke();
    } else if (p.kind === 'ham') {                       // spinning hammer wrapped in lightning
      cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.shadowColor = '#8fd0ff'; cx.shadowBlur = 10; cx.strokeStyle = '#6b4a2b'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-9, 0); cx.lineTo(9, 0); cx.stroke();
      cx.fillStyle = '#b9c2cf'; cx.strokeStyle = '#333'; cx.lineWidth = 1.3; cx.beginPath(); cx.rect(6, -6, 9, 12); cx.fill(); cx.stroke();
    }
    cx.restore();
  }
  function star(p) {
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.6 : 8; cx.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r); }
    cx.closePath(); cx.fillStyle = opp; cx.fill(); cx.restore();
  }
  function render(now) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    if (behind) { cx.fillStyle = paper; cx.fillRect(0, 0, W, H); }   // the screen's paper, painted by us so the text can sit above him
    // ladder
    const L = S.ladder;
    if (L) {
      const top = L.top, bot = L.bot, len = (bot - top) * (L.st === 'retract' ? Math.max(0, 1 - L.t / .5) : L.p), y1 = top + len, w = 13;
      cx.save(); cx.strokeStyle = opp; cx.lineWidth = 3; cx.lineCap = 'round'; cx.beginPath();
      cx.moveTo(L.x - w, top); cx.lineTo(L.x - w, y1); cx.moveTo(L.x + w, top); cx.lineTo(L.x + w, y1);
      for (let y = top + 10; y < y1; y += 14) { cx.moveTo(L.x - w, y); cx.lineTo(L.x + w, y); }
      cx.stroke(); cx.fillStyle = opp; cx.fillRect(L.x - w - 4, top - 3, 2 * w + 8, 4); cx.restore();
    }
    // target marker
    if (S.mark) { const m = S.mark, k = m.t / 1.2; cx.save(); cx.strokeStyle = opp; cx.globalAlpha = 1 - k; cx.lineWidth = 2; cx.beginPath(); cx.arc(m.x, m.y, 8 + k * 26, 0, 7); cx.moveTo(m.x - 7, m.y - 7); cx.lineTo(m.x + 7, m.y + 7); cx.moveTo(m.x + 7, m.y - 7); cx.lineTo(m.x - 7, m.y + 7); cx.stroke(); cx.restore(); }
    // shadow
    if (S.on && (S.st === 'stand' || S.st === 'act' || S.st === 'land')) { cx.save(); cx.strokeStyle = opp; cx.globalAlpha = .35; cx.lineWidth = 2; cx.setLineDash([3, 4]); cx.beginPath(); cx.moveTo(S.x - 14, S.y + 1.5); cx.lineTo(S.x + 14, S.y + 1.5); cx.stroke(); cx.restore(); }
    // particles
    for (const p of S.parts) { cx.save(); cx.globalAlpha = Math.max(0, 1 - p.t / p.life); cx.fillStyle = p.c || opp; cx.strokeStyle = p.c || opp; if (p.k === 'z') { cx.lineJoin = 'round'; cx.shadowColor = p.c; cx.shadowBlur = 8; cx.lineWidth = 3 * (1 - p.t / p.life) + 1; cx.beginPath(); p.pts.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.stroke(); }
      else if (p.k === 'o') { cx.beginPath(); cx.arc(p.x, p.y, Math.max(.4, p.r * (1 - p.t / p.life)), 0, 7); cx.fill(); }
      else if (p.k === 'r') { cx.lineWidth = 3 * (1 - p.t / p.life) + .5; cx.beginPath(); cx.arc(p.x, p.y, p.r + p.t * p.g, 0, 7); cx.stroke(); }
      else if (p.k === 'l') { cx.lineWidth = 6 * (1 - p.t / p.life) + 1; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x, p.y + p.h); cx.stroke(); }
      else if (p.k === 'f') { cx.beginPath(); cx.moveTo(p.x - p.r, p.y); cx.lineTo(p.x + p.r, p.y); cx.lineTo(p.x, p.y + p.r * 3.4); cx.closePath(); cx.fill(); } else { cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.stroke(); } cx.restore(); }
    // rivals
    const heads = [];
    for (const e of E) {
      cx.save(); if (e.vn) { cx.globalAlpha = clamp(1 - e.vn.t / .25, 0, 1); if (cx.globalAlpha <= 0) { cx.restore(); continue; } }
      if (e.st === 'dead') cx.globalAlpha = clamp(1 - (e.dt - .9) / .5, 0, 1);
      if (e.hurt > 0 && Math.floor(now / 60) % 2) cx.globalAlpha *= .35;
      const hd = drawFigure(e, true, now);
      cx.restore(); heads.push([e, hd]);
    }
    for (const p of PR) p.kind ? shot(p) : star(p);
    // his bed, built up as part of the bedtime routine: frame legs, mattress, headboard post, footboard, pillow
    const bedOn = S.st === 'act' && S.act === 'sleep' && S.bedK > 0;
    if (bedOn) {
      const hs = S.hs, k = S.bedK, bx = S.x + hs * 5, by = S.y, hl = 46 * k, my = by - 10;
      cx.save(); cx.lineCap = 'round';
      for (const [w, c] of [[9, paper], [4.5, opp]]) {
        cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath();
        cx.moveTo(bx - hl, my); cx.lineTo(bx + hl, my);
        if (k > .45) { cx.moveTo(bx - 46, my); cx.lineTo(bx - 46, by); cx.moveTo(bx + 46, my); cx.lineTo(bx + 46, by); }
        if (k > .3) { const hh = 34 * Math.min(1, (k - .3) / .5); cx.moveTo(bx + hs * 46, my); cx.lineTo(bx + hs * 46, my - hh); }
        if (k > .6) { cx.moveTo(bx - hs * 46, my); cx.lineTo(bx - hs * 46, my - 9); }
        cx.stroke();
      }
      if (k > .75) { cx.fillStyle = paper; cx.strokeStyle = opp; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(bx + hs * 33 - 10, my - 11, 20, 8, 4); cx.fill(); cx.stroke(); }
      cx.restore();
    }
    if (S.st === 'jet' && S.jt && !S.jt.fly) {      // grappling hook: flexible rope from his raised hand to the hook
      const j = S.jt, k = Math.min(1, j.t / .16), ox = S.x + AR * Math.sin(S.rot), oy = (S.y - OFF) - AR * Math.cos(S.rot);
      let tx, ty, sx = ox, sy = oy;
      cx.save(); cx.lineCap = 'round'; cx.lineJoin = 'round';
      const rs = ropeStyle === 'auto' ? (skin === 'web' ? 'web' : 'rope') : ropeStyle;
      const strokes = rs === 'web' ? [[3.4, '#111'], [1.5, '#f6f6f6']]
        : rs === 'chain' ? [[5.2, paper], [3.6, '#555', [4, 2.6]], [1.4, '#d7d7d7', [4, 2.6]]]
        : rs === 'energy' ? [[7, 'rgba(125,249,255,.3)', null, 10], [2.6, '#7df9ff', null, 8], [1, '#ffffff']]
        : [[4.2, paper], [2, opp]];
      if (j.rp && j.t >= .16) {
        const r = j.rp, N = r.length - 1; tx = r[0].x; ty = r[0].y; sx = r[1].x; sy = r[1].y;
        for (const [w, c, dash, glow] of strokes) { cx.strokeStyle = c; cx.lineWidth = w; cx.setLineDash(dash || []); cx.shadowColor = c; cx.shadowBlur = glow || 0; cx.beginPath(); cx.moveTo(r[N].x, r[N].y); for (let i = N - 1; i > 0; i--) cx.quadraticCurveTo(r[i].x, r[i].y, (r[i].x + r[i - 1].x) / 2, (r[i].y + r[i - 1].y) / 2); cx.lineTo(r[0].x, r[0].y); cx.stroke(); }
      } else {
        const ax = j.ax != null ? j.ax : j.x, ay = j.ay != null ? j.ay : (j.plat ? Math.max(16, j.y - 55) : j.y);
        tx = ox + (ax - ox) * k; ty = oy + (ay - oy) * k; const sag = (1 - k * .8) * 10;
        for (const [w, c, dash, glow] of strokes) { cx.strokeStyle = c; cx.lineWidth = w; cx.setLineDash(dash || []); cx.shadowColor = c; cx.shadowBlur = glow || 0; cx.beginPath(); cx.moveTo(ox, oy); cx.quadraticCurveTo((ox + tx) / 2, (oy + ty) / 2 + sag, tx, ty); cx.stroke(); }
      }
      cx.setLineDash([]); cx.shadowBlur = 0; cx.strokeStyle = rs === 'energy' ? '#7df9ff' : opp; cx.lineWidth = 2.4; const a = Math.atan2(ty - sy, tx - sx);
      cx.beginPath(); for (const d of [-.7, 0, .7]) { cx.moveTo(tx, ty); cx.lineTo(tx + Math.cos(a + 2.6 * (d || 0) + (d ? 0 : Math.PI)) * 7, ty + Math.sin(a + 2.6 * (d || 0) + (d ? 0 : Math.PI)) * 7); } cx.stroke();
      if (rs === 'web') { cx.strokeStyle = '#111'; cx.lineWidth = 1; cx.beginPath(); for (let i = 0; i < 6; i++) { const a2 = i * 1.0472; cx.moveTo(tx, ty); cx.lineTo(tx + Math.cos(a2) * 10, ty + Math.sin(a2) * 10); } cx.stroke(); cx.beginPath(); cx.arc(tx, ty, 5, 0, 7); cx.stroke(); }
      cx.restore();
    }
    const hd = drawFigure(S, false, now);
    if (bedOn && (S.anim === 'lie' || S.anim === 'recline') && S.rk > .55) {                 // blanket over legs and body, rising with his breathing
      const hs = S.hs, bx = S.x + hs * 5, my = S.y - 10, br = S.asleep ? Math.sin(now / 520) * .8 : 0, a = Math.min(1, (S.rk - .55) / .45);
      const x0 = bx - hs * 44, x1 = bx + hs * 10, top = my - 11 - br;
      cx.save(); cx.globalAlpha = a; cx.fillStyle = paper; cx.strokeStyle = opp; cx.lineWidth = 2; cx.lineJoin = 'round';
      cx.beginPath(); cx.moveTo(x0, my - 2); cx.lineTo(x0, top + 3); cx.quadraticCurveTo((x0 + x1) / 2, top - 3, x1, top + 1); cx.lineTo(x1, my - 2); cx.closePath(); cx.fill(); cx.stroke();
      cx.setLineDash([3, 4]); cx.beginPath(); for (let q = 1; q < 4; q++) { const xx = x0 + (x1 - x0) * q / 4; cx.moveTo(xx, top + 3); cx.lineTo(xx, my - 3); } cx.stroke();
      cx.restore();
    }
    // energy bar + zzz + speech
    cx.fillStyle = opp;
    if (S.en < 70 || S.st === 'faint') {
      const bw = 28, bx = hd[0] - bw / 2, by = hd[1] - (S.st === 'faint' && S.lying ? 20 : 17);
      cx.save(); cx.strokeStyle = opp; cx.lineWidth = 1.8; cx.beginPath(); cx.roundRect(bx, by, bw, 6, 3); cx.stroke();
      cx.fillStyle = opp; cx.beginPath(); cx.roundRect(bx + 1.5, by + 1.5, Math.max(2, (bw - 3) * S.en / 100), 3, 1.5); cx.fill(); cx.restore();
    }
    if (S.asleep || (S.anim === 'lie' && !bedOn)) { const k = (now / 600) % 3; text('z', hd[0] + 14 * S.f, hd[1] - 12 - k * 4 - (S.anim === 'lie' ? 10 : 0), 11); text('Z', hd[0] + 22 * S.f, hd[1] - 22 - k * 4 - (S.anim === 'lie' ? 10 : 0), 13); }
    bubble(S, hd, now); for (const [e, h] of heads) bubble(e, h, now);
    if (S.flash > 0) { cx.save(); cx.globalAlpha = Math.min(.16, S.flash * 1.1); cx.fillStyle = "#9ad0ff"; cx.fillRect(0, 0, W, H); cx.restore(); }
  }

  /* ---------------- loop ---------------- */
  function tickParts(dt) {
    for (const p of S.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'd') p.vy += 500 * dt; else if (p.gr) p.vy += p.gr * dt; }
    S.parts = S.parts.filter(p => p.t < p.life);
    if (S.ladder && S.ladder.st === 'retract') { S.ladder.t += dt; if (S.ladder.t > .5) S.ladder = null; }
    if (S.hurt > 0) S.hurt -= dt;
    if (S.flash > 0) S.flash -= dt;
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
  // the exact opposite of the text colour: white text -> black stickmen, black text -> white stickmen
  function invert(c) {
    try { cx.fillStyle = '#000'; cx.fillStyle = c; const v = String(cx.fillStyle); let r, g, b;
      if (v[0] === '#') { r = parseInt(v.slice(1, 3), 16); g = parseInt(v.slice(3, 5), 16); b = parseInt(v.slice(5, 7), 16); }
      else { const m = v.match(/[\d.]+/g).map(Number); r = m[0]; g = m[1]; b = m[2]; }
      return 'rgb(' + (255 - r | 0) + ',' + (255 - g | 0) + ',' + (255 - b | 0) + ')';
    } catch (e) { return '#eee'; }
  }
  let outfit = '';
  let ropeStyle = 'auto', swingEnd = 'drop';   // Settings: rope look (auto|rope|web|chain|energy) and how the swing ends (drop|flip)
  let skin = '';   // '' | 'armor' | 'web' | 'thunder' | 'brute' — cosmetic hero skin chosen in Settings
  function look() { try { const c = JSON.parse(localStorage.getItem('clin.cfg') || '{}'); outfit = window.Season ? Season.resolve(c.season || 'auto') : ''; skin = SK[c.skin] ? c.skin : ''; ropeStyle = ['rope', 'web', 'chain', 'energy'].includes(c.rope) ? c.rope : 'auto'; swingEnd = c.swingEnd === 'flip' ? 'flip' : 'drop'; } catch (e) { outfit = ''; skin = ''; } const cs = getComputedStyle(document.documentElement); ink = (cs.getPropertyValue('--ink') || '#111').trim() || '#111'; paper = (cs.getPropertyValue('--paper') || '#eee').trim() || '#eee'; opp = ink; }   // same colour as the text: always readable on the paper (the old inverted colour vanished in black and white)
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    if (now - gate > 250) {            // cheap checks a few times a second
      gate = now; const w = which();
      if (w !== scope) { const was = scope; scope = w; cv.style.visibility = w ? 'visible' : 'hidden'; layer(); if (w) { look(); size(); refresh(); spawn(was === ''); } }
      if (scope && now - platT > 330) { platT = now; look(); refresh(); }
    }
    if (!scope) { last = now; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; acc += dt;
    if (acc < 1 / 36) return; const step = Math.min(acc, .05); acc = 0;
    update(step); tickParts(step); render(now);
  }
  function spawn(first) {
    leaveHouse(true);
    // drop in from the top, rugged entrance; a new screen means a fresh set of rivals
    S.x = rnd(40, W - 40); S.y = -30; S.vx = 0; S.vy = 200; S.st = 'air'; S.on = null; S.goal = null; S.job = null; S.ladder = null; S.cl = null; S.jt = null; S.next = rnd(.8, 2); S.idle = 0; S.lazy = 0; S.peak = S.y; S.rot = 0;
    S.swing = null; S.wall = null; S.wallSteer = null; S.wallIntent = 0; S.wallFly = false; S.lying = false; S.spin = 0; S.tapHold = 0; S.hops = 0;
    E = []; PR = []; foeT = rnd(3, 6);
    if (!first) say('back.', 900);
  }
  addEventListener('pointerdown', e => {
    if (!scope || e.target.closest && e.target.closest('#kb,#sheet,#island')) return;
    const x = e.clientX, y = e.clientY;
    // poke him
    if (Math.abs(x - S.x) < 22 && y > S.y - 62 && y < S.y + 6 && S.st !== 'jet') {
      buzz(15);
      if (S.st === 'faint') { if (S.lying && S.en > 25) getUp(); else say('zzz', 700); return; }
      { const pk = performance.now(); if (pk > pokeT && aiSay('the user just poked you')) pokeT = pk + 8000; else say(pick(['hey!', 'oi.', 'what?', 'busy.']), 900); } if (S.st === 'stand' || S.st === 'act') { S.spin = S.f * 12; jumpTo(0, jumpV(60)); S.flip = true; } return;
    }
    S.tapHold = 2.5; setGoal(x, y, 'tap');
  }, true);
  addEventListener('resize', () => { size(); refresh(); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  // recompute scope the instant a screen opens/closes, instead of waiting up to 250ms for the next poll
  addEventListener('clin:layer', () => { gate = 0; platT = 0; });

  window.Stick = { plats: () => plats,
    init(en) { enabled = en || enabled; size(); look(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } },
    enable() { gate = 0; },
    setSkin(k) { skin = SK[k] ? k : ''; },
    setProp(p) { prop = (p === 'gun' || p === 'knife') ? p : null; },
    setBuzz(on) { buzzOn = !!on; },
    foe() { spawnFoe(); },
    vanish() { E.forEach(e => { if (e.st !== 'dead' && !e.vn) foeVanish(e); }); },
    foes: () => E,
    state: S,
    refreshLook() { look(); },
    drawActor(ctx, o, now, c) {                       // lets the Kage's-house world draw hero and townsfolk with this exact rig
      const sv = [cx, ink, paper, opp, outfit]; cx = ctx; ink = c.ink; paper = c.paper; opp = c.ink; if (!c.season) outfit = '';
      try { return drawFigure(o, false, now); } finally { cx = sv[0]; ink = sv[1]; paper = sv[2]; opp = sv[3]; outfit = sv[4]; }
    }
  };
})();
