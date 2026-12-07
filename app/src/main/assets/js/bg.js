/* Paper grain, hand-drawn doodles and the rotating wireframe globe. */
(function () {
  const $ = id => document.getElementById(id);
  const cPaper = $('paper'), cDoodle = $('doodle'), cGlobe = $('globe');
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let W = 0, H = 0, D = 1;

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function size(c, dpr) {
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return x;
  }

  /* ---------- paper ---------- */
  function paper() {
    const x = size(cPaper, 1), r = rng(7), ink = css('--ink');
    x.fillStyle = css('--paper'); x.fillRect(0, 0, W, H);
    x.fillStyle = ink;
    const n = Math.round(W * H / 380);
    for (let i = 0; i < n; i++) { x.globalAlpha = .035 + r() * .09; const s = r() < .93 ? .8 : 1.4; x.fillRect(r() * W, r() * H, s, s); }
    x.strokeStyle = ink; x.lineWidth = .6; x.lineCap = 'round';
    const f = Math.round(W * H / 5200);
    for (let i = 0; i < f; i++) {
      const px = r() * W, py = r() * H, a = r() * 6.28, l = 3 + r() * 7;
      x.globalAlpha = .05 + r() * .09; x.beginPath(); x.moveTo(px, py);
      x.quadraticCurveTo(px + Math.cos(a) * l * .6 + (r() - .5) * 3, py + Math.sin(a) * l * .6 + (r() - .5) * 3, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    x.globalAlpha = 1;
  }

  /* ---------- doodles ---------- */
  let g, R;
  const j = (v, m) => v + (R() - .5) * m;

  function sparkle(x, y, s) {
    g.beginPath(); g.moveTo(x, y - s);
    g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s);
    g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.stroke();
  }
  function star6(x, y, s) {
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + .2; g.beginPath(); g.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke(); }
  }
  function dot(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); }
  function cloud(x, y, w) {
    const h = w * .42;
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath(); g.moveTo(j(x, 1.4), j(y + h, 1.4));
      g.bezierCurveTo(x - w * .1, y + h, x - w * .1, y + h * .35, x + w * .15, y + h * .45);
      g.bezierCurveTo(x + w * .12, y - h * .15, x + w * .5, y - h * .25, x + w * .55, y + h * .25);
      g.bezierCurveTo(x + w * .78, y - h * .1, x + w * 1.05, y + h * .25, x + w * .92, y + h * .55);
      g.bezierCurveTo(x + w * 1.05, y + h * .95, x + w * .95, y + h, x + w * .85, y + h);
      g.lineTo(j(x, 1.4), j(y + h, 1.4)); g.stroke();
    }
    g.beginPath(); g.moveTo(x + w * .12, y + h * 1.2); g.lineTo(x + w * .5, y + h * 1.2); g.moveTo(x + w * .08, y + h * 1.35); g.lineTo(x + w * .3, y + h * 1.35); g.stroke();
  }
  function leaf(x, y, ang, l) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, -l * .32, l, 0); g.quadraticCurveTo(l * .5, l * .32, 0, 0); g.stroke();
    g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .8, 0); g.stroke(); g.restore();
  }
  function sprig(x, y, h, lean, n) {
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * .3, y - h * .5, x + lean, y - h); g.stroke();
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), px = x + lean * t * (1 - .2 * t), py = y - h * t, l = h * .26 * (1 - t * .45);
      leaf(px, py, -Math.PI / 2 - 1 + lean * .004, l); leaf(px, py, -Math.PI / 2 + 1 + lean * .004, l);
    }
    leaf(x + lean, y - h, -Math.PI / 2 + lean * .005, h * .17);
  }
  function seedling(x, y, s) {
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - s * .1, y - s * .5, x, y - s); g.stroke();
    leaf(x, y - s * .55, -2.5, s * .55); leaf(x, y - s * .8, -.55, s * .6);
  }
  function swirl(x, y, rx, ry, rot, turns) {
    g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
    for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * turns * 6.283, k = .12 + t * .88; const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke(); g.beginPath(); g.ellipse(0, 0, rx * 1.05, ry * 1.05, 0, 0, 6.3); g.setLineDash([2, 5]); g.stroke(); g.setLineDash([]); g.restore();
  }
  function moon(x, y, r) { g.beginPath(); g.arc(x, y, r, -1.1, 1.9 + 3.14 - 0.1, false); g.arc(x + r * .38, y - r * .1, r * .82, 2.35 + .9, -1.1 - .3, true); g.stroke(); }
  function squiggle(x, y, w) { g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= 5; i++) g.quadraticCurveTo(x + w / 5 * (i - .5), y + (i % 2 ? -4 : 4), x + w / 5 * i, y); g.stroke(); }

  function doodles() {
    D = Math.min(window.devicePixelRatio || 1, 2);
    g = size(cDoodle, D); R = rng(11);
    g.strokeStyle = css('--ink'); g.lineWidth = 1; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = .55;
    const w = W, h = H;
    cloud(w * .46, h * .046, w * .13); cloud(w * .035, h * .182, w * .11); cloud(w * .12, h * .168, w * .06);
    sparkle(w * .91, h * .135, 8); sparkle(w * .02, h * .30, 8); star6(w * .93, h * .088, 7); star6(w * .70, h * .305, 5);
    sparkle(w * .025, h * .52, 8); sparkle(w * .975, h * .445, 9); star6(w * .018, h * .66, 6); star6(w * .982, h * .58, 6);
    sparkle(w * .5, h * .395, 7); sparkle(w * .5, h * .54, 7); sparkle(w * .5, h * .685, 7);
    for (let i = 0; i < 14; i++) { const px = w * (.03 + R() * .94), py = h * (.05 + R() * .86); if (py > h * .33 && py < h * .79 && px > w * .06 && px < w * .94) continue; dot(px, py, .7 + R() * 1); }
    swirl(w * .975, h * .625, 24, 11, -.4, 2.2); swirl(w * .975, h * .79, 22, 10, .3, 2.4); swirl(w * .03, h * .745, 24, 12, .1, 2.1);
    moon(w * .955, h * .875, 10);
    sprig(w * .09, h * .94, h * .08, -w * .025, 4); sprig(w * .15, h * .925, h * .062, w * .04, 3);
    seedling(w * .44, h * .985, h * .04);
    g.globalAlpha = 1;
  }

  /* ---------- globe ---------- */
  const LAND = [
    [[-168,66],[-140,70],[-95,72],[-60,60],[-55,48],[-80,25],[-97,18],[-85,10],[-105,20],[-125,40],[-135,58]],
    [[-80,10],[-60,10],[-35,-5],[-40,-22],[-58,-38],[-70,-55],[-75,-40],[-70,-18],[-81,-5]],
    [[-17,15],[-5,35],[10,37],[32,31],[43,12],[51,11],[40,-15],[32,-30],[18,-34],[10,-5],[-8,5]],
    [[-10,36],[-9,43],[5,50],[20,60],[30,70],[80,75],[140,72],[170,65],[140,45],[122,30],[110,18],[100,5],[78,8],[70,22],[55,25],[35,35],[28,41]],
    [[114,-22],[130,-12],[142,-11],[153,-27],[146,-39],[130,-32],[115,-34]],
  ];
  let rot = 0, timer = null, gx = 0, gy = 0, gr = 0, gctx = null;

  function globeSetup() {
    gctx = size(cGlobe, Math.min(window.devicePixelRatio || 1, 2));
    gr = Math.min(W * .105, 56); gx = W * .835; gy = H * .155;
  }
  function P(lon, lat, tilt) {
    const lo = (lon) * Math.PI / 180, la = lat * Math.PI / 180;
    let x = Math.cos(la) * Math.sin(lo), y = -Math.sin(la), z = Math.cos(la) * Math.cos(lo);
    const c = Math.cos(tilt), s = Math.sin(tilt);
    return [x * c - y * s, x * s + y * c, z];
  }
  function drawGlobe() {
    if (!gctx) return; const x = gctx, ink = css('--ink');
    x.clearRect(gx - gr * 2.1, gy - gr * 1.3, gr * 4.2, gr * 2.6);
    x.strokeStyle = ink; x.lineCap = 'round'; x.lineJoin = 'round';
    const tilt = -.36;
    x.lineWidth = 1; x.globalAlpha = .62;
    x.beginPath(); x.arc(gx, gy, gr, 0, 6.3); x.stroke();
    // graticule
    x.globalAlpha = .28;
    for (let lat = -60; lat <= 60; lat += 30) { x.beginPath(); let on = false; for (let lon = -90; lon <= 90.1; lon += 6) { const p = P(lon + rot, lat, tilt); const px = gx + p[0] * gr, py = gy + p[1] * gr; if (p[2] > 0) { on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; } else on = false; } x.stroke(); }
    for (let lon = -180; lon < 180; lon += 30) { x.beginPath(); let on = false; for (let lat = -90; lat <= 90.1; lat += 6) { const p = P(lon + rot, lat, tilt); const px = gx + p[0] * gr, py = gy + p[1] * gr; if (p[2] > 0) { on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; } else on = false; } x.stroke(); }
    // land
    x.globalAlpha = .85; x.lineWidth = 1.1;
    for (const poly of LAND) {
      x.beginPath(); let on = false, first = null;
      for (let i = 0; i <= poly.length; i++) {
        const q = poly[i % poly.length], p = P(q[0] + rot, q[1], tilt), px = gx + p[0] * gr, py = gy + p[1] * gr;
        if (p[2] > .02) { on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; } else on = false;
      }
      x.stroke();
    }
    // ring
    x.save(); x.translate(gx, gy); x.rotate(-.32); x.globalAlpha = .55; x.lineWidth = 1; x.setLineDash([3, 5]);
    x.beginPath(); x.ellipse(0, 0, gr * 1.55, gr * .4, 0, 0, 6.3); x.stroke(); x.setLineDash([]);
    const a = rot * .04, ox = Math.cos(a) * gr * 1.55, oy = Math.sin(a) * gr * .4;
    x.fillStyle = ink; x.globalAlpha = .9; x.beginPath(); x.arc(ox, oy, 2.2, 0, 6.3); x.fill();
    x.restore(); x.globalAlpha = 1;
  }

  /* ---------- moving backgrounds (hand-inked, stepped like a slow e-ink panel) ---------- */
  const cFx = (() => { let c = document.getElementById('fx'); if (!c) { c = document.createElement('canvas'); c.id = 'fx'; document.body.insertBefore(c, cGlobe.nextSibling); } return c; })();
  let fxMode = 'off', fctx = null, fp = [], ft = 0, fxPal = null;
  const FX_NAMES = { off: 'Off', twinkle: 'Twinkle', rain: 'Ink rain', snow: 'Snowfall', fireflies: 'Fireflies', waves: 'Waves', comets: 'Comets', confetti: 'Confetti', hearts: 'Hearts', petals: 'Petals' };
  function fxInit() {
    if (!W) return; fctx = size(cFx, 1); fp = []; ft = 0; const r = rng(11);
    const n = { twinkle: 26, rain: 40, snow: fxPal ? 70 : 38, fireflies: 16, waves: 0, comets: 0, confetti: 46, hearts: 22, petals: 30 }[fxMode] || 0;
    for (let i = 0; i < n; i++) fp.push({ x: r() * W, y: r() * H, a: r() * 6.28, v: .4 + r(), s: 1 + r() * 2, ph: r() * 6.28, t: r() });
    if (fctx) fctx.clearRect(0, 0, W, H);
  }
  function fxStep() {
    if (!fctx || fxMode === 'off') return;
    const x = fctx, ink = css('--ink'); ft++; x.clearRect(0, 0, W, H); x.strokeStyle = ink; x.fillStyle = ink; x.lineCap = 'round'; x.lineJoin = 'round';
    const col = i => fxPal ? fxPal[i % fxPal.length] : ink;
    if (fxMode === 'twinkle') {
      fp.forEach((p, i) => { x.strokeStyle = col(i);
        const k = (Math.sin(ft * .35 * p.v + p.ph) + 1) / 2; if (k < .25) return; x.globalAlpha = .2 + k * .55; x.lineWidth = .9;
        const s = 2 + p.s * 2 * k; x.beginPath(); x.moveTo(p.x - s, p.y); x.lineTo(p.x + s, p.y); x.moveTo(p.x, p.y - s); x.lineTo(p.x, p.y + s);
        if (k > .8) { x.moveTo(p.x - s * .6, p.y - s * .6); x.lineTo(p.x + s * .6, p.y + s * .6); x.moveTo(p.x + s * .6, p.y - s * .6); x.lineTo(p.x - s * .6, p.y + s * .6); } x.stroke();
      });
    } else if (fxMode === 'rain') {
      x.lineWidth = .9; fp.forEach(p => {
        p.y += 9 * p.v; p.x -= 2.2 * p.v; if (p.y > H + 12) { p.y = -12; p.x = Math.random() * (W + 40); }
        x.globalAlpha = .18 + p.v * .22; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - 2.2 * p.v * 1.6, p.y - 9 * p.v * 1.6); x.stroke();
        if (p.y > H - 14 && p.v > 1) { x.globalAlpha = .25; x.beginPath(); x.ellipse(p.x, H - 4, 5, 1.4, 0, 0, 6.3); x.stroke(); }
      });
    } else if (fxMode === 'snow') {
      fp.forEach((p, i) => { x.strokeStyle = x.fillStyle = col(i);
        p.y += .9 * p.v + .4; p.x += Math.sin(ft * .08 + p.ph) * .9; if (p.y > H + 4) { p.y = -4; p.x = Math.random() * W; }
        x.globalAlpha = fxPal ? .6 + p.v * .3 : .22 + p.v * .22; x.beginPath(); x.arc(p.x, p.y, fxPal ? p.s * .95 + 1 : p.s * .55 + .4, 0, 6.3);
        if (p.s > 2.2 && !fxPal) { x.stroke(); } else x.fill();
      });
    } else if (fxMode === 'fireflies') {
      fp.forEach((p, i) => { x.strokeStyle = x.fillStyle = col(i);
        p.a += (Math.random() - .5) * .7; p.x += Math.cos(p.a) * 2.2 * p.v; p.y += Math.sin(p.a) * 2.2 * p.v;
        if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
        const k = (Math.sin(ft * .2 + p.ph) + 1) / 2; x.globalAlpha = .15 + k * .6; x.beginPath(); x.arc(p.x, p.y, 1.2 + k * 1.6, 0, 6.3); x.fill();
        x.globalAlpha = .12 + k * .2; x.lineWidth = .8; x.beginPath(); x.arc(p.x, p.y, 4 + k * 4, 0, 6.3); x.stroke();
      });
    } else if (fxMode === 'waves') {
      for (let l = 0; l < 5; l++) {
        const y0 = H * (.8 + l * .035), amp = 5 + l * 2.2; x.globalAlpha = .14 + (4 - l) * .05; x.lineWidth = 1; x.beginPath();
        for (let px = 0; px <= W; px += 6) { const py = y0 + Math.sin(px * .018 + ft * .22 + l * 1.3) * amp + Math.sin(px * .04 - ft * .12 + l) * amp * .35; px ? x.lineTo(px, py) : x.moveTo(px, py); }
        x.stroke();
      }
    } else if (fxMode === 'confetti') {
      fp.forEach((p, i) => {
        p.y += 1.3 * p.v + .7; p.x += Math.sin(ft * .07 + p.ph) * 1.1; p.a += .09 * p.v; if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
        x.fillStyle = col(i); x.globalAlpha = .75; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.s * 1.6, -p.s * .8, p.s * 3.2, p.s * 1.6); x.restore();
      });
    } else if (fxMode === 'hearts') {
      fp.forEach((p, i) => {
        p.y -= .55 * p.v + .25; p.x += Math.sin(ft * .06 + p.ph) * .7; if (p.y < -12) { p.y = H + 12; p.x = Math.random() * W; }
        const s = 3 + p.s * 1.8; x.fillStyle = col(i); x.globalAlpha = .3 + p.v * .2; x.save(); x.translate(p.x, p.y); x.beginPath();
        x.moveTo(0, s * .35); x.bezierCurveTo(0, -s * .3, -s, -s * .3, -s, s * .35); x.bezierCurveTo(-s, s * .9, 0, s * 1.15, 0, s * 1.5);
        x.bezierCurveTo(0, s * 1.15, s, s * .9, s, s * .35); x.bezierCurveTo(s, -s * .3, 0, -s * .3, 0, s * .35); x.fill(); x.restore();
      });
    } else if (fxMode === 'petals') {
      fp.forEach((p, i) => {
        p.y += .8 * p.v + .3; p.x += Math.sin(ft * .05 + p.ph) * 1.2; p.a += .04; if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
        x.fillStyle = col(i); x.globalAlpha = .55; x.beginPath(); x.ellipse(p.x, p.y, 2 + p.s, 1.2 + p.s * .5, p.a, 0, 6.3); x.fill();
      });
    } else if (fxMode === 'comets') {
      if (ft % 9 === 0 && fp.length < 3) fp.push({ x: Math.random() * W * 1.1, y: -10, vx: -(5 + Math.random() * 4), vy: 6 + Math.random() * 4, l: 0 });
      fp = fp.filter(p => p.y < H + 40 && p.x > -60);
      fp.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.l++;
        for (let i = 0; i < 9; i++) { x.globalAlpha = (1 - i / 9) * .6; x.lineWidth = 1.6 - i * .14; x.beginPath(); x.moveTo(p.x - p.vx * i * .45, p.y - p.vy * i * .45); x.lineTo(p.x - p.vx * (i + 1) * .45, p.y - p.vy * (i + 1) * .45); x.stroke(); }
        x.globalAlpha = .85; x.beginPath(); x.arc(p.x, p.y, 2.2, 0, 6.3); x.fill();
      });
    }
    x.globalAlpha = 1;
  }
  function tick() {
    if (document.hidden || !document.body.classList.contains('on-home') || document.body.classList.contains('cover') || document.body.classList.contains('noanim') || document.body.classList.contains('ov')) return;
    rot = (rot + 2.4) % 360; drawGlobe();
  }
  function fxTick() {
    if (fxMode === 'off' || document.hidden || !document.body.classList.contains('on-home') || document.body.classList.contains('cover') || document.body.classList.contains('noanim')) return;
    fxStep();
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    paper(); doodles(); globeSetup(); drawGlobe(); fxInit();
  }
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  window.Bg = {
    init() { resize(); if (!timer) { timer = setInterval(tick, 260); setInterval(fxTick, 120); } },
    fx(m, pal) { fxPal = pal && pal.length ? pal : null; fxMode = FX_NAMES[m] ? m : 'off'; fxInit(); if (fxMode === 'off' && fctx) fctx.clearRect(0, 0, W, H); },
    fxNames: FX_NAMES,
    redraw: resize,
    /* the whole launcher background (paper grain, doodles, globe) flattened to one static image for the phone wallpaper */
    snapshot() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), c = document.createElement('canvas');
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      const x = c.getContext('2d'); x.fillStyle = css('--paper'); x.fillRect(0, 0, c.width, c.height);
      [cPaper, cDoodle, cGlobe].forEach(l => { try { x.drawImage(l, 0, 0, c.width, c.height); } catch (e) {} });
      return c.toDataURL('image/png').split(',')[1];
    },
  };
})();
