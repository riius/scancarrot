// ScanCarrot artwork: a detailed sticker-style carrot (white die-cut outline, shaded body, ridges,
// highlight, layered parsley leaves). Used everywhere: site mark, mascot, favicon, share image, logo kit.
// Every call takes an id prefix so clip ids never collide when several carrots share a page.

export const COLORS = {
  body: '#f47b2a', light: '#fb9d55', shade: '#dc4d17', ridge: '#b5360b', shine: '#ffd9b8',
  leaf: '#6ab545', leafMid: '#4f9a33', leafDark: '#3a7d27', stem: '#24561a',
  ink: '#1b2238', paper: '#ffffff', edge: 'rgba(17,18,20,.13)'
};
const C = COLORS;
const r = n => Math.round(n * 10) / 10;

// Body drawn upright around 0,0: wide rounded shoulder at the top, tapering to a soft point.
const BODY = 'M-34 -112C-12 -121 12 -121 34 -112C59 -103 70 -82 67 -52C63 2 44 92 23 152C17 172 -17 172 -21 152C-41 92 -63 2 -67 -52C-70 -82 -59 -103 -34 -112Z';
// The right-hand shaded part (clipped to the body)
const SHADE = 'M28 -124C50 -100 50 -40 41 8C32 68 20 118 6 190L120 190L120 -140Z';

// A toothed, parsley-like leaf from its base (0,0) to a sharp tip (0,-L); W = half width.
function leaf(L, W) {
  const w = t => W * Math.pow(Math.sin(Math.PI * Math.min(t, 0.98)), 0.75) * (1 - 0.25 * t);
  const teeth = [0.24, 0.44, 0.63, 0.8];
  const side = s => teeth.map(t => {
    const nx = s * w(t - 0.08) * 0.52, ny = -L * (t - 0.06);
    const tx = s * w(t), ty = -L * (t + 0.05);
    return { n: [nx, ny], c: [tx * 0.8, ny - L * 0.01], t: [tx, ty] };
  });
  const L1 = side(-1), R1 = side(1);
  let d = 'M0 0';
  for (const k of L1) d += `L${r(k.n[0])} ${r(k.n[1])}Q${r(k.c[0])} ${r(k.c[1])} ${r(k.t[0])} ${r(k.t[1])}`;
  d += `Q${r(-W * 0.18)} ${r(-L * 0.9)} 0 ${-L}Q${r(W * 0.18)} ${r(-L * 0.9)} `;
  // right side back down: tooth then notch
  const rr = R1.slice().reverse();
  d += `${r(rr[0].t[0])} ${r(rr[0].t[1])}`;
  rr.forEach((k, i) => {
    d += `Q${r(k.c[0])} ${r(k.c[1])} ${r(k.n[0])} ${r(k.n[1])}`;
    if (rr[i + 1]) d += `L${r(rr[i + 1].t[0])} ${r(rr[i + 1].t[1])}`;
  });
  return d + 'Z';
}

// [x, y, rotation, blade length, blade half width, colour, stem length]
const LEAVES = [
  [-4, -110, -30, 64, 28, C.leafDark, 12],
  [4, -110, 28, 62, 28, C.leafDark, 12],
  [-8, -108, -66, 80, 36, C.leafMid, 10],
  [8, -108, 64, 78, 36, C.leafMid, 10],
  [0, -114, -2, 100, 40, C.leaf, 16]
];
const blade = (L, W, S) => `<g transform="translate(0 ${-S})"><path d="${leaf(L, W)}"/></g>`;
// a vein: midrib plus two pairs of side veins
const veins = (L, S) => `<path d="M0 ${-S + 2}V${r(-S - L * 0.84)}M0 ${r(-S - L * 0.34)}L${r(-L * 0.17)} ${r(-S - L * 0.5)}M0 ${r(-S - L * 0.34)}L${r(L * 0.17)} ${r(-S - L * 0.5)}M0 ${r(-S - L * 0.6)}L${r(-L * 0.12)} ${r(-S - L * 0.74)}M0 ${r(-S - L * 0.6)}L${r(L * 0.12)} ${r(-S - L * 0.74)}"/>`;
function leavesSvg() {
  return LEAVES.map(([x, y, a, L, W, col, S]) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 6V${-S - 4}" stroke="${C.stem}" stroke-width="7" stroke-linecap="round"/><g fill="${col}">${blade(L, W, S)}</g><g stroke="${C.stem}" stroke-width="3" stroke-linecap="round" fill="none" opacity="${col === C.leafDark ? .7 : .55}">${veins(L, S)}</g></g>`).join('');
}
function silhouette(fill, stroke, sw) {
  return `<g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">${LEAVES.map(([x, y, a, L, W, , S]) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 4V${-S}" stroke-width="${sw + 7}"/>${blade(L, W, S)}</g>`).join('')}<path d="M-30 -96L0 -150L30 -96Z"/><path d="${BODY}"/></g>`;
}
// tapered ridge: thick where it meets the edge (x0), thin at its inner end (x1); clipped to the body
const ridge = (x0, x1, y, th, bend = 4) => `<path d="M${x0} ${y - th / 2}Q${r((x0 + x1) / 2)} ${r(y - th / 2 + bend)} ${x1} ${y + bend}Q${r((x0 + x1) / 2)} ${r(y + th / 2 + bend)} ${x0} ${y + th / 2}Z"/>`;

// drawn upright around 0,0, then leaned right like the reference sticker
export function carrotGroup(p = 'ca', { outline = true, detail = true } = {}) {
  const id = `${p}-body`;
  const sticker = outline ? silhouette(C.edge, C.edge, 30) + silhouette(C.paper, C.paper, 26) : '';
  const ridges = detail ? `<g fill="${C.ridge}">${ridge(80, 8, -70, 9)}${ridge(80, 2, -24, 9)}${ridge(80, -2, 24, 8.5)}${ridge(80, -4, 72, 8)}${ridge(80, -2, 116, 7)}
  ${ridge(-10, -34, -46, 7, 3)}${ridge(-14, -32, 48, 6, 3)}</g>` : '';
  const shine = detail ? `<path d="M-46 -94C-55 -66 -53 -32 -45 -4" stroke="${C.shine}" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M-41 14C-39 24 -36 32 -33 40" stroke="${C.shine}" stroke-width="8" stroke-linecap="round" fill="none"/>` : '';
  const body = `<defs><clipPath id="${id}"><path d="${BODY}"/></clipPath></defs>
<path d="${BODY}" fill="${C.body}"/>
<g clip-path="url(#${id})"><path d="M-26 -130C-36 -80 -34 10 -16 190L-120 190L-120 -140Z" fill="${C.light}"/><path d="${SHADE}" fill="${C.shade}"/>${ridges}</g>${shine}`;
  return `<g transform="rotate(-14)">${sticker}<g class="carrot-leaves">${leavesSvg()}</g>${body}</g>`;
}


