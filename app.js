/* Page logic: one state object, one render(). Data: data/fish.js (FISH), data/geo.js (GEO). Rules: model.js, seasons.js. Drawings: art.js. */
{
const $ = id => document.getElementById(id), M = FishModel, Q = FishSeasons, A = FishArt, D = 365;
const SP = FISH.species, S = Object.fromEntries(SP.map(s => [s.id, s]));
const WA = FISH.waters, W = Object.fromEntries(WA.map(w => [w.id, w]));
const NAME = { run: 'Moving upstream', spawn: 'Spawning', feed: 'Feeding well', winter: 'Under ice or holding' };
const WHY = { run: 'Leaving the lake and swimming up to spawn', spawn: 'Water is right for laying eggs', feed: 'Water is in the range they like best', winter: 'Under the ice, or resting in deep river pools' };
const GROUPS = [['Salmon and trout', 'rainbow chinook coho pink atlantic brown brook laketrout whitefish cisco'], ['Walleye, perch and pike', 'walleye sauger perch pike musky'],
  ['Bass and panfish', 'smallmouth largemouth crappie bluegill whitebass'], ['Others', 'catfish burbot smelt sturgeon']].map(([n, l]) => [n, l.split(' ')]);
const ORD = GROUPS.flatMap(g => g[1]), TABS = ['map', 'calendar', 'fish', 'water', 'about'];
const SEA = { open: 'Season open', part: 'Partly open', closed: 'Closed', unknown: 'No season listed' };
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), MONTH = 'January February March April May June July August September October November December'.split(' '), M1 = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];

const fmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dn = d => fmt.format(new Date(Date.UTC(2001, 0, ((d - 1 + D) % D) + 1))).replace('.', '');
const span = p => `${dn(p.a)} to ${dn(p.b)}`;
const toDay = (m, d) => Math.round((Date.UTC(2001, m, m === 1 ? Math.min(28, d) : d) - Date.UTC(2001, 0, 1)) / 864e5) + 1;
const n = new Date(), YEAR = n.getFullYear(), TODAY = toDay(n.getMonth(), n.getDate());
const join = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
const list = (a, max = 4) => a.length <= max + 1 ? join(a) : a.slice(0, max).join(', ') + ` and ${a.length - max} more`;
const many = (k, one, more = one + 's') => `${k} ${k === 1 ? one : more}`;
const cap = s => s[0].toUpperCase() + s.slice(1), low = s => /^(Chinook|Atlantic)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
const the = w => (/ River/.test(w.name) ? 'the ' : '') + w.name, shortName = w => w.name.replace(/ (River|Creek|Brook)(?= |$)/, '');
const nice = id => S[id].short + (['pink', 'atlantic'].includes(id) ? ' salmon' : '');
const lic = t => t.replace(/\bS ?- ?0,? and C ?- ?0\b/g, 'none may be kept').replace(/\bS ?- ?(\d+)/g, 'sport licence $1').replace(/\bC ?- ?(\d+)/g, 'conservation licence $1').replace(/ — /g, ': ');
const dot = k => `<i class="k ${k}"></i>`;

/* ---------- state ---------- */
const st = { tab: 'map', sp: '', wa: '', area: 'south', shift: 0, day: TODAY, y: 0, open: false, month: 0 };
try { const o = JSON.parse(localStorage.getItem('fishrun') || '{}'), a = o.area || o.vw; if (GEO.views[a] || GEO.cities.some(c => 'c:' + c[0] === a)) st.area = a; } catch {}
const save = () => { try { localStorage.setItem('fishrun', JSON.stringify({ area: st.area })); } catch {} };
/* a day already past belongs to next year, so season dates fall on the right weekday */
const year = () => st.y || (st.day >= TODAY ? YEAR : YEAR + 1);

/* ---------- where: an area of the province, or 100 km around a town ---------- */
const pts = s => s.split('M').filter(Boolean).flatMap(q => { const v = q.match(/-?\d+/g).map(Number), abs = q.includes('L'), o = [[v[0], v[1]]]; for (let i = 2; i < v.length; i += 2) { const p = o[o.length - 1]; o.push(abs ? [v[i], v[i + 1]] : [p[0] + v[i], p[1] + v[i + 1]]); } return o; });
const TRACK = Object.fromEntries(Object.entries(GEO.tracks).map(([k, s]) => { const p = pts(s), l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return [k, { p, l, len: l[l.length - 1] }]; }));
const shore = w => { let p = pts(GEO.great[w.gl]); if (w.gl === 'h') { const o = W[w.id === 'huron' ? 'georgian' : 'huron']; p = p.filter(q => Math.hypot(q[0] - w.x, q[1] - w.y) < Math.hypot(q[0] - o.x, q[1] - o.y)); } return p; };
const PTS = Object.fromEntries(WA.map(w => [w.id, w.gl ? shore(w) : TRACK[w.id]?.p || [[w.x, w.y]]]));
const city = () => st.area.startsWith('c:') ? GEO.cities.find(c => c[0] === st.area.slice(2)) : null;
let AREA = new Set(), LISTED = [];
function setArea() {
  const c = city(), v = GEO.views[st.area];
  AREA = new Set(WA.filter(w => c ? PTS[w.id].some(p => Math.hypot(p[0] - c[1], p[1] - c[2]) <= 1000) : st.area === 'all' || w.x >= v[0] && w.x <= v[2] && w.y >= v[1] && w.y <= v[3]).map(w => w.id));
}
const areaName = () => city() ? `Within 100 km of ${city()[0]}` : VIEWS.find(v => v[0] === st.area)[1];
const VIEWS = [['south', 'Southern Ontario'], ['ontario', 'Lake Ontario rivers'], ['erie', 'Lake Erie and St. Clair'], ['huron', 'Lake Huron and Georgian Bay'], ['east', 'Eastern Ontario'], ['superior', 'Lake Superior'], ['northwest', 'Northwest'], ['all', 'All of Ontario']];

/* ---------- phases, statuses and seasons ---------- */
let PH = {}, NOW = {};
function recompute() { PH = {}; for (const w of WA) { PH[w.id] = {}; for (const id of w.sp) PH[w.id][id] = M.phases(S[id], w, FISH, st.shift); } }
const tempAt = (w, d = st.day, which) => M.curve(w, FISH, st.shift, which)[d - 1];
const sea = (w, id, d = st.day) => Q.check(w, id, FISH, d, year());
const START = { run: 'Run starts', spawn: 'Spawning starts', feed: 'Feeds well from' };
/* what one fish is doing in one water: k = phase, t = words, r = rank for sorting (lower is more happening) */
function status(w, id, d = st.day) {
  const ph = PH[w.id][id], now = M.at(ph, d), k = M.lead(now), p = now.find(q => q.k === k);
  if (k === 'run') {
    if (p.note === 'fall') return { k, p, t: 'Fall run under way', r: 1.5 };
    const f = (d - p.a) / Math.max(1, p.b - p.a);
    if (p.peak ? Math.abs(d - p.peak) <= 6 : f > .3 && f < .65) return { k, p, t: 'Peak of the run', r: 0 };
    return (p.peak ? d < p.peak : f <= .3) ? { k, p, t: f < .15 ? 'Run just starting' : 'Run building', r: 1 } : { k, p, t: 'Run tapering off', r: 2 };
  }
  if (k === 'spawn') return { k, p, t: 'Spawning', r: 3 };
  if (k === 'feed') return { k, p, t: p.note === 'deep' && d >= p.from && d <= p.to ? 'Feeding deep, below the warm layer' : 'Feeding well', r: 4 };
  if (k === 'winter') return { k, p, t: p.note === 'hold' ? 'Holding in deep pools' : 'Under the ice', r: 5 };
  const nx = ph.filter(q => q.k !== 'winter').map(q => [(q.a - d + D) % D, q]).sort((a, b) => a[0] - b[0])[0];
  return nx ? { k: null, p: nx[1], n: nx[0], t: nx[0] > 60 ? `Quiet until ${dn(nx[1].a)}` : nx[1].k === 'feed' ? `Feeds well in ${many(nx[0], 'day')}` : `${START[nx[1].k]} in ${many(nx[0], 'day')}`, r: 6 + nx[0] / 400 } : { k: null, t: 'Quiet', r: 8 };
}
function pairs() {
  NOW = {}; LISTED = [];
  for (const w of WA) if (AREA.has(w.id)) { NOW[w.id] = {}; for (const id of w.sp) { const s = status(w, id); s.w = w; s.id = id; s.off = st.open && sea(w, id).s === 'closed'; NOW[w.id][id] = s; if (!s.off) LISTED.push(s); } }
}
const stateOf = w => {
  if (!NOW[w.id]) return 'out';
  const a = Object.values(NOW[w.id]).filter(s => !s.off && (!st.sp || s.id === st.sp));
  return a.length ? M.ORDER.find(k => a.some(s => s.k === k)) || null : 'none';
};

