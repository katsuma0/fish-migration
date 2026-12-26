/* Reads season wording from the Ontario Fishing Regulations Summary, such as
   "January 1 to March 1 and second Saturday in May to December 31", for a given year.
   Shared by index.html and the tests. Days run 1 to 365, as in model.js. */
(function (root) {
  const MON = 'january february march april may june july august september october november december'.split(' ');
  const DOW = 'sunday monday tuesday wednesday thursday friday saturday'.split(' '), NTH = { first: 1, second: 2, third: 3, fourth: 4 };
  const MS = 864e5, doy = (y, t) => { const d = new Date(t); return Math.round((Date.UTC(2001, d.getUTCMonth(), d.getUTCMonth() === 1 ? Math.min(28, d.getUTCDate()) : d.getUTCDate()) - Date.UTC(2001, 0, 1)) / MS) + 1; };
  const nth = (y, m, dow, n) => { const f = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (dow - f + 7) % 7 + 7 * (n - 1)); };
  function point(s, y) {
    s = s.toLowerCase().replace(/\bthe\b/g, '').replace(/\s+/g, ' ').trim(); let m;
    if (m = s.match(/^(\w+)day (before|after) (.+)$/)) {
      const t = raw(m[3], y), w = DOW.indexOf(m[1] + 'day'); if (t == null || w < 0) return null;
      const k = new Date(t).getUTCDay(), step = m[2] === 'before' ? -((k - w + 7) % 7 || 7) : (w - k + 7) % 7 || 7; return doy(y, t + step * MS);
    }
    const t = raw(s, y); return t == null ? null : doy(y, t);
  }
  function raw(s, y) {
    let m; s = s.trim();
    if (s === 'labour day') return nth(y, 8, 1, 1);
    if (/^last day (in|of) february$/.test(s)) return Date.UTC(y, 1, 28);
    if ((m = s.match(/^(first|second|third|fourth) (\w+) (?:in|of) (\w+)$/)) && DOW.includes(m[2]) && MON.includes(m[3])) return nth(y, MON.indexOf(m[3]), DOW.indexOf(m[2]), NTH[m[1]]);
    if ((m = s.match(/^(\w+) (\d+)$/)) && MON.includes(m[1])) return Date.UTC(y, MON.indexOf(m[1]), +m[2]);
    return null;
  }
  /* -> [[from, to], ...] in days, [] when closed all year, null when the wording is not understood */
  const memo = new Map();
  function ranges(text, y) { const k = y + text; if (!memo.has(k)) memo.set(k, read(text, y)); return memo.get(k); }
  function read(text, y) {
    const s = text.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^closed/.test(s)) return [];
    if (/^(open )?all year/.test(s)) return [[1, 365]];
    const out = [];
    for (const part of s.replace(/^(open )?from /, '').split(/ and (?:from )?(?=[^,]* to )/)) {
      const m = part.match(/^(.+?) to (.+)$/), a = m && point(m[1], y), b = m && point(m[2], y);
      if (a == null || b == null) return null;
      out.push(...(a <= b ? [[a, b]] : [[a, 365], [1, b]]));
    }
    return out.sort((p, q) => p[0] - q[0]);
  }
  const open = (r, d) => !!r && r.some(([a, b]) => d >= a && d <= b);

  /* Zone season plus this water's own rules on one date.
     s: 'open', 'part' (only some stretches open, or some closed), 'closed' or 'unknown'. rules: the ones that apply to this fish. */
  function check(w, id, F, day, y) {
    const text = F.regs[w.fmz]?.[id], rules = (w.rules || []).filter(r => !r.sp || r.sp.includes(id)).map(r => r.k === 'other' ? r : { ...r, on: open(ranges(r.t, y), day) });
    const whole = rules.find(r => r.k === 'own' && r.all), use = whole ? whole.t : text, r = use ? ranges(use, y) : null;
    const base = open(r, day), shut = rules.filter(q => q.k === 'closed' && q.on);
    let s = r == null ? 'unknown' : base ? 'open' : 'closed';
    if (shut.some(q => q.all)) s = 'closed';
    else if (s === 'closed' && rules.some(q => (q.k === 'extra' || q.k === 'own') && q.on)) s = 'part';
    else if (s === 'open' && (rules.some(q => q.k === 'own' && !q.on) || w.kind === 'river' && shut.some(q => !/^all year/.test(q.t)))) s = 'part'; // small year-round sanctuaries are listed, not flagged
    return { s, text: use, rules, shut };
  }
  root.FishSeasons = { ranges, open, check, point };
})(typeof window === 'undefined' ? globalThis : window);
