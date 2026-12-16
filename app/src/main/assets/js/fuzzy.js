/* NFuzzy: typo- and sound-tolerant contact matching for voice commands.
   Handles spelling slips ("jhon"), sound-alikes ("emmeka"), split words ("if any" -> Ifeanyi),
   family aliases (mom/mum/mummy), partial names ("paul" -> Mr Paul) and ranks the candidates. */
(function () {
  'use strict';
  const STOP = new Set(['my', 'the', 'a', 'to', 'for', 'please', 'contact', 'number', 'phone', 'mobile', 'cell', 'on', 'speaker', 'speakerphone', 'and', 'now']);
  const GROUPS = [
    ['mum', 'mom', 'mummy', 'mommy', 'mama', 'mother', 'mam', 'mommie', 'mumsy'],
    ['dad', 'daddy', 'papa', 'pops', 'father', 'dada'],
    ['bro', 'brother', 'brotha'], ['sis', 'sister', 'sista'],
    ['aunty', 'auntie', 'aunt', 'anty'], ['uncle', 'unc', 'uncel'],
    ['grandma', 'granny', 'grandmother', 'nana', 'gran'], ['grandpa', 'grandfather', 'granddad', 'grandad'],
    ['wife', 'wifey'], ['husband', 'hubby'], ['boss', 'oga'],
    ['mr', 'mister'], ['mrs', 'missus', 'misses'], ['dr', 'doctor'], ['prof', 'professor'], ['pastor', 'pst'], ['engr', 'engineer'], ['barr', 'barrister'],
  ];
  const ALIAS = {}; GROUPS.forEach((g, i) => g.forEach(w => { ALIAS[w] = i; }));

  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const tokens = s => norm(s).split(' ').filter(Boolean);

  /* a compact metaphone-style sound key */
  function phon(word) {
    let w = String(word).toLowerCase().replace(/[^a-z]/g, ''); if (!w) return '';
    w = w.replace(/^(kn|gn|pn|wr)/, 'n').replace(/^x/, 's').replace(/^wh/, 'w').replace(/^ph/, 'f').replace(/^(ae)/, 'e')
      .replace(/mb$/, 'm').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/dg/g, 'j').replace(/gh/g, '')
      .replace(/tch/g, 'x').replace(/sch/g, 'sk').replace(/sh/g, 'x').replace(/ch/g, 'x').replace(/th/g, 't')
      .replace(/tion/g, 'xn').replace(/c(?=[eiy])/g, 's').replace(/g(?=[eiy])/g, 'j')
      .replace(/c/g, 'k').replace(/q/g, 'k').replace(/z/g, 's').replace(/v/g, 'f').replace(/x(?=[^aeiou]|$)/g, 'x');
    let out = '';
    for (let i = 0; i < w.length; i++) {
      const c = w[i], v = 'aeiouy'.includes(c);
      if (i === 0) { out += v ? (c === 'y' ? 'y' : 'a') : c; continue; }      // first vowel kept as one class
      if (v || c === 'h' || c === 'w') continue;
      if (c === out[out.length - 1]) continue;
      out += c;
    }
    return out.replace(/^y$/, 'a');
  }

  /* Damerau-Levenshtein */
  function lev(a, b) {
    const al = a.length, bl = b.length; if (!al) return bl; if (!bl) return al;
    const d = []; for (let i = 0; i <= al; i++) d[i] = [i]; for (let j = 1; j <= bl; j++) d[0][j] = j;
    for (let i = 1; i <= al; i++) for (let j = 1; j <= bl; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[al][bl];
  }
  function jw(a, b) {
    if (a === b) return 1; const al = a.length, bl = b.length; if (!al || !bl) return 0;
    const md = Math.max(0, Math.floor(Math.max(al, bl) / 2) - 1), am = [], bm = []; let m = 0;
    for (let i = 0; i < al; i++) { const lo = Math.max(0, i - md), hi = Math.min(bl - 1, i + md); for (let j = lo; j <= hi; j++) { if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; } } }
    if (!m) return 0; let t = 0, k = 0; for (let i = 0; i < al; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
    const j0 = (m / al + m / bl + (m - t / 2) / m) / 3; let p = 0; while (p < 4 && a[p] && a[p] === b[p]) p++; return j0 + p * .1 * (1 - j0);
  }
  const ratio = (a, b) => { const L = Math.max(a.length, b.length); return L ? 1 - lev(a, b) / L : 0; };

  /* similarity of one spoken word to one name word (0..1) */
  function sim(a, b) {
    if (a === b) return 1;
    if (ALIAS[a] !== undefined && ALIAS[a] === ALIAS[b]) return .98;
    let best = 0; const la = a.length, lb = b.length;
    if (la >= 3 && lb > la && b.startsWith(a)) best = Math.max(best, .86 + .1 * (la / lb));          // "chi" -> "chidi"
    if (lb >= 3 && la > lb && a.startsWith(b)) best = Math.max(best, .72 + .08 * (lb / la));          // "chidiebere" -> saved "chidi"
    if (la >= 4 && lb >= 4 && (a.includes(b) || b.includes(a))) best = Math.max(best, .78);
    const pa = phon(a), pb = phon(b);
    const sameStart = a[0] === b[0] || (!'aeiou'.includes(a[0]) && !'aeiou'.includes(b[0]) && pa[0] === pb[0]);
    if (pa && pa === pb && sameStart && Math.min(la, lb) >= 2) best = Math.max(best, Math.min(la, lb) >= 3 ? .93 : .8);   // sounds the same
    const j = jw(a, b); if (j >= .86 && Math.max(la, lb) >= 3 && Math.min(la, lb) / Math.max(la, lb) >= .75) best = Math.max(best, j * .96);
    const r = ratio(a, b); if (r >= .6 && Math.max(la, lb) >= 3) best = Math.max(best, r * .94);
    if (sameStart && pa && pb && Math.max(pa.length, pb.length) >= 3) { const pr = ratio(pa, pb); if (pr >= .75) best = Math.max(best, pr * .9); }
    return best;
  }

  /* score a spoken query against one saved name */
  function score(qTokens, name) {
    const nt = tokens(name); if (!nt.length || !qTokens.length) return 0;
    const full = norm(name); const qj = qTokens.join('');
    if (qTokens.join(' ') === full) return 1;
    // best one-to-one pairing of query words to name words
    const pairs = []; qTokens.forEach((q, qi) => nt.forEach((n, ni) => pairs.push([sim(q, n), qi, ni])));
    pairs.sort((x, y) => y[0] - x[0]); const uq = new Set(), un = new Set(); let sum = 0;
    for (const [s, qi, ni] of pairs) { if (uq.has(qi) || un.has(ni) || s <= 0) continue; uq.add(qi); un.add(ni); sum += s; }
    let sc = sum / qTokens.length;
    // spoken words may be one saved word ("if any" = "ifeanyi") or the reverse ("ada obi" = "adaobi")
    const nj = nt.join('');
    if (qTokens.length > 1 || nt.length > 1) {
      const s2 = sim(qj, nj); if (s2 > sc) sc = s2 * .97;
      if (qTokens.length > 1) {                                   // "if any" -> "ifeanyi", "olu seun" -> "oluwaseun"
        const cands = nt.slice(); for (let i = 0; i + 1 < nt.length; i++) cands.push(nt[i] + nt[i + 1]);
        for (const cd of cands) {
          const pj = phon(qj), pc = phon(cd); let v = 0;
          if (pj && pj === pc && qj[0] === cd[0] && qj.length >= 4) v = .9; else { const r2 = ratio(qj, cd); if (r2 >= .8) v = r2 * .94; }
          if (v > sc) sc = v;
        }
      }
    }
    if (qTokens.length === 1 && nt.length > 1) sc *= nt.length > 2 ? .985 : 1;                       // slight preference for short names on a one-word query
    return Math.min(1, sc);
  }

  /* contacts: [{n:'Name', p:[...], ...}]  ->  ranked [{c, s}] best first */
  function rank(query, contacts, minScore) {
    const q = tokens(query).filter(t => !STOP.has(t)); if (!q.length) return [];
    const out = []; (contacts || []).forEach(c => { const s = score(q, c.n || ''); if (s >= (minScore || .5)) out.push({ c, s }); });
    out.sort((a, b) => b.s - a.s || (a.c.n || '').length - (b.c.n || '').length); return out;
  }

  /* decide what to do: {act:'call'|'ask'|'none', list} */
  function decide(query, contacts) {
    const r = rank(query, contacts, .6); if (!r.length || r[0].s < .65) return { act: 'none', list: [] };
    const top = r[0].s, second = r[1] ? r[1].s : 0, margin = top - second;
    if (top >= .97 && margin >= .03) return { act: 'call', list: [r[0]] };
    if (top >= .9 && margin >= .07) return { act: 'call', list: [r[0]] };
    if (top >= .85 && margin >= .12) return { act: 'call', list: [r[0]] };
    const list = r.filter(x => x.s >= Math.max(.65, top - .15)).slice(0, 4);
    return list.length ? { act: 'ask', list } : { act: 'none', list: [] };
  }

  const api = { norm, tokens, phon, sim, score, rank, decide, STOP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.NFuzzy = api;
})();