/* ---------- colours for canvas ---------- */
let C = {};
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.append(probe);
const rgb = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
const nums = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
function readColours() { for (const v of ['bg', 'ink', 'soft', 'run', 'spawn', 'feed', 'winter', 'land', 'land2', 'lake', 'river', 'cold', 'warm', 'city']) C[v] = rgb(v); }
const mix = (a, b, t) => { const x = nums(a), y = nums(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };

/* ---------- map ---------- */
const cv = $('map'), cx = cv.getContext('2d'), fxc = $('fx'), fx = fxc.getContext('2d'), $L = document.querySelector('.legend');
const P = { ontario: new Path2D(GEO.ontario), other: new Path2D(GEO.other), lakes: new Path2D(GEO.lakes), rivers: new Path2D(GEO.rivers) };
const GREAT = Object.entries(GEO.great).map(([g, p]) => [g, new Path2D(p)]);
const WP = Object.fromEntries(Object.entries(GEO.waters).map(([k, [l, p]]) => [k, [new Path2D(l), new Path2D(p)]]));
let view = { x: 0, y: 0, k: 1 }, vw = 0, vh = 0, dots = [];
const sx = x => (x - view.x) * view.k, sy = y => (y - view.y) * view.k;
function fitView() {
  const c = city(), [x0, y0, x1, y1] = c ? [c[1] - 1060, c[2] - 1060, c[1] + 1060, c[2] + 1060] : GEO.views[st.area], k = Math.min(vw / (x1 - x0), vh / (y1 - y0)) / 1.03;
  view = { k, x: (x0 + x1) / 2 - vw / 2 / k, y: (y0 + y1) / 2 - vh / 2 / k };
}
function zoomAt(f, px = vw / 2, py = vh / 2) { const k = Math.max(.02, Math.min(1.2, view.k * f)); view.x += px / view.k - px / k; view.y += py / view.k - py / k; view.k = k; draw(); }
let queued = 0, LAB = [];
const draw = () => { if (!queued) queued = requestAnimationFrame(paint); };
const RANK = { out: -1, none: 0, null: 1, winter: 2, feed: 3, spawn: 4, run: 5 };
let STT = {};
function paint() {
  queued = 0; if (!vw || st.tab !== 'map') return;
  const dpr = Math.min(2, devicePixelRatio || 1), k = view.k, px = 1 / k, c = city();
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = C.lake; cx.fillRect(0, 0, cv.width, cv.height);
  cx.setTransform(k * dpr, 0, 0, k * dpr, -view.x * k * dpr, -view.y * k * dpr);
  cx.lineJoin = cx.lineCap = 'round';
  cx.fillStyle = C.land2; cx.fill(P.other); cx.fillStyle = C.land; cx.fill(P.ontario);
  /* each Great Lake is tinted by its own surface temperature */
  const T = Object.fromEntries(Object.keys(FISH.lakes).map(g => [g, Math.max(0, FISH.lakes[g].mean[st.day - 1] + st.shift)]));
  for (const [g, p] of GREAT) { cx.fillStyle = g in T ? mix(C.cold, C.warm, Math.min(1, T[g] / 25)) : C.lake; cx.fill(p, 'evenodd'); }
  cx.fillStyle = C.lake; cx.fill(P.lakes, 'evenodd');
  cx.strokeStyle = C.river; cx.lineWidth = .7 * px; cx.stroke(P.rivers);
  const wide = Math.max(2.4, Math.min(5, 2 + k * 18)), live = s => RANK[s] > 1;
  STT = Object.fromEntries(WA.map(w => [w.id, stateOf(w)]));
  const rivers = WA.filter(w => w.kind === 'river').sort((a, b) => RANK[STT[a.id]] - RANK[STT[b.id]]);
  for (const w of rivers) {
    const s = STT[w.id], [l, p] = WP[w.id], col = live(s) ? C[s] : C.river, lw = live(s) ? wide : 1.5;
    if (w.id === st.wa) { cx.strokeStyle = C.ink; cx.lineWidth = (lw + 4) * px; cx.stroke(l); cx.stroke(p); }
    cx.strokeStyle = cx.fillStyle = col; cx.lineWidth = lw * px; cx.stroke(l); cx.stroke(p); cx.fill(p);
  }
  if (c) { /* fade what is outside the 100 km circle */
    cx.beginPath(); cx.rect(view.x, view.y, vw / k, vh / k); cx.moveTo(c[1] + 1000, c[2]); cx.arc(c[1], c[2], 1000, 0, 2 * Math.PI, true); cx.globalAlpha = .55; cx.fillStyle = C.bg; cx.fill('evenodd'); cx.globalAlpha = 1;
    cx.beginPath(); cx.arc(c[1], c[2], 1000, 0, 2 * Math.PI); cx.strokeStyle = C.ink; cx.lineWidth = 1.5 * px; cx.setLineDash([6 * px, 6 * px]); cx.stroke(); cx.setLineDash([]);
  }
  /* markers and labels, in screen pixels */
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); dots = []; LAB = [];
  const boxes = [], used = (x, y, a, b) => boxes.some(q => x < q[2] && a > q[0] && y < q[3] && b > q[1]), inside = (x, y) => x > -20 && y > -20 && x < vw + 20 && y < vh + 20;
  for (const w of [...rivers, ...WA.filter(w => w.kind === 'lake')]) {
    const x = sx(w.x), y = sy(w.y), s = STT[w.id]; if (!inside(x, y) || s === 'out' && w.id !== st.wa) continue;
    const on = live(s), r = w.id === st.wa ? 9 : on ? 6 : 3.5;
    if (w.gl) { dots.push([x, y, w.id, 30]); continue; }
    cx.beginPath(); w.kind === 'lake' ? cx.roundRect(x - r, y - r, 2 * r, 2 * r, 2) : cx.arc(x, y, r, 0, 7);
    cx.fillStyle = on ? C[s] : C.river; cx.fill(); cx.lineWidth = w.id === st.wa ? 3 : 1.6; cx.strokeStyle = w.id === st.wa ? C.ink : C.bg; cx.stroke();
    dots.push([x, y, w.id, 20]); boxes.push([x - r, y - r, x + r, y + r]);
  }
  const F = '"Barlow Semi Condensed",Barlow,sans-serif';
  const text = (s, x, y, col, font, halo, align = 'left', force) => {
    cx.font = font; const wd = cx.measureText(s).width, x0 = align === 'center' ? x - wd / 2 : align === 'right' ? x - wd : x;
    if (x0 < 4 || x0 + wd > vw - 4 || y < 14 || y > vh - 4 || !force && used(x0 - 3, y - 13, x0 + wd + 3, y + 4)) return false;
    boxes.push([x0 - 3, y - 13, x0 + wd + 3, y + 4]); LAB.push([x0 - 8, y - 18, x0 + wd + 8, y + 9]);
    cx.lineWidth = 3.5; cx.strokeStyle = halo; cx.strokeText(s, x0, y); cx.fillStyle = col; cx.fillText(s, x0, y); return true;
  };
  if (getComputedStyle($L).position === 'absolute') boxes.push([0, vh - $L.offsetHeight - 14, $L.offsetWidth + 14, vh]);
  boxes.push([vw - 60, 0, vw, 112]);
  if (c) { const x = sx(c[1]), y = sy(c[2]); cx.fillStyle = C.ink; cx.beginPath(); cx.arc(x, y, 4.5, 0, 7); cx.fill(); text(c[0], x + 9, y + 5, C.ink, `700 16px ${F}`, C.bg); }
  for (const w of WA.filter(w => w.gl)) {
    const x = sx(w.x); let y = sy(w.y); if (!inside(x, y)) continue;
    const s = STT[w.id], t = T[w.gl], halo = mix(C.cold, C.warm, Math.min(1, t / 25)), ink = nums(halo)[1] > 140 ? '#0d2a32' : '#fff', small = vw < 520 || k < .035;
    const y0 = y, put = dy => text(w.name, x, y = y0 + dy, ink, `600 ${small ? 14 : 17}px ${F}`, halo, 'center');
    if ([0, 7, 14, -10].some(put)) {
      text(`${t.toFixed(0)} °C`, x, y + (small ? 16 : 19), ink, `600 ${small ? 13 : 15}px ${F}`, halo, 'center', true);
      if (live(s)) { cx.beginPath(); cx.roundRect(x - 13, y + (small ? 23 : 27), 26, 8, 4); cx.fillStyle = C[s]; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = C.bg; cx.stroke(); }
    }
  }
  const lab = WA.filter(w => !w.gl && (w.id === st.wa || RANK[STT[w.id]] > (k < .09 ? 1 : 0))).sort((a, b) => (b.id === st.wa) - (a.id === st.wa) || RANK[STT[b.id]] - RANK[STT[a.id]] || (b.kind === 'lake') - (a.kind === 'lake'));
  for (const w of lab) {
    const x = sx(w.x), y = sy(w.y); if (!inside(x, y)) continue;
    const f = `${w.id === st.wa ? 700 : 600} ${w.id === st.wa ? 17 : 14}px ${F}`, nm = k < .09 && w.id !== st.wa ? shortName(w) : w.name, o = w.id === st.wa ? 14 : 11;
    text(nm, x + o, y + 5, C.ink, f, C.land) || text(nm, x - o, y + 5, C.ink, f, C.land, 'right') || text(nm, x, y - o, C.ink, f, C.land, 'center') || text(nm, x, y + 21, C.ink, f, C.land, 'center');
  }
  for (const [nm, X, Y] of GEO.cities) {
    const x = sx(X), y = sy(Y); if (c && c[0] === nm || !inside(x, y) || used(x - 3, y - 3, x + 3, y + 3)) continue;
    if (text(nm, x + 6, y + 4, C.city, `500 13px ${F}`, C.land) || text(nm, x - 6, y + 4, C.city, `500 13px ${F}`, C.land, 'right')) { cx.fillStyle = C.city; cx.fillRect(x - 2, y - 2, 4, 4); }
  }
  swim(0);
}

