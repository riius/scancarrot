/* ScanCarrot engine: encodes a payload, lays out a styled "scene" of vector shapes,
   and renders that scene to SVG, PNG, JPG, WebP, PDF (vector) and EPS (vector).
   Depends on qrcode-generator (window.qrcode). ZXing (window.ZXingWASM) is optional and powers the scan check. */
(function (root) {
  'use strict';
  const U = 10; // scene units per QR module
  const ENGINE_BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : (typeof document !== 'undefined' ? new URL('assets/', document.baseURI).href : '');
  const K = 0.5522847498; // bezier circle constant

  /* ---------- encoding ---------- */
  function encode(text, ecl) {
    const q = root.qrcode;
    q.stringToBytes = q.stringToBytesFuncs['UTF-8'];
    const levels = ecl ? [ecl] : ['M'];
    const qr = q(0, levels[0]);
    qr.addData(text || ' ', 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    return { n, version: (n - 17) / 4, ecl: levels[0], dark: (r, c) => qr.isDark(r, c) };
  }

  /* ---------- path helpers (absolute commands) ---------- */
  function P() { this.c = []; }
  P.prototype = {
    M(x, y) { this.c.push(['M', x, y]); return this; },
    L(x, y) { this.c.push(['L', x, y]); return this; },
    C(a, b, c, d, e, f) { this.c.push(['C', a, b, c, d, e, f]); return this; },
    Z() { this.c.push(['Z']); return this; },
    rrect(x, y, w, h, r) {
      let [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
      const m = Math.min(w, h) / 2;
      tl = Math.min(tl || 0, m); tr = Math.min(tr || 0, m); br = Math.min(br || 0, m); bl = Math.min(bl || 0, m);
      this.M(x + tl, y).L(x + w - tr, y);
      if (tr) this.C(x + w - tr + tr * K, y, x + w, y + tr - tr * K, x + w, y + tr);
      this.L(x + w, y + h - br);
      if (br) this.C(x + w, y + h - br + br * K, x + w - br + br * K, y + h, x + w - br, y + h);
      this.L(x + bl, y + h);
      if (bl) this.C(x + bl - bl * K, y + h, x, y + h - bl + bl * K, x, y + h - bl);
      this.L(x, y + tl);
      if (tl) this.C(x, y + tl - tl * K, x + tl - tl * K, y, x + tl, y);
      return this.Z();
    },
    rect(x, y, w, h) { return this.M(x, y).L(x + w, y).L(x + w, y + h).L(x, y + h).Z(); },
    circle(cx, cy, r) { return this.rrect(cx - r, cy - r, 2 * r, 2 * r, r); },
    diamond(cx, cy, r) { return this.M(cx, cy - r).L(cx + r, cy).L(cx, cy + r).L(cx - r, cy).Z(); }
  };

  /* ---------- colours ---------- */
  function hexRgb(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h.split('').map(x => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lum(h) {
    const v = hexRgb(h).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function mix(a, b, t) {
    const h = x => { x = String(x || '#000').replace('#', ''); if (x.length === 3) x = x.split('').map(c => c + c).join('');
      return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)]; };
    const A = h(a), B = h(b);
    return '#' + A.map((v, i) => Math.round(v * t + B[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function fillMain(f) { return f.type === 'solid' ? f.c : f.c1; }
  function avgFill(f) {
    if (f.type === 'solid') return f.c;
    const a = hexRgb(f.c1), b = hexRgb(f.c2);
    return '#' + a.map((v, i) => Math.round((v + b[i]) / 2).toString(16).padStart(2, '0')).join('');
  }

  /* ---------- defaults ---------- */
  const DEFAULTS = {
    dots: 'rounded', eyeOuter: 'rounded', eyeInner: 'rounded',
    fg: { type: 'solid', c: '#111111' },
    eyeColor: null, // null = same as fg
    bg: '#ffffff', transparent: false, bgRadius: 0,
    margin: 3, ecl: 'auto',
    logo: null, // {src, w, h}
    logoSize: 0.22, logoPlate: true,
    frame: 'none', frameColor: '#111111', frameText: 'SCAN ME', frameTextColor: '#ffffff'
  };

  /* ---------- scene layout ---------- */
  function build(payload, o) {
    o = Object.assign({}, DEFAULTS, o || {});
    const ecl = o.ecl === 'auto' ? (o.logo ? 'H' : 'Q') : o.ecl;
    const q = encode(payload, ecl);
    const n = q.n, m = Math.max(0, +o.margin || 0);
    const qrSize = (n + 2 * m) * U;
    const layers = [];
    const eyeFill = o.eyeColor ? { type: 'solid', c: o.eyeColor } : o.fg;

    // frame geometry
    const F = o.frame, t = F === 'none' || F === 'caption' ? 0 : qrSize * 0.045;
    const band = F === 'none' ? 0 : qrSize * (F === 'caption' ? 0.2 : 0.22);
    let W = qrSize + 2 * t, H = qrSize + 2 * t + band, qx = t, qy = t;
    // A ring encloses the data square's DIAGONAL, so the canvas grows by about 1.41x.
    // ringGuard is the half-width of the area decoration may never enter: data + quiet zone.
    let ringR = 0, ringGuard = 0;
    if (F === 'ring' || F === 'ring-dots') {
      const quiet = Math.max(m, 2) * U;
      ringGuard = (n * U) / 2 + quiet;
      ringR = Math.ceil(Math.SQRT2 * ringGuard + U * 1.4);
      W = H = ringR * 2;
      qx = qy = (W - qrSize) / 2;
    }
    if (F === 'box-top') qy = t + band;
    if (F === 'pill-bottom') { W = qrSize; H = qrSize + band * 1.15; qx = 0; qy = 0; }
    if (F === 'caption') { W = qrSize; H = qrSize + band * 0.9; qx = 0; qy = 0; }
    const R = Math.max(o.bgRadius || 0, F !== 'none' ? qrSize * 0.06 : 0);

    // background + frame
    const bgFill = { type: 'solid', c: o.bg };
    const frameFill = { type: 'solid', c: o.frameColor };
    if (F === 'box-bottom' || F === 'box-top') {
      layers.push({ kind: 'shape', fill: frameFill, path: new P().rrect(0, 0, W, H, R).c });
      if (!o.transparent) layers.push({ kind: 'shape', fill: bgFill, path: new P().rrect(qx, qy, qrSize, qrSize, R * 0.7).c });
      const ty = F === 'box-bottom' ? qy + qrSize + band / 2 : t + band / 2;
      layers.push({ kind: 'text', x: W / 2, y: ty, size: band * 0.46, text: o.frameText, fill: o.frameTextColor });
    } else if (F === 'ring' || F === 'ring-dots') {
      const cx = W / 2, cy = H / 2;
      if (!o.transparent) layers.push({ kind: 'shape', fill: bgFill, path: new P().circle(cx, cy, ringR - U * 0.35).c });
      // an annulus drawn as two circles with evenodd: works in the SVG, PDF and canvas renderers alike
      const rOut = ringR - U * 0.35, rIn = rOut - U * 0.3;
      layers.push({ kind: 'shape', fill: frameFill, rule: 'evenodd',
        path: new P().circle(cx, cy, rOut).circle(cx, cy, rIn).c });
      if (F === 'ring-dots') {
        // Decorative dots live only in the corners the circle adds, never inside ringGuard.
        const dp = new P(); let seed = (n * 2654435761) >>> 0;
        const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let y = U * 0.7; y < H; y += U) for (let x = U * 0.7; x < W; x += U) {
          const dx = x - cx, dy = y - cy;
          if (Math.hypot(dx, dy) > ringR - U * 1.3) continue;
          if (Math.abs(dx) < ringGuard && Math.abs(dy) < ringGuard) continue;
          if (rnd() < 0.45) continue;
          dp.circle(x, y, U * 0.3);
        }
        // no renderer supports layer opacity, so blend the colour toward the background instead
        layers.push({ kind: 'shape', fill: { type: 'solid', c: mix(o.frameColor, o.transparent ? '#ffffff' : o.bg, 0.55) }, path: dp.c });
      }
    } else {
      if (!o.transparent) layers.push({ kind: 'shape', fill: bgFill, path: new P().rrect(0, 0, W, H, R).c });
      if (F === 'pill-bottom') {
        const pw = qrSize * 0.78, ph = band * 0.78;
        layers.push({ kind: 'shape', fill: frameFill, path: new P().rrect((W - pw) / 2, qrSize - band * 0.05, pw, ph, ph / 2).c });
        layers.push({ kind: 'text', x: W / 2, y: qrSize - band * 0.05 + ph / 2, size: ph * 0.5, text: o.frameText, fill: o.frameTextColor });
      }
      if (F === 'caption') layers.push({ kind: 'text', x: W / 2, y: qrSize + band * 0.25, size: band * 0.5, text: o.frameText, fill: o.frameColor });
    }

    // logo excavation box (module coords)
    let logoBox = null;
    if (o.logo) {
      const ls = Math.min(0.3, Math.max(0.1, +o.logoSize || 0.22));
      let side = Math.round(n * ls); if ((n - side) % 2) side++;
      const start = (n - side) / 2;
      logoBox = { r0: start, c0: start, r1: start + side, c1: start + side };
    }
    const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    const inLogo = (r, c) => logoBox && r >= logoBox.r0 && r < logoBox.r1 && c >= logoBox.c0 && c < logoBox.c1;
    const D = (r, c) => r >= 0 && c >= 0 && r < n && c < n && !inFinder(r, c) && !inLogo(r, c) && q.dark(r, c);

    const ox = qx + m * U, oy = qy + m * U;
    const p = new P(), e = 0.012 * U; // tiny overlap hides raster seams
    const X = c => ox + c * U, Y = r => oy + r * U;
    const st = o.dots;
    if (st === 'square') {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!D(r, c) || D(r, c - 1)) continue;
        let k = c; while (D(r, k + 1)) k++;
        p.rect(X(c), Y(r), (k - c + 1) * U + e, U + e);
      }
    } else if (st === 'vbars' || st === 'hbars') {
      const v = st === 'vbars';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!D(r, c) || (v ? D(r - 1, c) : D(r, c - 1))) continue;
        let k = 0; while (v ? D(r + k + 1, c) : D(r, c + k + 1)) k++;
        const ins = U * 0.1;
        if (v) p.rrect(X(c) + ins, Y(r) + ins * 0.4, U - 2 * ins, (k + 1) * U - ins * 0.8, (U - 2 * ins) / 2);
        else p.rrect(X(c) + ins * 0.4, Y(r) + ins, (k + 1) * U - ins * 0.8, U - 2 * ins, (U - 2 * ins) / 2);
      }
    } else {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!D(r, c)) continue;
        const x = X(c), y = Y(r), h = U / 2;
        if (st === 'dots') p.circle(x + h, y + h, U * 0.44);
        else if (st === 'diamond') p.diamond(x + h, y + h, U * 0.58);
        else if (st === 'soft') p.rrect(x + U * 0.06, y + U * 0.06, U * 0.88, U * 0.88, U * 0.28);
        else {
          const t_ = D(r - 1, c), b = D(r + 1, c), l = D(r, c - 1), rr = D(r, c + 1);
          const rad = h;
          let tl = !t_ && !l ? rad : 0, tr = !t_ && !rr ? rad : 0, br = !b && !rr ? rad : 0, bl = !b && !l ? rad : 0;
          if (st === 'classy') { tr = 0; bl = 0; }
          p.rrect(x - e / 2, y - e / 2, U + e, U + e, [tl, tr, br, bl]);
        }
      }
    }
    layers.push({ kind: 'shape', fill: o.fg, path: p.c, box: [ox, oy, n * U] });

    // finder patterns ("eyes")
    const outer = new P(), inner = new P();
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c], i) => {
      const x = X(c), y = Y(r), s7 = 7 * U, s5 = 5 * U, s3 = 3 * U;
      const lf = i === 0 ? [1, 0, 1, 0] : i === 1 ? [0, 1, 0, 1] : [0, 1, 0, 1];
      const leafR = (sz, rad) => lf.map(v => v ? rad : sz * 0.08);
      switch (o.eyeOuter) {
        case 'square': outer.rect(x, y, s7, s7).rect(x + U, y + U, s5, s5); break;
        case 'circle': outer.circle(x + s7 / 2, y + s7 / 2, s7 / 2).circle(x + s7 / 2, y + s7 / 2, s5 / 2); break;
        case 'leaf': outer.rrect(x, y, s7, s7, leafR(s7, s7 * 0.45)).rrect(x + U, y + U, s5, s5, leafR(s5, s5 * 0.42)); break;
        case 'soft': outer.rrect(x, y, s7, s7, U * 1.2).rrect(x + U, y + U, s5, s5, U * 0.6); break;
        default: outer.rrect(x, y, s7, s7, U * 2.4).rrect(x + U, y + U, s5, s5, U * 1.5);
      }
      const ix = x + 2 * U, iy = y + 2 * U;
      switch (o.eyeInner) {
        case 'square': inner.rect(ix, iy, s3, s3); break;
        case 'circle': inner.circle(ix + s3 / 2, iy + s3 / 2, s3 / 2); break;
        case 'leaf': inner.rrect(ix, iy, s3, s3, leafR(s3, s3 * 0.45)); break;
        case 'diamond': inner.diamond(ix + s3 / 2, iy + s3 / 2, s3 * 0.62); break;
        default: inner.rrect(ix, iy, s3, s3, U * 0.9);
      }
    });
    layers.push({ kind: 'shape', fill: eyeFill, path: outer.c, rule: 'evenodd', box: [ox, oy, n * U] });
    layers.push({ kind: 'shape', fill: eyeFill, path: inner.c, box: [ox, oy, n * U] });

    // logo
    if (o.logo && logoBox) {
      const bx = X(logoBox.c0), by = Y(logoBox.r0), bs = (logoBox.c1 - logoBox.c0) * U;
      if (o.logoPlate) layers.push({ kind: 'shape', fill: { type: 'solid', c: o.transparent ? '#ffffff' : o.bg }, path: new P().rrect(bx + U * 0.25, by + U * 0.25, bs - U * 0.5, bs - U * 0.5, U * 1.2).c });
      const pad = U * 0.8, avail = bs - 2 * pad, ar = (o.logo.w || 1) / (o.logo.h || 1);
      const lw = ar >= 1 ? avail : avail * ar, lh = ar >= 1 ? avail / ar : avail;
      layers.push({ kind: 'image', x: bx + (bs - lw) / 2, y: by + (bs - lh) / 2, w: lw, h: lh, src: o.logo.src, under: o.logoPlate ? (o.transparent ? '#ffffff' : o.bg) : (o.transparent ? '#ffffff' : o.bg) });
    }

    const warnings = [];
    const cr = contrast(avgFill(o.fg), o.transparent ? '#ffffff' : o.bg);
    if (cr < 3) warnings.push('Low contrast between code and background. Many phones will fail to scan it.');
    if (!o.transparent && lum(avgFill(o.fg)) > lum(o.bg)) warnings.push('Light code on a dark background (inverted). Some older scanners cannot read inverted codes.');
    if (m < 2) warnings.push('A margin under 2 modules can make the code hard to scan when printed near other artwork.');
    return { w: W, h: H, layers, n, version: q.version, ecl, warnings, payload };
  }

  /* ---------- SVG ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const f2 = v => (Math.round(v * 100) / 100).toString();
  function pathD(cmds) {
    let s = '';
    for (const c of cmds) s += c[0] + (c.length > 1 ? c.slice(1).map(f2).join(' ') : '');
    return s;
  }
  function gradCoords(fill, box) {
    const [x, y, s] = box || [0, 0, 100];
    const cx = x + s / 2, cy = y + s / 2;
    if (fill.type === 'radial') return { cx, cy, r: s * 0.72 };
    const a = (fill.angle || 0) * Math.PI / 180, L = s / 2;
    const dx = Math.cos(a) * L, dy = Math.sin(a) * L;
    return { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
  }
  const FONT = 'Helvetica, Arial, sans-serif';
  let svgSeq = 0;
  function toSVG(sc, opts) {
    opts = opts || {};
    let defs = '', body = '', gi = 0;
    const pre = 'oq' + (++svgSeq).toString(36) + 'g';
    for (const L of sc.layers) {
      if (L.kind === 'shape') {
        let fill = L.fill.c;
        if (L.fill.type !== 'solid') {
          const id = pre + (gi++), g = gradCoords(L.fill, L.box);
          const stops = `<stop offset="0" stop-color="${esc(L.fill.c1)}"/><stop offset="1" stop-color="${esc(L.fill.c2)}"/>`;
          defs += L.fill.type === 'radial'
            ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f2(g.cx)}" cy="${f2(g.cy)}" r="${f2(g.r)}">${stops}</radialGradient>`
            : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(g.x1)}" y1="${f2(g.y1)}" x2="${f2(g.x2)}" y2="${f2(g.y2)}">${stops}</linearGradient>`;
          fill = `url(#${id})`;
        }
        body += `<path d="${pathD(L.path)}" fill="${esc(fill)}"${L.rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}/>`;
      } else if (L.kind === 'text') {
        body += `<text x="${f2(L.x)}" y="${f2(L.y + L.size * 0.36)}" font-family="${FONT}" font-weight="700" font-size="${f2(L.size)}" letter-spacing="${f2(L.size * 0.04)}" text-anchor="middle" fill="${esc(L.fill)}">${esc(L.text)}</text>`;
      } else if (L.kind === 'image') {
        body += `<image x="${f2(L.x)}" y="${f2(L.y)}" width="${f2(L.w)}" height="${f2(L.h)}" href="${esc(L.src)}" preserveAspectRatio="xMidYMid meet"/>`;
      }
    }
    const size = opts.px ? ` width="${opts.px}" height="${Math.round(opts.px * sc.h / sc.w)}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${f2(sc.w)} ${f2(sc.h)}"${size} shape-rendering="geometricPrecision">${defs ? '<defs>' + defs + '</defs>' : ''}${body}</svg>`;
  }

  /* ---------- raster (PNG / JPG / WebP) ---------- */
  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image failed to load')); i.src = src; });
  }
  async function toCanvas(sc, px, matte) {
    const svg = toSVG(sc, { px });
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = await loadImg(url);
      const cv = document.createElement('canvas');
      cv.width = px; cv.height = Math.round(px * sc.h / sc.w);
      const ctx = cv.getContext('2d');
      if (matte) { ctx.fillStyle = matte; ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      return cv;
    } finally { URL.revokeObjectURL(url); }
  }
  function canvasBlob(cv, type, q) {
    return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('Export failed')), type, q));
  }
  let webpOK = null;
  function supportsWebP() {
    if (webpOK === null) { const c = document.createElement('canvas'); c.width = c.height = 1; webpOK = c.toDataURL('image/webp').startsWith('data:image/webp'); }
    return webpOK;
  }

  /* ---------- PDF (vector) ---------- */
  const enc = new TextEncoder();
  function latin1(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }
  const n3 = v => (Math.round(v * 1000) / 1000).toString();
  const rgbStr = h => hexRgb(h).map(v => n3(v / 255)).join(' ');
  function psText(s) {
    let out = '';
    for (const ch of String(s)) {
      let c = ch.codePointAt(0);
      if (c > 255) c = 63;
      if (c === 40 || c === 41 || c === 92) out += '\\' + String.fromCharCode(c);
      else if (c < 32 || c > 126) out += '\\' + c.toString(8).padStart(3, '0');
      else out += String.fromCharCode(c);
    }
    return out;
  }
  function measureBold(text, size) {
    const c = document.createElement('canvas').getContext('2d');
    c.font = `700 ${size}px Arial, Helvetica, sans-serif`;
    return c.measureText(text).width + size * 0.04 * Math.max(0, text.length - 1);
  }
  async function imageJpeg(src, under, maxPx) {
    const img = await loadImg(src);
    const s = Math.min(1, maxPx / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round((img.naturalWidth || img.width) * s));
    cv.height = Math.max(1, Math.round((img.naturalHeight || img.height) * s));
    const ctx = cv.getContext('2d');
    ctx.fillStyle = under || '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  }
  function pdfPathOps(cmds) {
    let s = '';
    for (const c of cmds) {
      if (c[0] === 'M') s += `${n3(c[1])} ${n3(c[2])} m\n`;
      else if (c[0] === 'L') s += `${n3(c[1])} ${n3(c[2])} l\n`;
      else if (c[0] === 'C') s += c.slice(1).map(n3).join(' ') + ' c\n';
      else s += 'h\n';
    }
    return s;
  }
  async function toPDF(sc, widthPt) {
    widthPt = widthPt || 288;
    const k = widthPt / sc.w, Wp = widthPt, Hp = sc.h * k;
    const objs = []; // index -> Uint8Array parts
    const add = parts => { objs.push(parts); return objs.length; };
    let content = `q\n1 0 0 -1 0 ${n3(Hp)} cm\n${n3(k)} 0 0 ${n3(k)} 0 0 cm\n`;
    const shadings = {}, images = {};
    let usesFont = false, si = 0, ii = 0;
    const pending = [];
    for (const L of sc.layers) {
      if (L.kind === 'shape') {
        const ops = pdfPathOps(L.path), eo = L.rule === 'evenodd';
        if (L.fill.type === 'solid') content += `${rgbStr(L.fill.c)} rg\n${ops}${eo ? 'f*' : 'f'}\n`;
        else {
          const g = gradCoords(L.fill, L.box), name = 'Sh' + (si++);
          const coords = L.fill.type === 'radial' ? `${n3(g.cx)} ${n3(g.cy)} 0 ${n3(g.cx)} ${n3(g.cy)} ${n3(g.r)}` : `${n3(g.x1)} ${n3(g.y1)} ${n3(g.x2)} ${n3(g.y2)}`;
          shadings[name] = `<< /ShadingType ${L.fill.type === 'radial' ? 3 : 2} /ColorSpace /DeviceRGB /Coords [${coords}] /Function << /FunctionType 2 /Domain [0 1] /C0 [${rgbStr(L.fill.c1)}] /C1 [${rgbStr(L.fill.c2)}] /N 1 >> /Extend [true true] >>`;
          content += `q\n${ops}${eo ? 'W*' : 'W'} n\n/${name} sh\nQ\n`;
        }
      } else if (L.kind === 'text') {
        usesFont = true;
        const wTxt = measureBold(L.text, L.size), cs = L.size * 0.04;
        content += `BT\n/F1 ${n3(L.size)} Tf\n${n3(cs)} Tc\n${rgbStr(L.fill)} rg\n1 0 0 -1 ${n3(L.x - wTxt / 2)} ${n3(L.y + L.size * 0.36)} Tm\n(${psText(L.text)}) Tj\nET\n`;
      } else if (L.kind === 'image') {
        const name = 'Im' + (ii++);
        pending.push({ name, L });
        content += `q\n${n3(L.w)} 0 0 ${n3(-L.h)} ${n3(L.x)} ${n3(L.y + L.h)} cm\n/${name} Do\nQ\n`;
      }
    }
    content += 'Q\n';
    for (const it of pending) {
      const cv = await imageJpeg(it.L.src, it.L.under, 800);
      const jpg = new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.92)).arrayBuffer());
      images[it.name] = { w: cv.width, h: cv.height, data: jpg };
    }
    // objects: 1 catalog, 2 pages, 3 page, 4 contents, then font/images
    const contentBytes = enc.encode(content);
    let resources = '';
    let next = 5;
    const extra = [];
    if (usesFont) { resources += `/Font << /F1 ${next} 0 R >> `; extra.push([latin1(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`)]); next++; }
    const imgNames = Object.keys(images);
    if (imgNames.length) {
      resources += '/XObject << ' + imgNames.map((nm, i) => `/${nm} ${next + i} 0 R`).join(' ') + ' >> ';
      imgNames.forEach(nm => {
        const im = images[nm];
        extra.push([latin1(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`), im.data, latin1('\nendstream')]);
      });
      next += imgNames.length;
    }
    const shNames = Object.keys(shadings);
    if (shNames.length) resources += '/Shading << ' + shNames.map(nm => `/${nm} ${shadings[nm]}`).join(' ') + ' >> ';
    add([latin1('<< /Type /Catalog /Pages 2 0 R >>')]);
    add([latin1('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')]);
    add([latin1(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(Wp)} ${n3(Hp)}] /Resources << ${resources}>> /Contents 4 0 R >>`)]);
    add([latin1(`<< /Length ${contentBytes.length} >>\nstream\n`), contentBytes, latin1('\nendstream')]);
    extra.forEach(e => add(e));
    // serialise
    const chunks = [latin1('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
    let off = chunks[0].length;
    const offsets = [];
    objs.forEach((parts, i) => {
      offsets.push(off);
      const head = latin1(`${i + 1} 0 obj\n`), tail = latin1('\nendobj\n');
      [head, ...parts, tail].forEach(p => { chunks.push(p); off += p.length; });
    });
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(o => { xref += String(o).padStart(10, '0') + ' 00000 n \n'; });
    xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Producer (ScanCarrot) /Title (QR code) >> >>\nstartxref\n${off}\n%%EOF\n`;
    chunks.push(latin1(xref));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  /* ---------- sticker sheets: many codes, many pages, one vector PDF ---------- */
  // Measurements in points (72 per inch). Avery layouts are from Avery's published
  // specs; the plain sheets have cut lines and fit any paper of that size.
  const SHEETS = {
    'avery-22806': { name: 'Avery 22806 / 94107: 2" square, 12 per sheet', page: [612, 792], cols: 3, rows: 4, w: 144, h: 144, top: 45, left: 45, gx: 45, gy: 42, cut: false },
    'avery-94106': { name: 'Avery 94106: 1.5" square, 20 per sheet', page: [612, 792], cols: 4, rows: 5, w: 108, h: 108, top: 45, left: 36, gx: 36, gy: 40.5, cut: false },
    'letter-grid': { name: 'US Letter, 2.5" squares with cut lines, 12 per page', page: [612, 792], cols: 3, rows: 4, w: 180, h: 180, top: 36, left: 36, gx: 0, gy: 0, cut: true },
    'a4-grid': { name: 'A4, 60 mm squares with cut lines, 12 per page', page: [595.28, 841.89], cols: 3, rows: 4, w: 170.08, h: 170.08, top: 80.8, left: 42.52, gx: 0, gy: 0, cut: true }
  };
  // The same layer drawing as toPDF, with names prefixed per cell so resources never clash.
  function sceneOps(sc, prefix, res, pendingImgs) {
    let out = '', si = 0;
    for (const L of sc.layers) {
      if (L.kind === 'shape') {
        const ops = pdfPathOps(L.path), eo = L.rule === 'evenodd';
        if (L.fill.type === 'solid') out += `${rgbStr(L.fill.c)} rg\n${ops}${eo ? 'f*' : 'f'}\n`;
        else {
          const g = gradCoords(L.fill, L.box), name = prefix + 'Sh' + (si++);
          const coords = L.fill.type === 'radial' ? `${n3(g.cx)} ${n3(g.cy)} 0 ${n3(g.cx)} ${n3(g.cy)} ${n3(g.r)}` : `${n3(g.x1)} ${n3(g.y1)} ${n3(g.x2)} ${n3(g.y2)}`;
          res.shadings[name] = `<< /ShadingType ${L.fill.type === 'radial' ? 3 : 2} /ColorSpace /DeviceRGB /Coords [${coords}] /Function << /FunctionType 2 /Domain [0 1] /C0 [${rgbStr(L.fill.c1)}] /C1 [${rgbStr(L.fill.c2)}] /N 1 >> /Extend [true true] >>`;
          out += `q\n${ops}${eo ? 'W*' : 'W'} n\n/${name} sh\nQ\n`;
        }
      } else if (L.kind === 'text') {
        res.boldFont = true;
        const wTxt = measureBold(L.text, L.size), cs = L.size * 0.04;
        out += `BT\n/F1 ${n3(L.size)} Tf\n${n3(cs)} Tc\n${rgbStr(L.fill)} rg\n1 0 0 -1 ${n3(L.x - wTxt / 2)} ${n3(L.y + L.size * 0.36)} Tm\n(${psText(L.text)}) Tj\nET\n`;
      } else if (L.kind === 'image') {
        // one image object per distinct logo, however many stickers use it
        const key = L.src + '|' + (L.under || '');
        if (!res.imgKeys[key]) { res.imgKeys[key] = 'Im' + Object.keys(res.imgKeys).length; pendingImgs.push({ name: res.imgKeys[key], L }); }
        out += `q\n${n3(L.w)} 0 0 ${n3(-L.h)} ${n3(L.x)} ${n3(L.y + L.h)} cm\n/${res.imgKeys[key]} Do\nQ\n`;
      }
    }
    return out;
  }
  async function toSheetPDF(cells, sheetId, opts) {
    const T = SHEETS[sheetId] || SHEETS['letter-grid'];
    opts = Object.assign({ captions: true }, opts || {});
    const [PW, PH] = T.page, per = T.cols * T.rows;
    const res = { shadings: {}, imgKeys: {}, boldFont: false };
    const pendingImgs = [], pages = [];
    for (let p = 0; p * per < Math.max(cells.length, 1); p++) {
      let content = `q\n1 0 0 -1 0 ${n3(PH)} cm\n`;
      for (let i = 0; i < per; i++) {
        const col = i % T.cols, row = Math.floor(i / T.cols);
        const x = T.left + col * (T.w + T.gx), y = T.top + row * (T.h + T.gy);
        if (T.cut) content += `0.82 0.83 0.85 RG\n0.5 w\n[3 3] 0 d\n${n3(x)} ${n3(y)} ${n3(T.w)} ${n3(T.h)} re\nS\n[] 0 d\n`;
        const cell = cells[p * per + i];
        if (!cell) continue;
        const capH = opts.captions && cell.caption ? Math.max(7, T.h * 0.09) : 0;
        const pad = T.w * 0.07;
        const boxW = T.w - pad * 2, boxH = T.h - pad * 2 - (capH ? capH + T.h * 0.02 : 0);
        const k = Math.min(boxW / cell.scene.w, boxH / cell.scene.h);
        const sx = x + (T.w - cell.scene.w * k) / 2, sy = y + pad + (boxH - cell.scene.h * k) / 2;
        content += `q\n${n3(k)} 0 0 ${n3(k)} ${n3(sx)} ${n3(sy)} cm\n${sceneOps(cell.scene, `C${p}_${i}`, res, pendingImgs)}Q\n`;
        if (capH) {
          let txt = String(cell.caption).replace(/\s+/g, ' ').trim();
          const size = capH * 0.82, maxW = T.w - pad;
          while (txt.length > 1 && measureBold(txt, size) * 0.92 > maxW) txt = txt.slice(0, -2).trimEnd() + '\u2026';
          const tw = measureBold(txt, size) * 0.92;
          content += `BT\n/F2 ${n3(size)} Tf\n0.2 0.22 0.25 rg\n1 0 0 -1 ${n3(x + (T.w - tw) / 2)} ${n3(y + T.h - pad * 0.55 - capH * 0.18)} Tm\n(${psText(txt)}) Tj\nET\n`;
        }
      }
      content += 'Q\n';
      pages.push(enc.encode(content));
    }
    const images = {};
    for (const it of pendingImgs) {
      const cv = await imageJpeg(it.L.src, it.L.under, 800);
      images[it.name] = { w: cv.width, h: cv.height, data: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.92)).arrayBuffer()) };
    }
    // objects: 1 catalog, 2 pages, 3 F1, 4 F2, then images, then page+content pairs
    const objs = [];
    const add = parts => { objs.push(parts); return objs.length; };
    add(null); add(null);
    add([latin1('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')]);
    add([latin1('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')]);
    const imgRefs = Object.keys(images).map(nm => {
      const im = images[nm];
      const id = add([latin1(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`), im.data, latin1('\nendstream')]);
      return `/${nm} ${id} 0 R`;
    });
    const shNames = Object.keys(res.shadings);
    const resources = `/Font << /F1 3 0 R /F2 4 0 R >> ${imgRefs.length ? '/XObject << ' + imgRefs.join(' ') + ' >> ' : ''}${shNames.length ? '/Shading << ' + shNames.map(nm => `/${nm} ${res.shadings[nm]}`).join(' ') + ' >> ' : ''}`;
    const kids = [];
    pages.forEach(bytes => {
      const pageId = objs.length + 1, contentId = objs.length + 2;
      kids.push(`${pageId} 0 R`);
      add([latin1(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(PW)} ${n3(PH)}] /Resources << ${resources}>> /Contents ${contentId} 0 R >>`)]);
      add([latin1(`<< /Length ${bytes.length} >>\nstream\n`), bytes, latin1('\nendstream')]);
    });
    objs[0] = [latin1('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>')];
    objs[1] = [latin1(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`)];
    const chunks = [latin1('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
    let off = chunks[0].length;
    const offsets = [];
    objs.forEach((parts, i) => {
      offsets.push(off);
      [latin1(`${i + 1} 0 obj\n`), ...parts, latin1('\nendobj\n')].forEach(b => { chunks.push(b); off += b.length; });
    });
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(o => { xref += String(o).padStart(10, '0') + ' 00000 n \n'; });
    xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Producer (ScanCarrot) /Title (QR sticker sheet) >> >>\nstartxref\n${off}\n%%EOF\n`;
    chunks.push(latin1(xref));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  /* ---------- EPS (vector, PostScript level 3) ---------- */
  async function toEPS(sc, widthPt) {
    widthPt = widthPt || 288;
    const k = widthPt / sc.w, Wp = widthPt, Hp = sc.h * k;
    let s = `%!PS-Adobe-3.0 EPSF-3.0\n%%Creator: ScanCarrot\n%%Title: QR code\n%%BoundingBox: 0 0 ${Math.ceil(Wp)} ${Math.ceil(Hp)}\n%%HiResBoundingBox: 0 0 ${n3(Wp)} ${n3(Hp)}\n%%LanguageLevel: 3\n%%Pages: 1\n%%EndComments\n%%BeginProlog\n/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def\n%%EndProlog\n%%Page: 1 1\ngsave\n0 ${n3(Hp)} translate 1 -1 scale ${n3(k)} ${n3(k)} scale\n`;
    const pathPS = cmds => 'newpath\n' + cmds.map(c => c[0] === 'M' ? `${n3(c[1])} ${n3(c[2])} m` : c[0] === 'L' ? `${n3(c[1])} ${n3(c[2])} l` : c[0] === 'C' ? c.slice(1).map(n3).join(' ') + ' c' : 'h').join('\n') + '\n';
    for (const L of sc.layers) {
      if (L.kind === 'shape') {
        const eo = L.rule === 'evenodd';
        if (L.fill.type === 'solid') s += pathPS(L.path) + `${rgbStr(L.fill.c)} setrgbcolor ${eo ? 'eofill' : 'fill'}\n`;
        else {
          const g = gradCoords(L.fill, L.box);
          const coords = L.fill.type === 'radial' ? `${n3(g.cx)} ${n3(g.cy)} 0 ${n3(g.cx)} ${n3(g.cy)} ${n3(g.r)}` : `${n3(g.x1)} ${n3(g.y1)} ${n3(g.x2)} ${n3(g.y2)}`;
          s += 'gsave\n' + pathPS(L.path) + `${eo ? 'eoclip' : 'clip'}\n<< /ShadingType ${L.fill.type === 'radial' ? 3 : 2} /ColorSpace /DeviceRGB /Coords [${coords}] /Function << /FunctionType 2 /Domain [0 1] /C0 [${rgbStr(L.fill.c1)}] /C1 [${rgbStr(L.fill.c2)}] /N 1 >> /Extend [true true] >> shfill\ngrestore\n`;
        }
      } else if (L.kind === 'text') {
        s += `gsave ${rgbStr(L.fill)} setrgbcolor /Helvetica-Bold findfont [${n3(L.size)} 0 0 ${n3(-L.size)} 0 0] makefont setfont\n${n3(L.x)} ${n3(L.y + L.size * 0.36)} moveto (${psText(L.text)}) dup length 1 sub ${n3(L.size * 0.04)} mul exch dup stringwidth pop 3 -1 roll add 2 div neg 0 rmoveto ${n3(L.size * 0.04)} 0 3 -1 roll ashow grestore\n`;
      } else if (L.kind === 'image') {
        const cv = await imageJpeg(L.src, L.under, 400);
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let hex = '';
        for (let i = 0, col = 0; i < d.length; i += 4) {
          hex += ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).padStart(6, '0');
          if (++col % 40 === 0) hex += '\n';
        }
        s += `gsave ${n3(L.x)} ${n3(L.y)} translate ${n3(L.w)} ${n3(L.h)} scale\n/DeviceRGB setcolorspace\n<< /ImageType 1 /Width ${cv.width} /Height ${cv.height} /BitsPerComponent 8 /Decode [0 1 0 1 0 1] /ImageMatrix [${cv.width} 0 0 ${cv.height} 0 0] /DataSource currentfile /ASCIIHexDecode filter >> image\n${hex}>\ngrestore\n`;
      }
    }
    s += 'grestore\nshowpage\n%%Trailer\n%%EOF\n';
    return new Blob([s], { type: 'application/postscript' });
  }

  /* ---------- export + verify ---------- */
  const FORMATS = {
    png: { label: 'PNG', note: 'Web & print, transparent ready', ext: 'png' },
    svg: { label: 'SVG', note: 'Vector, any size', ext: 'svg' },
    pdf: { label: 'PDF', note: 'Vector, print shops', ext: 'pdf' },
    eps: { label: 'EPS', note: 'Vector, Illustrator', ext: 'eps' },
    jpg: { label: 'JPG', note: 'Email & documents', ext: 'jpg' },
    webp: { label: 'WebP', note: 'Small web files', ext: 'webp' }
  };
  async function exportAs(sc, fmt, px) {
    px = Math.max(64, Math.min(8000, px || 1200));
    if (fmt === 'svg') return new Blob([toSVG(sc)], { type: 'image/svg+xml' });
    if (fmt === 'pdf') return toPDF(sc);
    if (fmt === 'eps') return toEPS(sc);
    if (fmt === 'png') return canvasBlob(await toCanvas(sc, px), 'image/png');
    if (fmt === 'jpg') return canvasBlob(await toCanvas(sc, px, '#ffffff'), 'image/jpeg', 0.95);
    if (fmt === 'webp') {
      if (!supportsWebP()) throw new Error('This browser cannot create WebP files. Try Chrome, Edge or Firefox.');
      return canvasBlob(await toCanvas(sc, px), 'image/webp', 0.95);
    }
    throw new Error('Unknown format ' + fmt);
  }
  // Lazy-load the heavy vendor bundles only when they are actually needed.
  const _loaded = {};
  function loadScript(rel) {
    if (_loaded[rel]) return _loaded[rel];
    _loaded[rel] = new Promise((res, rej) => {
      const el = document.createElement('script');
      el.src = new URL(rel, ENGINE_BASE).href;
      el.onload = () => res();
      el.onerror = () => { _loaded[rel] = null; rej(new Error('Could not load ' + rel)); };
      document.head.appendChild(el);
    });
    return _loaded[rel];
  }
  // The decoder plus its WebAssembly is close to a megabyte, so it waits until
  // the page has finished loading and the main thread is idle. The scan check
  // polls for it and picks it up as soon as it lands.
  function whenIdle() {
    return new Promise(res => {
      const go = () => (root.requestIdleCallback ? root.requestIdleCallback(res, { timeout: 2500 }) : setTimeout(res, 250));
      if (document.readyState === 'complete') go();
      else root.addEventListener('load', go, { once: true });
    });
  }
  let zxLoading = null;
  function loadZXing() {
    if (root.ZXingWASM) return Promise.resolve(true);
    if (!zxLoading) zxLoading = whenIdle()
      .then(() => loadScript('vendor/zxing-reader.js'))
      .then(() => true)
      .catch(() => { zxLoading = null; return false; });
    return zxLoading;
  }

  async function exportZip(sc, base, px) {
    if (!root.JSZip) await loadScript('vendor/jszip.min.js');
    const zip = new root.JSZip();
    for (const f of Object.keys(FORMATS)) {
      if (f === 'webp' && !supportsWebP()) continue;
      zip.file(`${base}.${FORMATS[f].ext}`, await exportAs(sc, f, px));
    }
    return zip.generateAsync({ type: 'blob' });
  }
  // Scan check with ZXing (the decoder behind most Android scanners), compiled to WebAssembly.
  let zxReady = null;
  function zxing() {
    if (!root.ZXingWASM) return null;
    if (!zxReady) {
      const wasmUrl = new URL('vendor/zxing_reader.wasm', ENGINE_BASE).href;
      zxReady = Promise.resolve(root.ZXingWASM.prepareZXingModule({
        overrides: { locateFile: (path, prefix) => path.endsWith('.wasm') ? wasmUrl : prefix + path },
        fireImmediately: true
      })).then(() => root.ZXingWASM).catch(() => { zxReady = null; return null; });
    }
    return zxReady;
  }
  async function verify(sc) {
    const zx = zxing();
    if (!zx) return null;
    const Z = await zx;
    if (!Z) return null;
    // A phone sees the code at many sizes, so try a couple before calling it unreadable.
    let hit = null;
    for (const px of [600, 900, 420, 760, 1100]) {
      const cv = await toCanvas(sc, px, '#ffffff');
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      const res = await Z.readBarcodes(d, { formats: ['QRCode'], tryHarder: true, tryInvert: true, maxNumberOfSymbols: 1 });
      hit = res.find(r => r.isValid && r.text === sc.payload) || null;
      if (hit) break;
    }
    return { ok: !!hit, read: hit ? hit.text : null };
  }

  root.QRE = { build, toSVG, exportAs, exportZip, verify, loadZXing, toSheetPDF, SHEETS, loadJSZip: () => root.JSZip ? Promise.resolve() : loadScript('vendor/jszip.min.js'), FORMATS, DEFAULTS, supportsWebP, contrast };
})(typeof window !== 'undefined' ? window : globalThis);
