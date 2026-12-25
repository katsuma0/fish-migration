/* Page logic: one state object, one render(). Data: data/fish.js (FISH), data/geo.js (GEO). Rules: model.js. */
{
const $ = id => document.getElementById(id), M = FishModel, D = 365;
const SP = FISH.species, S = Object.fromEntries(SP.map(s => [s.id, s]));
const WA = FISH.waters, W = Object.fromEntries(WA.map(w => [w.id, w]));
const NAME = { run: 'Moving upstream', spawn: 'Spawning', feed: 'Best feeding water', winter: 'Winter' };
const GROUPS = [['Salmon and trout', 'rainbow chinook coho pink atlantic brown brook laketrout whitefish cisco'], ['Walleye, perch and pike', 'walleye sauger perch pike musky'],
  ['Bass and panfish', 'smallmouth largemouth crappie bluegill whitebass'], ['Others', 'catfish burbot smelt sturgeon']].map(([n, l]) => [n, l.split(' ')]);
const CALORDER = GROUPS.flatMap(g => g[1]);

const fmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dn = d => fmt.format(new Date(Date.UTC(2001, 0, ((d - 1 + D) % D) + 1)));
const span = p => `${dn(p.a)} to ${dn(p.b)}`;
const n = new Date(), TODAY = Math.min(D, Math.round((Date.UTC(2001, n.getMonth(), n.getMonth() === 1 ? Math.min(28, n.getDate()) : n.getDate()) - Date.UTC(2001, 0, 1)) / 864e5) + 1);
const list = (a, max = 4) => a.length <= max ? a.join(', ').replace(/, ([^,]*)$/, ' and $1') : a.slice(0, max).join(', ') + ` and ${a.length - max} more`;
const many = (k, one, more = one + 's') => `${k} ${k === 1 ? one : more}`;
const low = s => /^(Chinook|Atlantic)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
const the = w => (/ River/.test(w.name) ? 'the ' : '') + w.name;
const shortName = w => w.name.replace(/ (River|Creek|Brook)(?= |$)/, '');

/* ---------- state ---------- */
const st = { sp: '', wa: '', vw: 'south', shift: 0, day: TODAY };
try { const o = JSON.parse(localStorage.getItem('fishrun') || '{}'); if (S[o.sp]) st.sp = o.sp; if (W[o.wa]) st.wa = o.wa; if (GEO.views[o.vw]) st.vw = o.vw; } catch {}
const save = () => { try { localStorage.setItem('fishrun', JSON.stringify({ sp: st.sp, wa: st.wa, vw: st.vw })); } catch {} };

/* phases for every water and species, redone when the season shift changes */
let PH = {};
function recompute() { PH = {}; for (const w of WA) { PH[w.id] = {}; for (const id of w.sp) PH[w.id][id] = M.phases(S[id], w, FISH, st.shift); } }
const tempAt = (w, d, which) => M.curve(w, FISH, st.shift, which)[d - 1];

/* ---------- colours for canvas ---------- */
let C = {};
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.append(probe);
const rgb = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
const nums = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
function readColours() { for (const v of ['bg', 'ink', 'soft', 'run', 'spawn', 'feed', 'winter', 'land', 'land2', 'lake', 'river', 'cold', 'warm', 'city']) C[v] = rgb(v); }
const mix = (a, b, t) => { const x = nums(a), y = nums(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };

/* ---------- map ---------- */
const cv = $('map'), cx = cv.getContext('2d');
const P = { ontario: new Path2D(GEO.ontario), other: new Path2D(GEO.other), lakes: new Path2D(GEO.lakes), rivers: new Path2D(GEO.rivers) };
const GREAT = Object.entries(GEO.great).map(([g, p]) => [g, new Path2D(p)]);
const WP = Object.fromEntries(Object.entries(GEO.waters).map(([k, [l, p]]) => [k, [new Path2D(l), new Path2D(p)]]));
const GLK = WA.filter(w => w.gl);
let view = { x: 0, y: 0, k: 1 }, vw = 0, vh = 0, dots = [];
const sx = x => (x - view.x) * view.k, sy = y => (y - view.y) * view.k;
function fitView(id) {
  const [x0, y0, x1, y1] = GEO.views[id], pad = 1.04, k = Math.min(vw / (x1 - x0), vh / (y1 - y0)) / pad;
  view = { k, x: (x0 + x1) / 2 - vw / 2 / k, y: (y0 + y1) / 2 - vh / 2 / k };
}
function zoomAt(f, px = vw / 2, py = vh / 2) {
  const k = Math.max(.02, Math.min(1.2, view.k * f)); view.x += px / view.k - px / k; view.y += py / view.k - py / k; view.k = k; draw();
}
const stateOf = w => {
  const ids = st.sp ? (w.sp.includes(st.sp) ? [st.sp] : []) : w.sp;
  if (!ids.length) return st.sp ? 'none' : null;
  return M.lead(ids.flatMap(id => M.at(PH[w.id][id], st.day)));
};
let queued = 0;
const draw = () => { if (!queued) queued = requestAnimationFrame(paint); };
function paint() {
  queued = 0;
  const dpr = Math.min(2, devicePixelRatio || 1), k = view.k, px = 1 / k;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = C.lake; cx.fillRect(0, 0, cv.width, cv.height);
  cx.setTransform(k * dpr, 0, 0, k * dpr, -view.x * k * dpr, -view.y * k * dpr);
  cx.lineJoin = cx.lineCap = 'round';
  cx.fillStyle = C.land2; cx.fill(P.other); cx.fillStyle = C.land; cx.fill(P.ontario);
  /* each Great Lake is tinted by its own surface temperature */
  const T = Object.fromEntries(Object.keys(FISH.lakes).map(g => [g, Math.max(0, FISH.lakes[g].mean[st.day - 1] + st.shift)]));
  for (const [g, p] of GREAT) { cx.fillStyle = g in T ? mix(C.cold, C.warm, Math.min(1, T[g] / 25)) : C.lake; cx.fill(p, 'evenodd'); }
  cx.fillStyle = C.lake; cx.fill(P.lakes, 'evenodd');
  cx.strokeStyle = C.river; cx.lineWidth = .7 * px; cx.stroke(P.rivers);
  const wide = Math.max(2.4, Math.min(5, 2 + k * 18));
  const stt = Object.fromEntries(WA.map(w => [w.id, stateOf(w)])), rank = { none: 0, null: 1, winter: 2, feed: 3, spawn: 4, run: 5 };
  const rivers = WA.filter(w => w.kind === 'river').sort((a, b) => rank[stt[a.id]] - rank[stt[b.id]]);
  for (const w of rivers) {
    const s = stt[w.id], [l, p] = WP[w.id], col = s && s !== 'none' ? C[s] : C.river, lw = s && s !== 'none' ? wide : 1.5;
    if (w.id === st.wa) { cx.strokeStyle = C.ink; cx.lineWidth = (lw + 4) * px; cx.stroke(l); cx.stroke(p); }
    cx.strokeStyle = cx.fillStyle = col; cx.lineWidth = lw * px; cx.stroke(l); cx.stroke(p); cx.fill(p);
  }
  /* markers and labels, in screen pixels */
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); dots = [];
  const boxes = [], used = (x, y, a, b) => boxes.some(q => x < q[2] && a > q[0] && y < q[3] && b > q[1]);
  const inside = (x, y) => x > -20 && y > -20 && x < vw + 20 && y < vh + 20;
  for (const w of [...rivers, ...WA.filter(w => w.kind === 'lake')]) {
    const x = sx(w.x), y = sy(w.y); if (!inside(x, y)) continue;
    const s = stt[w.id], on = s && s !== 'none', r = w.id === st.wa ? 8 : on ? 6 : 3.5;
    if (w.gl) { dots.push([x, y, w.id, 30]); continue; }
    cx.beginPath(); w.kind === 'lake' ? cx.roundRect(x - r, y - r, 2 * r, 2 * r, 2) : cx.arc(x, y, r, 0, 7);
    cx.fillStyle = on ? C[s] : C.river; cx.fill(); cx.lineWidth = w.id === st.wa ? 3 : 1.6; cx.strokeStyle = w.id === st.wa ? C.ink : C.bg; cx.stroke();
    dots.push([x, y, w.id, 20]); boxes.push([x - r, y - r, x + r, y + r]);
  }
  const F = '"Barlow Semi Condensed",Barlow,sans-serif';
  const text = (s, x, y, col, font, halo, align = 'left', force) => {
    cx.font = font; const wd = cx.measureText(s).width, x0 = align === 'center' ? x - wd / 2 : align === 'right' ? x - wd : x;
    if (x0 < 4 || x0 + wd > vw - 4 || y < 14 || y > vh - 4 || !force && used(x0 - 3, y - 13, x0 + wd + 3, y + 4)) return false;
    boxes.push([x0 - 3, y - 13, x0 + wd + 3, y + 4]);
    cx.lineWidth = 3.5; cx.strokeStyle = halo; cx.strokeText(s, x0, y); cx.fillStyle = col; cx.fillText(s, x0, y); return true;
  };
  if (getComputedStyle($L).position === 'absolute') boxes.push([0, vh - $L.offsetHeight - 14, $L.offsetWidth + 14, vh]);
  boxes.push([vw - 60, 0, vw, 112]);
  for (const w of GLK) {
    const x = sx(w.x); let y = sy(w.y); if (!inside(x, y)) continue;
    const s = stt[w.id], on = s && s !== 'none', t = T[w.gl], ink = nums(mix(C.cold, C.warm, Math.min(1, t / 25)))[1] > 140 ? '#0d2a32' : '#fff', halo = mix(C.cold, C.warm, Math.min(1, t / 25));
    const small = vw < 520 || k < .035;
    const y0 = y, put = dy => text(w.name, x, y = y0 + dy, ink, `600 ${small ? 14 : 17}px ${F}`, halo, 'center');
    if ([0, 7, 14, -10].some(put)) {
      text(`${t.toFixed(1)} °C`, x, y + (small ? 16 : 19), ink, `600 ${small ? 13 : 15}px ${F}`, halo, 'center', true);
      if (on) { cx.beginPath(); cx.roundRect(x - 13, y + (small ? 23 : 27), 26, 8, 4); cx.fillStyle = C[s]; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = C.bg; cx.stroke(); }
    }
  }
  const lab = WA.filter(w => !w.gl).sort((a, b) => (b.id === st.wa) - (a.id === st.wa) || rank[stt[b.id]] - rank[stt[a.id]] || (b.kind === 'lake') - (a.kind === 'lake'));
  for (const w of lab) {
    const x = sx(w.x), y = sy(w.y); if (!inside(x, y) || stt[w.id] === 'none' && k < .06) continue;
    const f = `${w.id === st.wa ? 700 : 600} ${w.id === st.wa ? 16 : 14}px ${F}`, nm = k < .09 && w.id !== st.wa ? shortName(w) : w.name;
    text(nm, x + 11, y + 5, C.ink, f, C.land) || text(nm, x - 11, y + 5, C.ink, f, C.land, 'right') || text(nm, x, y - 11, C.ink, f, C.land, 'center') || text(nm, x, y + 21, C.ink, f, C.land, 'center');
  }
  for (const [c, X, Y] of GEO.cities) {
    const x = sx(X), y = sy(Y); if (!inside(x, y) || used(x - 3, y - 3, x + 3, y + 3)) continue;
    if (text(c, x + 6, y + 4, C.city, `500 13px ${F}`, C.land) || text(c, x - 6, y + 4, C.city, `500 13px ${F}`, C.land, 'right')) { cx.fillStyle = C.city; cx.fillRect(x - 2, y - 2, 4, 4); }
  }
}
const $L = document.querySelector('.legend');

function hit(px, py) {
  let best = null, bd = 1e9;
  for (const [x, y, id, r] of dots) { const d = Math.hypot(x - px, y - py); if (d < r && d < bd) { bd = d; best = id; } }
  if (best) return best;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.lineWidth = 14 / view.k;
  const X = px / view.k + view.x, Y = py / view.k + view.y;
  for (const w of WA) if (WP[w.id] && (cx.isPointInStroke(WP[w.id][0], X, Y) || cx.isPointInStroke(WP[w.id][1], X, Y) || cx.isPointInPath(WP[w.id][1], X, Y))) return w.id;
  return null;
}

/* ---------- tooltip ---------- */
const tip = $('tip');
function showTip(t, x, y) { tip.textContent = t; tip.style.display = 'block'; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 14)) + 'px'; tip.style.top = (y + r.height + 24 > innerHeight ? y - r.height - 12 : y + 16) + 'px'; }
const hideTip = () => { tip.style.display = 'none'; };
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-t]'); if (t) showTip(t.dataset.t, e.clientX, e.clientY); else if (e.target !== cv && !e.target.closest?.('#chart,.scrub')) hideTip(); });
document.addEventListener('pointerdown', e => { const t = e.target.closest?.('[data-t]'); if (t) showTip(t.dataset.t, e.clientX, e.clientY); });
addEventListener('scroll', hideTip, { passive: true });