/* small fish swimming up each river that has a run on */
const still = matchMedia('(prefers-reduced-motion:reduce)');
let swimT = 0, swimOn = true;
function swim(t) {
  const dpr = Math.min(2, devicePixelRatio || 1), k = view.k; if (t) swimT = t;
  fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, vw, vh); fx.lineJoin = 'round';
  const go = swimT / 1000 * 15; let left = 220;
  for (const w of WA) {
    const tr = TRACK[w.id]; if (STT[w.id] !== 'run' || !tr) continue;
    const len = tr.len * k, gap = Math.max(38, len / 14), cnt = Math.max(1, Math.floor(len / gap)); let j = 1;
    for (let i = 0; i < cnt && left > 0; i++) {
      const at = (cnt === 1 ? go % len : i * gap + go % gap) / k; if (at >= tr.len) break;
      while (j < tr.l.length - 1 && tr.l[j] < at) j++;
      const p = tr.p[j - 1], q = tr.p[j], f = (at - tr.l[j - 1]) / Math.max(1e-6, tr.l[j] - tr.l[j - 1]), x = sx(p[0] + (q[0] - p[0]) * f), y = sy(p[1] + (q[1] - p[1]) * f);
      if (x < -10 || y < -10 || x > vw + 10 || y > vh + 10 || LAB.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
      left--; const wag = still.matches ? 0 : Math.sin(swimT / 110 + i * 2) * .22;
      fx.save(); fx.translate(x, y); fx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]) + wag * .5);
      const sz = k > .1 ? 1.25 : k < .055 ? .72 : 1; fx.scale(sz, sz); fx.beginPath(); fx.moveTo(7, 0); fx.quadraticCurveTo(2, -4.2, -4, -.8); fx.lineTo(-8, -3.4 + wag * 6); fx.lineTo(-8, 3.4 + wag * 6); fx.lineTo(-4, .8); fx.quadraticCurveTo(2, 4.2, 7, 0); fx.closePath();
      fx.lineWidth = 2.4; fx.strokeStyle = C.run; fx.stroke(); fx.fillStyle = '#fff'; fx.fill(); fx.restore();
    }
  }
}
let lastT = 0;
const loop = t => { requestAnimationFrame(loop); if (st.tab !== 'map' || !swimOn || document.hidden || still.matches || t - lastT < 40) return; lastT = t; swim(t); };

function hit(px, py) {
  let best = null, bd = 1e9;
  for (const [x, y, id, r] of dots) { const d = Math.hypot(x - px, y - py); if (d < r && d < bd) { bd = d; best = id; } }
  if (best) return best;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.lineWidth = 14 / view.k;
  const X = px / view.k + view.x, Y = py / view.k + view.y;
  for (const w of WA) if (WP[w.id] && STT[w.id] !== 'out' && (cx.isPointInStroke(WP[w.id][0], X, Y) || cx.isPointInStroke(WP[w.id][1], X, Y) || cx.isPointInPath(WP[w.id][1], X, Y))) return w.id;
  return null;
}

/* ---------- tooltip ---------- */
const tip = $('tip');
function showTip(t, x, y) { tip.textContent = t; tip.style.display = 'block'; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 14)) + 'px'; tip.style.top = (y + r.height + 24 > innerHeight ? y - r.height - 12 : y + 16) + 'px'; }
const hideTip = () => { tip.style.display = 'none'; };
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-t]'); if (t) showTip(t.dataset.t, e.clientX, e.clientY); else if (e.target !== cv && !e.target.closest?.('.ch')) hideTip(); });
document.addEventListener('pointerdown', e => { const t = e.target.closest?.('[data-t]'); if (t) showTip(t.dataset.t, e.clientX, e.clientY); });
addEventListener('scroll', hideTip, { passive: true });
function waterTip(w) {
  const by = {}, a = Object.values(NOW[w.id] || {}).filter(s => !s.off && (!st.sp || s.id === st.sp));
  if (st.sp) return `${w.name}, ${tempAt(w).toFixed(0)} °C\n${a[0] ? a[0].t : `No ${low(nice(st.sp))} on record`}`;
  for (const s of a) if (s.k) (by[s.k] ??= []).push(nice(s.id));
  return `${w.name}, ${tempAt(w).toFixed(0)} °C\n` + (M.ORDER.filter(k => by[k]).map(k => `${NAME[k]}: ${list(by[k], 5)}`).join('\n') || 'Quiet on this date');
}

/* ---------- shared pieces ---------- */
const pc = v => (v / D * 100).toFixed(2);
const seg = (k, a, b, t, o = 1) => `<i class="${k}" style="left:${pc(a - 1)}%;width:${pc(b - a + 1)}%;opacity:${o}"${t ? ` data-t="${t}"` : ''}></i>`;
const mini = ph => `<span class="mini" aria-hidden="true">${ph.map(p => seg(p.k, p.a, p.b)).join('')}<u style="left:${pc(st.day - .5)}%"></u></span>`;
const tag = c => `<span class="tag ${c.s}">${SEA[c.s]}</span>`;
const words = p => p.k === 'run' ? (p.note === 'fall' ? 'Fall run' : 'Moving upstream') : p.k === 'feed' ? 'Feeding well' : p.k === 'spawn' ? 'Spawning' : p.note === 'hold' ? 'Holding in deep pools' : 'Under the ice';
const extra = p => [p.peak && `Busiest around ${dn(p.peak)}`, p.note === 'below' && 'Warmest water of the year, still cooler than it likes', p.note === 'deep' && p.from && `Deep, below the warm layer, ${dn(p.from)} to ${dn(p.to)}`].filter(Boolean).join('. ');
/* a year drawn as a clock: outer ring runs, middle spawning, inner feeding and winter */
function clock(ph, label) {
  const R = { run: 62, spawn: 51, feed: 40, winter: 40 }, xy = (d, r) => { const a = (d - 1) / D * 2 * Math.PI - Math.PI / 2; return `${(80 + r * Math.cos(a)).toFixed(1)} ${(80 + r * Math.sin(a)).toFixed(1)}`; };
  const arc = p => { const r = R[p.k], b = p.b + 1, full = b - p.a >= D; return `<path d="M${xy(p.a, r)}A${r} ${r} 0 ${b - p.a > D / 2 ? 1 : 0} 1 ${xy(full ? b - .5 : b, r)}" stroke="var(--${p.k})" stroke-width="9" fill="none" data-t="${words(p)}\n${span(p)}"/>`; };
  return `<svg class="clock" viewBox="0 0 160 160" role="img" aria-label="${label}">${[62, 51, 40].map(r => `<circle cx="80" cy="80" r="${r}" fill="none" stroke="var(--line)" stroke-width="9"/>`).join('')}${ph.map(arc).join('')}` +
    MON.map((m, i) => { const [x, y] = xy(M1[i] + 15, 75).split(' '); return `<text x="${x}" y="${+y + 4.5}">${m[0]}</text>`; }).join('') +
    `<path d="M${xy(st.day, 33)}L${xy(st.day, 66)}" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><text class="c" x="80" y="86">${dn(st.day)}</text></svg>`;
}
/* the fish's year as steps, with today marked */
function steps(s, w, ph) {
  const nx = ph.map(p => [(p.a - st.day + D) % D, p]).filter(p => p[0] > 0).sort((a, b) => a[0] - b[0])[0]?.[1], wrap = ph[0]?.k === 'winter' && ph[0].a === 1 && ph.at(-1).b === D && ph.at(-1).k === 'winter';
  const rows = wrap ? [...ph.slice(1, -1), { ...ph.at(-1), b: ph[0].b, wrap: 1 }] : ph;
  return `<ol class="steps">${rows.map(p => { const on = p.wrap ? st.day >= p.a || st.day <= p.b : st.day >= p.a && st.day <= p.b, left = (p.a - st.day + D) % D; return `<li class="${on ? 'now' : ''}" style="--c:var(--${p.k})"><b>${words(p)}</b><small>${span(p)}${!on && p === nx || p.wrap && !on && nx === ph.at(-1) ? `, in ${many(left, 'day')}` : ''}${extra(p) ? `. ${extra(p)}.` : ''}</small></li>`; }).join('')}</ol>`;
}
const jumps = v => v < .15 ? 'Rarely' : `About ${Math.max(1, Math.round(v * 10))} years in 10`;
const flowAt = (w, d = st.day) => { const f = w.flow, i = Math.min(72, Math.max(0, Math.round((d - 3) / 5))), v = f.q[i], r = f.q.filter(q => q < v).length / 73; return { v, up: f.up[i], w: r > .75 ? 'High time of year' : r < .25 ? 'Low time of year' : 'Middle of its range' }; };
const num = v => v >= 100 ? Math.round(v).toLocaleString('en-CA') : v >= 10 ? v.toFixed(0) : v.toFixed(1);

/* ---------- side panel ---------- */
let more = '';
const cut = (k, a, m = 5) => a.length > m + 1 && more !== k ? a.slice(0, m) : a;
const moreBtn = (k, a, m = 5) => a.length > m + 1 ? `<p style="margin-top:10px"><button class="plain" data-more="${more === k ? '' : k}">${more === k ? 'Show fewer' : `Show all ${a.length}`}</button></p>` : '';
const chips = () => { const c = [st.sp && `<button data-clear="sp" aria-label="Clear fish">${S[st.sp].name}</button>`, st.wa && `<button data-clear="wa" aria-label="Clear water">${W[st.wa].name}</button>`].filter(Boolean); return c.length ? `<div class="chips">${c.join('')}</div>` : ''; };
const zoneLink = w => `<a href="https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-${w.fmz}">zone ${w.fmz}</a>`;
const waterRow = s => `<button class="row n" data-wa="${s.w.id}"><b>${s.w.name}</b>${tag(sea(s.w, s.id))}<span class="st full">${s.k ? dot(s.k) : '<i class="kd"></i>'}${s.t}</span>${mini(PH[s.w.id][s.id])}</button>`;
const fishRow = s => `<button class="row" data-sp="${s.id}">${A.use(s.id)}<b>${S[s.id].name}</b>${tag(sea(s.w, s.id))}<span class="st" style="grid-column:2/-1">${s.k ? dot(s.k) : '<i class="kd"></i>'}${s.t}</span>${mini(PH[s.w.id][s.id])}</button>`;

