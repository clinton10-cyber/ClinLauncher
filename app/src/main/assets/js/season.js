/* Seasonal feel: accent colours, a string of lights along the top and a matching falling effect.
   Auto picks by date; the person can force one or turn it off in Profile. Exposed as window.Season. */
(function () {
  /* Each season repaints the whole launcher: background (paper) and ink, with matching lights and particles.
     tone 'night' = light ink on a dark/rich background, 'paper' = dark ink on a light background. */
  const SEASONS = {
    christmas:   { name: 'Christmas',    tag: 'Merry Christmas',        fx: 'snow',     shape: 'bulb',
      light: { tone: 'night', bg: '#A81D2B', bg2: '#8E1624', ink: '#FFF4E6', ink2: '#F5D2C9', ink3: '#DDA39B', pal: ['#ffffff', '#ffe9d6', '#ffd23f'], lights: ['#ffd23f', '#fff4e6', '#52d17c', '#9cc4ff'] },
      night: { tone: 'night', bg: '#5E0F19', bg2: '#4A0B14', ink: '#F8EADB', ink2: '#E5BDB3', ink3: '#B8847C', pal: ['#ffffff', '#ffe9d6', '#ffd23f'], lights: ['#ffd23f', '#fff4e6', '#52d17c', '#9cc4ff'] } },
    newyear:     { name: 'New Year',     tag: 'Happy New Year',         fx: 'confetti', shape: 'bulb',
      light: { tone: 'night', bg: '#1B1745', bg2: '#141036', ink: '#F6DC8A', ink2: '#CBBB78', ink3: '#8E8458', pal: ['#f6dc8a', '#ff7aae', '#4fd0d0', '#ffffff'], lights: ['#f6dc8a', '#ff7aae', '#4fd0d0', '#ffffff'] },
      night: { tone: 'night', bg: '#0B0A24', bg2: '#07061A', ink: '#F6DC8A', ink2: '#C2B374', ink3: '#857B52', pal: ['#f6dc8a', '#ff7aae', '#4fd0d0', '#ffffff'], lights: ['#f6dc8a', '#ff7aae', '#4fd0d0', '#ffffff'] } },
    valentine:   { name: 'Valentine',    tag: 'Happy Valentine\u2019s', fx: 'hearts',   shape: 'heart',
      light: { tone: 'night', bg: '#C2185B', bg2: '#A8134D', ink: '#FFF0F5', ink2: '#FFD0E0', ink3: '#E8A0BB', pal: ['#ffffff', '#ffc9dc', '#ff8fb3'], lights: ['#fff0f5', '#ffc9dc', '#ffd23f'] },
      night: { tone: 'night', bg: '#6B0F35', bg2: '#540A29', ink: '#FFE9F1', ink2: '#F0B7CC', ink3: '#B97E96', pal: ['#ffffff', '#ffc9dc', '#ff8fb3'], lights: ['#fff0f5', '#ffc9dc', '#ffd23f'] } },
    easter:      { name: 'Easter',       tag: 'Happy Easter',           fx: 'petals',   shape: 'egg',
      light: { tone: 'paper', bg: '#EEDDF7', bg2: '#E3CEF1', ink: '#2B2140', ink2: '#5E5078', ink3: '#8E80A8', pal: ['#e58db1', '#7fb8d9', '#9ccb68', '#e8bb3c', '#b08be0'], lights: ['#e58db1', '#7fb8d9', '#9ccb68', '#e8bb3c', '#b08be0'] },
      night: { tone: 'night', bg: '#2A2140', bg2: '#211A34', ink: '#F1E8FF', ink2: '#BFB1DD', ink3: '#8A7CAA', pal: ['#f2a7c3', '#a7d8f0', '#c8e6a0', '#ffe08a', '#d2b7f0'], lights: ['#f2a7c3', '#a7d8f0', '#c8e6a0', '#ffe08a', '#d2b7f0'] } },
    independence:{ name: 'Independence', tag: 'Happy Independence Day', fx: 'confetti', shape: 'bulb',
      light: { tone: 'night', bg: '#008751', bg2: '#00703F', ink: '#FFFFFF', ink2: '#D2EEDF', ink3: '#92CBB0', pal: ['#ffffff', '#bfe8d3', '#7fdcae'], lights: ['#ffffff', '#bfe8d3', '#7fdcae'] },
      night: { tone: 'night', bg: '#04402A', bg2: '#033220', ink: '#F3FFF8', ink2: '#BFE3D0', ink3: '#7FAE96', pal: ['#ffffff', '#bfe8d3', '#7fdcae'], lights: ['#ffffff', '#bfe8d3', '#7fdcae'] } },
    halloween:   { name: 'Halloween',    tag: 'Happy Halloween',        fx: 'fireflies',shape: 'bulb',
      light: { tone: 'night', bg: '#1C1022', bg2: '#150B1A', ink: '#FF9A3C', ink2: '#D08A47', ink3: '#8F5E30', pal: ['#ff8a2a', '#a278e0', '#ebe8de'], lights: ['#ff8a2a', '#a278e0', '#ebe8de'] },
      night: { tone: 'night', bg: '#0E0813', bg2: '#09050D', ink: '#FF9A3C', ink2: '#C98441', ink3: '#85592D', pal: ['#ff8a2a', '#a278e0', '#ebe8de'], lights: ['#ff8a2a', '#a278e0', '#ebe8de'] } },
  };
  const ORDER = ['christmas', 'newyear', 'valentine', 'easter', 'independence', 'halloween'];

  function easter(y) {            /* Western Easter Sunday (Meeus/Jones/Butcher) */
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da);
  }
  function auto(d) {
    d = d || new Date();
    const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate(), md = m * 100 + day;
    if (md >= 1227 || md <= 105) return 'newyear';
    if (md >= 1201) return 'christmas';
    if (md >= 1018 && md <= 1101) return 'halloween';
    if (md >= 927 && md <= 1002) return 'independence';
    if (md >= 207 && md <= 215) return 'valentine';
    const e = easter(y), t = new Date(y, m - 1, day);
    if (t >= new Date(y, e.getMonth(), e.getDate() - 7) && t <= new Date(y, e.getMonth(), e.getDate() + 1)) return 'easter';
    return '';
  }
  function resolve(setting, d) { return setting === 'off' ? '' : SEASONS[setting] ? setting : auto(d); }

  let cur = null, garlandEl = null, lastKey = '', lastOn = false, lastTheme = '';
  function build(key, on) {
    if (!garlandEl) { garlandEl = document.createElement('div'); garlandEl.id = 'garland'; garlandEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(garlandEl); }
    if (!on || !key) { garlandEl.innerHTML = ''; return; }
    const S = SEASONS[key], pal = cur.lights, W = Math.max(320, window.innerWidth), seg = 58, n = Math.ceil(W / seg);
    let wire = '', items = '';
    for (let i = 0; i < n; i++) {
      const x0 = i * seg, x1 = x0 + seg, xm = x0 + seg / 2, c = pal[i % pal.length];
      wire += `M${x0},3 Q${xm},13 ${x1},3 `;
      if (S.shape === 'heart') items += `<path class="b" fill="${c}" d="M${xm},9 c0,-2.6 -4.2,-2.6 -4.2,.2 c0,2.6 4.2,5 4.2,6.6 c0,-1.6 4.2,-4 4.2,-6.6 c0,-2.8 -4.2,-2.8 -4.2,-.2z"/>`;
      else if (S.shape === 'egg') items += `<g class="b"><ellipse cx="${xm}" cy="12.4" rx="3.5" ry="4.6" fill="${c}"/><path d="M${xm - 3.4},12.4 h6.8" stroke="${pal[(i + 2) % pal.length]}" stroke-width="1.3" fill="none"/></g>`;
      else items += `<g class="b"><path d="M${xm},8 v2" stroke="currentColor" stroke-width="1" fill="none"/><circle cx="${xm}" cy="13" r="4" fill="${c}"/></g>`;
    }
    garlandEl.innerHTML = `<svg width="${W}" height="22" viewBox="0 0 ${W} 22"><path d="${wire}" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".8"/>${items}</svg>`;
  }

  const VARS = ['--paper', '--paper2', '--ink', '--ink2', '--ink3', '--stag'];
  /* setting: 'auto' | 'off' | a season key.  decorate: garland + falling effect.  theme: 'paper' | 'night' (the person's own choice) */
  function apply(setting, decorate, theme) {
    const key = resolve(setting || 'auto'), root = document.documentElement, night = theme === 'night';
    if (!key) { delete root.dataset.season; VARS.forEach(p => root.style.removeProperty(p)); cur = null; build('', false); lastKey = ''; return null; }
    const S = SEASONS[key], col = night ? S.night : S.light;
    root.dataset.season = key;
    root.style.setProperty('--paper', col.bg); root.style.setProperty('--paper2', col.bg2);
    root.style.setProperty('--ink', col.ink); root.style.setProperty('--ink2', col.ink2); root.style.setProperty('--ink3', col.ink3);
    let tag = S.tag; if (key === 'newyear') { const d = new Date(); tag += ' ' + (d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear()); }
    root.style.setProperty('--stag', JSON.stringify(tag));
    cur = { key, name: S.name, tag, fx: S.fx, pal: col.pal, lights: col.lights, tone: col.tone, bg: col.bg, ink: col.ink };
    if (key !== lastKey || !!decorate !== lastOn || (night ? 'n' : 'p') !== lastTheme || !garlandEl || !garlandEl.firstChild) build(key, !!decorate);
    lastKey = key; lastOn = !!decorate; lastTheme = night ? 'n' : 'p';
    return cur;
  }
  window.addEventListener('resize', () => { if (cur && lastOn) { lastKey = ''; build(cur.key, true); lastKey = cur.key; } });

  window.Season = { list: ORDER.map(k => [k, SEASONS[k].name]), nameOf: k => (SEASONS[k] || {}).name || '', auto, resolve, apply, info: () => cur };
  if (typeof module !== 'undefined') module.exports = window.Season;
})();
