/* Turns a water's temperature curve and a species' rules into dated phases.
   Shared by index.html and test/model.test.js. Days run 1 to 365. */
(function (root) {
  const D = 365, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mdToDay = s => { const [m, d] = s.split('-').map(Number); return Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 864e5) + 1; };

  /* Average daily temperature. which: 'open' = Great Lake surface average, 'bay' = river mouth or shallow bay. */
  const memo = new Map();
  function curve(w, F, off = 0, which = 'open') {
    const key = w.id + off + which;
    if (!memo.has(key)) { if (memo.size > 800) memo.clear(); memo.set(key, build(w, F, off, which)); }
    return memo.get(key);
  }
  function build(w, F, off, which) {
    const gl = w.gl && (which === 'open' || !w.c) ? F.lakes[w.gl].mean : null;
    return Array.from({ length: D }, (_, i) => {
      const a = 2 * Math.PI * (i + 1) / D;
      const t = gl ? gl[i] : w.c[0] + w.c[1] * Math.cos(a) + w.c[2] * Math.sin(a) + w.c[3] * Math.cos(2 * a) + w.c[4] * Math.sin(2 * a);
      return Math.max(0, t + off);
    });
  }
  const top = T => T.indexOf(Math.max(...T)) + 1;
  /* last day before midsummer that is still colder than x, plus one */
  function rise(T, x) { const p = top(T); if (T[p - 1] < x) return null; let d = p; while (d > 1 && T[d - 2] >= x) d--; return d; }
  /* first day after midsummer that is colder than x */
  function fall(T, x) { const p = top(T); if (T[p - 1] < x) return null; let d = p; while (d <= D && T[d - 1] >= x) d++; return d > D ? null : d; }

  const bayFish = s => s.regime !== 'coldwater' || s.id === 'brook';
  const curveFor = (s, w, F, off) => curve(w, F, off, bayFish(s) ? 'bay' : 'open');

  /* -> [{k:'run'|'spawn'|'feed'|'winter', a, b, peak?, note?}] */
  function phases(s, w, F, off = 0) {
    const T = curveFor(s, w, F, off), out = [], river = w.kind === 'river';
    const north = w.fmz <= 11, [lo, hi] = s.spawn, max = Math.max(...T);
    const add = (k, a, b, x) => { a = clamp(Math.round(a), 1, D); b = clamp(Math.round(b), 1, D); if (b >= a) out.push({ k, a, b, ...x }); };
    const mnr = s[north ? 'north' : 'south'], c0 = mnr ? Math.min(s.clip[0], mdToDay(mnr)) : s.clip[0], c1 = s.clip[1];
    let a, b;
    if (s.dir === 'spring' || s.dir === 'winter') {
      if (s.dir === 'winter') { a = c0; b = rise(T, hi); b = b ? Math.min(b, c1) : c1; }
      else {
        a = rise(T, lo); if (a == null || a > c1 + 30) a = null;
        else { a = Math.max(a, c0); b = rise(T, hi) ?? c1; b = a > c1 - 10 ? a + 14 : clamp(b, a + 10, c1); }
      }
    } else {
      a = fall(T, hi) ?? (max < hi ? c0 : null);
      if (a != null) { a = Math.max(a, c0); b = fall(T, lo) ?? c1; b = a > c1 - 10 ? Math.min(D, a + 14) : clamp(b, a + 10, c1); }
    }
    const spawns = a != null && !(s.riverOnly && !river);
    if (spawns) add('spawn', a, b);

    /* upstream runs */
    if (river && a != null && (s.move != null || s.startDate)) {
      let r = s.startDate ? mdToDay(s.startDate) : s.dir === 'spring' ? rise(T, s.move) : (max < s.move ? a - s.lead : fall(T, s.move));
      r = clamp(r ?? a - s.lead, a - s.lead, a - 5);
      const wait = s.earliest && r < mdToDay(s.earliest);
      if (wait) r = Math.min(mdToDay(s.earliest), a - 5); // cold creeks never pass the trigger, but fish still wait for late summer
      const pk = { rainbow: 5.5, chinook: 15.5, coho: 14.5 }[s.id];
      const p = pk && (s.dir === 'spring' ? rise(T, pk) : fall(T, pk));
      add('run', r, (a + b) / 2, p && !wait ? { peak: p } : {});
      if (s.fallMove && w.region !== 'Lake Superior') {
        const f = fall(T, s.fallMove), e = fall(T, s.move) ?? D;
        if (f) { add('run', f, e, { note: 'fall' }); add('winter', e + 1, D, { note: 'hold' }); if (r > 1) add('winter', 1, r - 1, { note: 'hold' }); }
      }
    }

    /* best feeding water */
    if (s.pref && !s.nofeed && !(s.riverOnly && river)) {
      const p0 = Math.min(s.pref[0], max - 2), below = p0 < s.pref[0];
      const up = rise(T, p0), dn = fall(T, p0) ?? D + 1;
      if (up) {
        const hot = max > s.pref[1] + 0.5, u2 = hot && rise(T, s.pref[1] + 0.5), d2 = hot && fall(T, s.pref[1] + 0.5);
        if (!hot || !bayFish(s) && w.deep) add('feed', up, dn - 1, below ? { note: 'below' } : hot ? { note: 'deep', from: u2, to: d2 } : {});
        else { add('feed', up, u2 - 1); add('feed', d2, dn - 1); }
      }
    }

    /* under the ice */
    if (s.ice && !river && !(w.gl && !w.c && !bayFish(s))) {
      const Tb = curve(w, F, off, 'bay'), r = rise(Tb, 2.5), f = fall(Tb, 2.5);
      if (r > 1) add('winter', 1, r - 1, { note: 'ice' });
      if (f) add('winter', f, D, { note: 'ice' });
    }
    return out.sort((p, q) => p.a - q.a);
  }
  const at = (ph, d) => ph.filter(p => d >= p.a && d <= p.b);
  /* what the map shows when several things happen at once */
  const ORDER = ['run', 'spawn', 'feed', 'winter'];
  const lead = ph => ORDER.find(k => ph.some(p => p.k === k)) || null;

  root.FishModel = { curve, curveFor, phases, at, lead, rise, fall, mdToDay, bayFish, ORDER, D };
})(typeof window === 'undefined' ? globalThis : window);