function waterTip(w) {
  const t = w.gl ? Math.max(0, FISH.lakes[w.gl].mean[st.day - 1] + st.shift) : tempAt(w, st.day), by = {};
  for (const id of st.sp ? w.sp.filter(x => x === st.sp) : w.sp) { const k = M.lead(M.at(PH[w.id][id], st.day)); if (k) (by[k] ??= []).push(S[id].short); }
  return `${w.name}, ${t.toFixed(1)} °C\n` + (M.ORDER.filter(k => by[k]).map(k => `${NAME[k]}: ${list(by[k], 5)}`).join('\n') || (st.sp && !w.sp.includes(st.sp) ? `No ${low(S[st.sp].short)} on record` : 'Quiet on this date'));
}

/* ---------- side panel ---------- */
const kDot = k => `<i class="k ${k}"></i>`;
const phaseText = (s, w, p) => {
  if (p.k === 'run') return p.note === 'fall' ? `Fall run ${span(p)}` : `Moves up ${span(p)}${p.peak ? `, busiest around ${dn(p.peak)}` : ''}`;
  if (p.k === 'spawn') return `Spawns ${span(p)}`;
  if (p.k === 'feed') return `Feeds best ${span(p)}${p.note === 'deep' && p.from ? `, deep from ${dn(p.from)} to ${dn(p.to)}` : ''}`;
  return null;
};
/* long lists show eight rows until asked for more */
let open = '';
const cut = (k, a) => a.length > 10 && open !== k ? a.slice(0, 8) : a;
const more = (k, a) => a.length > 10 ? `<p style="margin-top:10px"><button class="plain" data-more="${open === k ? '' : k}">${open === k ? 'Show fewer' : `Show all ${a.length}`}</button></p>` : '';
function panel() {
  const w = W[st.wa], el = $('panel'); let h = '';
  if (w) {
    const T = tempAt(w, st.day, 'open'), g = w.gl && FISH.lakes[w.gl];
    h = `<h3>${w.name}</h3><div class="sub">${w.region === w.name ? 'Great Lakes' : w.region}, fisheries zone <a href="https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-${w.fmz}">${w.fmz}</a></div>
      <div class="big"><b>${T.toFixed(1)} °C</b><span>usual water on ${dn(st.day)}</span></div>
      <div class="sub">${g ? `Lake-wide surface average. ${w.bay ? `Shallow bays follow ${w.bay} and read ${tempAt(w, st.day, 'bay').toFixed(1)} °C.` : ''}` : w.est ? `No long record here. Borrowed from ${w.est}.` : `From ${w.n.toLocaleString('en-CA')} readings, most within ${w.sd} °C of this.`}</div>
      <label class="meter" for="rd">Got a thermometer? <input id="rd" type="number" inputmode="decimal" step="0.5" min="0" max="30" placeholder="°C"> <span>today's reading</span></label>
      <div class="sub">Shifts the dates by the difference from normal, up to 3 °C. Good for the next few weeks, not the whole year.</div>`;
    const ids = [...w.sp].sort((a, b) => key(w, a) - key(w, b));
    for (const id of ids) {
      if (st.sp && id !== st.sp) continue;
      const s = S[id], ph = PH[w.id][id], k = M.lead(M.at(ph, st.day)), reg = FISH.regs[w.fmz]?.[id];
      const hot = s.regime === 'coldwater' && w.kind === 'river' && !s.riverOnly && T > 20;
      h += `<button class="row" data-sp="${id}"><strong><span>${s.name}</span><em>${k ? kDot(k) + ' ' + (k === 'winter' ? (M.at(ph, st.day).find(p => p.k === 'winter').note === 'hold' ? 'Holding' : 'Under ice') : NAME[k]) : 'Quiet'}</em></strong>
        <small>${ph.map(p => phaseText(s, w, p)).filter(Boolean).join('. ') || 'No clear peak here'}.${hot ? ' <b>Water is over 20 °C: too warm to release trout safely.</b>' : ''}${w.added.includes(id) ? ' Added by hand, not in the MNR survey list for this water.' : ''}</small>
        ${reg ? `<small>Zone ${w.fmz} general season: ${reg}.</small>` : ''}</button>`;
    }
    h += `<p class="sub" style="margin-top:12px">Seasons are the general zone rule. This ${w.kind} may have its own dates or closed stretches, so check the zone ${w.fmz} page.</p>`;
    if (st.sp && !w.sp.includes(st.sp)) h += `<p style="margin-top:16px">No ${low(S[st.sp].name)} on record in this water.</p>`;
    h += `<p style="margin-top:16px"><button class="plain" data-clear="${st.sp && w.sp.length > 1 ? 'sp' : 'wa'}">${st.sp && w.sp.length > 1 ? 'Show every fish here' : 'Back to all waters'}</button></p>`;
  } else {
    h = `<h3>On ${dn(st.day)}</h3><div class="sub">${st.sp ? S[st.sp].name : 'All fish'}, all waters. Pick a river or a fish for its dates.</div>`;
    const ids = st.sp ? [st.sp] : CALORDER;
    for (const k of M.ORDER) {
      const rows = ids.map(id => [id, WA.filter(w => w.sp.includes(id) && M.lead(M.at(PH[w.id][id], st.day)) === k)]).filter(r => r[1].length).sort((a, b) => b[1].length - a[1].length);
      if (!rows.length) continue;
      h += `<div class="grp"><b>${kDot(k)}${k === 'winter' ? 'Under ice or holding' : NAME[k]}</b>`;
      if (st.sp) h += cut(k, rows[0][1]).map(w => `<button class="row" data-wa="${w.id}"><strong><span>${w.name}</span><em>${tempAt(w, st.day, M.bayFish(S[st.sp]) ? 'bay' : 'open').toFixed(1)} °C</em></strong></button>`).join('') + more(k, rows[0][1]);
      else h += rows.map(([id, ws]) => `<button class="row" data-sp="${id}"><strong><span>${S[id].name}</span><em>${many(ws.length, 'water')}</em></strong><small>${list(ws.map(shortName))}</small></button>`).join('');
      h += '</div>';
    }
    const nx = nextUp(st.sp ? 6 : 5);
    if (nx.length) h = h.replace('</div>', `</div><div class="grp"><b>Next to move upstream</b>${nx.map(([d, id, w]) => `<button class="row" data-sp="${id}" data-wa="${w.id}"><strong><span>${st.sp ? w.name : S[id].name}</span><em>about ${dn(st.day + d)}</em></strong><small>${st.sp ? `in ${many(d, 'day')}` : `${w.name} first, in ${many(d, 'day')}`}</small></button>`).join('')}</div>`);
  }
  el.innerHTML = h;
}
const key = (w, id) => { const k = M.lead(M.at(PH[w.id][id], st.day)); return (k ? M.ORDER.indexOf(k) : 9) * 100 + CALORDER.indexOf(id); };
function nextUp(max) {
  const best = [];
  for (const w of WA) for (const id of w.sp) if (!st.sp || id === st.sp) for (const p of PH[w.id][id]) if (p.k === 'run') best.push([(p.a - st.day + D) % D || D, id, w]);
  best.sort((a, b) => a[0] - b[0]);
  if (st.sp) { const soon = best.filter(b => b[0] <= 90); return (soon.length ? soon : best.slice(0, 3)).slice(0, max); }
  /* across all fish, only those not already on the move somewhere */
  const seen = new Set(best.filter(([, id, w]) => M.at(PH[w.id][id], st.day).some(p => p.k === 'run')).map(b => b[1])); return best.filter(b => !seen.has(b[1]) && seen.add(b[1])).slice(0, max);
}
function headline() {
  const A = WA.filter(w => !st.wa || w.id === st.wa), c = {};
  for (const w of A) for (const id of w.sp) if (!st.sp || id === st.sp) for (const k of new Set(M.at(PH[w.id][id], st.day).map(p => p.k))) if (k === 'run' || k === 'spawn') ((c[k] ??= {})[id] ??= []).push(w);
  const say = (k, v) => { const e = Object.entries(c[k] || {}).sort((a, b) => b[1].length - a[1].length); return e.length ? `${list(e.map(([id]) => low(S[id].short)), 3)} are ${v}` : ''; };
  const bits = [say('run', 'moving upstream'), say('spawn', 'spawning')].filter(Boolean), nx = nextUp(1)[0];
  const where = st.wa ? ` in ${the(W[st.wa])}` : '';
  const one = st.sp && ['run', 'spawn'].filter(k => c[k]).map(k => `${k === 'run' ? 'moving upstream' : 'spawning'}${st.wa ? '' : ` in ${many(c[k][st.sp].length, 'water')}`}`).join(' and ');
  let t = one ? `On ${dn(st.day)}${where}, ${low(S[st.sp].short)} are ${one}.` : bits.length ? `On ${dn(st.day)}${where}, ${bits.join('. Meanwhile ')}.` : `${dn(st.day)}${where} is between runs${st.sp ? ` for ${low(S[st.sp].short)}` : ''}.`;
  if (!st.wa && nx) t += ` Next to start: ${low(S[nx[1]].short)} in ${the(nx[2])}, about ${dn(st.day + nx[0])}.`;
  $('headline').textContent = t;
}