function tiles(w) {
  const g = w.gl && FISH.lakes[w.gl], T = tempAt(w), f = w.flow && flowAt(w), last = g && g.now.length, dv = g && g.now[last - 1] - g.mean[last - 1];
  return `<div class="tiles"><div class="tile"><b>${T.toFixed(1)} °C</b><span>${g ? 'usual surface temperature' : 'usual water temperature'} on ${dn(st.day)}${w.est ? `, borrowed from ${w.est}` : g ? '' : `, give or take ${w.sd}`}</span></div>` +
    (f ? `<div class="tile"><b>${num(f.v)} m³/s</b><span>usual flow. ${f.w}.</span></div>` : g ? `<div class="tile"><b>${g.now[last - 1].toFixed(1)} °C</b><span>measured ${dn(last)}, ${g.year}. ${Math.abs(dv) < .15 ? 'Normal for the date' : `${Math.abs(dv).toFixed(1)} °C ${dv > 0 ? 'warmer' : 'colder'} than normal`}.</span></div>` : '') + '</div>' +
    (f ? `<p class="sm soft" style="margin-top:10px">${jumps(f.up)} the river jumps by half or more around this date. A rise often starts fish moving. <a href="https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=${w.flow.stn}">See today's level</a></p>` : '');
}
const meter = w => `<details class="meter"><summary>I took the temperature</summary><label for="rd"><input id="rd" type="number" inputmode="decimal" step="0.5" min="0" max="30" placeholder="°C"> <span>in the water today. Shifts the dates by up to 3 °C, good for the next few weeks.</span></label></details>`;
function rulesList(w, id) {
  const c = sea(w, id), by = new Map(); for (const r of c.rules) { if (!by.has(r.at)) by.set(r.at, []); by.get(r.at).push(r); }
  const say = r => r.k === 'closed' ? `<b>No fishing</b> ${/^all year/.test(r.t) ? r.t : 'from ' + r.t}${r.on ? ' (closed on this date)' : ''}` : r.k === 'other' ? lic(r.t) : `<b>${/^closed/.test(r.t) ? 'Closed' : 'Open'}</b> ${r.t.replace(/^(open|closed) /, '')}${r.on ? ' (open on this date)' : ''}`;
  return `<div class="grp"><h3>Season ${tag(c)}</h3><p style="font-size:15px;margin-top:6px">${c.text ? `${c.rules.some(r => r.k === 'own' && r.all) ? 'This lake' : `General rule for ${zoneLink(w)}`}: ${c.text}.` : `The ${zoneLink(w)} page lists no season for this fish.`}${c.s === 'part' ? ' Only some stretches are open on this date.' : c.s === 'open' && c.shut.length ? ' Some spots are closed on this date.' : ''}</p>
    ${by.size ? `<ul class="rules">${[...by].map(([at, r]) => `<li>${r.map(say).join('<br>')}<small>${at.replace(/ — /g, ', ')}</small></li>`).join('')}</ul>` : ''}<p style="margin-top:8px">Read by a program from the ${zoneLink(w)} page. Check it before you fish.</p></div>`;
}
function panel() {
  const w = W[st.wa], s = S[st.sp], el = $('panel'); let h = chips();
  if (w && s) {
    const has = w.sp.includes(s.id);
    if (!has) h += `<h2>No ${low(s.name)} on record in ${the(w)}</h2><p class="lead">Clear the fish or the water above to keep looking.</p>`;
    else {
      const x = status(w, s.id), ph = PH[w.id][s.id], T = tempAt(w, st.day, M.bayFish(s) ? 'bay' : 'open'), hot = s.regime === 'coldwater' && w.kind === 'river' && !s.riverOnly && T > 20;
      h += `<div class="hero"><div>${A.use(s.id)}<h2 style="margin-top:8px">${x.t}</h2></div>${clock(ph, `${s.name} through the year in ${w.name}`)}</div>
        <p class="lead">${s.move != null && w.kind === 'river' ? `${cap(low(nice(s.id)))} start up ${the(w)} once it ${s.dir === 'spring' ? 'warms' : 'cools'} past ${s.move} °C. On ${dn(st.day)} it is usually ${T.toFixed(1)} °C.` : `The water here is usually ${T.toFixed(1)} °C on ${dn(st.day)}. This fish spawns at ${s.spawn.join(' to ')} °C.`}${hot ? ' <b>That is too warm to release trout safely.</b>' : ''}</p>
        ${steps(s, w, ph)}${w.added.includes(s.id) ? '<p class="sm soft">Added by hand: this fish is not in the ministry survey list for this water.</p>' : ''}${rulesList(w, s.id)}`;
    }
  } else if (w) {
    const a = w.sp.map(id => ({ ...status(w, id), w, id })).filter(x => !(st.open && sea(w, x.id).s === 'closed')).sort((p, q) => p.r - q.r || ORD.indexOf(p.id) - ORD.indexOf(q.id));
    h += `<h2>${w.name}</h2><p class="sm soft">${w.region === w.name ? 'Great Lakes' : w.region}, fishing ${zoneLink(w)}</p>${tiles(w)}${meter(w)}<div class="grp"><h3>Fish here on ${dn(st.day)}</h3>${cut('w', a, 8).map(fishRow).join('')}${moreBtn('w', a, 8)}</div><p style="margin-top:14px"><a href="#" data-go="water">Temperature and flow charts</a></p>`;
  } else if (s) {
    const a = LISTED.filter(x => x.id === s.id).sort((p, q) => p.r - q.r || (p.p?.peak ?? 0) - (q.p?.peak ?? 0)), c = k => a.filter(x => x.k === k).length;
    const say = [c('run') && `moving upstream in ${many(c('run'), 'water')}`, c('spawn') && `spawning in ${c('spawn')}`, c('feed') && `feeding well in ${c('feed')}`, c('winter') && `under ice or holding in ${c('winter')}`].filter(Boolean);
    h += `<div class="hero"><div>${A.use(s.id)}</div>${clock(blend(s.id), `${s.name} through the year`)}</div><h2>${s.name}</h2><p class="lead">${say.length ? `On ${dn(st.day)}: ${join(say)}.` : a.length ? `Quiet here on ${dn(st.day)}. ${a[0].t.replace('Quiet until', 'Next change')} in ${the(a[0].w)}.` : `None on record or in season: ${low(areaName())}.`}</p>
      <p class="sm" style="margin-top:6px"><a href="#" data-go="fish">About this fish</a></p><div class="grp"><h3>Where to look, most active first</h3>${cut('s', a, 7).map(waterRow).join('')}${moreBtn('s', a, 7)}</div>`;
  } else {
    h += `<h2>${dn(st.day)}</h2><p class="sm soft">${areaName()}</p><p class="lead">${headline()}</p>`;
    for (const k of M.ORDER) {
      const by = {}; for (const x of LISTED) if (x.k === k) (by[x.id] ??= []).push(x);
      const rows = Object.entries(by).sort((p, q) => Math.min(...p[1].map(x => x.r)) - Math.min(...q[1].map(x => x.r)) || q[1].length - p[1].length); if (!rows.length) continue;
      const m = k === 'run' ? 8 : k === 'spawn' ? 5 : 3;
      h += `<div class="grp"><h3>${dot(k)}${NAME[k]}</h3><p>${WHY[k]}</p>${cut(k, rows, m).map(([id, xs]) => { xs.sort((p, q) => p.r - q.r); return `<button class="row" data-sp="${id}">${A.use(id)}<b>${S[id].name}</b><em>${many(xs.length, 'water')}</em><small style="grid-column:2/-1">${k === 'run' && xs[0].r === 0 ? `Peak now: ${list(xs.filter(x => x.r === 0).map(x => shortName(x.w)), 3)}` : list(xs.map(x => shortName(x.w)), 3)}</small></button>`; }).join('')}${moreBtn(k, rows, m)}</div>`;
    }
    const nx = nextUp(5);
    if (nx.length) h += `<div class="grp"><h3>Coming up</h3><p>The next fish to start moving upstream</p>${nx.map(([d, id, x]) => `<button class="row" data-sp="${id}" data-wa="${x.id}">${A.use(id)}<b>${S[id].name}</b><em>${dn(st.day + d)}</em><small style="grid-column:2/-1">${cap(the(x))} first, in ${many(d, 'day')}</small></button>`).join('')}</div>`;
  }
  el.innerHTML = h;
}
function nextUp(max) {
  const best = [], busy = new Set(LISTED.filter(x => x.k === 'run').map(x => x.id));
  for (const w of WA) if (AREA.has(w.id)) for (const id of w.sp) if (!busy.has(id)) for (const p of PH[w.id][id]) if (p.k === 'run') best.push([(p.a - st.day + D) % D || D, id, w]);
  const seen = new Set(); return best.sort((a, b) => a[0] - b[0]).filter(b => !seen.has(b[1]) && seen.add(b[1])).slice(0, max);
}
function headline() {
  const by = k => { const c = {}; for (const x of LISTED) if (x.k === k) c[x.id] = (c[x.id] || 0) + 1; return Object.keys(c).sort((a, b) => c[b] - c[a]).map(id => low(nice(id))); };
  const r = by('run'), s = by('spawn').filter(x => !r.includes(x)), f = by('feed'), out = [r.length && `${cap(list(r, 3))} are running.`, s.length && `${cap(list(s, 3))} are spawning.`, !r.length && !s.length && f.length && `No runs right now. ${cap(list(f, 4))} are feeding well.`].filter(Boolean);
  return out.join(' ') || 'A quiet date. Most fish are waiting for the water to change.';
}
/* one combined year for a fish across the chosen area: a phase counts when a third of waters are in it */
function blend(id) {
  const ws = WA.filter(w => w.sp.includes(id) && AREA.has(w.id)), use = ws.length ? ws : WA.filter(w => w.sp.includes(id)), out = [];
  for (const k of M.ORDER) { const c = Array(D + 2).fill(0); for (const w of use) for (let d = 1; d <= D; d++) if (PH[w.id][id].some(p => p.k === k && d >= p.a && d <= p.b)) c[d]++; const mx = Math.max(...c); if (!mx) continue; for (let a = 1; a <= D; a++) if (c[a] >= mx / 3) { let b = a; while (b < D && c[b + 1] >= mx / 3) b++; out.push({ k, a, b }); a = b; } }
  return out;
}

