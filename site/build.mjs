// Builds the static site into ./public (for the Worker) or ./dist-artifact (--artifact: file links end in .html).
// Usage: node site/build.mjs [--artifact]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const qrcode = createRequire(import.meta.url)('qrcode-generator');
import { mark, mascot, favicon } from './carrot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACT = process.argv.includes('--artifact');
const OUT = path.join(ROOT, ARTIFACT ? 'dist-artifact' : 'public');
const part = n => fs.readFileSync(path.join(ROOT, 'site/partials', n), 'utf8');

/* ---------- config from wrangler.toml [vars] ---------- */
const toml = fs.readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8');
const v = k => { const m = toml.match(new RegExp('^' + k + '\\s*=\\s*(\'[^\']*\'|"[^"]*")', 'm')); return m ? m[1].slice(1, -1) : ''; };
const BASE = (process.env.BASE_URL || v('BASE_URL') || 'https://scancarrot.com').replace(/\/$/, '');
const NAME = v('APP_NAME') || 'ScanCarrot';
const PACKS = JSON.parse(v('PACKS') || '[]');
const FREE = +v('FREE_CREDITS') || 0;
const GSV = v('GOOGLE_SITE_VERIFICATION'), BSV = v('BING_SITE_VERIFICATION'), PAID_UNTIL = v('DOMAIN_PAID_UNTIL');
const money = c => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);
const main = PACKS.find(p => p.best) || PACKS[0] || { credits: 10, price: 1500, name: '10-pack' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

/* ---------- routing ---------- */
const PAGES = [];
const href = (from, to) => { // to: '' (home), 'pledge', 'qr/wifi-...', with optional #hash
  const [p, hash] = to.split('#');
  if (from === '404' && !ARTIFACT) return '/' + p + (hash ? '#' + hash : ''); // 404 is served at any path
  const depth = from.split('/').length - 1;
  const up = '../'.repeat(depth);
  let target = p === '' ? (ARTIFACT ? 'index.html' : (up || './')) : (up + p + (ARTIFACT ? '.html' : ''));
  if (p === '' && !ARTIFACT && up) target = up;
  return target + (hash ? '#' + hash : '');
};
const abs = p => BASE + '/' + p;

/* ---------- shared content ---------- */
const GUIDES = [
  { slug: 'qr/wifi-qr-code-generator', nav: 'Wi-Fi QR codes' },
  { slug: 'qr/restaurant-menu-qr-code', nav: 'Restaurant menus' },
  { slug: 'qr/real-estate-qr-code', nav: 'Real estate signs' },
  { slug: 'qr/vcard-qr-code-generator', nav: 'Contact cards (vCard)' },
  { slug: 'qr/dynamic-qr-code-without-subscription', nav: 'Dynamic codes, no subscription' },
  { slug: 'qr/qr-code-that-never-expires', nav: 'QR codes that never expire' },
  { slug: 'qr/qr-code-stopped-working', nav: 'QR code stopped working?' },
  { slug: 'qr/free-qr-code-generator-no-sign-up', nav: 'Free QR codes, no sign-up' },
  { slug: 'qr/static-vs-dynamic-qr-code', nav: 'Static vs dynamic QR codes' },
  { slug: 'qr/edit-qr-code-after-printing', nav: 'Change a QR code after printing' },
  { slug: 'qr/qr-code-not-scanning', nav: 'QR code not scanning?' },
  { slug: 'qr/qr-code-size-for-print', nav: 'QR code size for print' },
  { slug: 'qr/google-review-qr-code', nav: 'Google review QR codes' },
  { slug: 'qr/qr-code-for-small-business', nav: 'QR codes for small business' },
  { slug: 'qr/wedding-qr-code', nav: 'Wedding QR codes' }
];
const HOME_FAQ = [
  ['What is the difference between static and dynamic QR codes?', 'A static code stores your content (a link, Wi-Fi details, a contact) directly in the pattern. It is free and works forever, but it cannot be edited or tracked. A dynamic code stores a short link to us, so you can change where it goes and see how often it is scanned.'],
  ['What does "never switched off" mean?', 'Once you create a dynamic code it keeps redirecting, with no monthly fee, expiry date or scan cap. It only stops if you delete it yourself or it is used for scams, malware or other illegal content. The Forever Pledge sets out every promise.'],
  ['Which file format should I download?', 'For print, send your printer the PDF, SVG or EPS. They are vector files, so they stay sharp at any size. Use PNG for websites and social media, JPG for Word documents and email, and WebP when you want the smallest file for a web page.'],
  ['Will my code still scan with colours and a logo?', 'Every preview is decoded by a real QR scanner engine as you design, at several sizes. If the check fails, add contrast, shrink the logo or raise the error correction. Always test the printed code with two different phones before a big print run.'],
  ['How big should I print it?', 'A good rule is 1 cm of code for every 10 cm of scanning distance. Codes on tables and flyers work from about 3 cm across. Window and yard signs read from a few metres away need 10 cm or more.'],
  ['Do you track the people who scan?', 'We record the approximate city, country, device type and browser of each scan. IP addresses are not stored. Unique visitors are counted with a salted hash that changes daily, so nobody can be followed from one day to the next.'],
  ['Can I get a refund?', 'Unused codes can be refunded within 30 days of purchase. Email support from the address you bought with.']
];

/* ---------- partials ---------- */
function head({ page, title, desc, jsonld = [], noindex = false }) {
  const canon = page === '' ? BASE + '/' : abs(page);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canon)}">`}
<meta name="theme-color" content="#f1f2f4">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canon)}">
<meta property="og:image" content="${esc(BASE)}/og.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(BASE)}/og.png">
${GSV ? `<meta name="google-site-verification" content="${esc(GSV)}">` : ''}
${BSV ? `<meta name="msvalidate.01" content="${esc(BSV)}">` : ''}
<link rel="icon" href="${href(page, 'favicon.svg').replace(/\.html$/, '')}" type="image/svg+xml">
<link rel="preload" href="${asset(page, 'fonts/schibsted-grotesk.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${asset(page, 'style.css')}">
${jsonld.map(ld).join('\n')}
<script>document.documentElement.classList.add('js');window.SITE=${JSON.stringify({ home: href(page, ''), page, host: new URL(BASE).hostname })}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div id="demoBar" class="demobar" hidden>Demo mode: sign-in, payments and scan stats are simulated in your browser. Static codes and every download are real.</div>`;
}
const asset = (page, f) => (page === '404' && !ARTIFACT ? '/' : '../'.repeat(page.split('/').length - 1)) + 'assets/' + f;

function nav(page) {
  const cur = t => (t === page ? ' aria-current="page"' : '');
  return `<header class="nav">
  <a class="brand" href="${href(page, '')}" aria-label="${esc(NAME)} home">
    ${mark('nm')}
    <span>${esc(NAME)}</span>
  </a>
  <nav class="links" aria-label="Main">
    <a href="${href(page, '#create')}"><span>Create</span></a>
    <a href="${href(page, '#how')}"><span>How it works</span></a>
    <a href="${href(page, '#pricing')}"><span>Pricing</span></a>
    <a href="${href(page, 'pledge')}"${cur('pledge')}><span>Forever Pledge</span></a>
  </nav>
  <div class="navright">
    <span id="creditPill" class="pill" hidden></span>
    <button id="menuBtn" class="menubtn" type="button" aria-expanded="false" aria-controls="sheetNav"><span class="vh">Menu</span><i></i><i></i></button>
    <button id="navAccount" class="btn cta sm" type="button"><span>Sign in</span></button>
  </div>