/* ---------- timeline ---------- */
let HI = [];
function histogram() {
  const run = Array(D + 1).fill(0), spawn = Array(D + 1).fill(0);
  for (const w of WA) if (!st.wa || st.wa === w.id) for (const id of w.sp) if (!st.sp || id === st.sp) for (const p of PH[w.id][id]) if (p.k === 'run' || p.k === 'spawn') for (let d = p.a; d <= p.b; d++) (p.k === 'run' ? run : spawn)[d]++;
  HI = [run, spawn]; drawScrub();
}
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), M1 = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
function drawScrub() {
  const el = $('hist'), w = el.parentElement.clientWidth, H = 54, X = d => 8 + (d - 1) / (D - 1) * (w - 16), [run, spawn] = HI, top = Math.max(1, ...run.map((v, i) => v + spawn[i]));
  let a = '', b = ''; const bw = Math.max(1.5, (w - 16) / 122 - 1.2);
  for (let d = 2; d < D; d += 3) { const r = run[d] / top * H, s = spawn[d] / top * H, x = (X(d) - bw / 2).toFixed(1);
    if (r) a += `M${x} ${H}h${bw.toFixed(1)}v${-r.toFixed(1)}h${-bw.toFixed(1)}z`; if (s) b += `M${x} ${(H - r - (r ? 1 : 0)).toFixed(1)}h${bw.toFixed(1)}v${-s.toFixed(1)}h${-bw.toFixed(1)}z`; }
  const cx0 = X(st.day);
  el.innerHTML = `<line x1="8" x2="${w - 8}" y1="${H}" y2="${H}" stroke="#ffffff55"/><path d="${b}" fill="var(--spawn)"/><path d="${a}" fill="#ff5fa8"/>` +
    MON.map((m, i) => `<text x="${X(M1[i] + 14)}" y="${H + 17}" text-anchor="middle">${w < 460 ? m[0] : m}</text>`).join('') +
    `<line class="cur" x1="${cx0}" x2="${cx0}" y1="-4" y2="${H + 2}" stroke="#fff" stroke-width="2.5"/><circle cx="${cx0}" cy="-2" r="6" fill="#fff"/>`;
}

