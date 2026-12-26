// node test/model.test.js : checks the run model against published fishway counts.
const fs = require('fs'), path = require('path'), assert = require('assert');
globalThis.window = globalThis;
for (const f of ['data/fish.js', 'data/geo.js', 'model.js', 'seasons.js']) (0, eval)(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const M = FishModel, S = Object.fromEntries(FISH.species.map(s => [s.id, s])), W = Object.fromEntries(FISH.waters.map(w => [w.id, w]));
const day = M.mdToDay, name = d => new Date(Date.UTC(2001, 0, d)).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const run = (s, w, off) => M.phases(S[s], W[w], FISH, off).find(p => p.k === 'run' && !p.note);
const near = (label, got, lo, hi, slack = 7) => {
  const ok = got >= day(lo) - slack && got <= day(hi) + slack;
  console.log(ok ? 'ok  ' : 'FAIL', label.padEnd(44), name(got).padEnd(8), `observed ${lo} to ${hi}`);
  if (!ok) process.exitCode = 1;
};
// Lake Ontario Management Unit annual reports, 2018, 2021, 2022 and 2023 seasons
near('Ganaraska steelhead, busiest spell', run('rainbow', 'ganaraska').peak, '04-04', '04-22', 0);
near('Ganaraska Chinook, busiest day', run('chinook', 'ganaraska').peak, '09-10', '09-14');
near('Credit Chinook, first fish', run('chinook', 'credit').a, '08-20', '09-02');
near('Credit Chinook, busiest day', run('chinook', 'credit').peak, '09-13', '10-06');
near('Ganaraska coho, first fish', run('coho', 'ganaraska').a, '08-19', '09-05');
near('Ganaraska coho, busiest day (2023)', run('coho', 'ganaraska').peak, '09-20', '09-20');
near('Credit coho, first fish', run('coho', 'credit').a, '09-08', '09-14');

// sanity over every water, species and season shift
let n = 0;
for (const w of FISH.waters) for (const id of w.sp) for (const off of [-3, 0, 3]) for (const p of M.phases(S[id], w, FISH, off)) {
  n++; assert(p.a >= 1 && p.b <= 365 && p.a <= p.b && M.ORDER.includes(p.k), `${w.id} ${id} ${JSON.stringify(p)}`);
}
for (const w of FISH.waters) { const T = M.curve(w, FISH); assert(T.every(t => t >= 0 && t < 30), w.id); assert(w.sp.length, w.id); }
for (const w of FISH.waters.filter(w => w.kind === 'river')) assert(GEO.waters[w.id].join('').length > 20, w.id + ' has no shape');
assert(run('rainbow', 'ganaraska', 2).a < run('rainbow', 'ganaraska', -2).a, 'a warm spring starts the steelhead run earlier');
assert(run('chinook', 'credit', 2).a > run('chinook', 'credit', -2).a, 'a warm fall starts the Chinook run later');
console.log(n, 'phases checked');

// seasons: every date text in the data can be read, and a few known dates come out right
const Q = FishSeasons, iso = (d, y) => new Date(Date.UTC(y, 0, d + (y % 4 === 0 && d > 59 ? 1 : 0))).toISOString().slice(5, 10);
let texts = 0;
for (const z of Object.values(FISH.regs)) for (const t of Object.values(z)) { texts++; assert(Q.ranges(t, 2027), 'zone season not read: ' + t); }
for (const w of FISH.waters) for (const r of w.rules || []) if (r.k !== 'other') { texts++; assert(Q.ranges(r.t, 2027), `${w.id} rule not read: ${r.t}`); }
const eq = (t, y, want) => assert.deepStrictEqual(Q.ranges(t, y).map(r => r.map(d => iso(d, y))), want, t);
eq('fourth Saturday in April to September 30', 2027, [['04-24', '09-30']]);
eq('January 1 to Friday before fourth Saturday in April', 2027, [['01-01', '04-23']]);
eq('third Saturday in May to Labour Day', 2026, [['05-16', '09-07']]);
eq('January 1 to March 1 and second Saturday in May to December 31', 2027, [['01-01', '03-01'], ['05-08', '12-31']]);
const sea = (w, s, d, y = 2027) => Q.check(W[w], s, FISH, day(d), y).s;
assert.equal(sea('ganaraska', 'rainbow', '04-08'), 'part'); assert.equal(sea('ganaraska', 'rainbow', '05-30'), 'open');
assert.equal(sea('credit', 'chinook', '09-15'), 'part', 'a stretch of the lower Credit is closed from August 15');
assert.equal(sea('nipissing', 'walleye', '10-27'), 'closed'); assert.equal(sea('simcoe', 'musky', '07-15'), 'closed');
assert.equal(sea('moira', 'musky', '04-15'), 'closed', 'a size limit alone must not open the season');
console.log(texts, 'season texts read');

// flow and river routes
let flows = 0;
for (const w of FISH.waters) if (w.flow) { flows++; const f = w.flow; for (const k of ['lo', 'q', 'hi', 'up']) assert.equal(f[k].length, 73, w.id); assert(f.q.every((v, i) => f.lo[i] <= v && v <= f.hi[i] && f.up[i] >= 0 && f.up[i] <= 1), w.id + ' flow'); }
for (const w of FISH.waters.filter(w => w.kind === 'river')) assert((GEO.tracks[w.id] || '').split(',').length > 2, w.id + ' has no route');
console.log(flows, 'rivers with flow');
if (process.argv.includes('-v')) for (const [s, ws] of Object.entries({ rainbow: ['ganaraska', 'credit', 'saugeen', 'nottawasaga', 'grand', 'kam', 'goulais', 'nipigonr'], chinook: ['ganaraska', 'credit', 'saugeen', 'stmarys', 'nipigonr'], walleye: ['thames', 'grand', 'trent', 'moira', 'nipissing', 'lotw', 'superior', 'ontario', 'simcoe'], smallmouth: ['simcoe', 'superior', 'ontario', 'lotw', 'erie'], laketrout: ['simcoe', 'superior', 'ontario', 'temagami'], pike: ['rice', 'scugog', 'simcoe', 'lotw', 'nipigonl'], sturgeon: ['rainyr', 'nottawasaga', 'kam', 'stclairr'], brook: ['nipigonr', 'credit', 'superior'], musky: ['ottawa', 'french', 'stclair'], burbot: ['simcoe'], whitebass: ['grand', 'thames'], pink: ['stmarys', 'garden'], atlantic: ['credit'], brown: ['credit', 'ontario'], crappie: ['rice'], whitefish: ['simcoe', 'huron'], cisco: ['simcoe'], perch: ['simcoe','erie'], catfish: ['thames'], coho:['nipigonr'] }))
  for (const w of ws) if (W[w].sp.includes(s)) console.log(s.padEnd(11), w.padEnd(12), M.phases(S[s], W[w], FISH).map(p => `${p.k}${p.note ? '/' + p.note : ''} ${name(p.a)}–${name(p.b)}${p.peak ? ' pk ' + name(p.peak) : ''}`).join(' · ')); else console.log('--', s, w);
