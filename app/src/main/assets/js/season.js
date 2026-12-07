/* Seasonal feel: accent colours, a string of lights along the top and a matching falling effect.
   Auto picks by date; the person can force one or turn it off in Profile. Exposed as window.Season. */
(function () {
  const SEASONS = {
    christmas:   { name: 'Christmas',    tag: 'Merry Christmas',        fx: 'snow',     shape: 'bulb',
      light: { acc: '#b3202a', acc2: '#1f7a3d', pal: ['#6b8fb5', '#1f7a3d', '#b3202a'], lights: ['#d32f2f', '#2e9e50', '#e8b520', '#3f7fd6'] },
      night: { acc: '#ec5d65', acc2: '#52bb77', pal: ['#ebe8de', '#9cc4ff', '#ec5d65'], lights: ['#ff5a5f', '#52d17c', '#ffd23f', '#6fa8ff'] } },
    newyear:     { name: 'New Year',     tag: 'Happy New Year',         fx: 'confetti', shape: 'bulb',
      light: { acc: '#a87806', acc2: '#5b3fd1', pal: ['#c9971a', '#5b3fd1', '#138a8a', '#d1407a'] },
      night: { acc: '#f0c64a', acc2: '#a08aff', pal: ['#f0c64a', '#a08aff', '#4fd0d0', '#ff7aae'] } },
    valentine:   { name: 'Valentine',    tag: 'Happy Valentine\u2019s', fx: 'hearts',   shape: 'heart',
      light: { acc: '#c2185b', acc2: '#e8838f', pal: ['#c2185b', '#e8838f', '#e04b6f'] },
      night: { acc: '#ff6fa5', acc2: '#ff9aa8', pal: ['#ff6fa5', '#ff9aa8', '#ff5a7e'] } },
    easter:      { name: 'Easter',       tag: 'Happy Easter',           fx: 'petals',   shape: 'egg',
      light: { acc: '#7b5ea7', acc2: '#3c9a6d', pal: ['#e58db1', '#7fb8d9', '#9ccb68', '#e8bb3c', '#b08be0'] },
      night: { acc: '#b79be0', acc2: '#62c795', pal: ['#f2a7c3', '#a7d8f0', '#c8e6a0', '#ffe08a', '#d2b7f0'] } },
    independence:{ name: 'Independence', tag: 'Happy Independence Day', fx: 'confetti', shape: 'bulb',
      light: { acc: '#008751', acc2: '#121212', pal: ['#008751', '#3aa876', '#121212'] },
      night: { acc: '#2fc07e', acc2: '#ebe8de', pal: ['#2fc07e', '#ebe8de', '#7fdcae'] } },
    halloween:   { name: 'Halloween',    tag: 'Happy Halloween',        fx: 'fireflies',shape: 'bulb',
      light: { acc: '#d9650b', acc2: '#6a3fa0', pal: ['#d9650b', '#6a3fa0', '#121212'] },
      night: { acc: '#ff8a2a', acc2: '#a278e0', pal: ['#ff8a2a', '#a278e0', '#ebe8de'] } },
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

  /* setting: 'auto' | 'off' | a season key.  decorate: garland + falling effect.  theme: 'paper' | 'night' */
  function apply(setting, decorate, theme) {
    const key = resolve(setting || 'auto'), root = document.documentElement, night = theme === 'night';
    if (!key) { delete root.dataset.season; ['--acc', '--acc2', '--stag'].forEach(p => root.style.removeProperty(p)); cur = null; build('', false); lastKey = ''; return null; }
    const S = SEASONS[key], col = night ? S.night : S.light;
    root.dataset.season = key; root.style.setProperty('--acc', col.acc); root.style.setProperty('--acc2', col.acc2);
    let tag = S.tag; if (key === 'newyear') { const d = new Date(); tag += ' ' + (d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear()); }
    root.style.setProperty('--stag', JSON.stringify(tag));
    cur = { key, name: S.name, tag, fx: S.fx, pal: col.pal, lights: col.lights || col.pal };
    if (key !== lastKey || !!decorate !== lastOn || (night ? 'n' : 'p') !== lastTheme || !garlandEl || !garlandEl.firstChild) build(key, !!decorate);
    lastKey = key; lastOn = !!decorate; lastTheme = night ? 'n' : 'p';
    return cur;
  }
  window.addEventListener('resize', () => { if (cur && lastOn) { lastKey = ''; build(cur.key, true); lastKey = cur.key; } });

  window.Season = { list: ORDER.map(k => [k, SEASONS[k].name]), nameOf: k => (SEASONS[k] || {}).name || '', auto, resolve, apply, info: () => cur };
  if (typeof module !== 'undefined') module.exports = window.Season;
})();