/* ---------- calendar ---------- */
const bar = (k, a, b, t, o = 1) => `<i class="${k}" style="left:${((a - 1) / D * 100).toFixed(2)}%;width:${((b - a + 1) / D * 100).toFixed(2)}%;opacity:${o}" data-t="${t}"></i>`;
const barsOf = (nm, ph) => ph.map(p => bar(p.k, p.a, p.b, `${nm}\n${p.k === 'winter' ? (p.note === 'hold' ? 'Holding in deep pools' : 'Ice season') : p.note === 'fall' ? 'Fall run' : NAME[p.k]}: ${span(p)}${p.peak ? `\nBusiest around ${dn(p.peak)}` : ''}${p.note === 'below' ? '\nWarmest water of the year, still below its ideal' : ''}${p.note === 'deep' && p.from ? `\nDeep, below the warm layer, ${dn(p.from)} to ${dn(p.to)}` : ''}`)).join('');
const main = ph => ph.find(p => p.k === 'run' && !p.note) || ph.find(p => p.k === 'spawn');
function calendar() {
  let rows, h2, p;
  const w = W[st.wa], s = S[st.sp];
  if (s && !w) {
    const ws = WA.filter(x => x.sp.includes(s.id)).map(x => [x, PH[x.id][s.id], main(PH[x.id][s.id])]).sort((a, b) => (a[2]?.k === 'run' ? 0 : 1) - (b[2]?.k === 'run' ? 0 : 1) || (a[2]?.a ?? 999) - (b[2]?.a ?? 999));
    h2 = `Where and when: ${low(s.name)}`; p = `Every water on the map with ${low(s.short)}, ${ws.some(r => r[2]?.k === 'run') ? 'earliest run first' : 'earliest spawning first'}. Tap a name to open it.`;
    rows = ws.map(([x, ph, m]) => [`data-wa="${x.id}"`, x.name, barsOf(x.name, ph), m ? `${m.k === 'run' ? 'Up' : 'Spawns'} ${dn(m.a)}` : '']);
  } else if (w) {
    h2 = `The fish year: ${w.name}`; p = 'Every sport fish on record here. Tap a fish to see it across the province.';
    rows = [...w.sp].sort((a, b) => (main(PH[w.id][a])?.a ?? 999) - (main(PH[w.id][b])?.a ?? 999)).map(id => { const ph = PH[w.id][id], m = main(ph); return [`data-sp="${id}"`, S[id].name, barsOf(S[id].name, ph), m ? `${m.k === 'run' ? 'Up' : 'Spawns'} ${dn(m.a)}` : '']; });
  } else {
    h2 = 'The fish year across Ontario'; p = 'Stronger colour means more waters are at that stage. The dates on the right are the first and last waters to start. Tap a fish to split it out by river.';
    rows = CALORDER.map(id => {
      const ws = WA.filter(x => x.sp.includes(id)); let b = '', first = null, last = null;
      for (const k of M.ORDER) {
        const c = Array(D + 2).fill(0); for (const x of ws) { const set = new Set(); for (const q of PH[x.id][id]) if (q.k === k) for (let d = q.a; d <= q.b; d++) set.add(d); set.forEach(d => c[d]++); }
        const mx = Math.max(...c); if (!mx) continue; const lv = d => c[d] ? Math.ceil(c[d] / mx * 4) : 0;
        for (let a = 1; a <= D;) { let e = a; while (e < D && lv(e + 1) === lv(a)) e++; if (lv(a)) { const m = Math.max(...c.slice(a, e + 1)); b += bar(k, a, e, `${S[id].name}\n${k === 'winter' ? 'Winter: ice or holding' : NAME[k]}, ${dn(a)} to ${dn(e)}\nup to ${m} of ${many(ws.length, 'water')}`, [0, .3, .52, .76, 1][lv(a)]); } a = e + 1; }
      }
      const ms = ws.map(x => main(PH[x.id][id])).filter(Boolean), runs = ms.filter(m => m.k === 'run'), use = runs.length ? runs : ms;
      if (use.length) { first = Math.min(...use.map(m => m.a)); last = Math.max(...use.map(m => m.a)); }
      return [`data-sp="${id}"`, S[id].name, b, first ? `${runs.length ? 'Up' : 'Spawns'} ${first === last ? dn(first) : `${dn(first)} to ${dn(last)}`}` : ''];
    });
  }
  $('calh').textContent = h2; $('calp').textContent = p;
  const all = rows.length, short = s && !w && innerWidth < 640 && all > 14 && open !== 'cal'; if (short) rows = rows.slice(0, 12);
  $('cal').innerHTML = `<div class="cr h"><span></span><div class="mon">${MON.map(m => `<span>${innerWidth < 640 ? m[0] : m}</span>`).join('')}</div><span class="d">Starts</span></div>` +
    rows.map(r => `<div class="cr"><button ${r[0]}>${r[1]}</button><div class="lane">${r[2]}<u></u></div><span class="d">${r[3]}</span></div>`).join('') + (short ? `<p style="margin-top:12px"><button class="plain" data-more="cal">Show all ${all}</button></p>` : '');
  moveLines();
}
const moveLines = () => { const x = ((st.day - .5) / D * 100) + '%'; for (const u of document.querySelectorAll('.lane u')) u.style.left = x; };