/* ---------- fish strip ---------- */
function strip() {
  const has = new Set(WA.filter(w => AREA.has(w.id)).flatMap(w => w.sp));
  $('strip').innerHTML = `<button class="all" data-pick="" aria-pressed="${!st.sp}"><b>All fish</b><span>${has.size} kinds</span></button>` + ORD.filter(id => has.has(id) || id === st.sp).map(id => `<button data-pick="${id}" aria-pressed="${id === st.sp}">${A.use(id)}<b>${S[id].short}</b><span id="z-${id}"></span></button>`).join('');
  stripText();
}
function stripText() {
  for (const id of ORD) { const el = $('z-' + id); if (!el) continue; const a = LISTED.filter(x => x.id === id && (!st.wa || x.w.id === st.wa)), k = M.ORDER.find(q => a.some(x => x.k === q)), c = a.filter(x => x.k === k), nx = a.sort((p, q) => p.r - q.r)[0];
    el.innerHTML = k ? `${dot(k).replace('"k ', '"kd ')}${k === 'run' ? (c.some(x => x.r === 0) ? 'Run at peak' : 'Running') : k === 'spawn' ? 'Spawning' : k === 'feed' ? 'Feeding well' : c.some(x => x.p.note === 'hold') ? 'Holding' : 'Under ice'}` : `<i class="kd"></i>${nx ? (nx.p ? `${nx.p.k === 'run' ? 'Runs' : nx.p.k === 'spawn' ? 'Spawns' : 'Feeds'} ${dn(nx.p.a)}` : 'Quiet') : st.open ? 'Closed' : 'Not here'}`; }
}

/* ---------- timeline ---------- */
let HI = [];
function histogram() {
  const run = Array(D + 1).fill(0), spawn = Array(D + 1).fill(0);
  for (const w of WA) if (st.wa ? st.wa === w.id : AREA.has(w.id)) for (const id of w.sp) if (!st.sp || id === st.sp) for (const p of PH[w.id][id]) if (p.k === 'run' || p.k === 'spawn') for (let d = p.a; d <= p.b; d++) (p.k === 'run' ? run : spawn)[d]++;
  HI = [run, spawn]; drawScrub();
}
function drawScrub() {
  const el = $('hist'), w = el.parentElement.clientWidth, H = 54, X = d => 8 + (d - 1) / (D - 1) * (w - 16), [run, spawn] = HI, top = Math.max(1, ...run.map((v, i) => v + spawn[i]));
  if (w < 40) return;
  let a = '', b = ''; const bw = Math.max(1.5, (w - 16) / 122 - 1.2);
  for (let d = 2; d < D; d += 3) { const r = run[d] / top * H, s = spawn[d] / top * H, x = (X(d) - bw / 2).toFixed(1);
    if (r) a += `M${x} ${H}h${bw.toFixed(1)}v${-r.toFixed(1)}h${-bw.toFixed(1)}z`; if (s) b += `M${x} ${(H - r - (r ? 1 : 0)).toFixed(1)}h${bw.toFixed(1)}v${-s.toFixed(1)}h${-bw.toFixed(1)}z`; }
  const x = X(st.day);
  el.innerHTML = `<line x1="8" x2="${w - 8}" y1="${H}" y2="${H}" stroke="#ffffff55"/><path d="${b}" fill="var(--spawn)"/><path d="${a}" fill="#ff5fa8"/>` + MON.map((m, i) => `<text x="${X(M1[i] + 14)}" y="${H + 17}" text-anchor="middle">${w < 460 ? m[0] : m}</text>`).join('') +
    `<line class="cur" x1="${x}" x2="${x}" y1="-4" y2="${H + 2}" stroke="#fff" stroke-width="2.5"/><circle cx="${x}" cy="-2" r="7" fill="#fff"/>`;
}

/* ---------- calendar ---------- */
const barsOf = (nm, ph) => ph.map(p => seg(p.k, p.a, p.b, `${nm}\n${words(p)}: ${span(p)}${extra(p) ? '\n' + extra(p) : ''}`)).join('');
const seaBars = (w, id) => { const c = sea(w, id); return (c.text && Q.ranges(c.text, year()) || []).map(([a, b]) => seg('sea', a, b)).join(''); };
const main = ph => ph.find(p => p.k === 'run' && !p.note) || ph.find(p => p.k === 'spawn');
const begins = m => m ? `${m.k === 'run' ? 'Runs from' : 'Spawns from'} ${dn(m.a)}` : '';
function calendar() {
  const w = W[st.wa], s = S[st.sp]; let rows, h2, p;
  if (s && !w) {
    const ws = WA.filter(x => AREA.has(x.id) && x.sp.includes(s.id)).map(x => [x, PH[x.id][s.id], main(PH[x.id][s.id])]).sort((a, b) => (a[2]?.k === 'run' ? 0 : 1) - (b[2]?.k === 'run' ? 0 : 1) || (a[2]?.a ?? 999) - (b[2]?.a ?? 999));
    h2 = `${s.name}, river by river`; p = `${areaName()}, ${ws.some(r => r[2]?.k === 'run') ? 'earliest run first' : 'earliest spawning first'}. Tap a water to open it.`;
    rows = ws.map(([x, ph, m]) => [`data-wa="${x.id}"`, x.name, barsOf(x.name, ph) + seaBars(x, s.id), begins(m)]);
  } else if (w) {
    h2 = `The fish year in ${the(w)}`; p = 'Every sport fish on record here. Tap a fish for its details.';
    rows = w.sp.filter(id => !s || id === s.id).sort((a, b) => (main(PH[w.id][a])?.a ?? 999) - (main(PH[w.id][b])?.a ?? 999)).map(id => [`data-sp="${id}"`, A.use(id) + S[id].name, barsOf(S[id].name, PH[w.id][id]) + seaBars(w, id), begins(main(PH[w.id][id]))]);
  } else {
    h2 = 'The fish year'; p = `${areaName()}. Stronger colour means more waters are at that stage. Tap a fish to see it river by river.`;
    rows = ORD.map(id => {
      const ws = WA.filter(x => AREA.has(x.id) && x.sp.includes(id)); if (!ws.length) return null; let b = '';
      for (const k of M.ORDER) {
        const c = Array(D + 2).fill(0); for (const x of ws) { const set = new Set(); for (const q of PH[x.id][id]) if (q.k === k) for (let d = q.a; d <= q.b; d++) set.add(d); set.forEach(d => c[d]++); }
        const mx = Math.max(...c); if (!mx) continue; const lv = d => c[d] ? Math.ceil(c[d] / mx * 4) : 0;
        for (let a = 1; a <= D;) { let e = a; while (e < D && lv(e + 1) === lv(a)) e++; if (lv(a)) b += seg(k, a, e, `${S[id].name}\n${NAME[k]}, ${dn(a)} to ${dn(e)}\nup to ${Math.max(...c.slice(a, e + 1))} of ${many(ws.length, 'water')}`, [0, .3, .52, .76, 1][lv(a)]); a = e + 1; }
      }
      const ms = ws.map(x => main(PH[x.id][id])).filter(Boolean), runs = ms.filter(m => m.k === 'run'), use = runs.length ? runs : ms;
      return [`data-sp="${id}"`, A.use(id) + S[id].name, b, use.length ? begins({ k: use[0].k, a: Math.min(...use.map(m => m.a)) }) : ''];
    }).filter(Boolean);
  }
  $('calh').textContent = h2; $('calp').textContent = p; $('seak').hidden = !(w || s);
  const all = rows.length, short = innerWidth < 640 && all > 16 && more !== 'cal'; if (short) rows = rows.slice(0, 12);
  $('cal').innerHTML = `<div class="cr h"><span></span><div class="mon">${MON.map(m => `<span>${innerWidth < 640 ? m[0] : m}</span>`).join('')}</div><span></span></div>` +
    rows.map(r => `<div class="cr"><button ${r[0]}>${r[1]}</button><div class="lane">${r[2]}<u></u></div><span class="d">${r[3]}</span></div>`).join('') + (short ? `<p style="margin-top:12px"><button class="plain" data-more="cal">Show all ${all}</button></p>` : '');
  for (const u of document.querySelectorAll('.lane u')) u.style.left = pc(st.day - .5) + '%';
  board();
}
/* what begins in one month: runs, spawning, and season openings and closings */
function board() {
  const m = st.month, a = M1[m], b = M1[m + 1] - 1, inM = d => d >= a && d <= b, ev = [{}, {}, {}], y = m < n.getMonth() ? YEAR + 1 : YEAR;
  const add = (c, key, id, t, d, w) => { const e = ev[c][key] ??= { id, t, d, ws: [] }; e.d = Math.min(e.d, d); e.ws.push([d, w]); };
  for (const w of WA) if (st.wa ? w.id === st.wa : AREA.has(w.id)) for (const id of w.sp) if (!st.sp || id === st.sp) {
    for (const p of PH[w.id][id]) {
      if (p.k === 'run' && inM(p.a)) add(0, id + (p.note || ''), id, p.note ? 'fall run starts' : 'run starts', p.a, w);
      if (p.k === 'run' && p.peak && inM(p.peak)) add(0, id + 'peak', id, 'run is busiest', p.peak, w);
      if (p.k === 'spawn' && inM(p.a)) add(1, id, id, 'spawning starts', p.a, w);
    }
    const c = Q.check(w, id, FISH, a, y), r = c.text && Q.ranges(c.text, y);
    for (const [f, t] of r || []) { if (f > 1 && inM(f)) add(2, id + 'o' + f, id, 'season opens', f, w); if (t < D && inM(t)) add(2, id + 'c' + t, id, 'season closes after', t, w); }
  }
  $('moh').textContent = `What changes in ${MONTH[m]}`; $('mop').textContent = `${st.wa ? W[st.wa].name : areaName()}${st.sp ? `, ${low(S[st.sp].name)}` : ''}. Waters are listed earliest first. Season dates are for ${y}.`;
  for (const x of $('months').children) x.setAttribute('aria-pressed', +x.dataset.m === m);
  $('board').innerHTML = ['Runs', 'Spawning', 'Seasons'].map((h, i) => { const l = Object.values(ev[i]).sort((p, q) => p.d - q.d || ORD.indexOf(p.id) - ORD.indexOf(q.id)), k = 'b' + i;
    return `<div><h3>${h}</h3><div style="margin-top:8px">${cut(k, l, 9).map(e => `<button class="ev" data-sp="${e.id}">${A.use(e.id)}<b>${dn(e.d)}: ${low(nice(e.id))} ${e.t}</b><small>${list([...new Set(e.ws.sort((p, q) => p[0] - q[0]).map(x => shortName(x[1])))], 3)}</small></button>`).join('') || `<p class="soft">Nothing starts or ends this month.</p>`}${moreBtn(k, l, 9)}</div></div>`; }).join('');
}

