// Builds the static site into ./public (for the Worker) or ./dist-artifact (--artifact: file links end in .html).
// Usage: node site/build.mjs [--artifact]
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const qrcode = createRequire(import.meta.url)('qrcode-generator');
import { mark, mascot, favicon, bigMark } from './carrot.mjs';
import { localize, sitemap } from './langs.mjs';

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
  let target = p === '' ? (ARTIFACT ? up + 'index.html' : (up || './')) : (up + p + (ARTIFACT ? '.html' : ''));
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
  { slug: 'qr/wedding-qr-code', nav: 'Wedding QR codes' },
  { slug: 'qr/how-to-make-a-qr-code', nav: 'How to make a QR code' },
  { slug: 'qr/url-qr-code', nav: 'Link (URL) QR codes' },
  { slug: 'qr/pdf-qr-code', nav: 'PDF QR codes' },
  { slug: 'qr/image-qr-code', nav: 'Image QR codes' },
  { slug: 'qr/qr-code-with-logo', nav: 'QR codes with a logo' },
  { slug: 'qr/svg-eps-qr-code', nav: 'SVG, EPS and high-res QR codes' },
  { slug: 'qr/transparent-qr-code', nav: 'Transparent QR codes' },
  { slug: 'qr/instagram-qr-code', nav: 'Instagram QR codes' },
  { slug: 'qr/whatsapp-qr-code', nav: 'WhatsApp QR codes' },
  { slug: 'qr/youtube-qr-code', nav: 'YouTube and video QR codes' },
  { slug: 'qr/google-form-qr-code', nav: 'Google Form QR codes' },
  { slug: 'qr/multiple-links-qr-code', nav: 'One QR code, many links' },
  { slug: 'qr/email-qr-code', nav: 'Email QR codes' },
  { slug: 'qr/sms-qr-code', nav: 'SMS QR codes' },
  { slug: 'qr/qr-code-for-flyers', nav: 'QR codes for flyers' },
  { slug: 'qr/qr-code-for-teachers', nav: 'QR codes for teachers' },
  { slug: 'qr/qr-code-subscription-trap', nav: 'Spot a QR subscription trap' },
  { slug: 'qr/what-is-a-qr-code', nav: 'What is a QR code?' },
  { slug: 'qr/how-to-scan-a-qr-code', nav: 'How to scan a QR code' },
  { slug: 'qr/qr-code-tracking', nav: 'QR code scan tracking' },
  { slug: 'qr/social-media-qr-code', nav: 'Social media QR codes' },
  { slug: 'qr/app-download-qr-code', nav: 'App download QR codes' },
  { slug: 'qr/coupon-qr-code', nav: 'Coupon QR codes' },
  { slug: 'qr/feedback-qr-code', nav: 'Feedback and survey QR codes' },
  { slug: 'qr/event-qr-code', nav: 'Event and calendar QR codes' },
  { slug: 'qr/location-qr-code', nav: 'Google Maps and location QR codes' },
  { slug: 'qr/text-qr-code', nav: 'Text QR codes' },
  { slug: 'qr/phone-number-qr-code', nav: 'Phone call QR codes' },
  { slug: 'qr/audio-qr-code', nav: 'Audio and MP3 QR codes' },
  { slug: 'qr/vacation-rental-qr-code', nav: 'Airbnb and vacation rental QR codes' },
  { slug: 'qr/business-card-qr-code', nav: 'Business card QR codes' }
];
const HOME_FAQ = [
  ['What is the difference between static and dynamic QR codes?', 'A static code stores your content (a link, Wi-Fi details, a contact) directly in the pattern. It is free and works forever, but it cannot be edited or tracked. A dynamic code stores a short link to us, so you can change where it goes and see how often it is scanned.'],
  ['What does "never switched off" mean?', 'Once you create a dynamic code it keeps redirecting, with no monthly fee, expiry date or scan cap. It only stops if you delete it yourself or it is used for scams, malware or other illegal content. The Forever Pledge sets out every promise.'],
  ['Which file format should I download?', 'For print, send your printer the PDF, SVG or EPS. They are vector files, so they stay sharp at any size. Use PNG for websites and social media, JPG for Word documents and email, and WebP when you want the smallest file for a web page.'],
  ['Will my code still scan with colours and a logo?', 'Every preview is decoded by a real QR scanner engine as you design, at several sizes. If the check fails, add contrast, shrink the logo or raise the error correction. Always test the printed code with two different phones before a big print run.'],
  ['How big should I print it?', 'A good rule is 1 cm of code for every 10 cm of scanning distance. Codes on tables and flyers work from about 3 cm across. Window and yard signs read from a few metres away need 10 cm or more.'],
  ['Do you track the people who scan?', 'We record the approximate city, country, device type and browser of each scan. IP addresses are not stored. Unique visitors are counted with a salted hash that changes daily, so nobody can be followed from one day to the next.'],
  ['Can one QR code open different links at different times?', 'Yes. A dynamic code can follow a schedule, so the same printed code opens your lunch menu from 11 to 3 on weekdays, your dinner menu after 5 and your brunch page on Saturdays. It switches on the minute in your own time zone. You can also give a code a start date, an end date or a scan limit, which is handy for coupons: when the offer is over, people see your message or a link you choose instead.'],
  ['What happens to a dynamic code I never use?', 'You get it back. Delete a dynamic code that has been scanned three times or fewer, which covers your own test scans, and the credit returns to your account for a new code. Codes that have been scanned more than that are probably printed somewhere, so deleting them does not refund the credit.'],
  ['How many QR codes can I make?', 'As many as you want. Static QR codes are unlimited: there is no daily cap, no account and no watermark, so you can make one code or five hundred in the same sitting and download every one. Dynamic codes are the only ones that are counted, because each one keeps a short link running for you, and those come in packs you buy once.'],
  ['Is this QR code generator really free?', 'Yes. Static QR codes are free and unlimited, with no sign-up, no watermark, no credit card and no expiry, in every file format. You only pay if you want dynamic codes you can edit and track, and those are paid once with no monthly fee.'],
  ['Do QR codes expire?', 'Static codes never expire: the content is inside the pattern. Dynamic codes depend on the service behind them. Many services switch them off when a subscription or trial ends. Ours are paid once and never switched off.'],
  ['Can I make a QR code with my logo and colours?', 'Yes. Upload your logo, pick colours, dot shapes and corners, and add a frame like SCAN ME. Every design is checked with a real scanner before you download it.'],
  ['Can I make a QR code for a PDF, Instagram or WhatsApp?', 'Yes. Make a link QR code that points to the file or profile. Our guides walk through PDFs, images, Instagram, WhatsApp, YouTube, Google Forms and more.'],
  ['Can I get a refund?', 'Unused codes can be refunded within 30 days of purchase. Email support from the address you bought with.']
];

/* ---------- partials ---------- */
const RESOURCES = [
  { slug: 'qr/how-to-make-a-qr-code', nav: 'How to make a QR code' },
  { slug: 'qr/free-qr-code-generator-no-sign-up', nav: 'Free unlimited QR codes' },
  { slug: 'qr/static-vs-dynamic-qr-code', nav: 'Static vs dynamic codes' },
  { slug: 'qr/qr-code-with-logo', nav: 'QR codes with a logo' },
  { slug: 'qr/restaurant-menu-qr-code', nav: 'Menu QR codes' },
  { slug: 'qr/wifi-qr-code-generator', nav: 'Wi-Fi QR codes' },
  { slug: 'qr/qr-code-tracking', nav: 'Scan tracking' },
  { slug: 'qr/qr-code-not-scanning', nav: 'Code will not scan' },
  { slug: 'qr/edit-qr-code-after-printing', nav: 'Edit after printing' },
  { slug: 'qr/qr-code-subscription-trap', nav: 'Spot a subscription trap' },
  { slug: 'qr/svg-eps-qr-code', nav: 'SVG, EPS and print files' },
  { slug: 'qr/business-card-qr-code', nav: 'Business card codes' }
];

function head({ page, title, desc, jsonld = [], noindex = false }) {
  const canon = page === '' ? BASE + '/' : abs(page);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canon)}">`}<!--HREFLANG-->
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
<link rel="stylesheet" href="${asset(page, 'style.min.css')}">
${jsonld.map(ld).join('\n')}
<script>document.documentElement.classList.add('js');window.SITE=${JSON.stringify({ home: href(page, ''), page, host: new URL(BASE).hostname })}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a><div class="pressline" aria-hidden="true"></div>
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
    <!--LANGMENU-->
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
    <div class="footmark"><p class="wordmark" aria-hidden="true">Print once.</p><div class="footcarrot fqhost" aria-hidden="true"><div class="fcb">${bigMark('fc')}</div></div></div>
    <div class="footcols">
      <div class="footabout"><p class="foothead">About ${esc(NAME)}</p>
        <p class="mute">${esc(NAME)} was built so a cafe, a shop or a landlord can use QR codes without renting them. Static codes are free and unlimited: the link lives inside the pattern, so nobody can switch one off, not even us.</p>
        <p class="mute">When you need a code you can edit after it is printed, you buy it once instead of paying every month. That is the whole idea, and the <a href="${href(page, 'pledge')}">Forever Pledge</a> puts it in writing.</p>
      </div>
      <nav aria-label="Resources"><p class="foothead">Resources</p><ul>${RESOURCES.map(g => `<li><a href="${href(page, g.slug)}"${g.slug === page ? ' aria-current="page"' : ''}>${esc(g.nav)}</a></li>`).join('')}</ul></nav>
      <nav aria-label="Company"><p class="foothead">Company</p><ul><li><a href="${href(page, '#what')}">What is a QR code?</a></li><li><a href="${href(page, 'pledge')}">Forever Pledge</a></li><li><a href="${href(page, '#pricing')}">Pricing</a></li><li><a href="${href(page, '#faq')}">Questions</a></li><li><a href="${href(page, '#dashboard')}">Your dashboard</a></li>${ARTIFACT ? '' : `<li><a href="${page === '404' ? '/report' : '../'.repeat(page.split('/').length - 1) + 'report'}">Report a suspicious code</a></li>`}</ul></nav>
    </div>
    <p class="mute small legal">© <span id="yr">2026</span> ${esc(NAME)}. No subscriptions, ever.</p>
  </div>