/* ---------- temperature chart ---------- */
let CH = null;
function chart() {
  const w = W[st.wa] || W.ontario, s = S[st.sp], g = w.gl && FISH.lakes[w.gl], el = $('chart'), cw = el.parentElement.clientWidth, H = 360, l = 34, r = 12, t = 14, b = 26;
  const X = d => l + (d - 1) / (D - 1) * (cw - l - r), Y = v => H - b - Math.min(30, v) / 30 * (H - b - t), sh = st.shift;
  const line = a => a.map((v, i) => v == null ? '' : `${i && a[i - 1] != null ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(Math.max(0, v)).toFixed(1)}`).join('');
  const T = M.curve(w, FISH, sh, 'open'), bay = g && w.c ? M.curve(w, FISH, sh, 'bay') : null;
  const lo = g ? g.lo.map(v => v + sh) : T.map(v => v - w.sd), hi = g ? g.hi.map(v => v + sh) : T.map(v => v + w.sd * Math.max(.25, Math.min(1, v / 4)));
  const band = line(hi) + lo.map((v, i) => [i, v]).reverse().map(([i, v]) => `L${X(i + 1).toFixed(1)} ${Y(Math.max(0, v)).toFixed(1)}`).join('') + 'z';
  let o = '';
  if (s) {
    const [a, c] = s.spawn; o += `<rect x="${l}" width="${cw - l - r}" y="${Y(c)}" height="${Y(a) - Y(c)}" fill="var(--spawn)" opacity=".24"/><text class="lab" x="${l + 8}" y="${Y(c) + 15}">Spawns at ${a} to ${c} °C</text>`;
    if (s.move != null) o += `<line x1="${l}" x2="${cw - r}" y1="${Y(s.move)}" y2="${Y(s.move)}" stroke="var(--run)" stroke-width="2" stroke-dasharray="6 5"/><text class="lab" x="${cw - r - 4}" y="${Y(s.move) + (s.dir === 'spring' ? 15 : -6)}" text-anchor="end">${s.dir === 'spring' ? 'Starts up once above' : 'Starts up once below'} ${s.move} °C</text>`;
  }
  const yr = g ? `<path d="${line(g.now)}" fill="none" stroke="var(--run)" stroke-width="2"/>` : '';
  const pk = T.indexOf(Math.max(...T)) + 1;
  el.innerHTML = [0, 5, 10, 15, 20, 25, 30].map(v => `<line x1="${l}" x2="${cw - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('') +
    MON.map((m, i) => `<text x="${X(M1[i] + 14)}" y="${H - 7}" text-anchor="middle">${cw < 480 ? m[0] : m}</text>`).join('') + o +
    `<path d="${band}" fill="var(--accent)" opacity=".17"/>` + (bay ? `<path d="${line(bay)}" fill="none" stroke="var(--soft)" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>` : '') + yr +
    `<path d="${line(T)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>` +
    `<line id="cday" x1="${X(st.day)}" x2="${X(st.day)}" y1="${t}" y2="${H - b}" stroke="var(--ink)" stroke-width="1.5"/><circle id="cpt" cx="${X(st.day)}" cy="${Y(T[st.day - 1])}" r="5" fill="var(--accent)" stroke="var(--panel)" stroke-width="2"/>`;
  $('chh').textContent = `Water temperature: ${w.name}`;
  const last = g && g.now.length, dv = g && (g.now[last - 1] - g.mean[last - 1]);
  $('chp').innerHTML = (g ? `Solid blue: lake-wide surface average, ${g.years[0]} to ${g.years[1]}. Shading: the range in 8 years of 10. <b style="color:var(--run)">Pink: ${g.year}</b>, ${Math.abs(dv) < .15 ? 'right at normal' : `${Math.abs(dv).toFixed(1)} °C ${dv > 0 ? 'above' : 'below'} normal`} on ${dn(last)}.${bay ? ' Dotted: shallow bays and river mouths, which warm weeks sooner.' : ''}`
    : `Line: average for the date. Shading: typical spread of single readings.${w.est ? ` Borrowed from ${w.est}.` : ''}`) + (s ? '' : ' Choose a fish to see its temperatures on the chart.') + (sh ? ` Shown ${Math.abs(sh)} °C ${sh > 0 ? 'warmer' : 'colder'} than average.` : '');
  CH = { X, l, r, cw, T, bay, g, w };
}
function facts() {
  const s = S[st.sp] || S.rainbow, r = [];
  $('fh').textContent = s.name;
  const cm = s.length.replace(/ ?[TFS]L.*/, '').split('-').map(v => Math.round(v)).join(' to ');
  r.push(['Scientific name', `<i>${s.sci}</i>`], ['Usual size', `${cm} cm`], ['Ontario record', /\d/.test(s.record) ? `${s.record} kg` : 'none listed'], ['Lives', `${s.life.replace(/-/g, ' to ')} years`]);
  if (s.move != null) r.push(['Starts upstream', `${s.dir === 'spring' ? 'as water warms past' : 'as water cools past'} ${s.move} °C${s.earliest ? ', from mid-August' : ''} <span style="color:var(--soft)">(${{ cal: 'set from Ontario fish counts', lit: 'published figure', est: 'estimate' }[s.basis]})</span>`]);
  if (s.startDate) r.push(['Starts upstream', 'early August on average, not tied to one temperature']);
  r.push(['Spawns', `${s.spawn.join(' to ')} °C, ${s.months.replace('-', ' to ')}`]);
  if (s.pref) r.push(['Prefers', `${s.pref.join(' to ')} °C`]);
  r.push(['Where to look', s.habitat[0].toUpperCase() + s.habitat.slice(1)], ['In Ontario', ({ 'native/introduced': 'Native, also stocked' }[s.origin] || s.origin[0].toUpperCase() + s.origin.slice(1)) + (s.protected ? ', listed as Endangered' : '')], ['Good to know', s.tip]);
  $('facts').innerHTML = r.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
function degrees() {
  const pc = v => v / 35 * 100, B = (k, a, b, t) => `<i class="${k}" style="left:${pc(a)}%;width:${k === 'run' ? 4 + 'px' : pc(b - a) + '%'}" data-t="${t}"></i>`;
  const order = [...SP].sort((a, b) => (a.spawn[0] + a.spawn[1]) - (b.spawn[0] + b.spawn[1]));
  $('deg').innerHTML = order.map(s => `<div class="tr${s.id === st.sp ? ' on' : ''}"><button data-sp="${s.id}">${s.name}</button><div class="deg">${B('spawn', ...s.spawn, `${s.name}\nSpawns at ${s.spawn.join(' to ')} °C`)}${s.pref ? B('feed', ...s.pref, `${s.name}\nPrefers ${s.pref.join(' to ')} °C`) : ''}${s.move != null ? B('run', s.move, 0, `${s.name}\nStarts upstream ${s.dir === 'spring' ? 'above' : 'below'} ${s.move} °C`) : ''}</div></div>`).join('') +
    `<div class="tr" style="border:0"><span></span><div class="axis">${[0, 5, 10, 15, 20, 25, 30, 35].map(v => `<span>${v}°</span>`).join('')}</div></div>`;
}
function checks() {
  const r = (s, w) => M.phases(S[s], W[w], FISH, 0).find(p => p.k === 'run' && !p.note);
  $('chk').innerHTML = '<b></b><b>Map</b><b>Counted</b>' + [['Ganaraska steelhead, busiest', r('rainbow', 'ganaraska').peak, 'Apr 4 to 24'], ['Ganaraska Chinook, busiest', r('chinook', 'ganaraska').peak, 'Sep 10 to 14'],
    ['Credit Chinook, first fish', r('chinook', 'credit').a, 'Aug 20 to Sep 2'], ['Credit Chinook, busiest', r('chinook', 'credit').peak, 'Sep 13 to Oct 6'], ['Ganaraska coho, first fish', r('coho', 'ganaraska').a, 'Aug 19 to Sep 5'],
    ['Ganaraska coho, busiest', r('coho', 'ganaraska').peak, 'Sep 20'], ['Credit coho, first fish', r('coho', 'credit').a, 'Sep 8 to 14']].map(([a, b, c]) => `<span>${a}</span><b>${dn(b).replace('.', '')}</b><span>${c}</span>`).join('');
}

/* ---------- render ---------- */
function dayChanged() { $('date').textContent = dn(st.day); const d = $('day'); d.value = st.day; d.setAttribute('aria-valuetext', dn(st.day)); $('today').hidden = st.day === TODAY; drawScrub(); draw(); panel(); headline(); moveLines(); chartDay(); }
function chartDay() { if (!CH) return; const x = CH.X(st.day), c = $('cday'); c.setAttribute('x1', x); c.setAttribute('x2', x); const p = $('cpt'); p.setAttribute('cx', x); p.setAttribute('cy', 360 - 26 - Math.min(30, CH.T[st.day - 1]) / 30 * (360 - 40)); }
function render() {
  $('sp').value = st.sp; $('wa').value = st.wa; $('vw').value = st.vw; $('shift').value = st.shift;
  $('shiftt').innerHTML = `This season: <b>${st.shift ? `${Math.abs(st.shift)} °C ${st.shift > 0 ? 'warmer' : 'colder'} than average` : 'average'}</b>`;
  histogram(); calendar(); chart(); facts(); degrees(); dayChanged(); save();
}
function setShift(v) { st.shift = Math.max(-3, Math.min(3, v)); recompute(); render(); }
function pick(o) {
  if ('sp' in o) st.sp = o.sp; if ('wa' in o) st.wa = o.wa;
  const w = W[st.wa]; if (w && o.wa) { const x = sx(w.x), y = sy(w.y); if (x < 40 || y < 40 || x > vw - 40 || y > vh - 40) { view.k = Math.max(view.k, .1); view.x = w.x - vw / 2 / view.k; view.y = w.y - vh / 2 / view.k; } }
  render();
}

$('sp').innerHTML = '<option value="">All fish</option>' + GROUPS.map(([g, l]) => `<optgroup label="${g}">${l.map(id => `<option value="${id}">${S[id].name}</option>`).join('')}</optgroup>`).join('');
{ const by = {}; for (const w of WA) (by[w.kind === 'lake' ? 'Lakes' : w.region + ' rivers'] ??= []).push(w);
  $('wa').innerHTML = '<option value="">All waters</option>' + Object.entries(by).sort((a, b) => (b[0] === 'Lakes') - (a[0] === 'Lakes')).map(([g, l]) => `<optgroup label="${g}">${l.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</optgroup>`).join(''); }
$('sp').onchange = e => pick({ sp: e.target.value }); $('wa').onchange = e => pick({ wa: e.target.value });
$('vw').onchange = e => { st.vw = e.target.value; fitView(st.vw); draw(); save(); };
$('day').oninput = e => { stop(); st.day = +e.target.value; dayChanged(); };
$('shift').oninput = e => setShift(+e.target.value);
$('today').onclick = () => { stop(); st.day = TODAY; dayChanged(); };
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-sp],button[data-wa],button[data-clear],button[data-more]'); if (!b) return;
  if ('more' in b.dataset) { open = b.dataset.more; panel(); return calendar(); }
  if (b.dataset.clear) return pick({ [b.dataset.clear]: '' });
  const o = {}, inPanel = b.closest('#panel');
  if (b.dataset.sp) o.sp = b.dataset.sp; if (b.dataset.wa) o.wa = b.dataset.wa;
  if (!inPanel && b.dataset.sp) o.wa = '';
  pick(o); if (b.closest('#cal')) $('calh').scrollIntoView({ block: 'start' });
});
$('panel').addEventListener('change', e => { if (e.target.id !== 'rd' || e.target.value === '') return; const w = W[st.wa], v = +e.target.value; st.day = TODAY; setShift(Math.round((v - M.curve(w, FISH, 0, 'open')[TODAY - 1]) * 2) / 2); });

