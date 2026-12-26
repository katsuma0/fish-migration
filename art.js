/* Drawings of the 24 fish, built from a few body measurements each. fishArt.defs() goes in the page once; fishArt.use(id) draws one.
   The box is 240 by 100, facing left. */
(function (root) {
  /* up/dn: body depth above and below the midline; at: where the back is highest (0 to 1); nose: bluntness; ped: tail-base half depth */
  const F = {
    rainbow:   { up: 19, dn: 19, at: .42, back: '#5d7348', mid: '#c9d0c2', belly: '#f4f3ec', fin: '#8b9a72', adi: 1, marks: ['spots', '#26301f', 80, 1, 1], band: '#d8607a' },
    chinook:   { up: 22, dn: 21, at: .42, back: '#3f5a52', mid: '#a9b5ae', belly: '#eceee9', fin: '#6c7f77', adi: 1, marks: ['spots', '#1a2623', 60, .55, 1] },
    coho:      { up: 20, dn: 20, at: .42, back: '#3b5d74', mid: '#b9c4ca', belly: '#f0f1ee', fin: '#6f8492', adi: 1, marks: ['spots', '#1d2c38', 34, .4, .5] },
    pink:      { up: 24, dn: 19, at: .36, back: '#5c6e5b', mid: '#c0bfae', belly: '#f3f0e6', fin: '#7f8a72', adi: 1, hump: 8, marks: ['spots', '#2a3329', 40, .55, 1, 2.6], band: '#d3a0a0' },
    atlantic:  { up: 18, dn: 18, at: .42, back: '#4d5c5f', mid: '#c4cbca', belly: '#f6f6f2', fin: '#6f7c7e', adi: 1, marks: ['x', '#1f2829', 26, .6, 0] },
    brown:     { up: 20, dn: 20, at: .42, back: '#6b5327', mid: '#c79b4b', belly: '#f0dca6', fin: '#a2813f', adi: 1, tail: 'square', marks: ['halo', '#3a2a14', 34, .85, 0, 2.6, '#c33d2b'] },
    brook:     { up: 21, dn: 20, at: .42, back: '#3e4f33', mid: '#7f8758', belly: '#e58a4a', fin: '#d9683a', adi: 1, tail: 'square', edge: 1, marks: ['pale', '#d9d28e', 46, .8, 0, 2.4, '#c8433a'] },
    laketrout: { up: 19, dn: 19, at: .4, back: '#4a554d', mid: '#8b968a', belly: '#eceade', fin: '#8d8a72', adi: 1, tail: 'deep', edge: 1, marks: ['pale', '#e3e3d0', 90, .95, 1, 1.9] },
    whitefish: { up: 24, dn: 19, at: .34, back: '#6b7a6a', mid: '#cfd6d2', belly: '#fafaf6', fin: '#a7aea6', adi: 1, tail: 'deep', small: 1 },
    cisco:     { up: 15, dn: 15, at: .4, back: '#4f6f7c', mid: '#ccd8dc', belly: '#fbfbf8', fin: '#a5b0b2', adi: 1, tail: 'deep', small: 1 },
    walleye:   { up: 17, dn: 16, at: .36, back: '#5e5a2c', mid: '#c3a94e', belly: '#f7f3dc', fin: '#a7924a', dors: 'two', marks: ['saddle', '#3f3d1c', 6], eye: '#e8ecd8', nose: .3, tip: 1 },
    sauger:    { up: 14, dn: 13, at: .36, back: '#5c5236', mid: '#b99c66', belly: '#f4efdf', fin: '#a08a5b', dors: 'two', marks: ['saddle', '#40361f', 4, 1], eye: '#dfe4d0', nose: .3 },
    perch:     { up: 23, dn: 18, at: .33, back: '#59662a', mid: '#e2c13f', belly: '#fbf6df', fin: '#c9a93a', low: '#ee8a34', dors: 'two', marks: ['bars', '#46521f', 7], nose: .4 },
    pike:      { up: 14, dn: 13, at: .5, back: '#46582a', mid: '#8a9a4c', belly: '#f4f1d9', fin: '#b98a3f', dors: 'rear', marks: ['beans', '#e9e7a8', 46], nose: .1, duck: 1 },
    musky:     { up: 14, dn: 13, at: .5, back: '#6a6b3e', mid: '#b9b98a', belly: '#f5f3e4', fin: '#a5643c', dors: 'rear', marks: ['bars', '#5c5a30', 15, 1], nose: .1, duck: 1, tail: 'deep' },
    smallmouth:{ up: 24, dn: 22, at: .38, back: '#5a4f25', mid: '#a68d45', belly: '#eee5c2', fin: '#8a7a40', dors: 'joined', marks: ['bars', '#51461f', 9, .8], nose: .45, eye: '#c0482c', jaw: .72 },
    largemouth:{ up: 26, dn: 24, at: .38, back: '#40562a', mid: '#8fa150', belly: '#f3f0dc', fin: '#75854a', dors: 'joined', marks: ['stripe', '#26341a'], nose: .45, jaw: 1 },
    crappie:   { up: 34, dn: 30, at: .5, back: '#4c5a48', mid: '#c3cbb6', belly: '#f4f3ea', fin: '#8c9682', dors: 'high', marks: ['fleck', '#25302a', 110, .9, 1], nose: .25, anal: 'big', short: 1 },
    bluegill:  { up: 36, dn: 32, at: .42, back: '#3d5648', mid: '#7f9a6c', belly: '#e9a044', fin: '#64785a', dors: 'high', marks: ['bars', '#33503f', 6, .9], nose: .5, ear: '#17263b', short: 1 },
    whitebass: { up: 27, dn: 22, at: .38, back: '#5d6f72', mid: '#d3dadb', belly: '#fafaf5', fin: '#99a5a6', dors: 'two', marks: ['lines', '#3d4c50', 7], nose: .35, tail: 'deep' },
    catfish:   { up: 21, dn: 17, at: .3, back: '#55666d', mid: '#9aa9ac', belly: '#f1efe6', fin: '#76878c', adi: 1, tail: 'deep', marks: ['spots', '#2d3a3f', 22, .8, 0, 1.8], barb: 4, nose: .6, tip3: 1 },
    burbot:    { up: 13, dn: 13, at: .26, back: '#5a4a2a', mid: '#a58c52', belly: '#ede2bf', fin: '#8d7642', dors: 'long', tail: 'round', marks: ['mottle', '#3d311a', 60], barb: 1, nose: .7, ped: 4 },
    smelt:     { up: 10, dn: 10, at: .42, back: '#5f7e6c', mid: '#cfdcdc', belly: '#fbfcfa', fin: '#a9b8b4', adi: 1, tail: 'deep', nose: .2, jaw: .9, band: '#c9b7e0' },
    sturgeon:  { up: 16, dn: 13, at: .34, back: '#5b5a4c', mid: '#96917c', belly: '#e9e3cd', fin: '#7a7563', dors: 'far', tail: 'shark', marks: ['plates', '#d8d0b0', 13], barb: 3, nose: 0, duck: 1, ped: 4 },
  };
  const n1 = v => Math.round(v * 10) / 10, poly = (d, f, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`;
  function draw(id) {
    const f = F[id], X0 = 12, X1 = f.short ? 178 : 196, L = X1 - X0, my = 50 + (f.short ? 1 : 0), ped = f.ped || (f.short ? 9 : f.dors === 'rear' ? 6 : 7), nose = f.nose ?? .32;
    const xt = X0 + L * f.at, xb = X0 + L * (f.at + .03), hu = f.up + (f.hump || 0) * 0;
    const top = f.duck ? `C${n1(X0 + 14)} ${my - 5} ${n1(X0 + 30)} ${my - 7} ${n1(X0 + 44)} ${n1(my - f.up * .72)} C${n1(X0 + 60)} ${my - f.up} ${n1(xt - 14)} ${my - f.up} ${n1(xt)} ${my - f.up}`
      : `C${n1(X0 + 2)} ${n1(my - f.up * (.25 + nose * .75))} ${n1(X0 + L * f.at * .38)} ${n1(my - f.up * (.86 + (f.hump ? .1 : 0)))} ${n1(xt)} ${my - f.up}`;
    const bot = f.duck ? `C${n1(xb - 14)} ${my + f.dn} ${n1(X0 + 52)} ${my + f.dn} ${n1(X0 + 40)} ${n1(my + f.dn * .7)} C${n1(X0 + 26)} ${my + 6} ${n1(X0 + 10)} ${my + 5} ${X0} ${my + 1}`
      : `C${n1(X0 + L * f.at * .42)} ${n1(my + f.dn * .98)} ${n1(X0 + 4)} ${n1(my + f.dn * (.35 + nose * .55))} ${X0} ${my + 1}`;
    const body = `M${X0} ${my}${top} C${n1(xt + L * .22)} ${my - f.up} ${n1(X1 - 26)} ${my - ped - 1} ${X1} ${my - ped} L${X1} ${my + ped} C${n1(X1 - 26)} ${my + ped + 1} ${n1(xb + L * .22)} ${my + f.dn} ${n1(xb)} ${my + f.dn} ${bot}Z`;
    /* height of the back and belly at x, good enough to seat fins and marks */
    const half = (x, h) => { const c = X0 + L * f.at, e = x < c ? 1 - Math.pow((c - x) / (c - X0), f.duck ? 2.4 : 2.6) : ped / h + (1 - ped / h) * Math.pow(Math.cos(Math.PI / 2 * Math.min(1, (x - c) / (X1 - c))), 1.25); return h * Math.max(0, e); };
    const up = x => my - half(x, f.up), dn = x => my + half(x, f.dn), at = p => X0 + L * p;
    const fin = f.fin, low = f.low || fin; let back = '', front = '';
    const D = (a, b, h, lean = .35, c = fin) => { const x = at(a), y = at(b); return poly(`M${n1(x)} ${n1(up(x) + 3)}L${n1(x + (y - x) * lean)} ${n1(up(x) - h)}Q${n1(x + (y - x) * .8)} ${n1(up(x) - h * .8)} ${n1(y)} ${n1(up(y) + 3)}Z`, c); };
    const spiny = (a, b, h, k) => { let s = `M${n1(at(a))} ${n1(up(at(a)) + 3)}`; for (let i = 0; i <= k; i++) { const p = a + (b - a) * i / k, e = Math.sin(Math.PI * (.22 + .72 * i / k)); s += `L${n1(at(p))} ${n1(up(at(p)) - h * e)}`; if (i < k) s += `L${n1(at(p + (b - a) / k * .62))} ${n1(up(at(p)) - h * e * .74)}`; } return poly(s + `L${n1(at(b))} ${n1(up(at(b)) + 3)}Z`, fin); };
    const under = (a, b, h, c = low) => { const x = at(a), y = at(b); return poly(`M${n1(x)} ${n1(dn(x) - 3)}L${n1(x + (y - x) * .5)} ${n1(dn(x) + h)}Q${n1(y - 2)} ${n1(dn(y) + h * .55)} ${n1(y)} ${n1(dn(y) - 3)}Z`, c) + (f.edge ? `<path d="M${n1(x)} ${n1(dn(x) - 2)}L${n1(x + (y - x) * .5)} ${n1(dn(x) + h)}" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>` : ''); };
    /* tail */
    const tw = 234 - X1, th = f.short ? 22 : f.dors === 'rear' ? 21 : 21, T = f.tail;
    back += T === 'round' ? poly(`M${X1 - 6} ${my - ped}C${X1 + 10} ${my - 15} ${X1 + 30} ${my - 10} ${X1 + 30} ${my}C${X1 + 30} ${my + 10} ${X1 + 10} ${my + 15} ${X1 - 6} ${my + ped}Z`, fin)
      : T === 'shark' ? poly(`M${X1 - 8} ${my - ped}L234 ${my - 27}Q${X1 + 22} ${my - 4} ${X1 + 12} ${my + 17}Q${X1 + 2} ${my + 10} ${X1 - 8} ${my + ped}Z`, fin)
      : poly(`M${X1 - 6} ${my - ped}Q${X1 + 10} ${my - ped - 3} ${X1 + tw} ${my - th}Q${n1(X1 + tw * (T === 'deep' ? .42 : T === 'square' ? .94 : .7))} ${my} ${X1 + tw} ${my + th}Q${X1 + 10} ${my + ped + 3} ${X1 - 6} ${my + ped}Z`, fin);
    /* fins along the back and belly */
    const d = f.dors;
    if (!d) back += D(.44, .6, 15) + under(.5, .6, 11) + under(.7, .81, 12);
    if (f.adi) back += `<path d="M${n1(at(.82))} ${n1(up(at(.82)) + 2)}q3 -9 9 -8q-1 5 -3 9z" fill="${f.back}"/>`;
    if (d === 'two') back += spiny(.29, .52, 17, 8) + D(.57, .75, 13, .15) + under(.34, .44, 12) + under(.61, .74, 12);
    if (d === 'joined') back += spiny(.32, .58, 10, 9) + D(.57, .76, 15, .3) + under(.36, .47, 13) + under(.63, .77, 13);
    if (d === 'high') back += spiny(.36, .58, 13, 6) + D(.55, .82, 17, .35) + under(.38, .5, 15) + (f.anal ? under(.52, .84, 17) : under(.6, .82, 14));
    if (d === 'rear') back += D(.76, .9, 15, .45) + under(.52, .6, 10) + under(.78, .9, 14);
    if (d === 'long') back += D(.36, .43, 8) + poly(`M${n1(at(.46))} ${n1(up(at(.46)) + 3)}Q${n1(at(.5))} ${n1(up(at(.5)) - 10)} ${n1(at(.72))} ${my - 17}T${n1(at(.97))} ${my - 10}L${n1(at(.96))} ${my}Z`, fin) + poly(`M${n1(at(.54))} ${n1(dn(at(.54)) - 3)}Q${n1(at(.6))} ${n1(dn(at(.6)) + 9)} ${n1(at(.78))} ${my + 16}T${n1(at(.97))} ${my + 9}L${n1(at(.96))} ${my}Z`, fin) + under(.24, .29, 10);
    if (d === 'far') back += D(.77, .88, 13, .4) + under(.62, .7, 9) + under(.8, .88, 10);
    /* markings, clipped to the body */
    let m = '', s = id.length * 7919 + id.charCodeAt(1) * 104729; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const [k, c, q, r, tailToo, size = 1.7, c2] = f.marks || [], put = fn => { for (let i = 0; i < q; i++) { const x = at(.16 + .82 * rnd()), v = rnd(); fn(x, up(x) + 2 + (dn(x) - up(x) - 6) * v * r, i); } };
    if (k === 'spots') put((x, y) => { m += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(size * (.7 + rnd() * .5))}" fill="${c}"/>`; });
    if (k === 'halo') put((x, y, i) => { m += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${size + 1.4}" fill="#f1dfae" opacity=".75"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(size * .8)}" fill="${i % 4 ? c : c2}"/>`; });
    if (k === 'pale') put((x, y, i) => { m += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(size * (.7 + rnd() * .5))}" fill="${c2 && i % 5 === 0 ? c2 : c}"/>`; });
    if (k === 'x') put((x, y) => { m += `<path d="M${n1(x - 2)} ${n1(y - 2)}l4 4m0 -4l-4 4" stroke="${c}" stroke-width="1.3"/>`; });
    if (k === 'fleck') put((x, y) => { m += `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="2.6" ry="1.9" fill="${c}" opacity=".7"/>`; }), 0;
    if (k === 'mottle') { const w = f.marks; for (let i = 0; i < w[2]; i++) { const x = at(.1 + .9 * rnd()), y = up(x) + (dn(x) - up(x)) * rnd() * .9; m += `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(3 + rnd() * 4)}" ry="${n1(1.5 + rnd() * 2)}" fill="${c}" opacity=".5"/>`; } }
    if (k === 'beans') for (let i = 0; i < q; i++) { const row = i % 5, x = at(.24 + .74 * ((i + row * .5) / q)), y = my - 9 + row * 4.4; m += `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="3.6" ry="1.5" fill="${c}"/>`; }
    if (k === 'bars') for (let i = 0; i < q; i++) { const x = at(.25 + .7 * i / (q - 1)), w = q > 10 ? 2.6 : L * .034; m += `<path d="M${n1(x - w)} 0L${n1(x + w)} 0L${n1(x + w * .35)} ${n1(my + f.dn * (q > 10 ? .5 : .55))}L${n1(x - w * .35)} ${n1(my + f.dn * (q > 10 ? .5 : .55))}Z" fill="${c}" opacity="${r ? .55 : .75}"/>`; }
    if (k === 'saddle') for (let i = 0; i < q; i++) { const x = at(.26 + .68 * i / (q - 1)), w = r ? 9 : 6; m += `<path d="M${n1(x - w)} 0H${n1(x + w)}L${n1(x + w * .5)} ${n1(my + (r ? 5 : 1))}Q${n1(x)} ${my + (r ? 9 : 4)} ${n1(x - w * .7)} ${n1(my)}Z" fill="${c}" opacity="${r ? .62 : .45}"/>`; }
    if (k === 'stripe') { let p = ''; for (let i = 0; i < 15; i++) { const x = at(.2 + .8 * i / 14); p += `<ellipse cx="${n1(x)}" cy="${n1(my + (i % 2 ? 1.5 : -1))}" rx="8" ry="${n1(4.6 - i * .1)}" fill="${c}" opacity=".85"/>`; } m += p; }
    if (k === 'lines') for (let i = 0; i < q; i++) { const e = (i - 2.4) / 3; m += `<path d="M${n1(at(.22))} ${n1(my + e * 17)}Q${n1(at(.55))} ${n1(my + e * 22)} ${X1} ${n1(my + e * 5)}" stroke="${c}" stroke-width="1.7" fill="none" opacity=".8"/>`; }
    if (k === 'plates') for (let i = 0; i < q; i++) { const x = at(.3 + .62 * i / (q - 1)); m += `<path d="M${n1(x - 4)} ${n1(up(x) + 2.5)}l4 -4l4 4z" fill="${c}"/><path d="M${n1(x - 3.5)} ${my + 1}l3.5 -3l3.5 3l-3.5 3z" fill="${c}"/>`; }
    const band = f.band ? `<path d="M${n1(at(.12))} ${my}Q${n1(at(.5))} ${my - 6} ${X1} ${my}Q${n1(at(.5))} ${my + 9} ${n1(at(.12))} ${my}Z" fill="${f.band}" opacity=".62"/>` : '';
    /* head */
    const ex = f.duck ? at(.17) : at(f.short ? .12 : .095), ey = my - f.up * (f.duck ? .42 : .3), er = f.small || f.short || f.tip ? 4.6 : f.dors === 'far' || f.barb ? 2.8 : 4, gx = at(f.duck ? .27 : f.short ? .27 : .215);
    const jaw = f.jaw || (f.duck ? 0 : .55);
    front += `<path d="M${n1(gx)} ${n1(up(gx) + 5)}Q${n1(gx + 9)} ${my + 1} ${n1(gx - 3)} ${n1(dn(gx) - 4)}" fill="none" stroke="#0004" stroke-width="2"/>`
      + (f.duck && f.dors === 'rear' ? `<path d="M${X0 + 1} ${my + 1}Q${X0 + 16} ${my + 3} ${n1(at(.13))} ${my + 1}" fill="none" stroke="#0007" stroke-width="1.5"/>` : f.dors === 'far' ? '' : `<path d="M${X0 + 1} ${my + 2}Q${n1(X0 + 9)} ${my + 5} ${n1(X0 + 10 + jaw * 14)} ${n1(my + 4 + jaw * 5)}" fill="none" stroke="#0007" stroke-width="1.7" stroke-linecap="round"/>`)
      + (f.ear ? `<ellipse cx="${n1(gx + 5)}" cy="${my - 3}" rx="6" ry="5" fill="${f.ear}"/>` : '')
      + `<path d="M${n1(gx + 4)} ${my + 5}q16 1 21 9q-12 2 -20 -3z" fill="${low}" stroke="#0002"/>`
      + `<circle cx="${n1(ex)}" cy="${n1(ey)}" r="${er}" fill="${f.eye || '#e9d9a0'}"/><circle cx="${n1(ex)}" cy="${n1(ey)}" r="${n1(er * .6)}" fill="#111"/><circle cx="${n1(ex - er * .25)}" cy="${n1(ey - er * .3)}" r="${n1(er * .2)}" fill="#fff"/>`
      + (f.tip ? `<path d="M${X1 + tw - 9} ${my + th - 5}L${X1 + tw} ${my + th}L${X1 + tw - 5} ${my + th - 9}z" fill="#fff"/>` : '');
    if (f.barb) { const bx = f.dors === 'far' ? X0 + 16 : X0 + 5; for (let i = 0; i < f.barb; i++) front += `<path d="M${bx + i * 4} ${my + (f.dors === 'far' ? 4 : 5)}q${f.barb === 4 ? -6 + i * 5 : 0} ${f.barb === 4 ? 12 : 6} ${f.barb === 4 ? -4 + i * 6 : -1} ${f.barb === 4 ? 20 - i * 2 : 10}" fill="none" stroke="${f.back}" stroke-width="1.6" stroke-linecap="round"/>`; }
    return `<symbol id="f-${id}" viewBox="0 0 240 100"><defs><linearGradient id="g-${id}" x1="0" y1="${my - f.up}" x2="0" y2="${my + f.dn}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${f.back}"/><stop offset=".34" stop-color="${f.back}" stop-opacity=".85"/><stop offset=".56" stop-color="${f.mid}"/><stop offset=".9" stop-color="${f.belly}"/></linearGradient><clipPath id="c-${id}"><path d="${body}"/></clipPath></defs>`
      + `${back}<path d="${body}" fill="${f.mid}"/><path d="${body}" fill="url(#g-${id})"/><g clip-path="url(#c-${id})">${band}${m}</g>${front}</symbol>`;
  }
  root.FishArt = { ids: Object.keys(F), draw, defs: () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.keys(F).map(draw).join('')}</svg>`, use: (id, c = '') => `<svg class="fish ${c}" viewBox="0 0 240 100" aria-hidden="true"><use href="#f-${id}"/></svg>` };
})(typeof window === 'undefined' ? globalThis : window);