</footer>`;
}

function scripts(page, gen = true) {
  const a = f => asset(page, f);
  return `<!--I18NJS--><script src="${a('lang.min.js')}" defer></script>
` + (gen ? `<script src="${a('vendor/qrcode.min.js')}" defer></script>
<script src="${a('qr-engine.min.js')}" defer></script>` : '') + `
<script src="${a('api.min.js')}" defer></script>
${gen ? `<script src="${a('generator.min.js')}" defer></script>` : ''}
<script src="${a('app.min.js')}" defer></script>
${gen ? `<script src="${a('tools.min.js')}" defer></script>` : ''}
<script src="${a('motion.min.js')}" defer></script>
</body>
</html>`;
}

function generator(preset) {
  return part('generator.html').replace('<div class="gen" id="gen">', `<div class="gen" id="gen"${preset ? ` data-preset='${esc(JSON.stringify(preset))}'` : ''}>`);
}

function plans(page) {
  const per = p => money(Math.round(p.price / p.credits));
  const freeCard = `<div class="plan free"><h3>Static</h3><p class="price">Free</p><p class="per">forever, unlimited</p><ul><li>Links, Wi-Fi, contacts, events and more</li><li>Every style, frame and logo</li><li>PNG, SVG, PDF, EPS, JPG, WebP</li><li>No account, no watermark</li></ul><a class="btn wide" href="${href(page, '#create')}"><span>Make a static code</span></a></div>`;
  return `<div class="plans" id="plans">${freeCard}${PACKS.map(p => `<div class="plan${p.best ? ' best' : ''}">${p.best ? '<span class="tag">Best value</span>' : ''}<h3>${esc(p.name)}</h3><p class="price">${money(p.price)}</p><p class="per">${p.credits > 1 ? `${per(p)} per code, ` : ''}paid once</p><ul><li>${p.credits} dynamic code${p.credits > 1 ? 's' : ''} that never expire${p.credits > 1 ? '' : 's'}</li><li>Edit the destination any time</li><li>Scan stats and CSV export</li><li>Link pages and contact cards</li><li>Scheduled links, start and end dates, scan limits</li><li>PIN codes, analytics tags, folders and a brand kit</li><li>Sticker sheets ready to print</li><li>Your credit back on codes you never used</li>${p.id === 'fifty' ? '<li><b>Create codes from a spreadsheet</b></li>' : ''}</ul><button class="btn ${p.best ? 'primary' : ''} wide" data-buy="${esc(p.id)}"><span>Buy ${esc(p.name.toLowerCase())}</span></button></div>`).join('')}</div>`;
}


// Minify our own CSS and JS into .min files next to the sources.
// Sources stay editable; only the .min copies are referenced by the pages.
// Vendor files are left alone: jszip and zxing ship minified, and qrcode.js
// is third-party code we do not want to risk rewriting.
const MINIFY_JS = ['app.js', 'api.js', 'generator.js', 'lang.js', 'motion.js', 'qr-engine.js', 'tools.js', 'vendor/qrcode.js'];
function minifyAssets() {
  const dir = new URL('../public/assets/', import.meta.url);
  let saved = 0;
  for (const f of MINIFY_JS) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8');
    const out = esbuild.transformSync(src, { loader: 'js', minify: true, target: 'es2019', legalComments: 'none' }).code;
    fs.writeFileSync(new URL(f.replace(/\.js$/, '.min.js'), dir), out);
    saved += src.length - out.length;
  }
  const css = fs.readFileSync(new URL('style.css', dir), 'utf8');
  const cssOut = esbuild.transformSync(css, { loader: 'css', minify: true }).code;
  fs.writeFileSync(new URL('style.min.css', dir), cssOut);
  saved += css.length - cssOut.length;
  console.log('minified assets, saved ' + Math.round(saved / 1024) + ' KB uncompressed');
}
minifyAssets();

const LUCIDE = JSON.parse(fs.readFileSync(new URL('./lucide.json', import.meta.url), 'utf8'));

function whatIs(page) {
  return `<section id="what" class="band whatis" aria-labelledby="whatTitle">
    <div class="wrap whatgrid">
      <div>
        <h2 id="whatTitle">What is a QR code?</h2>
        <p class="lede">A QR code is a square barcode that any phone camera can read. The pattern holds a web address, Wi-Fi login, contact card or short message, so one scan takes someone straight there with nothing to type and no app to install.</p>
        <p>Static codes keep that content inside the pattern itself, which is why they are free, unlimited and impossible to switch off. Dynamic codes hold a short link instead, so you can point the same printed code somewhere new whenever you like.</p>
        <p class="whatcta"><a class="btn primary" href="${href(page, '#create')}"><span>Make a free code</span></a><a class="plain" href="${href(page, 'qr/what-is-a-qr-code')}">How QR codes work</a></p>
      </div>
      <dl class="whatfacts">
        <div><dt>Unlimited</dt><dd>static codes, free forever, with no account and no watermark</dd></div>
        <div><dt>9 types</dt><dd>link, Wi-Fi, contact, email, text, call, location, event and plain text</dd></div>
        <div><dt>6 formats</dt><dd>PNG, JPG, WebP, and vector SVG, PDF and EPS for print shops</dd></div>
      </dl>
    </div>
  </section>`;
}

function benefits(page) {
  const T = [
    ['Unlimited and free', '<path d="M7.5 15.5a3.5 3.5 0 1 1 0-7c3.5 0 5.5 7 9 7a3.5 3.5 0 1 0 0-7c-3.5 0-5.5 7-9 7z"/>',
      'Make as many static codes as you want',
      'There is no cap, no account and no watermark. Static codes store your link or details inside the pattern, so they cost nothing to make and nothing to keep. Download every one in six file formats.',
      ['No sign-up and no credit card', 'Unlimited downloads, every format', 'Nothing you type leaves your device'], 'qr/free-qr-code-generator-no-sign-up', 'How free unlimited QR codes work'],
    ['Your logo and colours', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3.4M12 17.4V21M3 12h3.4M17.6 12H21"/>',
      'Branded codes that still scan',
      'Upload your logo, set your colours, pick dot and corner shapes, and add a frame like SCAN ME. Every design is read back with a real scanner before you download it, so a logo never quietly breaks your code.',
      ['Logo in PNG, JPG, SVG or WebP', 'Colours, dot shapes and frames', 'Checked with a real scanner'], 'qr/qr-code-with-logo', 'How to add a logo to a QR code'],
    ['Scan tracking', '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
      'See whether your printing worked',
      'Dynamic codes count every scan by day, city and phone type, so you can tell which flyer, window or table actually brings people in. Give each placement its own code and compare them.',
      ['Scans by day, city and device', 'A separate code per placement', 'No monthly fee for statistics'], 'qr/qr-code-tracking', 'How QR code scan tracking works'],
    ['Never switched off', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.4l3.4 2"/>',
      'Codes that outlive the trial',
      'Static codes cannot be switched off by anyone, including us. Dynamic codes are paid once and carry the Forever Pledge, so a printed code does not stop working because a subscription lapsed.',
      ['No expiry dates, no scan limits', 'Paid once, not rented monthly', 'Covered by the Forever Pledge'], 'pledge', 'Read the Forever Pledge']
  ];
  const tabs = T.map(([label, icon], i) => `<input class="vh btab" type="radio" name="bentab" id="bentab${i}"${i === 0 ? ' checked' : ''}>`).join('');
  const labels = T.map(([label, icon], i) => `<label class="benlabel" for="bentab${i}"><span class="benico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>${esc(label)}</label>`).join('');
  const panels = T.map(([label, icon, head, body, pts, link, more]) => `<article class="benpanel"><h3>${esc(head)}</h3><p>${esc(body)}</p><ul class="benpts">${pts.map(x => `<li>${esc(x)}</li>`).join('')}</ul><a class="plain" href="${href(page, link)}">${esc(more)}</a></article>`).join('');
  return `<section id="benefits" class="band benefits" aria-labelledby="benTitle">
    <div class="wrap">
      <div class="sechead"><h2 id="benTitle">A free QR code generator with no limits attached.</h2><p class="lede">Everything below is included from the first code you make. Pick a tab to see how it works.</p></div>
      <div class="bentabs">${tabs}<div class="benlist">${labels}</div><div class="benpanels">${panels}</div></div>
    </div>
  </section>`;
}