const PLAY = '<svg width="16" height="18"><path d="M1 1l14 8-14 8z" fill="currentColor"/></svg>', PAUSE = '<svg width="16" height="18"><path d="M2 1h4v16H2zM10 1h4v16h-4z" fill="currentColor"/></svg>';
let timer = 0;
function stop() { clearInterval(timer); timer = 0; $('play').innerHTML = PLAY; $('play').setAttribute('aria-label', 'Play through the year'); }
$('play').onclick = () => { if (timer) return stop(); $('play').innerHTML = PAUSE; $('play').setAttribute('aria-label', 'Pause'); const slow = matchMedia('(prefers-reduced-motion:reduce)').matches; timer = setInterval(() => { st.day = (st.day - 1 + (slow ? 7 : 1)) % D + 1; dayChanged(); }, slow ? 900 : 80); };
stop();

/* map input: drag to pan (two fingers on touch, so the page still scrolls), pinch or ctrl+wheel to zoom */
const pt = new Map(); let moved = 0;
cv.addEventListener('pointerdown', e => { pt.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  const p = pt.get(e.pointerId);
  if (!p) { const id = hit(e.offsetX, e.offsetY); cv.classList.toggle('hit', !!id); if (id) showTip(waterTip(W[id]), e.clientX, e.clientY); else hideTip(); return; }
  const q = [e.offsetX, e.offsetY], a = [...pt.values()], c = v => [v.reduce((s, k) => s + k[0], 0) / v.length, v.reduce((s, k) => s + k[1], 0) / v.length], dist = v => v.length > 1 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0;
  const c0 = c(a), d0 = dist(a); pt.set(e.pointerId, q); const v2 = [...pt.values()], c1 = c(v2), d1 = dist(v2);
  moved += Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) + Math.abs(d1 - d0); if (moved < 5) return;
  hideTip(); cv.classList.add('drag'); view.x -= (c1[0] - c0[0]) / view.k; view.y -= (c1[1] - c0[1]) / view.k; if (d0 && d1) zoomAt(d1 / d0, ...c1); else draw();
});
const up = e => { if (pt.delete(e.pointerId) && e.type === 'pointerup' && moved < 5) { const id = hit(e.offsetX, e.offsetY); if (id) { hideTip(); pick({ wa: id }); } else if (st.wa) pick({ wa: '' }); } cv.classList.remove('drag'); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', hideTip);
cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY / 200), e.offsetX, e.offsetY); }, { passive: false });
cv.addEventListener('dblclick', e => zoomAt(1.8, e.offsetX, e.offsetY));
cv.addEventListener('keydown', e => { const s = 60 / view.k, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (m) { view.x += m[0]; view.y += m[1]; draw(); } else if (e.key === '+' || e.key === '=') zoomAt(1.4); else if (e.key === '-') zoomAt(1 / 1.4); else return; e.preventDefault(); });
$('zin').onclick = () => zoomAt(1.6); $('zout').onclick = () => zoomAt(1 / 1.6);