</header>
<nav id="sheetNav" class="sheetnav" aria-label="Menu" hidden>
  <a href="${href(page, '#create')}">Create</a>
  <a href="${href(page, '#how')}">How it works</a>
  <a href="${href(page, '#pricing')}">Pricing</a>
  <a href="${href(page, 'pledge')}">Forever Pledge</a>
  <a href="${href(page, '#faq')}">Questions</a>
</nav>`;
}



function footer(page) {
  return `<footer class="foot">
  <div class="wrap">
    <div class="footmark"><p class="wordmark" aria-hidden="true">Print once.</p><div class="footcarrot fqhost" aria-hidden="true"><div class="fcb">${mascot('fc')}</div></div></div>
    <div class="footcols">
      <div><p class="foothead">${esc(NAME)}</p><p class="mute">QR codes for small businesses. Static codes are free. Dynamic codes are bought once and never switched off.</p></div>
      <nav aria-label="Guides"><p class="foothead">Guides</p><ul>${GUIDES.map(g => `<li><a href="${href(page, g.slug)}"${g.slug === page ? ' aria-current="page"' : ''}>${esc(g.nav)}</a></li>`).join('')}</ul></nav>
      <nav aria-label="Company"><p class="foothead">Company</p><ul><li><a href="${href(page, 'pledge')}">Forever Pledge</a></li><li><a href="${href(page, '#pricing')}">Pricing</a></li><li><a href="${href(page, '#faq')}">Questions</a></li><li><a href="${href(page, '#dashboard')}">Your dashboard</a></li>${ARTIFACT ? '' : `<li><a href="${page === '404' ? '/report' : '../'.repeat(page.split('/').length - 1) + 'report'}">Report a suspicious code</a></li>`}</ul></nav>
    </div>
    <p class="mute small legal">© <span id="yr">2026</span> ${esc(NAME)}. No subscriptions, ever.</p>
  </div>
</footer>`;
}

function scripts(page, gen = true) {
  const a = f => asset(page, f);
  return (gen ? `<script src="${a('vendor/qrcode.js')}"></script>