/* ---------- water tab ---------- */
let CH = null, FL = null;
const waterNow = () => W[st.wa] || W.ontario;
const axes = (cw, H, l, r, b, X, Y, ticks) => ticks.map(v => `<line x1="${l}" x2="${cw - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l - 7}" y="${Y(v) + 4}" text-anchor="end">${v.toLocaleString('en-CA')}</text>`).join('') + MON.map((m, i) => `<text x="${X(M1[i] + 14)}" y="${H - 7}" text-anchor="middle">${cw < 520 ? m[0] : m}</text>`).join('');
function chart() {
  const w = waterNow(), s = S[st.sp], g = w.gl && FISH.lakes[w.gl], el = $('chart'), cw = el.parentElement.clientWidth, H = 320, l = 30, r = 10, t = 12, b = 26; if (cw < 60) return;
  const X = d => l + (d - 1) / (D - 1) * (cw - l - r), Y = v => H - b - Math.min(30, v) / 30 * (H - b - t), sh = st.shift;
  const line = a => a.map((v, i) => v == null ? '' : `${i && a[i - 1] != null ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(Math.max(0, v)).toFixed(1)}`).join('');
  const T = M.curve(w, FISH, sh, 'open'), bay = g && w.c ? M.curve(w, FISH, sh, 'bay') : null;
  const lo = g ? g.lo.map(v => v + sh) : T.map(v => v - w.sd), hi = g ? g.hi.map(v => v + sh) : T.map(v => v + w.sd * Math.max(.25, Math.min(1, v / 4)));
  const band = line(hi) + lo.map((v, i) => [i, v]).reverse().map(([i, v]) => `L${X(i + 1).toFixed(1)} ${Y(Math.max(0, v)).toFixed(1)}`).join('') + 'z';
  let o = '';
  if (s) {
    const [a, c] = s.spawn; o += `<rect x="${l}" width="${cw - l - r}" y="${Y(c)}" height="${Y(a) - Y(c)}" fill="var(--spawn)" opacity=".24"/><text class="lab" x="${l + 8}" y="${Y(c) + 15}">Spawns at ${a} to ${c} °C</text>`;
    if (s.move != null) o += `<line x1="${l}" x2="${cw - r}" y1="${Y(s.move)}" y2="${Y(s.move)}" stroke="var(--run)" stroke-width="2" stroke-dasharray="6 5"/><text class="lab" x="${cw - r - 4}" y="${Y(s.move) + (s.dir === 'spring' ? 15 : -6)}" text-anchor="end">Run starts ${s.dir === 'spring' ? 'above' : 'below'} ${s.move} °C</text>`;
  }
  el.innerHTML = axes(cw, H, l, r, b, X, Y, [0, 5, 10, 15, 20, 25, 30]) + o + `<path d="${band}" fill="var(--accent)" opacity=".17"/>` + (bay ? `<path d="${line(bay)}" fill="none" stroke="var(--soft)" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>` : '') + (g ? `<path d="${line(g.now)}" fill="none" stroke="var(--run)" stroke-width="2"/>` : '') +
    `<path d="${line(T)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/><line x1="${X(st.day)}" x2="${X(st.day)}" y1="${t}" y2="${H - b}" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${X(st.day)}" cy="${Y(T[st.day - 1])}" r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>`;
  $('chh').textContent = w.name; $('chs').textContent = st.wa ? `${w.region === w.name ? 'Great Lakes' : w.region}, on ${dn(st.day)}: usually ${T[st.day - 1].toFixed(1)} °C.` : `Shown as an example. Choose any river or lake under Where. On ${dn(st.day)} it is usually ${T[st.day - 1].toFixed(1)} °C.`;
  const last = g && g.now.length, dv = g && g.now[last - 1] - g.mean[last - 1];
  $('chp').textContent = (g ? `Solid blue is the usual surface temperature, ${g.years[0]} to ${g.years[1]}, and the shading is 8 years in 10. Pink is ${g.year}, which was ${Math.abs(dv) < .15 ? 'normal' : `${Math.abs(dv).toFixed(1)} °C ${dv > 0 ? 'above' : 'below'} normal`} on ${dn(last)}.${bay ? ' Dotted is shallow bays, which warm weeks sooner.' : ''}` : `The line is usual for the date and the shading is the typical spread.${w.est ? ` No long record here, so it is borrowed from ${w.est}.` : w.n ? ` Built from ${w.n.toLocaleString('en-CA')} readings.` : ''}`) + (s ? '' : ' Pick a fish above to see its temperatures.') + (sh ? ` Shown ${Math.abs(sh)} °C ${sh > 0 ? 'warmer' : 'colder'} than average.` : '');
  CH = { el, l, r, cw, tip: d => `${dn(d)}\nUsual: ${T[d - 1].toFixed(1)} °C${bay ? `\nShallow bays: ${bay[d - 1].toFixed(1)} °C` : ''}${g?.now[d - 1] != null ? `\n${g.year}: ${g.now[d - 1].toFixed(1)} °C` : ''}` };
  flowChart(w); degrees(w);
}
function flowChart(w) {
  const f = w.flow, el = $('flow'); $('flowbox').hidden = !f; $('charts').style.gridTemplateColumns = f ? '' : 'minmax(0,1fr)'; FL = null; if (!f) return;
  const cw = el.parentElement.clientWidth, H = 320, r = 10, t = 12, b = 26, H1 = 206, mx = Math.max(...f.hi), step = [1, 2, 2.5, 5, 10].map(v => v * 10 ** Math.floor(Math.log10(mx / 4))).find(v => mx / v <= 4.5) || mx / 4, ticks = []; for (let v = 0; v <= mx * 1.02; v += step) ticks.push(+v.toPrecision(3));
  const l = 16 + 7.5 * Math.max(...ticks.map(v => v.toLocaleString('en-CA').length)), X = d => l + (d - 1) / (D - 1) * (cw - l - r), Y = v => H1 - v / (mx * 1.04) * (H1 - t), xs = f.q.map((_, i) => X(3 + 5 * i)), line = a => a.map((v, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const Y2 = v => H - b - v * 62, bw = (cw - l - r) / 73 - 1.5, now = flowAt(w);
  el.innerHTML = axes(cw, H, l, r, b, X, Y, ticks) + `<path d="${line(f.hi)}${f.lo.map((v, i) => [i, v]).reverse().map(([i, v]) => `L${xs[i].toFixed(1)} ${Y(v).toFixed(1)}`).join('')}z" fill="var(--accent)" opacity=".17"/><path d="${line(f.q)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>` +
    `<text class="lab" x="${l}" y="${Y2(1) - 6}">Years the river jumps by half</text>` + [0, 1].map(v => `<line x1="${l}" x2="${cw - r}" y1="${Y2(v)}" y2="${Y2(v)}" stroke="var(--line)"/><text x="${l - 7}" y="${Y2(v) + 4}" text-anchor="end">${v ? 'all' : 'none'}</text>`).join('') + f.up.map((v, i) => `<rect x="${(xs[i] - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${Y2(v).toFixed(1)}" height="${(v * 62).toFixed(1)}" fill="var(--accent)" opacity=".65"/>`).join('') +
    `<line x1="${X(st.day)}" x2="${X(st.day)}" y1="${t}" y2="${H - b}" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${X(st.day)}" cy="${Y(now.v)}" r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>`;
  $('flp').innerHTML = `The line is the usual flow and the shading is the middle half of years, from ${f.yrs} years at ${f.name.replace(/ (At|Near|Above|Below|Of|On) /g, x => x.toLowerCase())}. The bars show how often flow rises by half within three days, which often sets off a run. <a href="https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=${f.stn}">See today's level</a>.`;
  FL = { el, l, r, cw, tip: d => { const i = Math.min(72, Math.max(0, Math.round((d - 3) / 5))); return `${dn(d)}\nUsual: ${num(f.q[i])} m³/s\nMiddle half: ${num(f.lo[i])} to ${num(f.hi[i])}\nJumps by half: ${jumps(f.up[i]).toLowerCase()}`; } };
}
function degrees(w) {
  const p = v => v / 35 * 100, B = (k, a, b, t) => `<i class="${k}" style="left:${p(a)}%;${k === 'run' ? '' : `width:${p(b - a)}%`}" data-t="${t}"></i>`;
  const rows = w.sp.map(id => { const s = S[id], T = tempAt(w, st.day, M.bayFish(s) ? 'bay' : 'open'), r = s.pref || s.spawn, off = T < r[0] ? T - r[0] : T > r[1] ? T - r[1] : 0; return { s, T, off }; }).sort((a, b) => Math.abs(a.off) - Math.abs(b.off) || ORD.indexOf(a.s.id) - ORD.indexOf(b.s.id));
  $('dgh').textContent = `Which fish suit this water on ${dn(st.day)}`;
  $('deg').innerHTML = rows.map(({ s, T, off }) => `<div class="tr${s.id === st.sp ? ' on' : ''}"><button data-pick="${s.id}">${A.use(s.id)}${s.name}</button><div class="deg">${B('spawn', ...s.spawn, `${s.name}\nSpawns at ${s.spawn.join(' to ')} °C`)}${s.pref ? B('feed', ...s.pref, `${s.name}\nPrefers ${s.pref.join(' to ')} °C`) : ''}${s.move != null ? B('run', s.move, 0, `${s.name}\nRun starts ${s.dir === 'spring' ? 'above' : 'below'} ${s.move} °C`) : ''}<u style="left:${p(T)}%"></u></div><span class="d ${off ? '' : 'ok'}">${off ? `${Math.max(1, Math.round(Math.abs(off)))}° too ${off < 0 ? 'cold' : 'warm'}` : 'Just right'}</span></div>`).join('') +
    `<div class="tr" style="border:0"><span></span><div class="axis">${[0, 5, 10, 15, 20, 25, 30, 35].map(v => `<span>${v}°</span>`).join('')}</div></div>`;
}

/* ---------- fish tab ---------- */
function fishTab() {
  const s = S[st.sp]; $('fsec').hidden = !s;
  if (s) {
    const r = [], cm = s.length.replace(/ ?[TFS]L.*/, '').split('-').map(v => Math.round(v)).join(' to '), ws = WA.filter(w => w.sp.includes(s.id));
    if (s.move != null) r.push(['Run starts', `${s.dir === 'spring' ? 'as water warms past' : 'as water cools past'} ${s.move} °C${s.earliest ? ', from mid-August' : ''} <span class="soft">(${{ cal: 'set from Ontario fish counts', lit: 'published figure', est: 'estimate' }[s.basis]})</span>`]);
    if (s.startDate) r.push(['Run starts', 'early August on average, not tied to one temperature']);
    r.push(['Spawns', `${s.spawn.join(' to ')} °C, ${s.months.replace('-', ' to ')}`]); if (s.pref) r.push(['Prefers', `${s.pref.join(' to ')} °C`]);
    r.push(['Usual size', `${cm} cm`]); if (/\d/.test(s.record)) r.push(['Ontario record', `${s.record} kg`]);
    r.push(['Lives', `${s.life.replace(/-/g, ' to ')} years`], ['Look in', s.habitat], ['In Ontario', ({ 'native/introduced': 'native, also stocked' }[s.origin] || s.origin.toLowerCase()) + (s.protected ? ', listed as Endangered' : '') + `, in ${many(ws.length, 'water')} on this map`]);
    $('fhero').innerHTML = `<div>${A.use(s.id)}<h2 style="margin-top:12px">${s.name}</h2><p class="soft"><i>${s.sci}</i></p><p style="font-size:18px;margin-top:10px">${s.tip}</p><p style="margin-top:14px"><button class="plain" data-go="map">See it on the map</button> <button class="plain" data-go="calendar">See its calendar</button></p></div>${clock(blend(s.id), `${s.name} through the year`)}<dl class="facts" style="margin:0">${r.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  }
  $('cards').innerHTML = ORD.map(id => `<button data-pick="${id}" aria-pressed="${id === st.sp}">${A.use(id)}<b>${S[id].name}</b><small>Spawns ${S[id].months.replace(/([A-Z][a-z]{2})[a-z]*/g, '$1').replace('-', ' to ')}</small>${S[id].pref ? `<small>Likes ${S[id].pref.join(' to ')} °C</small>` : ''}</button>`).join('');
}
function checks() {
  const r = (s, w) => M.phases(S[s], W[w], FISH, 0).find(p => p.k === 'run' && !p.note);
  $('chk').innerHTML = '<b></b><b>Map</b><b>Counted</b>' + [['Ganaraska steelhead, busiest', r('rainbow', 'ganaraska').peak, 'Apr 4 to 24'], ['Ganaraska Chinook, busiest', r('chinook', 'ganaraska').peak, 'Sep 10 to 14'],
    ['Credit Chinook, first fish', r('chinook', 'credit').a, 'Aug 20 to Sep 2'], ['Credit Chinook, busiest', r('chinook', 'credit').peak, 'Sep 13 to Oct 6'], ['Ganaraska coho, first fish', r('coho', 'ganaraska').a, 'Aug 19 to Sep 5'],
    ['Ganaraska coho, busiest', r('coho', 'ganaraska').peak, 'Sep 20'], ['Credit coho, first fish', r('coho', 'credit').a, 'Sep 8 to 14']].map(([a, b, c]) => `<span>${a}</span><b>${dn(b)}</b><span>${c}</span>`).join('');
}

/* ---------- render ---------- */
function dayChanged(quiet) {
  $('date').textContent = dn(st.day); const d = $('day'); d.value = st.day; d.setAttribute('aria-valuetext', dn(st.day));
  const t = new Date(Date.UTC(2001, 0, st.day)); $('dt').value = `${year()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`; $('today').disabled = st.day === TODAY && !st.y;
  pairs(); stripText();
  if (st.tab === 'map') { drawScrub(); draw(); panel(); }
  if (quiet) return;
  if (st.tab === 'calendar') calendar(); if (st.tab === 'water') chart(); if (st.tab === 'fish') fishTab();
}
function render() {
  for (const t of TABS) $('p-' + t).hidden = t !== st.tab;
  for (const a of $('tabs').children) { a.href = '#' + hash(a.dataset.tab); a.dataset.tab === st.tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  $('bar').hidden = $('stripbox').hidden = st.tab === 'about'; $('stripbox').hidden ||= st.tab === 'fish'; document.querySelector('.bar .w').hidden = st.tab === 'fish' ;
  $('op').closest('label').hidden = st.tab !== 'map';
  $('wh').value = st.wa ? 'w:' + st.wa : st.area; $('op').checked = st.open;
  for (const b of $('seg').children) b.setAttribute('aria-pressed', +b.dataset.shift === st.shift);
  $('shiftt').textContent = [0, 1.5, -1.5].includes(st.shift) ? 'Water this season' : `Your reading: ${Math.abs(st.shift)} °C ${st.shift > 0 ? 'warm' : 'cold'}`;
  pairs(); strip(); if (st.tab === 'map') { size(); histogram(); } dayChanged(); save();
}
function setShift(v) { st.shift = Math.max(-3, Math.min(3, v)); recompute(); render(); }

/* the address holds the tab, fish and water, such as #map-rainbow-at-credit */
const hash = (tab = st.tab) => tab + (st.sp ? '-' + st.sp : '') + (st.wa ? '-at-' + st.wa : '');
function readHash() {
  const m = location.hash.slice(1).match(/^([a-z]+)(?:-(?!at-)([a-z]+))?(?:-at-([a-z]+))?$/); if (!m || !TABS.includes(m[1])) return false;
  st.tab = m[1]; st.sp = S[m[2]] ? m[2] : ''; st.wa = W[m[3]] ? m[3] : ''; return true;
}
function go(o) {
  const was = hash(), key = document.activeElement?.dataset?.pick; Object.assign(st, o); more = '';
  const w = W[st.wa]; if (w && o.wa && !AREA.has(w.id)) { st.area = 'all'; for (const [v] of VIEWS) { const b = GEO.views[v]; if (w.x >= b[0] && w.x <= b[2] && w.y >= b[1] && w.y <= b[3]) { st.area = v; break; } } setArea(); fitView(); }
  if (w && o.wa && vw) { const x = sx(w.x), y = sy(w.y); if (x < 40 || y < 40 || x > vw - 40 || y > vh - 40) { view.x = w.x - vw / 2 / view.k; view.y = w.y - vh / 2 / view.k; } }
  render(); if (hash() !== was) location.hash = hash();
  $('panel').scrollTop = 0;
  if (document.activeElement === document.body) (key && document.querySelector(`#p-${st.tab} [data-pick="${key}"], #strip [data-pick="${key}"]`) || $('panel')).focus({ preventScroll: true });
}
addEventListener('hashchange', () => { if (location.hash.slice(1) !== hash() && readHash()) go({ wa: st.wa }); });

/* ---------- controls ---------- */
const opt = (v, t) => `<option value="${v}">${t}</option>`, by = {};
for (const w of WA) (by[w.kind === 'lake' ? 'Lakes' : w.region + ' rivers'] ??= []).push(w);
$('wh').innerHTML = `<optgroup label="Areas">${VIEWS.map(v => opt(...v)).join('')}</optgroup><optgroup label="Within 100 km of">${[...GEO.cities].sort((a, b) => a[0].localeCompare(b[0])).map(c => opt('c:' + c[0], c[0])).join('')}</optgroup>` + Object.entries(by).sort((a, b) => (b[0] === 'Lakes') - (a[0] === 'Lakes')).map(([g, l]) => `<optgroup label="${g}">${l.map(w => opt('w:' + w.id, w.name)).join('')}</optgroup>`).join('');
$('wh').onchange = e => { const v = e.target.value; if (v.startsWith('w:')) return go({ wa: v.slice(2) }); st.area = v; setArea(); fitView(); go({ wa: '' }); };
$('dt').onchange = e => { const m = e.target.value.match(/^(\d+)-(\d+)-(\d+)$/); if (!m) return; stop(); st.day = toDay(m[2] - 1, +m[3]); st.y = +m[1]; st.month = m[2] - 1; dayChanged(); };
$('today').onclick = () => { stop(); st.day = TODAY; st.y = 0; st.month = n.getMonth(); dayChanged(); };
$('op').onchange = e => { st.open = e.target.checked; render(); };
$('day').oninput = e => { stop(); st.day = +e.target.value; st.y = 0; st.month = M1.findIndex(v => v > st.day) - 1; dayChanged(); };
$('seg').onclick = e => { const b = e.target.closest('button'); if (b) setShift(+b.dataset.shift); };
$('months').innerHTML = MON.map((m, i) => `<button data-m="${i}">${m}</button>`).join('');
$('months').onclick = e => { const b = e.target.closest('button'); if (b) { st.month = +b.dataset.m; more = ''; board(); } };
$('sl').onclick = () => $('strip').scrollBy({ left: -600, behavior: still.matches ? 'auto' : 'smooth' }); $('sr').onclick = () => $('strip').scrollBy({ left: 600, behavior: still.matches ? 'auto' : 'smooth' });
const nudge = () => { const e = $('strip'); $('sl').hidden = e.scrollLeft < 8; $('sr').hidden = e.scrollLeft + e.clientWidth > e.scrollWidth - 8; };
$('strip').addEventListener('scroll', nudge, { passive: true });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pick],[data-sp],[data-wa],[data-clear],[data-more],[data-go]'); if (!b || b.id === 'panel') return; const d = b.dataset;
  if ('more' in d) { more = d.more; return st.tab === 'calendar' ? calendar() : panel(); }
  if (d.go) { e.preventDefault(); go({ tab: d.go }); return scrollTo(0, 0); }
  if (d.clear) return go({ [d.clear]: '' });
  if ('pick' in d) { const at = $('strip').scrollLeft; go({ sp: d.pick === st.sp && st.tab !== 'fish' ? '' : d.pick }); $('strip').scrollLeft = at; if (st.tab === 'fish') scrollTo(0, 0); return; }
  const o = {}; if (d.sp) o.sp = d.sp; if (d.wa) o.wa = d.wa;
  if (st.tab === 'calendar' && st.wa && d.sp || st.tab === 'calendar' && d.wa) o.tab = 'map';
  go(o); if (st.tab === 'calendar' || o.tab) scrollTo(0, 0); else if (innerWidth <= 1000) $('panel').scrollIntoView({ block: 'start' });
});
$('panel').addEventListener('change', e => { if (e.target.id !== 'rd' || e.target.value === '') return; st.day = TODAY; st.y = 0; setShift(Math.round((+e.target.value - M.curve(W[st.wa], FISH, 0, 'open')[TODAY - 1]) * 2) / 2); });

const PLAY = '<svg width="18" height="20"><path d="M3 1l15 9-15 9z" fill="currentColor"/></svg>', PAUSE = '<svg width="18" height="20"><path d="M2 1h5v18H2zM11 1h5v18h-5z" fill="currentColor"/></svg>';
let timer = 0;
function stop() { clearInterval(timer); timer = 0; $('play').innerHTML = PLAY; $('play').setAttribute('aria-label', 'Play through the year'); }
$('play').onclick = () => { if (timer) { stop(); return dayChanged(); } $('play').innerHTML = PAUSE; $('play').setAttribute('aria-label', 'Pause'); st.y = 0; timer = setInterval(() => { st.day = (st.day - 1 + (still.matches ? 7 : 1)) % D + 1; dayChanged(true); }, still.matches ? 900 : 90); };
stop();

/* map input: drag to pan (sideways on touch, so the page still scrolls), pinch or ctrl+wheel to zoom */
const pt = new Map(); let moved = 0;
cv.addEventListener('pointerdown', e => { pt.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  const p = pt.get(e.pointerId);
  if (!p) { const id = hit(e.offsetX, e.offsetY); cv.classList.toggle('hit', !!id); if (id) showTip(waterTip(W[id]), e.clientX, e.clientY); else hideTip(); return; }
  const a = [...pt.values()], c = v => [v.reduce((s, k) => s + k[0], 0) / v.length, v.reduce((s, k) => s + k[1], 0) / v.length], dist = v => v.length > 1 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0;
  const c0 = c(a), d0 = dist(a); pt.set(e.pointerId, [e.offsetX, e.offsetY]); const v2 = [...pt.values()], c1 = c(v2), d1 = dist(v2);
  moved += Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) + Math.abs(d1 - d0); if (moved < 5) return;
  hideTip(); cv.classList.add('drag'); view.x -= (c1[0] - c0[0]) / view.k; view.y -= (c1[1] - c0[1]) / view.k; if (d0 && d1) zoomAt(d1 / d0, ...c1); else draw();
});
const up = e => { if (pt.delete(e.pointerId) && e.type === 'pointerup' && moved < 5) { const id = hit(e.offsetX, e.offsetY); hideTip(); if (id) go({ wa: id }); else if (st.wa) go({ wa: '' }); } cv.classList.remove('drag'); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', hideTip);
cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY / 200), e.offsetX, e.offsetY); }, { passive: false });
cv.addEventListener('dblclick', e => zoomAt(1.8, e.offsetX, e.offsetY));
cv.addEventListener('keydown', e => { const s = 60 / view.k, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (m) { view.x += m[0]; view.y += m[1]; draw(); } else if (e.key === '+' || e.key === '=') zoomAt(1.4); else if (e.key === '-') zoomAt(1 / 1.4); else return; e.preventDefault(); });
$('zin').onclick = () => zoomAt(1.6); $('zout').onclick = () => zoomAt(1 / 1.6);

