// Builds the four "how it works" illustrations as SVG into public/assets/how/.
// One shared palette and kit so the set reads as one family.
// Usage: node site/how-art.mjs
import fs from 'fs';

const T = {
  ink: '#1d2128', soft: '#5d6470', line: '#c3c8d0', line2: '#9aa1ac',
  paper: '#ffffff', mist: '#f4f5f7', fog: '#e9ebef',
  or: '#f47b2a', or2: '#ffb27f', orSoft: '#fff1e7', orLine: '#f8b48a',
  font: "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};
const W = 800, H = 500;
const qr = k => JSON.parse(fs.readFileSync(`/tmp/qm-${k}.json`, 'utf8'));
const f = v => +v.toFixed(2);

// a real, scannable QR: merged runs of modules
function qrSvg(d, x, y, size, fill = T.ink) {
  const m = size / d.n; let p = '';
  for (let r = 0; r < d.n; r++) {
    const row = d.rows[r]; let c = 0;
    while (c < d.n) {
      if (row[c] === '1') { const s = c; while (c < d.n && row[c] === '1') c++;
        p += `M${f(x + s * m)} ${f(y + r * m)}h${f((c - s) * m)}v${f(m)}h${f(-(c - s) * m)}z`; }
      else c++;
    }
  }
  return `<path d="${p}" fill="${fill}"/>`;
}
const sparkle = (x, y, r = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" stroke="${T.or}" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M0 0l-4 -14M10 3l8 -11M16 14l13 -3"/></g>`;
const star = (x, y, s = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -7C1 -2 2 -1 7 0C2 1 1 2 0 7C-1 2 -2 1 -7 0C-2 -1 -1 -2 0 -7z" fill="${T.or}" opacity=".85"/>`;
const arrowHead = (x, y, a) =>
  `<path transform="translate(${x} ${y}) rotate(${a})" d="M-9 -6L0 0L-9 6" fill="none" stroke="${T.or}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
const dashed = d => `<path d="${d}" fill="none" stroke="${T.or}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="1 8" />`;
const lines = (x, y, ws, gap = 13, h = 7, c = T.fog) => ws.map((w, i) => `<rect x="${x}" y="${y + i * gap}" width="${w}" height="${h}" rx="${h / 2}" fill="${c}"/>`).join('');
const brackets = (x, y, s, c = T.or, len = 0.22, w = 3.2) => {
  const l = s * len;
  return `<path d="M${x} ${y + l}V${y}H${x + l}M${x + s - l} ${y}H${x + s}V${y + l}M${x + s} ${y + s - l}V${y + s}H${x + s - l}M${x + l} ${y + s}H${x}V${y + s - l}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
};
const pill = (x, y, w, h, inner, { fill = T.paper, stroke = T.line, shadow = true } = {}) =>
  `<g${shadow ? ' filter="url(#lift)"' : ''}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/></g>${inner}`;
const text = (x, y, s, size = 15, c = T.ink, w = 600, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-family="${T.font}" font-size="${size}" font-weight="${w}" fill="${c}" text-anchor="${anchor}" letter-spacing="-0.2">${s}</text>`;

const defs = `<defs>
  <filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="${T.ink}" flood-opacity=".09"/></filter>
  <filter id="lift2" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="${T.ink}" flood-opacity=".11"/></filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="glow" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
  <linearGradient id="sheet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f3f4f6"/></linearGradient>
  <linearGradient id="side" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef1"/><stop offset="1" stop-color="#dcdfe4"/></linearGradient>
  <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.or}"/><stop offset="1" stop-color="${T.or2}" stop-opacity=".55"/></linearGradient>
  <linearGradient id="barLo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.or2}"/><stop offset="1" stop-color="${T.or2}" stop-opacity=".25"/></linearGradient>
  <linearGradient id="phone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a404b"/><stop offset="1" stop-color="#14171c"/></linearGradient>
  <linearGradient id="screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfc"/><stop offset="1" stop-color="#eef0f3"/></linearGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${T.or}" stop-opacity="0"/><stop offset=".2" stop-color="${T.or}" stop-opacity=".9"/><stop offset=".8" stop-color="${T.or}" stop-opacity=".9"/><stop offset="1" stop-color="${T.or}" stop-opacity="0"/></linearGradient>
  <radialGradient id="ring" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="${T.or}" stop-opacity=".16"/><stop offset="1" stop-color="${T.or}" stop-opacity="0"/></radialGradient>
</defs>`;
const svg = (label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">
${defs}<rect width="${W}" height="${H}" fill="${T.paper}"/>
${body}
</svg>`;
const ground = (cx, cy, rx, ry = 13, o = .08) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${T.ink}" opacity="${o}" filter="url(#soft)"/>`;

// ---------- 1. Print it once: a table tent and flyers carrying the same code ----------
function p1() {
  const A = qr('a');
  // front face is a parallelogram: origin (308,110), x-axis (150,-12), y-axis (26,280)
  const M = 'matrix(1 -0.08 0.0929 1 308 110)';
  const flyer = (x, y, rot, z) => `<g transform="translate(${x} ${y}) rotate(${rot})">
    ${ground(70, 192, 70, 9, .07)}
    <g filter="url(#lift)"><rect width="138" height="184" rx="6" fill="url(#sheet)" stroke="${T.line2}" stroke-width="1.5"/></g>
    <rect x="16" y="18" width="70" height="9" rx="4.5" fill="${T.fog}"/>
    ${lines(16, 36, [104, 86], 12, 6)}
    <rect x="16" y="78" width="52" height="52" rx="4" fill="${T.paper}" stroke="${T.fog}" stroke-width="1.2"/>
    ${qrSvg(A, 20, 82, 44)}
    ${lines(78, 84, [42, 34, 40], 12, 6)}
    <rect x="16" y="146" width="${z ? 56 : 44}" height="18" rx="5" fill="${T.or}" opacity="${z ? 1 : .9}"/>
  </g>`;
  return svg('A table tent printed with a QR code, beside flyers carrying the same code', `
  ${ground(392, 396, 150)}
  ${flyer(584, 158, 9, 1)}
  ${flyer(520, 190, -5, 0)}
  <!-- tent: back panel seen at the side, then the front face -->
  <path d="M308 110L246 370L334 392Z" fill="url(#side)" stroke="${T.line2}" stroke-width="1.6" stroke-linejoin="round"/>
  <g filter="url(#lift2)"><path d="M308 110L458 98L484 378L334 392Z" fill="url(#sheet)" stroke="${T.line2}" stroke-width="1.6" stroke-linejoin="round"/></g>
  <path d="M308 110L458 98" stroke="${T.paper}" stroke-width="2" opacity=".9"/>
  <g transform="${M}">
    <rect x="22" y="22" width="76" height="10" rx="5" fill="${T.fog}"/>
    <rect x="22" y="40" width="104" height="7" rx="3.5" fill="${T.fog}"/>
    <rect x="23" y="70" width="104" height="104" rx="8" fill="${T.paper}"/>
    ${qrSvg(A, 31, 78, 88)}
    ${brackets(15, 62, 120, T.or, .2, 3.4)}
    <rect x="30" y="206" width="90" height="7" rx="3.5" fill="${T.fog}"/>
    <rect x="44" y="220" width="62" height="7" rx="3.5" fill="${T.fog}"/>
  </g>
  ${dashed('M226 262C182 188 214 96 290 84')}${arrowHead(292, 84, -8)}
  ${dashed('M470 132C516 116 550 130 556 168')}${arrowHead(557, 174, 84)}
  ${sparkle(520, 82, 8)}${star(640, 150, 1.1)}${star(214, 146, .8)}
  `);
}

// ---------- 2. Customers scan: a phone reading the printed card ----------
function p2() {
  const B = qr('b'), A = qr('a');
  return svg('A phone camera reading a printed QR code, with the scan confirmed', `
  ${ground(330, 404, 96, 12, .1)}${ground(540, 388, 92, 10, .07)}
  <!-- printed card -->
  <g filter="url(#lift)"><rect x="452" y="150" width="168" height="222" rx="10" fill="url(#sheet)" stroke="${T.line2}" stroke-width="1.5"/></g>
  <rect x="472" y="170" width="128" height="128" rx="6" fill="${T.paper}"/>
  ${qrSvg(B, 478, 176, 116)}
  ${lines(476, 316, [104, 74], 13, 7)}
  <!-- scan beam across the card -->
  <rect x="440" y="232" width="194" height="10" fill="url(#beam)" opacity=".35" filter="url(#glow)"/>
  <rect x="446" y="235.5" width="182" height="3" rx="1.5" fill="url(#beam)"/>
  <!-- signal arcs -->
  <g fill="none" stroke="${T.or}" stroke-width="2.6" stroke-linecap="round">
    <path d="M214 214a52 52 0 0 0 0 74" opacity=".95"/><path d="M196 198a76 76 0 0 0 0 106" opacity=".6"/><path d="M178 182a100 100 0 0 0 0 138" opacity=".3"/>
    <path d="M416 210a46 46 0 0 1 0 66" opacity=".75"/><path d="M432 196a68 68 0 0 1 0 94" opacity=".4"/>
  </g>
  <!-- phone, tilted toward the card -->
  <g transform="rotate(-12 318 270)">
    <g filter="url(#lift2)"><rect x="252" y="140" width="134" height="262" rx="26" fill="url(#phone)"/></g>
    <rect x="259" y="147" width="120" height="248" rx="20" fill="url(#screen)"/>
    <rect x="300" y="155" width="38" height="10" rx="5" fill="#1b1e24"/>
    <rect x="271" y="196" width="96" height="96" rx="6" fill="${T.paper}"/>
    ${qrSvg(A, 278, 203, 82)}
    ${brackets(263, 188, 112, T.or, .2, 3.4)}
    <rect x="263" y="241.5" width="112" height="3" rx="1.5" fill="${T.or}" opacity=".9"/>
    <circle cx="319" cy="364" r="15" fill="${T.paper}" stroke="${T.line}" stroke-width="2"/>
    <circle cx="319" cy="364" r="10" fill="${T.fog}"/>
  </g>
  <!-- confirmation pill -->
  ${pill(468, 86, 154, 42, `<circle cx="491" cy="107" r="11" fill="${T.or}"/><path d="M485.5 107.5l3.6 3.4l6.8 -7" fill="none" stroke="${T.paper}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${text(511, 112.5, 'Scanned', 16)}`)}
  ${sparkle(630, 70, 4, .9)}${star(612, 410, .9)}
  `);
}

// ---------- 3. We count and redirect: a stats card filling up ----------
function p3() {
  const hs = [46, 70, 58, 92, 118, 158], x0 = 262, bw = 30, gap = 22, base = 338;
  const bars = hs.map((h, i) => `<rect x="${x0 + i * (bw + gap)}" y="${base - h}" width="${bw}" height="${h}" rx="5" fill="url(#${i === hs.length - 1 ? 'bar' : 'barLo'})"/>`).join('');
  const tops = hs.map((h, i) => [x0 + i * (bw + gap) + bw / 2, base - h - 16]);
  const trend = 'M' + tops.map(([x, y]) => `${x} ${y}`).join(' L');
  return svg('A scan dashboard counting scans by day, with the newest scan added', `
  ${ground(410, 400, 190, 12, .07)}
  <g filter="url(#lift2)"><rect x="226" y="92" width="364" height="282" rx="16" fill="${T.paper}" stroke="${T.line}" stroke-width="1.5"/></g>
  <path d="M226 124V108a16 16 0 0 1 16 -16h332a16 16 0 0 1 16 16v16Z" fill="${T.mist}"/>
  <line x1="226" y1="124" x2="590" y2="124" stroke="${T.fog}" stroke-width="1.4"/>
  <circle cx="246" cy="108" r="4.5" fill="${T.line}"/><circle cx="262" cy="108" r="4.5" fill="${T.line}"/><circle cx="278" cy="108" r="4.5" fill="${T.line}"/>
  ${lines(250, 142, [96, 58], 13, 7)}
  <g stroke="${T.fog}" stroke-width="1.2" stroke-dasharray="3 6"><line x1="250" y1="230" x2="566" y2="230"/><line x1="250" y1="284" x2="566" y2="284"/></g>
  <line x1="250" y1="338" x2="566" y2="338" stroke="${T.line}" stroke-width="1.6" stroke-linecap="round"/>
  ${bars}
  <path d="${trend}" fill="none" stroke="${T.or}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  ${tops.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === tops.length - 1 ? 5 : 3.5}" fill="${T.paper}" stroke="${T.or}" stroke-width="2.4"/>`).join('')}
  <!-- the newest scan -->
  <g filter="url(#lift)"><path d="M545 46h50a12 12 0 0 1 12 12v26a12 12 0 0 1 -12 12h-17l-8 9l-8 -9h-17a12 12 0 0 1 -12 -12v-26a12 12 0 0 1 12 -12z" fill="${T.or}"/></g>
  ${text(570, 79, '+1', 22, T.paper, 700, 'middle')}
  ${sparkle(612, 36, 6, .85)}
  <!-- where and on what -->
  <circle cx="644" cy="212" r="40" fill="url(#ring)"/><circle cx="644" cy="212" r="25" fill="${T.paper}" stroke="${T.orLine}" stroke-width="1.6"/>
  <path d="M644 199a10 10 0 0 0 -10 10c0 8 10 17 10 17s10 -9 10 -17a10 10 0 0 0 -10 -10z" fill="${T.or}"/><circle cx="644" cy="209" r="3.6" fill="${T.paper}"/>
  <circle cx="562" cy="384" r="36" fill="url(#ring)"/><circle cx="562" cy="384" r="22" fill="${T.paper}" stroke="${T.orLine}" stroke-width="1.6"/>
  <rect x="554" y="371" width="16" height="26" rx="3.5" fill="none" stroke="${T.or}" stroke-width="2.4"/><circle cx="562" cy="391.5" r="1.6" fill="${T.or}"/>
  ${pill(172, 330, 150, 40, `<path d="M190 357l9 -9l7 6l12 -12" fill="none" stroke="${T.or}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M211 342h7v7" fill="none" stroke="${T.or}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${text(228, 355.5, '1,428 scans', 15)}`)}
  `);
}

// ---------- 4. Change it any time: one printed code, a new destination ----------
function p4() {
  const B = qr('b');
  const links = [['/lunch-menu', 1], ['/new-offer', 0], ['/summer-specials', 0]];
  const py = [150, 204, 258], px = 414, pw = 166, ph = 34;
  const qx = 238, qy = 160, qs = 104, fromX = qx + qs + 10, fromY = qy + qs / 2;
  const conns = py.map((y, i) => {
    const ty = y + ph / 2;
    return dashed(`M${fromX} ${fromY}C${fromX + 30} ${fromY}, ${px - 40} ${ty}, ${px - 10} ${ty}`) + arrowHead(px - 8, ty, 0);
  }).join('');
  const pills = links.map(([l, on], i) => {
    const y = py[i];
    return `<rect x="${px}" y="${y}" width="${pw}" height="${ph}" rx="${ph / 2}" fill="${on ? T.orSoft : T.paper}" stroke="${on ? T.or : T.line}" stroke-width="${on ? 1.8 : 1.4}"/>`
      + (on ? `<circle cx="${px + 18}" cy="${y + ph / 2}" r="4" fill="${T.or}"/>` : `<circle cx="${px + 18}" cy="${y + ph / 2}" r="4" fill="none" stroke="${T.line}" stroke-width="1.6"/>`)
      + text(px + 32, y + ph / 2 + 5, l, 14, on ? T.ink : T.soft, on ? 600 : 500);
  }).join('');
  return svg('One printed QR code pointing at a new link, updated instantly', `
  ${ground(418, 398, 210, 12, .07)}
  <g filter="url(#lift2)"><rect x="206" y="96" width="424" height="266" rx="16" fill="${T.paper}" stroke="${T.line}" stroke-width="1.5"/></g>
  <path d="M206 128V112a16 16 0 0 1 16 -16h392a16 16 0 0 1 16 16v16Z" fill="${T.mist}"/>
  <line x1="206" y1="128" x2="630" y2="128" stroke="${T.fog}" stroke-width="1.4"/>
  <circle cx="226" cy="112" r="4.5" fill="${T.line}"/><circle cx="242" cy="112" r="4.5" fill="${T.line}"/><circle cx="258" cy="112" r="4.5" fill="${T.line}"/>
  <rect x="${qx - 6}" y="${qy - 6}" width="${qs + 12}" height="${qs + 12}" rx="10" fill="${T.paper}" stroke="${T.fog}" stroke-width="1.4"/>
  ${qrSvg(B, qx, qy, qs)}
  ${lines(qx - 4, qy + qs + 26, [92, 64], 13, 7)}
  ${conns}${pills}
  <!-- the swap: newest link loops to the top -->
  <path d="M590 275C618 262 620 192 594 171" fill="none" stroke="${T.or}" stroke-width="2.4" stroke-linecap="round"/>${arrowHead(592, 169, 210)}
  <!-- refresh mark -->
  <g transform="translate(626 84)" fill="none" stroke="${T.or}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-10 -2a11 11 0 0 1 19 -6"/><path d="M10 -14v7h-7"/><path d="M10 2a11 11 0 0 1 -19 6"/><path d="M-10 14v-7h7"/>
  </g>
  ${pill(452, 330, 168, 42, `<path d="M474 351l5 -12l5 12l-5 4z" fill="${T.or}" opacity="0"/>${star(478, 351, 1)}${text(494, 356.5, 'Instant update', 15)}`, { fill: T.orSoft, stroke: T.or })}
  ${sparkle(630, 320, 0, .85)}
  `);
}

const out = new URL('../public/assets/how/', import.meta.url);
for (const [name, fn] of [['1-print', p1], ['2-scan', p2], ['3-count', p3], ['4-change', p4]]) {
  const s = fn();
  fs.writeFileSync(new URL(`${name}.svg`, out), s);
  console.log(name + '.svg', (s.length / 1024).toFixed(1) + ' KB');
}