<script src="${a('vendor/jszip.min.js')}"></script>
<script src="${a('vendor/zxing-reader.js')}" defer></script>
<script src="${a('qr-engine.js')}"></script>` : '') + `
<script src="${a('api.js')}"></script>
${gen ? `<script src="${a('generator.js')}"></script>` : ''}
<script src="${a('app.js')}"></script>
<script src="${a('motion.js')}" defer></script>
</body>
</html>`;
}

function generator(preset) {
  return part('generator.html').replace('<div class="gen" id="gen">', `<div class="gen" id="gen"${preset ? ` data-preset='${esc(JSON.stringify(preset))}'` : ''}>`);
}

function plans(page) {
  const per = p => money(Math.round(p.price / p.credits));
  const freeCard = `<div class="plan free"><h3>Static</h3><p class="price">Free</p><p class="per">forever, unlimited</p><ul><li>Links, Wi-Fi, contacts, events and more</li><li>Every style, frame and logo</li><li>PNG, SVG, PDF, EPS, JPG, WebP</li><li>No account, no watermark</li></ul><a class="btn wide" href="${href(page, '#create')}"><span>Make a static code</span></a></div>`;
  return `<div class="plans" id="plans">${freeCard}${PACKS.map(p => `<div class="plan${p.best ? ' best' : ''}">${p.best ? '<span class="tag">Best value</span>' : ''}<h3>${esc(p.name)}</h3><p class="price">${money(p.price)}</p><p class="per">${p.credits > 1 ? `${per(p)} per code, ` : ''}paid once</p><ul><li>${p.credits} dynamic code${p.credits > 1 ? 's' : ''} that never expire${p.credits > 1 ? '' : 's'}</li><li>Edit the destination any time</li><li>Scan stats and CSV export</li><li>Link pages and contact cards</li></ul><button class="btn ${p.best ? 'primary' : ''} wide" data-buy="${esc(p.id)}"><span>Buy ${esc(p.name.toLowerCase())}</span></button></div>`).join('')}</div>`;
}

function pricing(page, h = 'h2') {
  return `<section id="pricing" class="band pricing" aria-labelledby="pricingTitle">
    <div class="wrap">
      <div class="sechead"><${h} id="pricingTitle">Pay for what you print. Nothing recurring.</${h}><p class="lede">Try it with <b id="freeDyn">${FREE} dynamic code${FREE === 1 ? '' : 's'}</b> free, no card needed. After that, buy a pack once. Codes never expire, and each one stays on.</p></div>
      ${plans(page)}
      <p class="hint">Prices in USD. Payments are processed by Stripe, so card details never touch our servers. Pay by card, Apple Pay, Google Pay or Cash App Pay.</p>
    </div>
  </section>`;
}

function faq(items, title = 'Questions people ask') {
  return `<section id="faq" class="band faq" aria-labelledby="faqTitle">
    <div class="wrap faqgrid">
      <h2 id="faqTitle">${esc(title)}</h2>
      <div class="faqlist">${items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
    </div>
  </section>`;
}
const faqLd = items => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const appLd = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: NAME, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: BASE + '/',
  description: 'QR code generator with free static codes and dynamic codes bought once, with no subscription.',
  offers: [{ '@type': 'Offer', name: 'Static QR codes', price: '0', priceCurrency: 'USD' }, ...PACKS.map(p => ({ '@type': 'Offer', name: `${p.name} of dynamic QR codes`, price: (p.price / 100).toFixed(2), priceCurrency: 'USD' }))]
};
const crumbs = (page, label) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: NAME, item: BASE + '/' }, { '@type': 'ListItem', position: 2, name: label, item: abs(page) }] });

function pledgeBand(page) {
  return `<section class="band pledgeband" aria-labelledby="pledgeTitle">
    <div class="wrap pledgegrid">
      <div><h2 id="pledgeTitle">The Forever Pledge</h2><p>A printed code is only worth something if it keeps working. These promises cover every dynamic code you buy.</p><a class="btn invert" href="${href(page, 'pledge')}"><span>Read the full pledge</span></a></div>
      <ul class="promises">
        <li><b>No expiry, no scan limits.</b> One price, whether it is scanned ten times or ten million.</li>
        <li><b>Never held hostage.</b> We never switch a code off to make you pay, upgrade or come back.</li>
        <li><b>Always yours to take.</b> Export every short link and destination from your dashboard at any time.</li>
      </ul>
    </div>
  </section>`;
}

function related(page) {
  return `<nav class="band related" aria-label="More guides"><div class="wrap"><p class="foothead">More guides</p><ul class="relist">${GUIDES.filter(g => g.slug !== page).map(g => `<li><a href="${href(page, g.slug)}"><span>${esc(g.nav)}</span></a></li>`).join('')}</ul></div></nav>`;
}

/* ---------- pages ---------- */
function home() {
  const page = '';
  const inds = [
    { i: 0, tpl: 'menu', name: 'Restaurants and cafes', use: 'Table tents and menus you can update when the specials change.', guide: 'qr/restaurant-menu-qr-code' },
    { i: 1, tpl: 'estate', name: 'Real estate signs', use: 'Point the yard sign at the next listing when this one sells.', guide: 'qr/real-estate-qr-code' },
    { i: 2, tpl: 'wedding', name: 'Weddings and events', use: 'Save-the-dates, RSVPs and tickets that match your stationery.' },
    { i: 3, tpl: 'wifi', name: 'Guest Wi-Fi', use: 'Guests join your network in one scan, with no password typing.', guide: 'qr/wifi-qr-code-generator' },
    { i: 4, tpl: 'retail', name: 'Shops and offers', use: 'Coupons and product pages on shelf talkers and packaging.' }
  ];
  const body = `${nav(page)}
<main id="main">
<div id="landing">
  <section id="create" class="band hero" aria-labelledby="heroTitle">
    <div class="herotext">
      <h1 id="heroTitle"><span class="h1a">QR codes you<br> pay for once.</span> <span class="h1b">Never switched off.</span></h1>
      <div class="herolede withcarrot">
        <div class="mascot" aria-hidden="true"><div class="fcb">${mascot('hc')}</div><div class="scanmove"><svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"><path d="M6 14V9a3 3 0 0 1 3-3h5M26 6h5a3 3 0 0 1 3 3v5M34 26v5a3 3 0 0 1-3 3h-5M14 34H9a3 3 0 0 1-3-3v-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>
        <p>Static codes are free and unlimited. Dynamic codes, the kind you can edit and track, come in packs: <b id="fromPrice">${main.credits} for ${money(main.price)}</b>, <span class="nobr">paid once.</span> Your first one is free.</p>
      </div>
    </div>
    ${generator()}
  </section>

  <section class="band statement" aria-labelledby="stmtTitle">
    <div class="wrap stmt">
      <p class="stmtnum" aria-hidden="true">$0<span>/mo</span></p>
      <div class="stmtcopy">
        <h2 id="stmtTitle">Small businesses shouldn't rent a QR code.</h2>
        <p>Most dynamic QR tools are subscriptions, often $5 to $50 or more a month, and some <a href="${href(page, 'qr/qr-code-stopped-working')}">switch printed codes off when a trial ends</a>. Here you buy codes once: ${main.credits} cost ${money(main.price)}${PACKS[1] ? `, ${PACKS[1].credits} cost ${money(PACKS[1].price)}` : ''}, and every one keeps working.</p>
        <ul class="facts">
          <li><b>6</b><span>file formats, including vector PDF, SVG and EPS for print shops</span></li>
          <li><b>0</b><span>expiry dates, scan limits or ads in front of your customers</span></li>
          <li><b>${FREE}</b><span>dynamic code free to try, no card needed</span></li>
        </ul>
      </div>
    </div>
  </section>

  ${part('how.html')}

  <section id="uses" class="band uses" aria-labelledby="usesTitle">
    <div class="wrap">
      <div class="sechead"><h2 id="usesTitle">Ready-made looks for the places codes actually go.</h2><p class="lede">Pick one to load its style and content into the generator.</p></div>
      <ul class="idx">${inds.map(x => `<li class="idxrow"><button type="button" class="idxbtn" data-ind="${x.i}"><span class="idxname">${esc(x.name)}</span><span class="idxuse">${esc(x.use)}</span><span class="idxthumb sheet" data-tplthumb="${x.tpl}"></span></button>${x.guide ? `<a class="idxguide" href="${href(page, x.guide)}">Guide<span class="vh"> for ${esc(x.name.toLowerCase())}</span></a>` : ''}</li>`).join('')}</ul>
    </div>
  </section>

  ${pricing(page)}
  ${pledgeBand(page)}
  ${faq(HOME_FAQ)}
</div>
${part('dashboard.html')}
</main>
${part('overlays.html')}
${footer(page)}
${scripts(page)}`;
  return {
    page, out: 'index.html', priority: '1.0',
    html: head({ page, title: `${NAME}: QR codes you pay for once, never switched off`, desc: `Free static QR codes and editable, trackable dynamic QR codes bought once. ${main.credits} for ${money(main.price)}, no subscription. Download PNG, SVG, PDF, EPS, JPG and WebP.`, jsonld: [appLd, { '@context': 'https://schema.org', '@type': 'Organization', name: NAME, url: BASE + '/', logo: BASE + '/favicon.svg' }, faqLd(HOME_FAQ)] }) + body
  };
}

function guide(g) {
  const { page } = g;
  const body = `${nav(page)}
<main id="main">
  <section id="create" class="band hero guidehero" aria-labelledby="heroTitle">
    <div class="herotext">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${href(page, '')}">${esc(NAME)}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(g.crumb)}</span></nav>
      <h1 id="heroTitle">${esc(g.h1)}</h1>
      <div class="herolede"><p>${g.lede}</p></div>
    </div>
    ${generator(g.preset)}
  </section>

  <section class="band guide" aria-labelledby="stepsTitle">
    <div class="wrap guidegrid">
      <div>
        <h2 id="stepsTitle">${esc(g.stepsTitle)}</h2>
        <ol class="gsteps">${g.steps.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${d}</p></li>`).join('')}</ol>
      </div>
      <aside class="tips sheet" aria-labelledby="tipsTitle">
        <h2 id="tipsTitle" class="h3">${esc(g.tipsTitle || 'Before you print')}</h2>
        <ul>${g.tips.map(t => `<li>${t}</li>`).join('')}</ul>
      </aside>
    </div>
  </section>
  ${g.pricing ? pricing(page) : ''}
  ${faq(g.faq, 'Questions about ' + g.topic)}
  ${related(page)}
</main>
${part('overlays.html')}
${footer(page)}
${scripts(page)}`;
  return { page, out: page + '.html', priority: '0.8', html: head({ page, title: g.title, desc: g.desc, jsonld: [faqLd(g.faq), crumbs(page, g.crumb)] }) + body };
}

const GUIDE_PAGES = [
  {
    page: 'qr/free-qr-code-generator-no-sign-up', crumb: 'Free QR codes, no sign-up', topic: 'free QR codes',
    title: `Free QR code generator, no sign-up and no watermark | ${NAME}`,
    desc: 'Make a free QR code in seconds with no account, no watermark and no expiry. Links, Wi-Fi, contacts, text and more. Download PNG, SVG, PDF, EPS, JPG or WebP.',
    h1: 'Free QR code generator, no sign-up',
    lede: 'Type a link, pick your colours and download. No account, no email, no watermark and no trial that ends. Static codes made here are free and keep working for good.',
    preset: { mode: 'static', type: 'url', tpl: 'soft' },
    stepsTitle: 'How to make a free QR code',
    steps: [['Choose what it opens', 'A website, Wi-Fi network, contact card, phone call, text message, email, map location or calendar event.'], ['Fill in the details', 'Everything is encoded on your device. Nothing you type is uploaded for a static code.'], ['Style it', 'Change the colours, dot shapes and corners, add a frame with a short call to action, or drop in your logo.'], ['Download and print', 'PNG or JPG for screens and home printing, SVG, PDF or EPS for print shops. All formats are free.']],
    tips: ['Free static codes have no scan limit and no expiry date.', 'A static code cannot be changed after printing. Need to edit it later? Use a dynamic code; your first one is free.', 'Keep strong contrast: a dark code on a light background scans best.', 'Test the printed code with two different phones before printing hundreds.'],
    faq: [['Is it really free?', 'Yes. Static QR codes are free and unlimited, with no account, no watermark and every file format included.'], ['Do free QR codes expire?', 'Not here. A static code stores its content inside the pattern, so it works as long as the content (like your website) exists.'], ['Do I need to sign up?', 'No. You only need an account for dynamic codes, which you can edit and track after printing.'], ['Can I use the codes commercially?', 'Yes. Use them on packaging, menus, signs, ads and anything else, with no attribution needed.']]
  },
  {
    page: 'qr/static-vs-dynamic-qr-code', crumb: 'Static vs dynamic QR codes', topic: 'static and dynamic QR codes', pricing: true,
    title: `Static vs dynamic QR codes: which one do you need? | ${NAME}`,
    desc: 'The difference between static and dynamic QR codes in plain words: what each can do, when to use which, and why dynamic codes should not cost a monthly fee.',
    h1: 'Static vs dynamic QR codes',
    lede: 'A static code stores your content inside the pattern. A dynamic code stores a short link that you can point anywhere, edit after printing and track. Here is how to pick.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'soft' },
    stepsTitle: 'Which one should you choose?',
    tipsTitle: 'The short version',
    steps: [['Choose static if it will never change', 'Wi-Fi details, a contact card, a fixed web address or plain text. Static codes are free, work offline and never depend on any service.'], ['Choose dynamic if it might change', 'Menus, listings, promotions, event pages: anything you may want to update after the code is printed.'], ['Choose dynamic if you want numbers', 'Dynamic codes count every scan by day, city and device, so you can see which flyer or sign is working.'], ['Avoid renting your codes', 'Many dynamic QR services charge every month and switch codes off when you stop paying. Here, dynamic codes are bought once and never switched off.']],
    tips: ['Static: free, fixed, no tracking, no dependency.', 'Dynamic: editable, trackable, needs a redirect service to stay up.', 'Dynamic codes are usually less dense, so they scan more easily when printed small.', 'You can mix both: static for Wi-Fi, dynamic for the menu.'],
    faq: [['What is a static QR code?', 'A code that holds its content directly, such as a web address or Wi-Fi password. It cannot be edited after printing and has no tracking.'], ['What is a dynamic QR code?', 'A code that holds a short link. The link forwards to your destination, which you can change at any time, and every scan is counted.'], ['Do static QR codes expire?', 'No. They have nothing to switch off. They stop working only if the content they point to, like a web page, disappears.'], ['Why do dynamic QR codes usually cost monthly?', 'The short link runs through a server, and many companies charge rent for it. Running it costs very little, so here you pay once.']]
  },
  {
    page: 'qr/edit-qr-code-after-printing', crumb: 'Change a QR code after printing', topic: 'editing QR codes', pricing: true,
    title: `How to change a QR code after printing it | ${NAME}`,
    desc: 'Need a printed QR code to open a different page? See when it is possible, how dynamic codes make it a 10-second change, and what to do with a code you cannot edit.',
    h1: 'Change a QR code after it is printed',
    lede: 'If the code is dynamic, you change where it goes from a dashboard and every printed copy follows. If it is static, the content is baked in, but there are still cheap fixes.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'soft' },
    stepsTitle: 'How to change where a code goes',
    steps: [['Check what kind of code it is', 'Scan it and look at the address your phone shows. A short link from a QR service means dynamic. Your own address means static.'], ['Dynamic: edit the destination', 'Sign in where the code was made, change the destination and save. Printed copies open the new page within seconds.'], ['Static: change the page instead', 'If the code opens your own website, keep that address and update the page itself, or redirect it to the new one.'], ['Next time, print a dynamic code', 'Make it here once and change it as often as you like, with no monthly fee.']],
    tipsTitle: 'Good to know',
    tips: ['A dynamic code made by another company can only be edited in that company\'s account.', 'Covering an old code with a sticker of a new code is cheaper than reprinting.', 'Give each dynamic code a clear name, like "Front window", so you edit the right one.', 'Changing the destination does not change the pattern, so nothing needs reprinting.'],
    faq: [['Can I edit a QR code after printing?', 'Yes, if it is a dynamic code. Change the destination in your dashboard and every printed copy follows. A static code cannot be edited.'], ['How fast does the change take effect?', 'Within seconds. The next person to scan goes to the new destination.'], ['Will the printed QR code look different?', 'No. The pattern stays exactly the same; only the destination behind it changes.'], ['Does editing cost anything?', 'No. You can change a dynamic code here as many times as you like, with no fee.']]
  },
  {
    page: 'qr/qr-code-not-scanning', crumb: 'QR code not scanning', topic: 'QR codes that will not scan',
    title: `QR code not scanning? 8 fixes that work | ${NAME}`,
    desc: 'Phone will not read your QR code? Check size, contrast, quiet zone, glare, logo size and density. Quick fixes for printed and on-screen codes, plus how to test them.',
    h1: 'QR code not scanning? Try these fixes',
    lede: 'When a phone ignores a code, the cause is almost always the print, not the phone. Work through these checks, then remake the code here with a built-in scan check before you print.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Fix it step by step',
    steps: [['Make it bigger', 'A good rule: the code should be at least a tenth of the scanning distance wide. Up close, never smaller than 2 cm (0.8 in).'], ['Raise the contrast', 'Dark code on a light background. Light-on-dark, pale colours and busy photos behind the code all fail on some phones.'], ['Leave a quiet zone', 'Keep an empty margin around the code, about four dots wide. Borders and text touching the code confuse scanners.'], ['Cut the glare and clutter', 'Print on matte paper, keep logos small, and shorten long links so the pattern is less dense.']],
    tipsTitle: 'Also check',
    tips: ['Is the link itself working? Open it on a computer.', 'Was the code made with a service that switched it off? It will scan but open an "inactive" page.', 'Curved bottles and folded flyers bend the pattern: put the code on a flat area.', 'Every code made here runs a scan check before download, so you know it reads.'],
    faq: [['Why will my phone not scan a QR code?', 'Usually the code is too small, too low in contrast, missing its white margin, or covered by glare or a large logo. Older phones may also need a QR scanner app.'], ['Can colours stop a QR code working?', 'Yes. Keep the code darker than the background with strong contrast. Inverted (light on dark) codes do not scan on every phone.'], ['How big should a QR code be?', 'At least 2 cm (0.8 in) for close range. For distance, make it about one tenth of the scanning distance, so 10 cm for a sign read from 1 metre.'], ['How do I test a QR code?', 'Scan the printed code, not the screen version, with an iPhone and an Android phone, in the light where it will be used.']]
  },
  {
    page: 'qr/qr-code-size-for-print', crumb: 'QR code size for print', topic: 'QR code sizes',
    title: `What size should a QR code be? Print size guide | ${NAME}`,
    desc: 'Minimum QR code sizes for business cards, flyers, posters, signs and banners, the 10-to-1 distance rule, and which file format to send to your printer.',
    h1: 'What size should a QR code be?',
    lede: 'The short answer: at least 2 cm (0.8 in), and about one tenth of the distance people will scan from. Here are sizes for common prints, plus the files printers want.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Sizes for common prints',
    steps: [['Business cards and labels', 'At least 2 cm (0.8 in). Keep the link short or use a dynamic code so the pattern stays simple.'], ['Flyers, menus and table tents', '3 to 4 cm (1.2 to 1.6 in). People hold these at arm\'s length.'], ['Posters and window signs', '8 to 15 cm (3 to 6 in), depending on how far away people stand.'], ['Yard signs, banners and billboards', 'Use the 10-to-1 rule: scanned from 3 metres, make it 30 cm. From 10 feet, about 12 inches.']],
    tipsTitle: 'Printing tips',
    tips: ['Send vector files (SVG, PDF or EPS) to print shops. They stay sharp at any size.', 'For PNG or JPG, export at 300 DPI or more for the final printed size.', 'Leave a white margin around the code, about four dots wide.', 'Dense codes need more room: a short or dynamic link lets you print smaller.'],
    faq: [['What is the smallest a QR code can be?', 'About 2 cm (0.8 in) for reliable scanning up close. Smaller codes may work with short links but fail on older phones.'], ['What is the 10-to-1 rule?', 'Make the code about one tenth as wide as the distance it is scanned from. A code read from 2 metres should be about 20 cm wide.'], ['Which file format is best for printing?', 'Vector formats: SVG, PDF or EPS. They scale to any size without blurring. All are free here.'], ['Does a logo change the size I need?', 'A little. Logos hide part of the pattern, so keep them small and print the code slightly larger.']]
  },
  {
    page: 'qr/google-review-qr-code', crumb: 'Google review QR codes', topic: 'Google review QR codes', pricing: true,
    title: `Google review QR code: get more reviews in one scan | ${NAME}`,
    desc: 'Make a QR code that opens your Google review form. Find your review link, add it to receipts, counters and cards, and track how many customers scan.',
    h1: 'QR code for Google reviews',
    lede: 'Happy customers rarely search for your review page. A code on the counter, receipt or bag opens it in one scan, while they are still smiling.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'retail', frameText: 'REVIEW US', logo: 'star' },
    stepsTitle: 'How to make a Google review QR code',
    steps: [['Get your review link', 'In your Google Business Profile, choose Ask for reviews (sometimes called Get more reviews) and copy the link it gives you.'], ['Paste it into a dynamic code', 'A dynamic code lets you see how many people scan, and switch it to another review site later if you want.'], ['Add a clear call to action', 'Use a frame like REVIEW US or "Loved it? Tell Google". People scan more when they know why.'], ['Put it where the moment is', 'Counters, receipts, takeaway bags, invoices and thank-you cards.']],
    tipsTitle: 'Get more scans',
    tips: ['Ask in person and point to the code: it works far better than the code alone.', 'Keep it at eye level by the till, not hidden on the floor or a back wall.', 'Check scans weekly to see which spots work best.', 'Follow Google\'s rules: do not offer rewards for reviews.'],
    faq: [['How do I find my Google review link?', 'Open your Google Business Profile, choose Ask for reviews or Get more reviews, and copy the share link.'], ['Static or dynamic, which is better?', 'Dynamic. You can count scans and change the destination later without reprinting.'], ['Can I offer a discount for reviews?', 'No. Google does not allow incentives for reviews. Ask politely instead.'], ['Does it work on iPhone and Android?', 'Yes. Both open the link straight from the camera app.']]
  },
  {
    page: 'qr/qr-code-for-small-business', crumb: 'QR codes for small business', topic: 'QR codes for small businesses', pricing: true,
    title: `QR codes for small business: 10 ideas that pay off | ${NAME}`,
    desc: 'Practical QR code ideas for shops, salons, cafes, trades and studios: menus, reviews, booking, Wi-Fi, payments and more. Free static codes, dynamic codes bought once.',
    h1: 'QR codes for small business',
    lede: 'A QR code turns anything printed into a shortcut: to book, pay, review, follow or reorder. Here are the uses that work best for small businesses, without a monthly bill.',
    preset: { mode: 'dynamic', type: 'links', tpl: 'retail', frameText: 'SCAN TO BOOK', logo: 'event' },
    stepsTitle: 'Ideas that work',
    steps: [['Booking and ordering', 'Salons, barbers and trades: a code on the door, card or van that opens your booking page.'], ['Reviews', 'A code at the till or on receipts that opens your Google review form.'], ['One link page for everything', 'Menu, hours, social accounts and directions behind one code you can update any time.'], ['Wi-Fi, contacts and promotions', 'Guest Wi-Fi in one scan, a contact card that saves your number, and seasonal offers you change without reprinting.']],
    tipsTitle: 'Make it work',
    tips: ['Always say what the code does: "Scan to book" beats a bare code.', 'Use dynamic codes for anything that changes, so printed stock never goes out of date.', 'Name each code after where it is printed so the scan stats tell you what works.', 'Start with one: your first dynamic code is free.'],
    faq: [['How can a small business use QR codes?', 'For booking, ordering, reviews, menus, guest Wi-Fi, contact cards, promotions, product info and social accounts.'], ['Are QR codes expensive?', 'Not here. Static codes are free. Dynamic codes, which you can edit and track, are bought once with no monthly fee.'], ['Do customers still scan QR codes?', 'Yes. Modern iPhone and Android cameras read them without any app, so scanning takes a second.'], ['Can I track which codes work?', 'Yes. Each dynamic code shows scans by day, city and device, and you can export them.']]
  },
  {
    page: 'qr/wedding-qr-code', crumb: 'Wedding QR codes', topic: 'wedding QR codes', pricing: true,
    title: `Wedding QR codes for invitations, RSVPs and photos | ${NAME}`,
    desc: 'Add a QR code to save-the-dates, invitations and table cards: RSVP, wedding website, photo sharing and the calendar date. Styled to match your stationery.',
    h1: 'Wedding QR codes',
    lede: 'Let guests RSVP, find the venue, add the date to their calendar and share their photos, all from a small code that matches your stationery.',
    preset: { mode: 'static', type: 'event', tpl: 'wedding' },
    stepsTitle: 'Where to use them',
    steps: [['Save-the-dates', 'An event code adds the date, time and place straight to guests\' calendars.'], ['Invitations and RSVPs', 'A dynamic code to your RSVP form or wedding website, so you can change the link if plans change.'], ['On the day', 'Table cards that open a shared photo album, the menu or the schedule.'], ['Thank-you cards', 'Point the same code at your photo gallery once it is ready.']],
    tipsTitle: 'Stationery tips',
    tips: ['Load the Wedding template, then match the colours to your palette. Keep the code darker than the paper.', 'Send the vector PDF or SVG to your stationer so it prints crisply.', 'Print it at least 2.5 cm (1 in) wide and test with older relatives\' phones.', 'Use a dynamic code for anything that may change between printing and the day.'],
    faq: [['Can I put a QR code on wedding invitations?', 'Yes. It is a neat way to link your RSVP form or wedding website without printing a long address.'], ['Can I change the link after the invitations are printed?', 'Yes, with a dynamic code. Edit it any time and every printed invitation follows.'], ['Can the code match our wedding colours?', 'Yes. Change the colours, dot shapes and frame. Keep enough contrast so every phone can scan it.'], ['Will it still work after the wedding?', 'Yes. Codes here never expire, so you can point it at your photo gallery afterwards.']]
  },

  {
    page: 'qr/wifi-qr-code-generator', crumb: 'Wi-Fi QR codes', topic: 'Wi-Fi QR codes',
    title: `Free Wi-Fi QR code generator: guests join in one scan | ${NAME}`,
    desc: 'Make a free Wi-Fi QR code. Guests point their camera and join your network without typing the password. Works on iPhone and Android. Download PNG, PDF or SVG.',
    h1: 'Wi-Fi QR code generator',
    lede: 'Guests point their camera at the code and join your network. Nobody types a password or asks for it at the counter. Free, with no sign-up, and your password never leaves this page.',
    preset: { mode: 'static', type: 'wifi', tpl: 'wifi' },
    stepsTitle: 'How to make a Wi-Fi QR code',
    steps: [['Enter your network name', 'Type it exactly as it appears in your phone\'s Wi-Fi list. Names are case sensitive, so <i>Cafe Guest</i> and <i>cafe guest</i> are different networks.'], ['Add the password and security type', 'Most routers made in the last ten years use WPA2 or WPA3, which is the WPA option. Choose None only for an open network.'], ['Style it and download', 'Pick the Guest Wi-Fi template or your own colours. Download a PDF for the print shop, or a PNG to print at home.'], ['Test it on two phones', 'Scan the printed code with an iPhone and an Android phone before you put it on every table.']],
    tips: ['Put it where people wait: the counter, the tables, the back of the menu.', 'Print it at least 3 cm wide for a table, and larger for a wall people scan from across the room.', 'Changed the password? A Wi-Fi code stores it inside the pattern, so print a new one.', 'Keep a separate guest network so customers never see your business devices.'],
    faq: [['Does a Wi-Fi QR code work on iPhone?', 'Yes. The built-in camera app on iPhones running iOS 11 or later reads Wi-Fi codes and offers to join the network. Android 10 and later does the same.'], ['Is my Wi-Fi password sent to your servers?', 'No. Static codes are generated entirely in your browser. The network name and password are encoded into the image on your device and never uploaded.'], ['Can a Wi-Fi QR code be dynamic?', 'No. Phones need the network name and password inside the code itself to join, so Wi-Fi codes are always static. If you change the password, make a new code.'], ['What if my network is hidden?', 'Tick Hidden network before downloading. The code then tells phones to look for a network that does not broadcast its name.']]
  },
  {
    page: 'qr/restaurant-menu-qr-code', crumb: 'Restaurant menu QR codes', topic: 'menu QR codes', pricing: true,
    title: `QR code for restaurant menus you can update any time | ${NAME}`,
    desc: 'Make a menu QR code for table tents and windows. Change the menu link whenever the specials change, see how many tables scan, and pay once with no subscription.',
    h1: 'QR codes for restaurant menus',
    lede: 'Print the code on your table tents once. When the menu, the hours or the specials change, update the link in your dashboard, and every printed code follows. Try your first one at no cost.',
    preset: { mode: 'dynamic', type: 'links', tpl: 'menu' },
    stepsTitle: 'How to make a menu QR code',
    steps: [['Choose a link page or a single link', 'A link page holds several buttons (menu, booking, reviews) on one simple page we host. A single link sends people straight to your menu page or PDF.'], ['Load the Restaurant template', 'It sets a warm colour, a fork-and-knife icon and a SEE OUR MENU frame. Change any of it to match your place.'], ['Create the code and download it', 'Creating a dynamic code assigns its short link. Download the PDF for printed table tents, or PNG for your website.'], ['Change the menu whenever you like', 'Open your dashboard, edit the link and save. The codes already on your tables now open the new menu.']],
    tips: ['Table tents work from about 3 cm across; menus in windows need 6 cm or more.', 'Dim dining rooms make scanning harder: keep strong contrast, dark code on a light background.', 'Keep PDF menus under a few megabytes so they open fast on mobile data.', 'Put the restaurant name in the frame text so people trust what they are scanning.'],
    faq: [['Can I change the menu after printing the QR code?', 'Yes, if it is a dynamic code. Edit the destination in your dashboard and the printed code opens the new menu within seconds. Static codes cannot be changed.'], ['Do customers need an app to scan it?', 'No. The camera app on modern iPhones and Android phones reads QR codes directly.'], ['Can I see how many people scan the menu?', 'Yes. The dashboard shows scans by day, city, device and phone type, and you can export every scan as a CSV file.'], ['What does it cost?', `Your first dynamic code is free. After that, ${main.credits} codes cost ${money(main.price)} once, with no monthly fee and no expiry.`]]
  },
  {
    page: 'qr/real-estate-qr-code', crumb: 'Real estate QR codes', topic: 'real estate QR codes', pricing: true,
    title: `Real estate QR codes for yard signs and flyers | ${NAME}`,
    desc: 'Put a QR code on yard signs, flyers and window cards. Point it at the next listing when this one sells, track interest by scans, and pay once with no subscription.',
    h1: 'QR codes for real estate signs',
    lede: 'A yard sign outlives the listing on it. With a dynamic code you point the same sign at your next property, and scans tell you how much interest each one is getting.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'estate' },
    stepsTitle: 'How to make a QR code for a listing',
    steps: [['Paste the listing link', 'Use the property page, a virtual tour or a booking link for viewings.'], ['Load the Real estate template', 'It sets a calm green, a house icon and a SCAN FOR TOUR label above the code. Swap in your brokerage colours if you like.'], ['Create the code and send it to print', 'Download the PDF or EPS for your sign maker. Vector files stay sharp at any size.'], ['Re-point it when the property sells', 'Edit the destination in your dashboard. The sign, flyers and window cards already printed now open the new listing.']],
    tips: ['People scan yard signs from the sidewalk: print the code at least 10 cm across.', 'Matte finishes scan better than glossy ones in direct sun.', 'Use a contact page code on your business card so buyers can save your number in one tap.', 'Check the scan stats weekly to see which signs and flyers are pulling interest.'],
    faq: [['Can I reuse a QR code sign for a new listing?', 'Yes. A dynamic code can be re-pointed as often as you like, so one printed sign can serve listing after listing.'], ['Which file should I send to my sign printer?', 'Send the PDF, SVG or EPS. They are vector files, so the code stays sharp on a large sign.'], ['Can I tell how many people scanned my sign?', 'Yes. Each dynamic code shows scans by day, city and device, and you can export them to a spreadsheet.'], ['Will the code ever stop working?', 'No. Dynamic codes have no expiry date and no monthly fee. The Forever Pledge explains every promise we make about them.']]
  },
  {
    page: 'qr/vcard-qr-code-generator', crumb: 'vCard QR codes', topic: 'contact QR codes', pricing: true,
    title: `vCard QR code generator for business cards | ${NAME}`,
    desc: 'Make a vCard QR code that saves your name, phone, email and website in one scan. Free static vCards, or a dynamic contact page you can edit after printing.',
    h1: 'vCard QR code generator',
    lede: 'One scan saves your name, phone, email and website straight into someone\'s contacts. Make a free static vCard, or a dynamic contact page you can update after the cards are printed.',
    preset: { mode: 'static', type: 'vcard', tpl: 'soft' },
    stepsTitle: 'How to make a contact QR code',
    steps: [['Fill in only what people need', 'Every extra field makes the code denser. Name, phone, email and website are usually enough.'], ['Pick static or dynamic', 'A static vCard stores the details inside the code and is free. A dynamic contact page holds a short link to a page with a Save contact button, so you can change your number later.'], ['Download for your card printer', 'Business cards are small, so send the vector PDF or SVG and keep the code at least 2 cm across.'], ['Test the saved contact', 'Scan it with your own phone and check every field landed in the right place.']],
    tips: ['A full static vCard makes a dense code. On small cards, a dynamic contact page scans more easily.', 'Leave a white margin around the code: printers often trim close to the edge.', 'Put your name in the frame text so people know what they are saving.', 'Changing jobs or numbers soon? Use the dynamic contact page so old cards stay correct.'],
    faq: [['What is a vCard QR code?', 'It is a QR code that holds a contact card in the vCard format. Phones read it and offer to save the person to their contacts.'], ['Static or dynamic, which should I choose?', 'Static is free and works offline, but the details are fixed once printed. Dynamic opens a contact page you can edit any time, and it tracks scans.'], ['Does it work on iPhone and Android?', 'Yes. Both read vCard codes with the camera app and open the save-contact screen.'], ['Is my information stored by you?', 'Static vCards are generated in your browser and never uploaded. Dynamic contact pages are stored so we can show them to people who scan.']]
  },
  {
    page: 'qr/dynamic-qr-code-without-subscription', crumb: 'Dynamic QR codes, no subscription', topic: 'dynamic QR codes', pricing: true,
    title: `Dynamic QR codes with no subscription, bought once | ${NAME}`,
    desc: `Editable, trackable dynamic QR codes you buy once: ${main.credits} for ${money(main.price)}. No monthly fee, no expiry and no scan limits. Export your codes any time.`,
    h1: 'Dynamic QR codes with no subscription',
    lede: `Edit where a printed code goes and see how often it is scanned, without paying every month. Buy codes once, ${main.credits} for ${money(main.price)}, and keep every one of them working for good.`,
    preset: { mode: 'dynamic', type: 'url', tpl: 'soft' },
    stepsTitle: 'How dynamic codes work here',
    steps: [['Create a code with a destination', 'We give it a short link, and the QR pattern holds that link instead of your destination.'], ['Print it anywhere', 'Download PNG, JPG, WebP, SVG, PDF or EPS. The pattern never needs to change.'], ['Change the destination when you need to', 'Edit it in your dashboard. The change is live for every printed copy within seconds.'], ['Watch the scans come in', 'See scans by day, city, device and phone type, and export them as CSV.']],
    tips: ['Use a short domain: the shorter the link, the simpler and easier to scan the code.', 'Name each code after where it is printed, like "Window sign" or "Table tent", so the stats make sense.', 'Export your codes from the dashboard now and then, and keep the file with your records.', 'Delete a code only if you mean it: printed copies stop working the moment you do.'],
    faq: [['Why do most dynamic QR codes cost a monthly fee?', 'The code points at a redirect server, and many companies charge rent for it. Running a redirect costs very little, so we charge once and keep it running.'], ['What happens if I stop using the service?', 'Nothing. There is no subscription to cancel and your codes keep working. You can also export every short link and destination as a file.'], ['Is there a limit on scans?', 'No. A code costs the same whether it is scanned ten times or ten million.'], ['Can I try it before buying?', 'Yes. Every new account gets one dynamic code free, with no card needed.']]
  },
  {
    page: 'qr/qr-code-stopped-working', crumb: 'QR code stopped working', topic: 'QR codes that stopped working', pricing: true,
    title: `QR code stopped working? Why it happens and how to fix it | ${NAME}`,
    desc: 'Printed QR code not working or showing a "deactivated" page? Find the cause, see what can be fixed, and make a replacement that is never switched off.',
    h1: 'QR code stopped working? Here is why, and what to do',
    lede: 'Most printed codes that suddenly stop are not broken. They were switched off because a free trial or a subscription ended. Work out which case you have below, then make a replacement that will never be turned off.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'soft' },
    stepsTitle: 'Find out what went wrong',
    tipsTitle: 'Good to know',
    steps: [
      ['It opens a page saying the code is inactive or expired', 'The code still scans, but the company that made it turned off its redirect. This is how many generators handle a free trial that ended or a plan that lapsed. The pattern is fine; the service behind it stopped.'],
      ['It opens an error or the wrong page', 'The code works, but the address it points to has moved or been deleted. Check the link on a computer. If the page is gone, the code needs a new destination.'],
      ['It worked for a while, then stopped after many scans', 'Some plans cap the number of scans per code or per month. Check the account where the code was made for a limit message.'],
      ['Phones do not react to it at all', 'The print itself is the problem: too small, low contrast, glossy glare, a crease or a logo covering too much. Reprint it larger, darker on light, on matte paper.']
    ],
    tips: [
      'A code made by another company points at <i>their</i> short link. Nobody else can redirect it, so the honest fix is to pay them to reactivate it, or replace it.',
      'Replacing it? Make a dynamic code here and print stickers to cover the old code on signs and menus. It costs less than a reprint.',
      'Scan the old code and look at the address the phone shows. A generator\'s domain means it was dynamic; your own address means it was static.',
      'Static codes never expire. If one stops, the link inside it broke, so fix or restore that page.'
    ],
    faq: [
      ['Why did my QR code stop working after a free trial?', 'Dynamic codes hold a short link that runs through the maker\'s servers. Many generators switch those links off when a trial or subscription ends, so printed codes open a service page instead of yours.'],
      ['Can you reactivate a QR code made with another generator?', 'No. The short link inside it belongs to the company that made it, and only they can switch it back on. We can help you replace it with a code that will not be switched off again.'],
      ['Will a code made here stop working later?', 'No. Dynamic codes here are bought once and have no expiry date, no scan limit and no subscription. The Forever Pledge sets out every promise.'],
      ['Do I have to reprint everything?', 'Usually not. A sticker with the new code placed over the old one works on menus, signs and packaging. Test each one with two phones.']
    ]
  },
  {
    page: 'qr/qr-code-that-never-expires', crumb: 'QR codes that never expire', topic: 'QR codes that never expire', pricing: true,
    title: `QR codes that never expire: free static or editable dynamic | ${NAME}`,
    desc: 'Make a QR code that never expires. Static codes are free forever. Dynamic codes you can edit and track are bought once, with no expiry date, scan limit or subscription.',
    h1: 'QR codes that never expire',
    lede: 'Do QR codes expire? The pattern itself never does. What expires is the service behind some codes. Here, static codes are free forever, and dynamic codes are bought once and never switched off.',
    preset: { mode: 'static', type: 'url', tpl: 'soft' },
    stepsTitle: 'Pick the right kind of code',
    steps: [
      ['Static: free and permanent', 'Your link or details are stored inside the pattern, so nothing can switch it off. Choose this when the content will never change, like your Wi-Fi or a permanent web page.'],
      ['Dynamic: editable and permanent', 'The pattern holds a short link that you can point anywhere, any time, with scan stats. Here it is bought once and has no expiry date. Switch to Dynamic at the top of the generator.'],
      ['Download the format your printer wants', 'Vector PDF, SVG or EPS for print shops, PNG or JPG for everything else.'],
      ['Keep the destination alive', 'A code can only open what exists. Keep the page it points to online, or point a dynamic code somewhere new when that changes.']
    ],
    tips: [
      'Before you print with any generator, check what happens to dynamic codes when a trial or plan ends. That is where "expiring" codes come from.',
      'Avoid free trials for codes you will print. Codes made in a trial are the ones most often switched off.',
      'Export your dynamic codes from the dashboard now and then, and keep the file with your records.',
      'For anything printed in large runs, test the final proof with two different phones first.'
    ],
    faq: [
      ['Do QR codes expire?', 'No. A QR pattern is just printed data and works for as long as it is readable. Codes "expire" only when the service behind a dynamic code is switched off, or the page they open is removed.'],
      ['Are static QR codes free forever?', 'Yes. Static codes here are free, unlimited and need no account. The content is inside the pattern, so they cannot be deactivated.'],
      ['Why choose a dynamic code if static ones never expire?', 'Because you can change where a dynamic code goes after printing and see how often it is scanned. Here that costs a one-time price, not a subscription.'],
      ['What would make a code from here stop working?', 'Only deleting it yourself, or using it for scams, malware or illegal content. There is no expiry date, scan cap or renewal.']
    ]
  }
];

function pledgePage() {
  const page = 'pledge';
  const items = [
    ['No expiry', 'A dynamic code has no end date and no renewal fee. Once it is bought, it is yours.'],
    ['No scan limits', 'The price is the same whether a code is scanned ten times or ten million.'],
    ['No ads between you and your customer', 'People who scan your code go straight to your link. Pages we host for you carry only a small "Made with" line.'],
    ['Never held hostage', 'We will never switch a code off to make you pay, upgrade or come back.'],
    ['Always yours to take', 'Export every short link, destination and scan count from your dashboard at any time, in a plain CSV file.'],
    ['If we ever stop, your codes keep working', 'We will give at least 12 months\' notice and move every redirect to a successor service or an open-source host at our own cost, so printed codes keep opening.']
  ];
  const body = `${nav(page)}
<main id="main">
  <section class="band pledgehero" aria-labelledby="heroTitle">
    <div class="wrap">
      <h1 id="heroTitle">The Forever Pledge</h1>
      <p class="lede">A printed code is only worth something if it keeps working. These are the promises we make about every dynamic code, written so you can hold us to them.</p>
    </div>
  </section>
  <section class="band" aria-labelledby="promTitle">
    <div class="wrap">
      <h2 id="promTitle" class="vh">Our promises</h2>
      <ol class="pledgelist">${items.map(([t, d], i) => `<li><span class="pnum" aria-hidden="true">${i + 1}</span><div><h3>${esc(t)}</h3><p>${esc(d)}</p></div></li>`).join('')}</ol>
    </div>
  </section>
  <section class="band" aria-labelledby="keepTitle">
    <div class="wrap guidegrid">
      <div>
        <h2 id="keepTitle">How we keep it</h2>
        <p>Redirects run on Cloudflare's global network, close to the people scanning. A redirect costs a tiny fraction of a cent to serve, so the packs sold today pay for many years of scans.</p>
        <p>${PAID_UNTIL ? `Our domain is paid through ${esc(PAID_UNTIL)} and set to renew automatically.` : 'Our domain is set to renew automatically, years ahead.'} Hosting is paid from a reserve kept for that purpose, not from new sales.</p>
      </div>
      <aside class="tips sheet" aria-labelledby="exTitle">
        <h2 id="exTitle" class="h3">The only exceptions</h2>
        <ul><li>You can delete your own codes. Deleted codes stop working right away.</li><li>Codes used for scams, phishing, malware or illegal content are removed.</li></ul>
      </aside>
    </div>
  </section>
  ${pricing(page)}
</main>
${part('overlays.html')}
${footer(page)}
${scripts(page, false)}`;
  return { page, out: 'pledge.html', priority: '0.7', html: head({ page, title: `The Forever Pledge: our promises about your QR codes | ${NAME}`, desc: 'No expiry, no scan limits, no ads and no hostage-taking. What we promise about every dynamic QR code, and how we keep those promises.', jsonld: [crumbs(page, 'Forever Pledge')] }) + body };
}

function nfMask() {
  const q = qrcode(2, 'M'); q.addData(BASE + '/404'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n} ${n}'><path d='${d}'/></svg>`);
}
function notFound() {
  const page = '404';
  const body = `${nav(page)}
<main id="main" class="band nf">
  <div class="wrap nfgrid">
    <div class="nfart" aria-hidden="true" style="--qr:url(&quot;${nfMask()}&quot;)"><span class="misreg k"></span><span class="misreg r"></span><div class="nfcarrot">${mascot('nc')}</div></div>
    <div>
      <h1>This page didn't make it to press.</h1>
      <p class="lede">The link may be mistyped, or the code it came from was deleted by its owner.</p>
      <div class="row"><a class="btn primary" href="${href(page, '')}"><span>Make a QR code</span></a><a class="btn" href="${href(page, 'pledge')}"><span>Our pledge</span></a></div>
    </div>
  </div>
</main>
${part('overlays.html')}
${footer(page)}
${scripts(page, false)}`;
  return { page, out: '404.html', html: head({ page, title: `Page not found | ${NAME}`, desc: 'This page could not be found.', noindex: true }) + body };
}

/* ---------- write ---------- */
const pages = [home(), ...GUIDE_PAGES.map(guide), pledgePage(), notFound()];
for (const p of pages) {
  const f = path.join(OUT, p.out);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, p.html);
}
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.filter(p => p.priority).map(p => `  <url><loc>${p.page === '' ? BASE + '/' : abs(p.page)}</loc><lastmod>${today}</lastmod><priority>${p.priority}</priority></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${BASE}/sitemap.xml
`);
fs.writeFileSync(path.join(OUT, 'llms.txt'), `# ${NAME}

> ${NAME} is a QR code generator for small businesses. Static QR codes are free and unlimited. Dynamic QR codes (editable destination, scan statistics) are sold once in packs with no subscription, and are never switched off.

## Pricing
- Static QR codes: free, no account needed.
- First dynamic code: free for every new account.
${PACKS.map(p => `- ${p.name}: ${p.credits} dynamic codes for ${money(p.price)} USD, paid once.`).join('\n')}
- No monthly fees, no expiry dates, no scan limits.

## Features
- QR types: website link, text, Wi-Fi, contact card (vCard), email, SMS, phone call, map location, calendar event. Dynamic: link, hosted link page, hosted contact card.
- Design: dot styles, corner styles, colours and gradients, frames with text, logos.
- Downloads: PNG, JPG, WebP, SVG, PDF and EPS (vector), or all in one zip.
- Every preview is checked with a QR decoder before download.

## Pages
- [Home and generator](${BASE}/)
- [Forever Pledge](${abs('pledge')}): promises about every dynamic code.
${GUIDES.map(g => `- [${g.nav}](${abs(g.slug)})`).join('\n')}
`);
fs.copyFileSync(path.join(ROOT, 'site/og.png'), path.join(OUT, 'og.png'));
if (ARTIFACT) fs.cpSync(path.join(ROOT, 'public/assets'), path.join(OUT, 'assets'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'favicon.svg'), favicon());
console.log(`Built ${pages.length} pages into ${path.relative(ROOT, OUT)} for ${BASE}${ARTIFACT ? ' (artifact links)' : ''}`);