for (const [id, get] of [['chart', () => CH], ['flow', () => FL]]) {
  const el = $(id), at = e => { const c = get(), x = e.clientX - el.getBoundingClientRect().left; return Math.max(1, Math.min(D, Math.round((x - c.l) / (c.cw - c.l - c.r) * (D - 1)) + 1)); };
  el.addEventListener('pointermove', e => { if (get()) showTip(get().tip(at(e)), e.clientX, e.clientY); }); el.addEventListener('pointerleave', hideTip);
  el.addEventListener('click', e => { if (get()) { st.day = at(e); st.y = 0; dayChanged(); } });
}

/* ---------- start ---------- */
let first = true;
function size() {
  const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (!r.width) return;
  const w = Math.round(r.width), h = Math.round(r.height); if (w === vw && h === vh && cv.width === Math.round(w * dpr)) return;
  const mx = view.x + vw / 2 / view.k, my = view.y + vh / 2 / view.k, scale = vw ? Math.min(w / vw, 1.5) : 1; vw = w; vh = h; for (const c of [cv, fxc]) { c.width = Math.round(vw * dpr); c.height = Math.round(vh * dpr); }
  if (first) { fitView(); first = false; } else { if (scale < 1) view.k *= scale; view.x = mx - vw / 2 / view.k; view.y = my - vh / 2 / view.k; }
  paint();
}
document.body.insertAdjacentHTML('afterbegin', A.defs());
readColours(); st.month = n.getMonth();
const theme = () => { readColours(); draw(); }, sizer = new ResizeObserver(size), seen = new IntersectionObserver(e => { swimOn = e[0].isIntersecting; });
const start = d => { if (d?.day) Object.assign(st, d); else readHash(); recompute(); setArea(); if (st.wa && !AREA.has(st.wa)) go({ wa: st.wa }); else render(); checks(); nudge(); sizer.observe(cv.parentElement); seen.observe(cv); requestAnimationFrame(loop); if (st.sp) document.querySelector(`#strip [data-pick="${st.sp}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ ...st }));
hot?.ready ? hot.ready(start) : start(hot?.data);
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; nudge(); if (st.tab === 'map') drawScrub(); if (st.tab === 'calendar') calendar(); if (st.tab === 'water') chart(); } });
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
document.fonts?.ready.then(() => { draw(); nudge(); });
$('built').textContent = `Data built ${FISH.built}. Great Lakes temperatures run to ${dn(FISH.lakes.o.now.length)}, ${FISH.lakes.o.year}.`;
}