function trust(page) {
  const C = [
    ['Safe', '<path d="M12 3l7.5 3v6c0 4.4-3.1 7.6-7.5 9-4.4-1.4-7.5-4.6-7.5-9V6z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
      'Links are checked for scams and phishing, and anyone can report a code. Codes used for fraud or malware are taken down.'],
    ['Private', '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.3a4 4 0 0 1 8 0v3.2"/>',
      'Static codes are built in your browser, so nothing you type is uploaded. Scans are counted in totals, not tied to people.'],
    ['Fast', '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
      'Pages and redirects are served from Cloudflare’s global network, close to whoever is scanning, so codes open in a blink.'],
    ['Flexible', '<path d="M4 7h10M4 12h16M4 17h7"/><circle cx="18.5" cy="7" r="2"/><circle cx="13.5" cy="17" r="2"/>',
      'Nine code types, six file formats, your own logo, colours, dot shapes and frames, and link pages that hold many destinations.'],
    ['Reliable', '<path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L21 9"/><path d="M21 4.5V9h-4.5"/><path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3 15"/><path d="M3 19.5V15h4.5"/>',
      'No expiry dates and no scan limits. A static code keeps working even if this website disappears tomorrow.'],
    ['Scalable', '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
      'Unlimited static codes cost nothing, and dynamic codes come in packs you buy once, so printing more never raises a monthly bill.']
  ];
  return `<section class="band trust" aria-labelledby="trustTitle">
    <div class="wrap">
      <div class="sechead"><h2 id="trustTitle">Built for shops, not for billing departments.</h2><p class="lede">No contracts, no seats and no renewal dates. Just codes that keep working.</p></div>
      <ul class="trustgrid">${C.map(([t, ic, d]) => `<li class="tcard"><h3><span class="tico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></span>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul>
    </div>
  </section>`;
}

function places(page) {
  const P = [
    ['utensils-crossed', 'Restaurants and cafes', 'Menus on tables, windows and takeaway bags.', 'qr/restaurant-menu-qr-code'],
    ['house', 'Real estate', 'Yard signs and flyers that follow each listing.', 'qr/real-estate-qr-code'],
    ['heart', 'Weddings', 'RSVPs, galleries and day-of details.', 'qr/wedding-qr-code'],
    ['ticket', 'Events and tickets', 'Add to calendar, buy tickets, see the schedule.', 'qr/event-qr-code'],
    ['wifi', 'Guest Wi-Fi', 'Visitors join in one scan, no typing.', 'qr/wifi-qr-code-generator'],
    ['tag', 'Shops and coupons', 'Offers on receipts, shelves and windows.', 'qr/coupon-qr-code'],
    ['contact', 'Business cards', 'Save your contact details in one scan.', 'qr/business-card-qr-code'],
    ['file-image', 'Flyers and posters', 'Turn a glance into a booking or sign-up.', 'qr/qr-code-for-flyers'],
    ['package', 'Product packaging', 'Manuals, reorders and how-to videos.', 'qr/qr-code-for-small-business'],
    ['truck', 'Vans and vehicles', 'Call or book straight from the street.', 'qr/phone-number-qr-code'],
    ['store', 'Storefronts and reviews', 'Ask happy customers for a review.', 'qr/google-review-qr-code'],
    ['graduation-cap', 'Classrooms', 'Worksheets, quizzes and videos for students.', 'qr/qr-code-for-teachers'],
    ['key-round', 'Vacation rentals', 'Wi-Fi, house manual and check-out steps.', 'qr/vacation-rental-qr-code'],
    ['share-2', 'Social media', 'Every profile behind one code.', 'qr/social-media-qr-code'],
    ['circle-play', 'Videos', 'Demos, tours and tutorials in one scan.', 'qr/youtube-qr-code'],
    ['file-text', 'Documents and PDFs', 'Price lists, brochures and manuals.', 'qr/pdf-qr-code']
  ];
  return `<section class="band places" aria-labelledby="placesTitle">
    <div class="wrap">
      <div class="sechead"><h2 id="placesTitle">Every place a code can go.</h2><p class="lede">Pick a place to see how to set its code up, step by step.</p></div>
      <ul class="plist">${P.map(([ic, n, u, g]) => `<li><a class="prow" href="${href(page, g)}"><span class="pico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${LUCIDE[ic]}</svg></span><span class="pname">${esc(n)}</span><span class="puse">${esc(u)}</span><span class="parr" aria-hidden="true"></span></a></li>`).join('')}</ul>
      <p class="pcredit">Icons by <a href="https://lucide.dev">Lucide</a>.</p>
    </div>
  </section>`;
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

/* Price comparison. Every competitor figure comes from that company's own pricing page (checked
   December 2026); update COMPETITORS and CHECKED together when prices change. */
const CHECKED = 'December 2026';
const COMPETITORS = [
  ['QR TIGER', '$7 a month', 'Subscription, paid monthly or yearly'],
  ['Uniqode', '$9 a month', 'Subscription, billed yearly'],
  ['Bitly', '$10 a month', 'Subscription, yearly plan only'],
  ['Flowcode', '$25 a month', 'Subscription, billed yearly'],
  ['QR Code Generator PRO', 'Priced in euros', 'Subscription after a 14-day trial']
];
function compare(page) {
  const ours = money(main.price), monthly = 7, months = 36, theirs = monthly * months;
  const save = theirs - main.price / 100, pct = Math.round(save / theirs * 100);
  const w = Math.max(4, Math.round(main.price / 100 / theirs * 100));
  const F = ['No subscription', 'Never switched off', 'No scan limits', 'Scan stats', 'Scheduled links', 'End dates and scan limits', 'PIN codes', 'Analytics tags', 'Brand kit', 'Folders and tags', 'Sticker sheets', 'Credit back on unused codes'];
  return `<section id="compare" class="band compare" aria-labelledby="compareTitle">
    <div class="wrap">
      <div class="sechead"><h2 id="compareTitle">Other QR tools send a bill every month. We don't.</h2><p class="lede">Most dynamic QR codes are rented by the month. Ours are bought once, and they keep working with nothing to renew.</p></div>
      <div class="cmpgrid">
        <div class="cmpcost">
          <h3>Three years of ${main.credits} dynamic codes</h3>
          <div class="cbar ours"><div class="crow"><b>ScanCarrot</b><b class="camt">${ours}</b></div><span class="ctrack"><span style="--w:${w}%"></span></span><p>Paid once.</p></div>
          <div class="cbar"><div class="crow"><b>QR TIGER Regular</b><b class="camt">$${theirs}</b></div><span class="ctrack"><span style="--w:100%"></span></span><p>$${monthly} a month for ${months} months.</p></div>
          <div class="csave"><span>You keep</span><b>$${save}</b></div>
          <p class="hint">About ${pct}% less in this example. Their yearly billing costs less per month, but it still renews every year.</p>
        </div>
        <div class="cmptable">
          <table>
            <caption class="vh">Starting prices for dynamic QR codes</caption>
            <thead><tr><th scope="col">Platform</th><th scope="col">Starting price</th><th scope="col">How you pay</th></tr></thead>
            <tbody>
              <tr class="ours"><th scope="row">ScanCarrot</th><td>${ours} for ${main.credits} codes</td><td>Once. Codes never expire.</td></tr>
              ${COMPETITORS.map(([n, p, m]) => `<tr><th scope="row">${esc(n)}</th><td>${esc(p)}</td><td>${esc(m)}</td></tr>`).join('')}
            </tbody>
          </table>
          <p class="hint">Starting plans from each company's own pricing page, checked ${CHECKED}. Plans change, so check before you buy. QRCode Monkey makes free static codes, and its dynamic codes are sold as QR Code Generator PRO. Product names belong to their owners.</p>
        </div>
      </div>
      <ul class="cfeat" aria-label="Included with every pack">${F.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
    </div>
  </section>`;
}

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
        <div class="mascot" aria-hidden="true"><div class="fcb">${bigMark('hc')}</div><div class="scanmove"><svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"><path d="M6 14V9a3 3 0 0 1 3-3h5M26 6h5a3 3 0 0 1 3 3v5M34 26v5a3 3 0 0 1-3 3h-5M14 34H9a3 3 0 0 1-3-3v-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>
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

  ${whatIs(page)}

  ${part('how.html')}

  ${benefits(page)}

  ${trust(page)}

  ${places(page)}
  ${pricing(page)}
  ${compare(page)}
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
    html: head({ page, title: `Free unlimited QR code generator, no subscription | ${NAME}`, desc: `Make unlimited free QR codes with no sign-up and no watermark. Need to edit the link later? Dynamic QR codes are paid once, ${main.credits} for ${money(main.price)}, and never switched off. PNG, SVG, PDF and EPS.`, jsonld: [appLd, { '@context': 'https://schema.org', '@type': 'Organization', name: NAME, url: BASE + '/', logo: BASE + '/favicon.svg' }, faqLd(HOME_FAQ)] }) + body
  };
}

function guide(g) {
  const { page } = g;
  const body = `${nav(page)}
<main id="main">
  <section id="create" class="band hero guidehero" aria-labelledby="heroTitle">
    <div class="herotext">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${href(page, '')}"><span>${esc(NAME)}</span></a><span class="csep" aria-hidden="true">/</span><span class="cnow" aria-current="page">${esc(g.crumb)}</span></nav>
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
    page: 'qr/what-is-a-qr-code', crumb: 'What is a QR code?', topic: 'how QR codes work',
    title: `What is a QR code and how does it work? | ${NAME}`,
    desc: 'QR stands for Quick Response. A plain explanation of what QR codes are, how phones read them, static vs dynamic codes, and how to make your own for free.',
    h1: 'What is a QR code?',
    lede: 'QR stands for Quick Response. It is a square barcode that phones read with their camera, turning a quick scan into a link, a Wi-Fi login, a contact card or a message.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'How a QR code works',
    steps: [['The pattern stores data', 'The black and white squares encode text, usually a web address. Bigger content means more, smaller squares.'], ['Three corner squares guide the camera', 'They tell the phone where the code is and which way up it is, so it reads from any angle.'], ['Error correction fills gaps', 'Part of the code is backup data, so a scratch, smudge or small logo does not stop it working.'], ['The phone acts on it', 'It opens the link, joins the Wi-Fi, saves the contact or starts the message.']],
    tipsTitle: 'Static or dynamic?',
    tips: ['Static: the content is inside the pattern. Free, permanent, cannot be changed.', 'Dynamic: the pattern holds a short link you can redirect later, and scans are counted.', 'Dynamic codes depend on the service behind them. Ours are paid once and never switched off.', 'Most people only need static codes.'],
    faq: [['What does QR stand for?', 'Quick Response. The format was invented in 1994 to track car parts quickly.'], ['Do QR codes need the internet?', 'Reading one does not. Opening a link inside it does. Wi-Fi, text and contact codes work offline.'], ['Can a QR code be hacked?', 'The code itself cannot change, but a sticker can be placed over it. Check the address your phone shows before opening.'], ['How do I make one?', 'Use the generator on this page. It is free and needs no sign-up.']]
  },
  {
    page: 'qr/how-to-scan-a-qr-code', crumb: 'How to scan a QR code', topic: 'scanning QR codes',
    title: `How to scan a QR code on iPhone, Android or a screenshot | ${NAME}`,
    desc: 'How to scan a QR code with your iPhone or Android camera, from a screenshot or photo already on your phone, and what to do when a code will not scan.',
    h1: 'How to scan a QR code',
    lede: 'You do not need an app. Every modern phone camera reads QR codes, and you can even scan one from a screenshot or a photo already in your gallery.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Scan it in seconds',
    steps: [['iPhone', 'Open the Camera app and point it at the code. Tap the link that appears above it.'], ['Android', 'Open the Camera app or Google Lens and point it at the code. Tap the link that pops up.'], ['From a screenshot', 'iPhone: open the photo in Photos and press on the code. Android: open the photo in Google Photos and tap Lens.'], ['On a computer', 'Take a photo of the screen with your phone, or open the image in a browser with a built-in lens tool.']],
    tipsTitle: 'If it will not scan',
    tips: ['Move closer or further away so the whole code fits in view.', 'Clean the camera lens and add light.', 'Avoid glare on glossy paper or screens.', 'Check your camera settings allow QR scanning.'],
    faq: [['Do I need an app to scan QR codes?', 'No. iPhone and Android cameras read them built in.'], ['Can I scan a QR code from a screenshot?', 'Yes. Use Photos on iPhone or Google Lens in Google Photos on Android.'], ['Is it safe to scan QR codes?', 'Mostly. Check the address that appears before you open it, and be wary of stickers over codes on parking meters.'], ['Why will a QR code not scan?', 'Usually low contrast, a code printed too small, glare or damage. Our guide to codes that will not scan has fixes.']]
  },
  {
    page: 'qr/qr-code-tracking', crumb: 'QR code scan tracking', topic: 'QR code tracking', pricing: true,
    title: `QR code tracking: count scans, places and devices | ${NAME}`,
    desc: 'Track QR code scans by day, city, country and device with dynamic codes. No monthly fee: paid once, never switched off. Free static codes too.',
    h1: 'QR code scan tracking',
    lede: 'Find out whether your flyers, posters and packaging work. Dynamic codes count every scan by day, place and device, with no monthly fee.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'classic' },
    stepsTitle: 'How to track scans',
    steps: [['Make a dynamic code', 'Static codes cannot be tracked, because they go straight to your link.'], ['One code per placement', 'A separate code for each flyer batch, shop window or product makes the numbers useful.'], ['Print and share', 'Each scan passes through our short link for a moment before opening yours.'], ['Check your dashboard', 'See scans over time, plus cities, countries and phone types.']],
    tips: ['Name each code after where it is printed.', 'Compare two designs or spots by giving each its own code.', 'We count scans without storing personal details.', 'Change the destination any time without losing the history.'],
    faq: [['Can I track how many people scan my QR code?', 'Yes, with a dynamic code. Static codes cannot be tracked by anyone.'], ['What does tracking show?', 'Scans by day, city and country, and device type.'], ['Does tracking cost monthly?', 'No. Dynamic codes are paid once and include tracking.'], ['Is the tracking private?', 'We count scans in aggregate and do not build profiles of the people scanning.']]
  },
  {
    page: 'qr/social-media-qr-code', crumb: 'Social media QR codes', topic: 'social media QR codes', pricing: true,
    title: `Social media QR code: all your profiles in one scan | ${NAME}`,
    desc: 'One QR code for Instagram, TikTok, Facebook, YouTube and more. A mobile page with a button for each profile, editable any time, paid once.',
    h1: 'Social media QR code',
    lede: 'Instagram, TikTok, Facebook, YouTube, LinkedIn: put them all behind one code. Scanners get a clean mobile page with a button for each profile.',
    preset: { mode: 'dynamic', type: 'links', tpl: 'coral', frameText: 'FOLLOW US' },
    stepsTitle: 'How to make a social media QR code',
    steps: [['Choose Link page', 'In the dynamic options, pick Link page.'], ['Add a button per profile', 'Label each one, like Instagram or TikTok, and paste the profile link.'], ['Add your name and colour', 'So the page feels like yours.'], ['Print it everywhere', 'Cards, counters, packaging, posters and email signatures.']],
    tips: ['Only one network? Use a plain link code pointing at that profile.', 'Order buttons by where you most want followers.', 'Add a new network later without reprinting.', 'Check scan counts to see which placements work.'],
    faq: [['Can one QR code link to all my social media?', 'Yes. It opens a page with a button for each of your profiles.'], ['Can I add or remove profiles later?', 'Yes, at any time, without reprinting.'], ['Is there a monthly fee?', 'No. It is paid once and never switched off.'], ['Can I make a free one for one profile?', 'Yes. A static link code to a single profile is free.']]
  },
  {
    page: 'qr/app-download-qr-code', crumb: 'App download QR codes', topic: 'app download QR codes', pricing: true,
    title: `App download QR code for the App Store and Google Play | ${NAME}`,
    desc: 'Make one QR code that helps people download your app from the App Store or Google Play. Clear buttons for each store, editable any time, paid once.',
    h1: 'App download QR code',
    lede: 'Get your app onto more phones. One code opens a simple page with an App Store button and a Google Play button, so every visitor finds the right store.',
    preset: { mode: 'dynamic', type: 'links', tpl: 'classic', frameText: 'GET THE APP' },
    stepsTitle: 'How to make an app QR code',
    steps: [['Copy your store links', 'Find your app\'s App Store and Google Play pages and copy each address.'], ['Make a Link page', 'Add two buttons: Download on iPhone and Download on Android.'], ['Add your app name', 'And a one-line reason to install.'], ['Print and track', 'Put it on packaging, receipts and in-store signs, and watch the scan counts.']],
    tips: ['Only on one store? A plain link code is enough.', 'Your own website download page works too, if it already picks the right store.', 'Update links when the app moves, without reprinting.', 'GET THE APP frames get more scans than bare codes.'],
    faq: [['Can one QR code work for both iPhone and Android?', 'Yes. It opens a page with a button for each store.'], ['Can it link to the App Store directly?', 'Yes. Use a plain link code with your App Store address.'], ['Can I change the links later?', 'Yes, with a dynamic code.'], ['Does it cost monthly?', 'No, it is paid once.']]
  },
  {
    page: 'qr/coupon-qr-code', crumb: 'Coupon QR codes', topic: 'coupon QR codes', pricing: true,
    title: `Coupon and discount QR codes for shops and cafes | ${NAME}`,
    desc: 'Make QR codes for coupons, discounts and promo codes. Point them at an offer page, swap the offer each season without reprinting, and count the scans.',
    h1: 'Coupon and discount QR codes',
    lede: 'Turn flyers, receipts and windows into offers people can grab with one scan. Change the deal each season without reprinting, and see how many people took it.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'retail' },
    stepsTitle: 'How to make a coupon QR code',
    steps: [['Put the offer online', 'A page on your site or shop with the discount code and terms.'], ['Make a dynamic code', 'So next month\'s offer can use the same printed code.'], ['Add a frame', 'Something like 10% OFF TODAY tells people why to scan.'], ['Track redemptions', 'Compare scans with sales to see what the offer is worth.']],
    tips: ['Free option: a static text code can hold a promo code and short terms.', 'Put the expiry date on the offer page, not the printed code.', 'One code per channel shows which one works.', 'Keep the offer page fast on mobile.'],
    faq: [['How do I make a coupon QR code?', 'Point a dynamic code at a page with your offer, or put a short promo code in a free text code.'], ['Can I change the discount later?', 'Yes, with a dynamic code.'], ['Can I see how many people used it?', 'You can see scans. Match them with your sales for redemptions.'], ['Is there a monthly fee?', 'No, dynamic codes are paid once.']]
  },
  {
    page: 'qr/feedback-qr-code', crumb: 'Feedback and survey QR codes', topic: 'feedback QR codes',
    title: `Feedback and survey QR codes: hear from customers | ${NAME}`,
    desc: 'Collect customer feedback with a QR code on tables, receipts and counters. Link a survey or form, keep it short, and swap the survey without reprinting.',
    h1: 'Feedback and survey QR codes',
    lede: 'Ask customers what they think while it is fresh. A code on the table, receipt or counter opens a short survey on their phone.',
    preset: { mode: 'static', type: 'url', tpl: 'soft', frameText: 'TELL US' },
    stepsTitle: 'How to collect feedback with a QR code',
    steps: [['Make a short survey', 'Google Forms, Microsoft Forms, Typeform or a page on your site. Three questions or fewer.'], ['Copy its share link', 'Make sure anyone can open it without signing in.'], ['Make the code', 'Static is free. Dynamic lets you swap surveys later and counts scans.'], ['Place it at the right moment', 'On the bill, the receipt or the exit, when the visit is done.']],
    tips: ['Ask one rating question and one open question.', 'Say how long it takes: "30 seconds".', 'For public reviews, see our Google review QR code guide.', 'Thank people on the last screen.'],
    faq: [['How do I make a feedback QR code?', 'Make a survey, copy its share link and paste it into the generator above.'], ['Which survey tool should I use?', 'Any that gives a public link. Google Forms is free and simple.'], ['Can I change the survey later?', 'Yes, with a dynamic code.'], ['Is it free?', 'Yes, as a static code.']]
  },
  {
    page: 'qr/event-qr-code', crumb: 'Event and calendar QR codes', topic: 'event QR codes',
    title: `Event QR code: add to calendar in one scan | ${NAME}`,
    desc: 'Make a QR code that adds your event to people\'s phone calendars, with the date, time and place filled in. Free, no sign-up, for posters, invites and flyers.',
    h1: 'Event and calendar QR codes',
    lede: 'One scan puts your event in their calendar, with the name, time and place already filled in. Ideal for posters, invites, classes and openings.',
    preset: { mode: 'static', type: 'event', tpl: 'event', frameText: 'SAVE THE DATE' },
    stepsTitle: 'How to make an event QR code',
    steps: [['Choose Event', 'In the static options, pick Event.'], ['Fill in the details', 'Name, start and end time, location and an optional note.'], ['Style it', 'Add a frame like SAVE THE DATE.'], ['Download and test', 'Scan it: your phone should offer to add the event.']],
    tips: ['Need tickets or RSVPs? Use a link code to that page instead.', 'Dates cannot change on a static calendar code; use a dynamic link if plans may move.', 'Put the date in the poster text too.', 'Test on both iPhone and Android.'],
    faq: [['Can a QR code add an event to a calendar?', 'Yes. An event code adds the details to the phone\'s calendar.'], ['Does it work on iPhone and Android?', 'Yes, with the built-in camera.'], ['What if the date changes?', 'A static event code cannot change. Use a dynamic link code to an event page if plans may move.'], ['Is it free?', 'Yes, with no sign-up.']]
  },
  {
    page: 'qr/location-qr-code', crumb: 'Google Maps and location QR codes', topic: 'location QR codes',
    title: `Google Maps and location QR code generator | ${NAME}`,
    desc: 'Make a QR code that opens your address in Google Maps, Apple Maps or Waze, so visitors get directions in one scan. Free, no sign-up.',
    h1: 'Google Maps and location QR codes',
    lede: 'Help people find you. One scan opens your address in maps, ready for directions, from flyers, invites, signs and delivery notes.',
    preset: { mode: 'static', type: 'geo', tpl: 'classic', frameText: 'GET DIRECTIONS' },
    stepsTitle: 'How to make a location QR code',
    steps: [['Choose Location', 'In the static options, pick Location.'], ['Type the address', 'A street address, a place name or coordinates.'], ['Check the preview', 'Scan it on your phone to make sure the right spot opens.'], ['Download', 'Add a GET DIRECTIONS frame and print.']],
    tips: ['Prefer Waze? Use a link code with your Waze share link.', 'Hard-to-find entrance? Use coordinates of the door.', 'Your Google Business Profile link works too, with reviews and hours.', 'Use a dynamic code if you may move.'],
    faq: [['How do I make a QR code for Google Maps?', 'Choose Location, type your address and download. It opens in Google Maps.'], ['Does it work with Apple Maps?', 'Yes. iPhones open the map link and offer directions.'], ['Can I make a Waze QR code?', 'Yes. Copy the share link from Waze and use the Link type.'], ['Is it free?', 'Yes, with no sign-up.']]
  },
  {
    page: 'qr/text-qr-code', crumb: 'Text QR codes', topic: 'text QR codes',
    title: `Text QR code generator: plain text, works offline | ${NAME}`,
    desc: 'Put a message, instructions, a code or a clue inside a QR code. Plain text QR codes work offline with no website. Free, no sign-up.',
    h1: 'Text QR codes',
    lede: 'Put words straight into the code: a message, instructions, a serial number or a treasure-hunt clue. No website and no internet needed to read it.',
    preset: { mode: 'static', type: 'text', tpl: 'classic' },
    stepsTitle: 'How to make a text QR code',
    steps: [['Choose Text', 'In the static options, pick Text.'], ['Type your message', 'Keep it short. Up to a few hundred characters scans easily.'], ['Style it', 'Colours, frame and logo all work.'], ['Download and test', 'The phone shows the text when scanned.']],
    tips: ['Longer text makes denser codes: print them bigger.', 'Great for scavenger hunts, labels and equipment notes.', 'Anyone can read it, so do not include passwords or secrets.', 'Need to change it later? Use a dynamic link to a page instead.'],
    faq: [['Can a QR code contain plain text?', 'Yes. The text shows on the phone when scanned, with no website.'], ['Does it work offline?', 'Yes, completely.'], ['How much text can it hold?', 'Technically a few thousand characters, but short messages scan far more reliably.'], ['Is it free?', 'Yes, with no sign-up.']]
  },
  {
    page: 'qr/phone-number-qr-code', crumb: 'Phone call QR codes', topic: 'phone call QR codes',
    title: `Phone number QR code: call in one scan | ${NAME}`,
    desc: 'Make a QR code that dials your phone number in one scan. For vans, signs, flyers and shop windows. Free, no sign-up, ready to print.',
    h1: 'Phone call QR codes',
    lede: 'Make it easy to call you. One scan opens the dialler with your number ready, from van doors, yard signs, flyers and windows.',
    preset: { mode: 'static', type: 'phone', tpl: 'classic', frameText: 'CALL US' },
    stepsTitle: 'How to make a phone QR code',
    steps: [['Choose Call', 'In the static options, pick Call.'], ['Type your number', 'Include the country code, like +1 for the US.'], ['Style it', 'Add a CALL US frame and your logo.'], ['Download and test', 'Scan it: your phone should offer to call.']],
    tips: ['Print the number as text too, for people who prefer to type.', 'Want people to save you? Use a contact card code.', 'Use a dynamic code if the number may change.', 'Big codes work best on vehicles and signs.'],
    faq: [['Can a QR code call a phone number?', 'Yes. It opens the dialler with the number ready. The person taps call.'], ['Does it call automatically?', 'No. The person always confirms.'], ['Does it work on all phones?', 'Yes.'], ['Is it free?', 'Yes, with no sign-up.']]
  },
  {
    page: 'qr/audio-qr-code', crumb: 'Audio and MP3 QR codes', topic: 'audio QR codes', pricing: true,
    title: `Audio and MP3 QR codes: music, podcasts and voice notes | ${NAME}`,
    desc: 'Make a QR code that plays audio: an MP3, podcast, song, playlist or voice message. Put the audio online, paste its link, swap it later with a dynamic code.',
    h1: 'Audio and MP3 QR codes',
    lede: 'Let people listen with one scan: a song, a podcast episode, a guided tour or a recorded message on a card.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'soft', frameText: 'LISTEN NOW' },
    stepsTitle: 'How to make an audio QR code',
    steps: [['Put the audio online', 'Spotify, Apple Podcasts, SoundCloud, your website, or an MP3 in cloud storage shared with anyone who has the link.'], ['Copy the link', 'Use the share link for the exact track or episode.'], ['Make a dynamic code', 'So you can swap in a new track or episode later.'], ['Add a frame', 'LISTEN NOW tells people what they will get.']],
    tips: ['Streaming links open in the listener\'s app if they have it.', 'Keep MP3 files small for mobile data.', 'Great for tours, gifts, albums and wedding cards.', 'Test on a phone that is signed out of your accounts.'],
    faq: [['Can a QR code play an MP3?', 'Yes. It opens a link to the audio file or track.'], ['Where should I host the audio?', 'A streaming service, your website, or cloud storage with public sharing.'], ['Can I change the audio later?', 'Yes, with a dynamic code.'], ['Is there a monthly fee?', 'No. Dynamic codes are paid once.']]
  },
  {
    page: 'qr/vacation-rental-qr-code', crumb: 'Airbnb and vacation rental QR codes', topic: 'vacation rental QR codes',
    title: `Airbnb and vacation rental QR codes for hosts | ${NAME}`,
    desc: 'QR codes for Airbnb and vacation rental hosts: Wi-Fi login, house manual, check-out steps, local tips and reviews. Free static codes, editable dynamic codes.',
    h1: 'QR codes for Airbnb and vacation rentals',
    lede: 'Answer guest questions before they ask. A few codes by the door and fridge handle the Wi-Fi, the house manual, check-out and your local tips.',
    preset: { mode: 'static', type: 'wifi', tpl: 'wifi' },
    stepsTitle: 'Codes every host can use',
    steps: [['Wi-Fi', 'Guests join with one scan, no typing long passwords.'], ['House manual', 'A dynamic link to your guide, so you can update it between stays.'], ['Check-out steps', 'Bins, keys, dishes and departure time on one page.'], ['Local tips and reviews', 'A link page with your favourite spots and a gentle review request.']],
    tips: ['Change the Wi-Fi password? Reprint the static Wi-Fi code, or use a dynamic link to your guide.', 'Laminate codes in kitchens and bathrooms.', 'Follow your booking platform\'s rules on links and reviews.', 'Use a dynamic code for anything you update often.'],
    faq: [['What QR codes should an Airbnb host use?', 'Usually Wi-Fi, a house manual, check-out steps and local tips.'], ['Can guests join Wi-Fi with a QR code?', 'Yes, with a free Wi-Fi code.'], ['Can I update the house manual later?', 'Yes, if the code is dynamic.'], ['Is it free?', 'Static codes are free. Dynamic codes are paid once.']]
  },
  {
    page: 'qr/business-card-qr-code', crumb: 'Business card QR codes', topic: 'business card QR codes', pricing: true,
    title: `Business card QR code: share your contact in one scan | ${NAME}`,
    desc: 'Add a QR code to your business card so people save your contact in one scan. Free vCard codes, or a digital business card page you can edit any time.',
    h1: 'Business card QR codes',
    lede: 'Stop people typing your details. One scan saves your name, number, email and website, or opens a digital business card you can update any time.',
    preset: { mode: 'dynamic', type: 'contact', tpl: 'classic' },
    stepsTitle: 'Two ways to do it',
    steps: [['Free vCard code', 'Choose Contact in the static options. Your details are stored in the code and saved straight to the phone.'], ['Digital business card', 'Choose Contact page in the dynamic options for a mobile page with a Save contact button.'], ['Update later', 'A digital card can change when your job or number does, without reprinting.'], ['Print small, test big', 'Keep it at least 2 cm wide and test the printed card.']],
    tips: ['Static vCards get dense with many fields: keep it to the essentials.', 'Add your photo and brand colour to a digital card.', 'Put the code on the back with a short line like "Save my details".', 'Add it to your email signature too.'],
    faq: [['How do I put a QR code on my business card?', 'Make a contact code here, download SVG or PDF and place it in your card design.'], ['What is a digital business card?', 'A mobile page with your details and a Save contact button, which you can edit any time.'], ['Is the vCard code free?', 'Yes. Digital business cards use a dynamic code, paid once.'], ['Do people need an app?', 'No, the phone camera is enough.']]
  },
  {
    page: 'qr/how-to-make-a-qr-code', crumb: 'How to make a QR code', topic: 'making a QR code',
    title: `How to make a QR code (free, in 4 steps) | ${NAME}`,
    desc: 'How to make a QR code for free in under a minute: choose what it opens, style it, check it scans and download it. Works for links, Wi-Fi, contacts, PDFs and more.',
    h1: 'How to make a QR code',
    lede: 'You can make a QR code for free in under a minute, right on this page. Pick what it should open, style it, and download a file that is ready to print or share.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Make one in 4 steps',
    steps: [['Choose what it opens', 'A link, Wi-Fi network, contact card, email, text message, phone call, location or calendar event.'], ['Type the details', 'Paste your link or fill in the fields. For a static code nothing leaves your device.'], ['Make it yours', 'Pick colours, dot shapes and corners, add a SCAN ME frame, or upload your logo. Each design is checked with a real scanner.'], ['Download and test', 'PNG or JPG for screens, SVG, PDF or EPS for print. Scan the printed code with two phones before printing many.']],
    tipsTitle: 'Before you print',
    tips: ['If the link might change, make a dynamic code. Your first one is free.', 'Print it at least 2 cm (0.8 in) wide.', 'Keep dark dots on a light background.', 'Add a few words that say what it does, like "Scan for the menu".'],
    faq: [['How do I make a QR code for free?', 'Choose a type above, type your link or details, style it and download. Static codes are free with no sign-up and no watermark.'], ['How do I make a QR code for a link?', 'Choose Link, paste the web address and download. Use a dynamic code if you may want to change the address later.'], ['Can I make a QR code on my phone?', 'Yes. This page works in any phone browser, and downloads go to your files or photos.'], ['Do I need an app to scan it?', 'No. iPhone and Android cameras read QR codes without an app.']]
  },
  {
    page: 'qr/url-qr-code', crumb: 'Link (URL) QR codes', topic: 'link QR codes',
    title: `URL to QR code: turn any link into a QR code | ${NAME}`,
    desc: 'Paste any web address and get a QR code in seconds. Free static link codes with no sign-up, or dynamic link codes you can edit after printing, paid once.',
    h1: 'Turn a link into a QR code',
    lede: 'Paste any web address and download a QR code that opens it. Free and permanent as a static code, or editable later as a dynamic code.',
    preset: { mode: 'static', type: 'url', tpl: 'soft' },
    stepsTitle: 'How to make a link QR code',
    steps: [['Copy the link', 'Open the page in your browser and copy the address from the address bar.'], ['Paste it above', 'Choose Link and paste. The preview updates as you type.'], ['Pick static or dynamic', 'Static is free and fixed forever. Dynamic lets you change the link later and counts scans.'], ['Download', 'Pick a format and print or share it.']],
    tips: ['Use the full address, starting with https://.', 'Long links make dense codes. A dynamic code is always short and simple.', 'Check the link opens on a phone, not only on a computer.', 'Name dynamic codes after where they are printed.'],
    faq: [['How do I convert a URL to a QR code?', 'Paste the web address into the Link field above and download the code. It takes a few seconds and is free.'], ['Can I change the link later?', 'Only with a dynamic code. Static codes keep the link they were made with.'], ['Is there a limit on scans?', 'No. Static codes and our dynamic codes have no scan limit.'], ['Will it work on every phone?', 'Yes, every modern iPhone and Android camera reads link QR codes.']]
  },
  {
    page: 'qr/pdf-qr-code', crumb: 'PDF QR codes', topic: 'PDF QR codes', pricing: true,
    title: `PDF to QR code: share any PDF with a scan | ${NAME}`,
    desc: 'Make a QR code that opens a PDF, like a menu, brochure or price list. Put the PDF online, paste its link, and swap the file later with a dynamic code.',
    h1: 'Make a QR code for a PDF',
    lede: 'Menus, brochures, price lists and manuals: a QR code can open any PDF. Put the file online, paste its link here, and use a dynamic code so you can swap the file later.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'classic', frameText: 'SCAN TO VIEW' },
    stepsTitle: 'How to make a PDF QR code',
    steps: [['Put the PDF online', 'Upload it to your website, Google Drive or Dropbox. In Google Drive choose Share, set access to Anyone with the link, then Copy link.'], ['Paste the link here', 'Use a dynamic code, so you can point it at an updated PDF without reprinting.'], ['Style and download', 'Add a frame such as SCAN TO VIEW so people know what they will get.'], ['Test it on a phone', 'Open it on mobile data, signed out, to be sure the file is public.']],
    tips: ['If the file is private, scanners see an access-denied page.', 'Keep PDFs small so they open quickly on phones.', 'Updating the file? Replace it, then point the dynamic code at the new link.', 'For menus, a phone-friendly page often reads better than a PDF.'],
    faq: [['Can a QR code open a PDF?', 'Yes. The code opens a link to the PDF, so the file must be online and public.'], ['Can I change the PDF later?', 'Yes, with a dynamic code: point it at the new file without reprinting.'], ['Where should I host the PDF?', 'Your own website is best. Google Drive and Dropbox work too if sharing is set to anyone with the link.'], ['Does the PDF download or open?', 'Most phones open it in the browser, where people can save it if they want.']]
  },
  {
    page: 'qr/image-qr-code', crumb: 'Image QR codes', topic: 'image QR codes',
    title: `Image to QR code: share a photo with a scan | ${NAME}`,
    desc: 'Make a QR code that opens a photo, flyer or gallery. Put the image online, paste its link and download your code. Free static codes, editable dynamic codes.',
    h1: 'Make a QR code for an image',
    lede: 'Share a photo, poster, gallery or artwork with one scan. Put the image online, paste its link, and download a QR code that opens it.',
    preset: { mode: 'static', type: 'url', tpl: 'soft' },
    stepsTitle: 'How to make an image QR code',
    steps: [['Put the image online', 'Upload it to your website, a photo album or cloud storage, and set sharing to anyone with the link.'], ['Copy the link', 'Use the share link, not the address of a page you are signed in to.'], ['Paste it here', 'Use a dynamic code if you want to swap the image or gallery later.'], ['Download and test', 'Scan it on a phone that is not signed in to your account.']],
    tips: ['A gallery or album link lets you share many photos with one code.', 'Large photos load slowly on mobile data: resize them first.', 'For events, point a dynamic code at the album and keep adding photos.', 'Want the picture inside the code? Upload it as a small logo instead.'],
    faq: [['Can a QR code hold an image?', 'Not directly: images are too big. The code opens a link to the image, which is how every image QR code works.'], ['Can I put a picture in the middle of the code?', 'Yes. Upload it as a logo in the Frame & logo step.'], ['Can I change the image later?', 'Yes, with a dynamic code.'], ['Is this free?', 'Static image codes are free with no sign-up.']]
  },
  {
    page: 'qr/qr-code-with-logo', crumb: 'QR codes with a logo', topic: 'QR codes with logos',
    title: `Free QR code generator with logo and colours | ${NAME}`,
    desc: 'Add your logo to a QR code for free. Choose colours, dot shapes, corners and a SCAN ME frame. Every design is checked with a real scanner before you download.',
    h1: 'QR code with your logo',
    lede: 'Make a branded QR code for free: upload your logo, match your colours, pick dot shapes and add a frame. Each design is checked with a real scanner, so it still works.',
    preset: { mode: 'static', type: 'url', tpl: 'coral' },
    stepsTitle: 'How to add a logo to a QR code',
    steps: [['Enter your link or details', 'Choose what the code opens first.'], ['Upload your logo', 'In Frame & logo, choose Upload your logo. PNG, JPG, SVG or WebP all work. Keep it simple and square.'], ['Match your brand', 'In Style, set your colours, dot shapes and corner shapes, or start from a ready-made look.'], ['Check and download', 'If the scan check warns you, shrink the logo or add contrast, then download.']],
    tipsTitle: 'Keep it scannable',
    tips: ['Keep the logo small, about a fifth of the code\'s width.', 'Keep the code darker than the background.', 'Leave the white plate behind the logo turned on for busy logos.', 'Coloured codes print best in vector formats: SVG, PDF or EPS.'],
    faq: [['Can I add a logo to a QR code for free?', 'Yes. Logos, colours and frames are free on static codes, with no sign-up and no watermark.'], ['Will a logo stop it scanning?', 'Not if it is small. QR codes have built-in error correction, and we check every design with a real scanner.'], ['Can I use colours?', 'Yes. Any colours work as long as the dots are clearly darker than the background.'], ['Can I add SCAN ME text?', 'Yes. Pick a frame and type your own call to action.']]
  },
  {
    page: 'qr/svg-eps-qr-code', crumb: 'SVG, EPS and high-res QR codes', topic: 'print-ready QR code files',
    title: `SVG, EPS and high resolution QR code generator | ${NAME}`,
    desc: 'Download QR codes as SVG, EPS or PDF vector files, or PNG up to 4096 pixels. Free, with no sign-up. Print-ready for designers, print shops and signs.',
    h1: 'SVG, EPS and high resolution QR codes',
    lede: 'Designers and print shops need vector files. Download any code as SVG, EPS or PDF, which stay sharp at any size, or as a PNG up to 4096 pixels. All free.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Which file to use',
    steps: [['SVG', 'For websites, design tools like Figma, Illustrator and Canva, and laser or vinyl cutters.'], ['EPS', 'The classic format many print shops and sign makers ask for.'], ['PDF', 'Easy to send to any printer, and vector inside, so it scales cleanly.'], ['PNG or JPG', 'For screens, social media and home printing. Set the size up to 4096 px before downloading.']],
    tips: ['Vector files never blur, from business cards to billboards.', 'Use Download all formats for one zip with every file.', 'PNG keeps a transparent background; JPG does not.', 'Send your printer the vector file, not a screenshot.'],
    faq: [['How do I get a high resolution QR code?', 'Download SVG, EPS or PDF for unlimited sharpness, or set PNG to up to 4096 pixels.'], ['Is the SVG or EPS download free?', 'Yes. Every format is free for static codes.'], ['Which format do print shops want?', 'Usually EPS or PDF. SVG works for most design software.'], ['Can I edit the SVG?', 'Yes. Open it in a vector editor to recolour or place it in your layout.']]
  },
  {
    page: 'qr/transparent-qr-code', crumb: 'Transparent QR codes', topic: 'transparent QR codes',
    title: `Transparent QR code PNG and SVG, free | ${NAME}`,
    desc: 'Download a QR code with a transparent background as PNG or SVG, ready to place on any design. Free, no sign-up, checked to scan before you download.',
    h1: 'Transparent QR codes',
    lede: 'Place your code on posters, packaging and slides without a white box. Turn on a transparent background and download a PNG or SVG.',
    preset: { mode: 'static', type: 'url', tpl: 'classic', transparent: true },
    stepsTitle: 'How to make one',
    steps: [['Enter your content', 'Choose what the code opens.'], ['Turn on transparency', 'In Style, tick Transparent background. The preview shows a checkerboard behind the code.'], ['Choose dark dots', 'The background you place it on must be light, so keep the dots dark.'], ['Download PNG or SVG', 'Both keep the transparency. JPG fills it with white.']],
    tips: ['Only place transparent codes on light, plain backgrounds.', 'Busy photos behind a code stop it scanning.', 'Leave clear space around the code on your design.', 'Test the final design, not just the code on its own.'],
    faq: [['How do I make a QR code with a transparent background?', 'Tick Transparent background in the Style step, then download PNG or SVG.'], ['Which formats keep transparency?', 'PNG and SVG. JPG cannot be transparent.'], ['Will it still scan?', 'Yes, on a light, plain background with good contrast.'], ['Is it free?', 'Yes, with no sign-up and no watermark.']]
  },
  {
    page: 'qr/instagram-qr-code', crumb: 'Instagram QR codes', topic: 'Instagram QR codes', pricing: true,
    title: `Instagram QR code generator, free and custom | ${NAME}`,
    desc: 'Make a QR code that opens your Instagram profile. Add your logo and colours, print it on cards, counters and packaging, and track scans with a dynamic code.',
    h1: 'Instagram QR code',
    lede: 'Turn shoppers and diners into followers. A code on your counter, packaging or business card opens your Instagram profile in one scan.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'coral', frameText: 'FOLLOW US' },
    stepsTitle: 'How to make an Instagram QR code',
    steps: [['Copy your profile link', 'It is instagram.com/ followed by your username, for example https://instagram.com/yourshop.'], ['Paste it here', 'A dynamic code counts scans, so you can see if it brings followers.'], ['Make it look like you', 'Add your logo, brand colours and a FOLLOW US frame.'], ['Print it where people wait', 'Counters, tables, receipts, bags and windows.']],
    tips: ['Instagram has its own QR feature too; ours adds your branding, print files and scan counts.', 'Change it to a link page later to show all your social accounts.', 'Put it where people have a moment to scan.', 'Say why to follow: offers, new stock, behind the scenes.'],
    faq: [['How do I make a QR code for my Instagram?', 'Paste your profile link (instagram.com/yourname) above, style it and download.'], ['Can I track how many people scan it?', 'Yes, with a dynamic code: scans are counted by day, city and device.'], ['Can it open a post instead?', 'Yes. Paste the post link instead of your profile link.'], ['Can I add my logo?', 'Yes, in the Frame & logo step.']]
  },
  {
    page: 'qr/whatsapp-qr-code', crumb: 'WhatsApp QR codes', topic: 'WhatsApp QR codes',
    title: `WhatsApp QR code: start a chat in one scan | ${NAME}`,
    desc: 'Make a QR code that opens a WhatsApp chat with your business, with an optional ready-typed message. Free, no sign-up, ready to print.',
    h1: 'WhatsApp QR code',
    lede: 'Let customers message you without saving your number. One scan opens a WhatsApp chat with you, with a ready-typed message if you like.',
    preset: { mode: 'static', type: 'url', tpl: 'soft', frameText: 'CHAT WITH US' },
    stepsTitle: 'How to make a WhatsApp QR code',
    steps: [['Build your chat link', 'Type https://wa.me/ then your full number with country code and no plus sign or spaces, for example https://wa.me/15551234567.'], ['Add a message (optional)', 'Add ?text= and your message, for example https://wa.me/15551234567?text=Hi%2C%20I%27d%20like%20to%20book. Use %20 for spaces.'], ['Paste it here', 'Use the Link type and check the preview opens WhatsApp on your phone.'], ['Print it', 'Shop windows, flyers, vans, cards and receipts.']],
    tips: ['Test the link on your own phone before printing.', 'WhatsApp Business also offers its own short link you can paste here.', 'Use a dynamic code if the number might change.', 'A frame like CHAT WITH US gets more scans than a bare code.'],
    faq: [['How do I make a WhatsApp QR code?', 'Make a link like https://wa.me/15551234567 with your number, paste it into the Link field and download.'], ['Can I add a pre-filled message?', 'Yes. Add ?text= and your message to the link.'], ['Do people need to save my number?', 'No. The scan opens a chat straight away.'], ['Is it free?', 'Yes, as a static code with no sign-up.']]
  },
  {
    page: 'qr/youtube-qr-code', crumb: 'YouTube and video QR codes', topic: 'video QR codes', pricing: true,
    title: `YouTube and video QR code generator | ${NAME}`,
    desc: 'Make a QR code that plays a YouTube or other video: product demos, tutorials, tours and messages. Start at any moment, and swap the video later with a dynamic code.',
    h1: 'YouTube and video QR codes',
    lede: 'Put a video on paper: product demos, how-to guides, property tours or a thank-you message. One scan and it plays.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'classic', frameText: 'WATCH VIDEO' },
    stepsTitle: 'How to make a video QR code',
    steps: [['Copy the video link', 'On YouTube choose Share and copy the link. Vimeo and other sites work the same way.'], ['Start at a moment (optional)', 'Add ?t=90 to a youtu.be link to start at 1 minute 30 seconds.'], ['Paste it here', 'Use a dynamic code so you can swap in a new video without reprinting.'], ['Add a frame', 'WATCH VIDEO tells people what they will get.']],
    tips: ['Keep videos short for people scanning on the go.', 'Unlisted YouTube videos work and stay off search.', 'Use dynamic codes on packaging, so you can update the demo.', 'Tell people if the video has sound.'],
    faq: [['How do I make a QR code for a YouTube video?', 'Copy the video\'s share link, paste it above and download.'], ['Can the video start at a certain time?', 'Yes. Add ?t= and the number of seconds to the link.'], ['Can I change the video later?', 'Yes, with a dynamic code.'], ['Does it work for private videos?', 'Only if viewers have access. Unlisted videos are the easiest option.']]
  },
  {
    page: 'qr/google-form-qr-code', crumb: 'Google Form QR codes', topic: 'Google Form QR codes',
    title: `Google Form QR code for sign-ups and quizzes | ${NAME}`,
    desc: 'Make a QR code for a Google Form: sign-up sheets, quizzes, surveys, RSVPs and feedback. Free, no sign-up, ready for slides, posters and handouts.',
    h1: 'Google Form QR code',
    lede: 'Sign-ups, quizzes, surveys and feedback forms: put a code on a slide, poster or handout and people fill in your Google Form on their phones.',
    preset: { mode: 'static', type: 'url', tpl: 'soft', frameText: 'SCAN TO SIGN UP' },
    stepsTitle: 'How to make a Google Form QR code',
    steps: [['Open your form', 'In Google Forms, click Send, then the link icon.'], ['Copy the link', 'Tick Shorten URL for a simpler code, then Copy.'], ['Paste it here', 'Choose Link, paste and style your code.'], ['Show it or print it', 'Download PNG for slides or PDF for printed handouts.']],
    tips: ['Check the form is not limited to your organisation if guests will use it.', 'Shortened links make cleaner, easier-to-scan codes.', 'A dynamic code lets you reuse one printed code for next term\'s form.', 'Put the code big on slides so the back row can scan.'],
    faq: [['How do I make a QR code for a Google Form?', 'Click Send in your form, copy the link, paste it into the Link field above and download.'], ['Can people fill it in on their phones?', 'Yes. Google Forms work in any phone browser.'], ['Can I reuse the code for a new form?', 'Yes, with a dynamic code you can point it at a new form.'], ['Is it free?', 'Yes, static codes are free with no sign-up.']]
  },
  {
    page: 'qr/multiple-links-qr-code', crumb: 'One QR code, many links', topic: 'multi-link QR codes', pricing: true,
    title: `QR code with multiple links | ${NAME}`,
    desc: 'Put several links behind one QR code: a mobile page with buttons for your menu, booking, socials and reviews. Edit the buttons any time, paid once.',
    h1: 'One QR code, many links',
    lede: 'A QR code can only hold one link, so make it a good one: a mobile page with a button for each thing people need. Menu, booking, socials, reviews and more.',
    preset: { mode: 'dynamic', type: 'links', tpl: 'coral' },
    stepsTitle: 'How to make a multi-link QR code',
    steps: [['Choose Link page', 'In the dynamic options, pick Link page.'], ['Add your buttons', 'Give each a label and a link: Menu, Book a table, Instagram, Leave a review.'], ['Add a title and colour', 'Your business name, a short description and your brand colour.'], ['Download and print', 'Edit the buttons any time; the printed code never changes.']],
    tips: ['Put the most-used button first.', 'Keep labels short, like "See the menu".', 'Update seasonal buttons without reprinting.', 'Check the scan stats to see what people want.'],
    faq: [['Can one QR code have multiple links?', 'Yes. It opens a mobile page with a button for each link.'], ['Can I change the links later?', 'Yes, at any time, with no reprinting.'], ['Does it cost monthly?', 'No. Link pages use a dynamic code, paid once and never switched off.'], ['Is the page mobile friendly?', 'Yes, it is made for phones.']]
  },
  {
    page: 'qr/email-qr-code', crumb: 'Email QR codes', topic: 'email QR codes',
    title: `Email QR code generator, pre-filled emails | ${NAME}`,
    desc: 'Make a QR code that opens a new email with the address, subject and message already filled in. Free, no sign-up, for feedback, support and orders.',
    h1: 'Email QR code',
    lede: 'One scan opens a new email to you with the subject and message already written. Great for feedback, support, quotes and orders.',
    preset: { mode: 'static', type: 'email', tpl: 'classic' },
    stepsTitle: 'How to make an email QR code',
    steps: [['Choose Email', 'In the static options, pick Email.'], ['Fill in the details', 'Your address, a subject like "Quote request", and an optional starting message.'], ['Style it', 'Add a frame like EMAIL US.'], ['Download and test', 'Scan it: your phone\'s mail app should open with everything filled in.']],
    tips: ['Use a subject that tells you where the scan came from.', 'Keep the message short so the code stays simple.', 'People can still edit the email before sending.', 'Use a shared inbox if several people answer.'],
    faq: [['How do I make an email QR code?', 'Choose Email, type the address, subject and message, then download.'], ['Does it send the email automatically?', 'No. It opens a draft that the person sends themselves.'], ['Is it free?', 'Yes, with no sign-up.'], ['Does it work on all phones?', 'Yes, it opens the phone\'s default mail app.']]
  },
  {
    page: 'qr/sms-qr-code', crumb: 'SMS QR codes', topic: 'SMS QR codes',
    title: `SMS QR code generator: send a text in one scan | ${NAME}`,
    desc: 'Make a QR code that opens a text message to your number with the words already typed. Free, no sign-up, for sign-ups, entries, bookings and support.',
    h1: 'SMS QR code',
    lede: 'One scan opens a text message to your number with the words already typed. Use it for sign-ups, entries, bookings and quick support.',
    preset: { mode: 'static', type: 'sms', tpl: 'classic' },
    stepsTitle: 'How to make an SMS QR code',
    steps: [['Choose SMS', 'In the static options, pick SMS.'], ['Add your number and message', 'Use the full number with country code and a short message like "JOIN".'], ['Style it', 'Add a frame like TEXT US.'], ['Download and test', 'Scan it: the messages app should open ready to send.']],
    tips: ['Keep the message short and clear.', 'Tell people what they get for texting.', 'Standard text rates may apply for the sender.', 'Use a number someone actually answers.'],
    faq: [['How do I make a QR code that sends a text?', 'Choose SMS, enter the number and message, and download.'], ['Does it send automatically?', 'No. It opens a ready message that the person sends.'], ['Does it work on iPhone and Android?', 'Yes.'], ['Is it free?', 'Yes, with no sign-up.']]
  },
  {
    page: 'qr/qr-code-for-flyers', crumb: 'QR codes for flyers', topic: 'QR codes on flyers', pricing: true,
    title: `QR codes for flyers and posters that people scan | ${NAME}`,
    desc: 'Put a QR code on flyers and posters that people actually scan: where to place it, what size to print, what to link to, and how to track which flyer works.',
    h1: 'QR codes for flyers and posters',
    lede: 'A good flyer code gets scanned. Place it well, print it big enough, say what it does, and use a dynamic code so you know which flyer works.',
    preset: { mode: 'dynamic', type: 'url', tpl: 'coral', frameText: 'SCAN FOR DETAILS' },
    stepsTitle: 'Make flyer codes that work',
    steps: [['Link to one clear action', 'Book, buy, sign up or see the full details. A mobile-friendly page, not a slow PDF.'], ['Print it big enough', 'At least 3 cm (1.2 in) on flyers, 8 cm (3 in) or more on posters.'], ['Say what it does', 'A frame like SCAN FOR DETAILS beats a bare code.'], ['Track each batch', 'Give each flyer run or location its own dynamic code and compare scans.']],
    tips: ['Bottom right is where eyes land last, ready to act.', 'Avoid glossy paper under bright lights.', 'Keep a white margin around the code.', 'Send the printer a vector file: SVG, PDF or EPS.'],
    faq: [['Where should a QR code go on a flyer?', 'Near the call to action, usually the bottom right, with a short line saying what it does.'], ['How big should it be?', 'At least 3 cm (1.2 in) on a flyer and larger on posters read from a distance.'], ['How do I know if my flyers work?', 'Use a dynamic code per batch and compare the scan counts.'], ['Can I change the link after printing?', 'Yes, with a dynamic code.']]
  },
  {
    page: 'qr/qr-code-for-teachers', crumb: 'QR codes for teachers', topic: 'QR codes in the classroom',
    title: `QR codes for teachers and classrooms, free | ${NAME}`,
    desc: 'Free QR codes for teachers: link worksheets, videos, Google Forms and reading lists, make classroom scavenger hunts, and share Wi-Fi. No sign-up, no watermark.',
    h1: 'QR codes for teachers',
    lede: 'Save class time: students scan to open the worksheet, video, quiz or reading list. Free static codes, no sign-up, no ads in the way.',
    preset: { mode: 'static', type: 'url', tpl: 'soft' },
    stepsTitle: 'Classroom ideas',
    steps: [['Quizzes and exit tickets', 'Link a Google Form on your slide or worksheet.'], ['Videos and audio', 'Link a lesson video, a read-aloud or listening practice.'], ['Scavenger hunts', 'Make a code per station with a clue or question as text.'], ['Parent nights and newsletters', 'Link sign-up sheets, calendars and class pages.']],
    tips: ['Text codes work without internet: great for hunts.', 'Show codes large on the board so the back row can scan.', 'Use a dynamic code for a class page you update all year.', 'Check school sharing settings so students can open the links.'],
    faq: [['Are these QR codes free for teachers?', 'Yes. Static codes are free with no sign-up and no watermark.'], ['Can students scan without an app?', 'Yes, with the phone or tablet camera.'], ['Can a QR code work offline?', 'Text codes do. Links need internet.'], ['Can I print many codes at once?', 'Yes. Download each and place them on one page in your document.']]
  },
  {
    page: 'qr/qr-code-subscription-trap', crumb: 'Spot a QR subscription trap', topic: 'QR code subscription traps', pricing: true,
    title: `How to spot a QR code subscription trap | ${NAME}`,
    desc: 'Some "free" QR generators start a trial and switch printed codes off when it ends. Learn the warning signs, how to cancel and how to keep codes working.',
    h1: 'Spot a QR code subscription trap',
    lede: 'Some "free" QR generators make your code depend on their service, start a short trial, and switch the code off unless you subscribe. Here is how to spot it, and what to do if it happened to you.',
    preset: { mode: 'static', type: 'url', tpl: 'classic' },
    stepsTitle: 'Warning signs',
    steps: [['You must sign up before downloading', 'Free tools that are really free let you download straight away.'], ['A card is needed for a "free trial"', 'The trial often turns into a monthly or yearly plan unless you cancel in time.'], ['Every code is dynamic by default', 'Scan your code: if it opens their address first instead of yours, it depends on them staying paid.'], ['Pricing is hard to find', 'Look for a clear price before you print anything.']],
    tipsTitle: 'If it already happened',
    tips: ['Check your account\'s billing or subscription page and cancel before the next renewal.', 'Read the provider\'s refund terms, then ask their support for a refund if you were billed unexpectedly.', 'Contact your bank or card issuer if a charge was not authorised.', 'Replace dead codes with a static code or a pay-once dynamic code.'],
    faq: [['Why did my free QR code stop working?', 'It was probably a dynamic code tied to a trial or subscription that ended. Static codes cannot be switched off.'], ['How do I cancel a QR code subscription?', 'Sign in to the provider, open billing or subscription settings and cancel before the renewal date. Contact their support if you cannot find it.'], ['Is ScanCarrot a subscription?', 'No. Static codes are free, and dynamic codes are paid once and never switched off.'], ['How can I check what my code opens?', 'Scan it and look at the address your phone shows before it opens.']]
  },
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
// English pages, then the same pages in every language that has a dictionary (site/i18n/<lang>.json).
const LANG_PAGES = localize(pages, { OUT, BASE, ARTIFACT, ROOT });
for (const p of [...pages, ...LANG_PAGES]) {
  const f = path.join(OUT, p.out);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, p.html);
}
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap(pages, { BASE, ROOT, today, abs }));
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
// the sample's own language files were just written; production's copies must not overwrite them
if (ARTIFACT) fs.cpSync(path.join(ROOT, 'public/assets'), path.join(OUT, 'assets'), { recursive: true, filter: src => !src.includes(path.join('assets', 'i18n')) });
fs.writeFileSync(path.join(OUT, 'favicon.svg'), favicon());
console.log(`Built ${pages.length} pages into ${path.relative(ROOT, OUT)} for ${BASE}${ARTIFACT ? ' (artifact links)' : ''}`);