$('chart').addEventListener('pointermove', e => { if (!CH) return; const x = e.clientX - $('chart').getBoundingClientRect().left, d = Math.max(1, Math.min(D, Math.round((x - CH.l) / (CH.cw - CH.l - CH.r) * (D - 1)) + 1)), now = CH.g?.now[d - 1];
  showTip(`${dn(d)}\nUsual: ${CH.T[d - 1].toFixed(1)} °C${CH.bay ? `\nShallow bays: ${CH.bay[d - 1].toFixed(1)} °C` : ''}${now != null ? `\n${CH.g.year}: ${now.toFixed(1)} °C` : ''}`, e.clientX, e.clientY); });
$('chart').addEventListener('pointerleave', hideTip);
$('chart').addEventListener('click', e => { const x = e.clientX - $('chart').getBoundingClientRect().left; st.day = Math.max(1, Math.min(D, Math.round((x - CH.l) / (CH.cw - CH.l - CH.r) * (D - 1)) + 1)); dayChanged(); });

/* ---------- start ---------- */
let first = true;
function size() {
  const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  const cxm = view.x + vw / 2 / view.k, cym = view.y + vh / 2 / view.k; vw = r.width; vh = r.height; cv.width = vw * dpr; cv.height = vh * dpr;
  if (first) { fitView(st.vw); first = false; } else { view.x = cxm - vw / 2 / view.k; view.y = cym - vh / 2 / view.k; }
  paint();
}
const theme = () => { readColours(); draw(); };
readColours(); recompute(); checks();
const sizer = new ResizeObserver(() => { size(); });
const start = d => { if (d?.day) Object.assign(st, d); if (st.shift) recompute(); size(); render(); sizer.observe(cv.parentElement); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ ...st }));
hot?.ready ? hot.ready(start) : start(hot?.data);
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; drawScrub(); calendar(); chart(); } });
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
document.fonts?.ready.then(draw);
$('built').textContent = `Data built ${FISH.built}. Great Lakes temperatures run to ${dn(FISH.lakes.o.now.length)}, ${FISH.lakes.o.year}.`;
}