// ---- Logo mark: an original flat, geometric half carrot. Two colours, no detail:
// rounded shoulders tapering to a straight cut, with three rounded leaves fanning from the top.
const HALF_BODY = 'M-31 -22C-31 -33 -18 -37 0 -37C18 -37 31 -33 31 -22C31 4 24 32 17 52C12 65 7 70 0 70C-7 70 -12 65 -17 52C-24 32 -31 4 -31 -22Z';
export const LOGO_GREEN = '#2f8f3e';
export function halfCarrot(p = 'hc') {
  const leaf3 = (a, len) => `<path d="M0 -35V${-35 - len}" transform="rotate(${a} 0 -35)" stroke="${LOGO_GREEN}" stroke-width="15" stroke-linecap="round"/>`;
  return `<g>${leaf3(-44, 24)}${leaf3(44, 24)}${leaf3(0, 31)}<path d="${HALF_BODY}" transform="scale(1.2 1)" fill="${C.body}"/></g>`;
}
// The logo carrot at mascot size for the footer: the same sway, leaf flutter and pointer drift as the
// old mascot (classes carrot, carrot-body, carrot-leaves), drawn as the flat whole carrot of the mark.
export function bigMark(p = 'bm') {
  const leaf3 = (a, len) => `<path d="M0 -35V${-35 - len}" transform="rotate(${a} 0 -35)" stroke="${LOGO_GREEN}" stroke-width="15" stroke-linecap="round"/>`;
  return `<svg viewBox="-40 -80 80 156" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="carrot bigmark"><g class="carrot-body"><g class="carrot-leaves">${leaf3(-44, 24)}${leaf3(44, 24)}${leaf3(0, 31)}</g><path d="${HALF_BODY}" fill="${C.body}"/></g></svg>`;
}
const VB = '-188 -269 367 499'; // tight bounds of the drawn sticker (measured), so small logos use all their space
const VB_HALF = '-40 -76 80 149';
// the logo mark (header, favicon, logo kit) is the flat half carrot
export function mark(p = 'cm') {
  return `<svg viewBox="${VB_HALF}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${halfCarrot(p)}</svg>`;
}
export function mascot(p = 'cc') {
  return `<svg viewBox="-188 -269 367 520" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="carrot"><ellipse cx="30" cy="236" rx="74" ry="10" fill="#111214" opacity=".1" class="carrot-shadow"/><g class="carrot-body">${carrotGroup(p)}</g></svg>`;
}
export function favicon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#fff1e6"/><svg x="6" y="5" width="52" height="54" viewBox="${VB_HALF}">${halfCarrot('fv')}</svg></svg>`;
}
// for the logo kit
export function placedHalf(p, x, y, s) {
  return { defs: '', g: `<g transform="translate(${x} ${y}) scale(${s})">${halfCarrot(p)}</g>` };
}
export function placed(p, x, y, s, opts) {
  return { defs: '', g: `<g transform="translate(${x} ${y}) scale(${s})">${carrotGroup(p, opts)}</g>` };
}
export const MARK = mark('cm');
export const MASCOT = mascot('cc');
export const FAVICON = favicon();
