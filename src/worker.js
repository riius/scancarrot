// ScanCarrot — Cloudflare Worker
// Serves the API, the dynamic short-link redirects, hosted link/contact pages,
// passwordless sign-in and one-time Stripe payments. The website itself is the
// static ./public folder (served by Workers Assets before this code runs).

import { recordHit } from './stats.js';
import { screenOrRefuse, assertActive, assertEditable, assertCreateRate, handleReport, rescan, disabledPage, reportPage, adminApi, adminPage, SafetyError } from './safety.js';

const DAY = 86400000;
const SLUG_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RESERVED = new Set(['api', 'assets', 'app', 'index', 'favicon', 'robots', 'pricing', 'login', 'admin', 'dashboard', 'report', 'pledge', 'sitemap']);
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|headless|lighthouse|monitor/i;

export default {
  async fetch(req, env, ctx) {
    try {
      return await route(req, env, ctx);
    } catch (err) {
      if (err instanceof HttpError || err instanceof SafetyError) return json({ error: err.message }, err.status);
      console.error(err && err.stack || err);
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  },
  // Daily safety re-check (cron in wrangler.toml)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(rescan(env).then(r => console.log('rescan', JSON.stringify(r))));
  }
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (s, m) => { throw new HttpError(s, m); };

async function route(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;

  if (p.startsWith('/api/')) {
    if (m !== 'GET' && m !== 'HEAD' && p !== '/api/stripe/webhook') checkOrigin(req, env);
    if (p === '/api/health') return json(publicConfig(env));
    if (p === '/api/report' && m === 'POST') return json(await handleReport(req, env));
    if (p === '/api/hit' && m === 'POST') { try { await recordHit(req, env); } catch (e) { console.error('hit', e); if (env.DEV_MODE === 'true') return json({ error: String(e) }, 500); } return new Response(null, { status: 204 }); }
    if (p.startsWith('/api/admin/')) return json(await adminApi(req, env, p));
    if (p === '/api/auth/request' && m === 'POST') return authRequest(req, env);
    if (p === '/api/auth/verify' && m === 'GET') return authVerify(url, env);
    if (p === '/api/auth/logout' && m === 'POST') return authLogout(req, env);
    if (p === '/api/me' && m === 'GET') return me(req, env);
    if (p === '/api/codes' && m === 'GET') return listCodes(req, env);
    if (p === '/api/codes' && m === 'POST') return createCode(req, env);
    if (p === '/api/codes/export.csv' && m === 'GET') return exportCodes(req, env);
    let mm = p.match(/^\/api\/codes\/([\w-]+)$/);
    if (mm && m === 'PATCH') return updateCode(req, env, mm[1]);
    if (mm && m === 'DELETE') return deleteCode(req, env, mm[1]);
    mm = p.match(/^\/api\/codes\/([\w-]+)\/stats$/);
    if (mm && m === 'GET') return codeStats(req, env, mm[1], url);
    mm = p.match(/^\/api\/codes\/([\w-]+)\/scans\.csv$/);
    if (mm && m === 'GET') return scansCsv(req, env, mm[1]);
    if (p === '/api/checkout' && m === 'POST') return checkout(req, env);
    if (p === '/api/checkout/confirm' && m === 'GET') return checkoutConfirm(req, env, url);
    if (p === '/api/stripe/webhook' && m === 'POST') return stripeWebhook(req, env);
    return json({ error: 'Not found' }, 404);
  }

  if ((p === '/report' || p === '/report/') && m === 'GET') return reportPage(env, url);
  if ((p === '/admin' || p === '/admin/') && m === 'GET') return adminPage(env) || notFoundPage(env, req);
  // Short code: /AbC3xyz  (optionally /AbC3xyz.vcf for contact cards)
  const sm = p.match(/^\/([A-Za-z0-9]{5,12})(\.vcf)?\/?$/);
  if (sm && (m === 'GET' || m === 'HEAD') && !RESERVED.has(sm[1].toLowerCase())) {
    return scan(req, env, ctx, sm[1], !!sm[2]);
  }
  return notFoundPage(env, req);
}

/* ------------------------------------------------------------------ utils */

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}
const now = () => Date.now();
function randomString(len, chars = SLUG_CHARS) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let s = '';
  for (const b of bytes) s += chars[b % chars.length];
  return s;
}
function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function baseUrl(env) { return String(env.BASE_URL || '').replace(/\/$/, ''); }
function packs(env) {
  try { return JSON.parse(env.PACKS); } catch { return [{ id: 'ten', credits: 10, price: 1500, name: '10-pack', best: true }]; }
}
function publicConfig(env) {
  return {
    ok: true, mode: 'live', name: env.APP_NAME || 'ScanCarrot', base: baseUrl(env),
    currency: env.CURRENCY || 'usd', freeCredits: +env.FREE_CREDITS || 0, packs: packs(env),
    payments: !!env.STRIPE_SECRET_KEY
  };
}
function checkOrigin(req, env) {
  const o = req.headers.get('origin');
  if (!o) return; // same-origin fetches from some browsers omit it; cookies are SameSite=Lax
  if (o !== new URL(baseUrl(env) || req.url).origin && o !== new URL(req.url).origin) fail(403, 'Cross-site request blocked.');
}
async function body(req) {
  try { return await req.json(); } catch { fail(400, 'Expected JSON.'); }
}
function cookie(req, name) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function cleanUrl(raw, env) {
  let u = String(raw || '').trim();
  if (!u) fail(400, 'Add the web address the code should open.');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  let parsed;
  try { parsed = new URL(u); } catch { fail(400, 'That web address does not look right.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail(400, 'Only http and https links are allowed.');
  if (u.length > 2048) fail(400, 'That link is too long (2048 characters max).');
  const base = baseUrl(env);
  if (base && parsed.origin === new URL(base).origin && /^\/[A-Za-z0-9]{5,12}\/?$/.test(parsed.pathname)) fail(400, 'A code cannot point at another short code.');
  return parsed.toString();
}
function clip(s, n) { return String(s ?? '').slice(0, n); }

/* ------------------------------------------------------------------ auth */

async function currentUser(req, env) {
  const tok = cookie(req, 'oqr_session');
  if (!tok) return null;
  const row = await env.DB.prepare('SELECT u.id, u.email, u.credits, u.status FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(tok), now()).first();
  return row || null;
}
async function requireUser(req, env) {
  const u = await currentUser(req, env);
  if (!u) fail(401, 'Please sign in first.');
  return u;
}

async function authRequest(req, env) {
  const { email: raw } = await body(req);
  const email = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) fail(400, 'Enter a valid email address.');
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created_at > ?').bind(email, now() - 15 * 60000).first();
  if (recent && recent.n >= 4) fail(429, 'Too many sign-in emails. Wait 15 minutes and try again.');
  const token = randomToken();
  await env.DB.prepare('INSERT INTO login_tokens (token_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), email, now() + 20 * 60000, now()).run();
  const link = `${baseUrl(env)}/api/auth/verify?token=${token}`;
  if (env.RESEND_API_KEY) {
    const name = esc(env.APP_NAME || 'ScanCarrot');
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.FROM_EMAIL, to: [email], subject: `Your ${env.APP_NAME || 'ScanCarrot'} sign-in link`,
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2 style="margin:0 0 12px">Sign in to ${name}</h2><p>Click the button to sign in. The link works once and expires in 20 minutes.</p><p><a href="${esc(link)}" style="display:inline-block;background:#ff5a36;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Sign in</a></p><p style="color:#777;font-size:13px">If you didn't ask for this, you can ignore this email.</p></div>`,
        text: `Sign in to ${env.APP_NAME || 'ScanCarrot'}: ${link}\nThe link works once and expires in 20 minutes.`
      })
    });
    if (!r.ok) { console.error('Resend error', r.status, await r.text()); fail(502, 'We could not send the email. Please try again.'); }
    return json({ sent: true });
  }
  if (env.DEV_MODE === 'true') return json({ sent: false, devLink: link });
  fail(503, 'Email sign-in is not configured yet (RESEND_API_KEY missing).');
}

async function authVerify(url, env) {
  const token = url.searchParams.get('token') || '';
  const h = await sha256(token);
  const row = await env.DB.prepare('SELECT email, expires_at, used FROM login_tokens WHERE token_hash = ?').bind(h).first();
  if (!row || row.used || row.expires_at < now()) {
    return new Response(null, { status: 302, headers: { location: '/?signin=expired#dashboard' } });
  }
  await env.DB.prepare('UPDATE login_tokens SET used = 1 WHERE token_hash = ?').bind(h).run();
  let user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(row.email).first();
  if (!user) {
    user = { id: crypto.randomUUID() };
    await env.DB.prepare('INSERT INTO users (id, email, credits, created_at) VALUES (?, ?, ?, ?)')
      .bind(user.id, row.email, Math.max(0, +env.FREE_CREDITS || 0), now()).run();
  }
  const session = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(session), user.id, now() + 60 * DAY).run();
  const secure = baseUrl(env).startsWith('https') ? '; Secure' : '';
  return new Response(null, {
    status: 302,
    headers: { location: '/#dashboard', 'set-cookie': `oqr_session=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 86400}${secure}` }
  });
}

async function authLogout(req, env) {
  const tok = cookie(req, 'oqr_session');
  if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tok)).run();
  return json({ ok: true }, 200, { 'set-cookie': 'oqr_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
}

async function me(req, env) {
  const u = await currentUser(req, env);
  return json(u ? { email: u.email, credits: u.credits, status: u.status } : { email: null });
}

/* ------------------------------------------------------------------ codes */

const KINDS = ['url', 'links', 'contact'];
function sanitizePage(kind, page) {
  page = page && typeof page === 'object' ? page : {};
  const color = /^#[0-9a-f]{6}$/i.test(page.color || '') ? page.color : '#ff5a36';
  if (kind === 'links') {
    const links = (Array.isArray(page.links) ? page.links : []).slice(0, 20)
      .filter(l => l && l.url)
      .map(l => ({ label: clip(l.label, 80) || 'Link', url: safeLink(l.url) }))
      .filter(l => l.url);
    if (!links.length) fail(400, 'Add at least one link.');
    return { name: clip(page.name, 80), bio: clip(page.bio, 280), color, links };
  }
  const f = k => clip(page[k], 160);
  const out = { first: f('first'), last: f('last'), org: f('org'), title: f('title'), phone: f('phone'), mobile: f('mobile'), email: f('email'), website: page.website ? safeLink(page.website) : '', address: f('address'), note: clip(page.note, 400), color };
  if (!out.first && !out.last && !out.org) fail(400, 'Add a name or a company.');
  return out;
}
function safeLink(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^(mailto:|tel:)/i.test(u)) return u.slice(0, 300);
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.toString().slice(0, 2048) : ''; } catch { return ''; }
}
function codeOut(row, env) {
  return {
    id: row.id, slug: row.slug, kind: row.kind, title: row.title,
    shortUrl: `${baseUrl(env)}/${row.slug}`,
    destination: row.destination, page: row.page_json ? JSON.parse(row.page_json) : null,
    design: row.design_json ? JSON.parse(row.design_json) : null,
    scans: row.scans, createdAt: row.created_at, updatedAt: row.updated_at,
    status: row.status || 'active', blockedReason: row.blocked_reason || null
  };
}
function cleanDesign(d) {
  if (!d || typeof d !== 'object') return null;
  const s = JSON.stringify(d);
  if (s.length > 400000) fail(400, 'The saved design is too large. Use a smaller logo image.');
  return s;
}

async function listCodes(req, env) {
  const u = await requireUser(req, env);
  const { results } = await env.DB.prepare('SELECT * FROM codes WHERE user_id = ? ORDER BY created_at DESC').bind(u.id).all();
  return json({ codes: results.map(r => codeOut(r, env)), credits: u.credits });
}

async function createCode(req, env) {
  const u = await requireUser(req, env);
  assertActive(u);
  await assertCreateRate(env, u);
  const b = await body(req);
  const kind = KINDS.includes(b.kind) ? b.kind : fail(400, 'Unknown code type.');
  const destination = kind === 'url' ? cleanUrl(b.destination, env) : null;
  const pageObj = kind === 'url' ? null : sanitizePage(kind, b.page);
  await screenOrRefuse(env, u, kind, destination, pageObj);
  const page = pageObj ? JSON.stringify(pageObj) : null;
  const design = cleanDesign(b.design);
  const title = clip(b.title, 120) || (kind === 'url' ? new URL(destination).hostname : kind === 'links' ? 'Link page' : 'Contact card');
  // Spend one credit atomically; fails if the balance is 0.
  const spend = await env.DB.prepare('UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0').bind(u.id).run();
  if (!spend.meta.changes) fail(402, 'You are out of dynamic codes. Buy a pack to create more.');
  const id = crypto.randomUUID();
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = randomString(attempt < 3 ? 7 : 9);
    if (RESERVED.has(slug.toLowerCase())) continue;
    try {
      await env.DB.prepare('INSERT INTO codes (id, slug, user_id, kind, title, destination, page_json, design_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, slug, u.id, kind, title, destination, page, design, now(), now()).run();
      const row = await env.DB.prepare('SELECT * FROM codes WHERE id = ?').bind(id).first();
      return json({ code: codeOut(row, env), credits: u.credits - 1 }, 201);
    } catch (e) {
      if (!String(e.message || e).includes('UNIQUE')) {
        await env.DB.prepare('UPDATE users SET credits = credits + 1 WHERE id = ?').bind(u.id).run();
        throw e;
      }
    }
  }
  await env.DB.prepare('UPDATE users SET credits = credits + 1 WHERE id = ?').bind(u.id).run();
  fail(500, 'Could not reserve a short link. Please try again.');
}

async function ownCode(env, user, id) {
  const row = await env.DB.prepare('SELECT * FROM codes WHERE id = ? AND user_id = ?').bind(id, user.id).first();
  if (!row) fail(404, 'Code not found.');
  return row;
}

async function updateCode(req, env, id) {
  const u = await requireUser(req, env);
  assertActive(u);
  const row = await ownCode(env, u, id);
  assertEditable(row);
  const b = await body(req);
  const title = b.title !== undefined ? clip(b.title, 120) : row.title;
  const destination = row.kind === 'url' && b.destination !== undefined ? cleanUrl(b.destination, env) : row.destination;
  const pageObj = row.kind !== 'url' && b.page !== undefined ? sanitizePage(row.kind, b.page) : null;
  if (destination !== row.destination || pageObj) await screenOrRefuse(env, u, row.kind, destination, pageObj);
  const page = pageObj ? JSON.stringify(pageObj) : row.page_json;
  const design = b.design !== undefined ? cleanDesign(b.design) : row.design_json;
  await env.DB.prepare('UPDATE codes SET title = ?, destination = ?, page_json = ?, design_json = ?, updated_at = ? WHERE id = ?')
    .bind(title, destination, page, design, now(), id).run();
  return json({ code: codeOut(await env.DB.prepare('SELECT * FROM codes WHERE id = ?').bind(id).first(), env) });
}

async function deleteCode(req, env, id) {
  const u = await requireUser(req, env);
  await ownCode(env, u, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM scans WHERE code_id = ?').bind(id),
    env.DB.prepare('DELETE FROM codes WHERE id = ?').bind(id)
  ]);
  return json({ ok: true });
}

/* ------------------------------------------------------------------ analytics */

async function codeStats(req, env, id, url) {
  const u = await requireUser(req, env);
  const row = await ownCode(env, u, id);
  const days = Math.min(365, Math.max(7, +url.searchParams.get('days') || 30));
  const since = now() - days * DAY;
  const q = (sql) => env.DB.prepare(sql).bind(id, since).all().then(r => r.results);
  const [byDay, countries, devices, oses, browsers, cities, tot] = await Promise.all([
    q('SELECT day, COUNT(*) AS n, COUNT(DISTINCT visitor) AS u FROM scans WHERE code_id = ? AND ts > ? GROUP BY day ORDER BY day'),
    q('SELECT country AS k, COUNT(*) AS n FROM scans WHERE code_id = ? AND ts > ? GROUP BY country ORDER BY n DESC LIMIT 8'),
    q('SELECT device AS k, COUNT(*) AS n FROM scans WHERE code_id = ? AND ts > ? GROUP BY device ORDER BY n DESC'),
    q('SELECT os AS k, COUNT(*) AS n FROM scans WHERE code_id = ? AND ts > ? GROUP BY os ORDER BY n DESC LIMIT 6'),
    q('SELECT browser AS k, COUNT(*) AS n FROM scans WHERE code_id = ? AND ts > ? GROUP BY browser ORDER BY n DESC LIMIT 6'),
    q('SELECT city || CASE WHEN country IS NOT NULL THEN \', \' || country ELSE \'\' END AS k, COUNT(*) AS n FROM scans WHERE code_id = ? AND ts > ? AND city IS NOT NULL GROUP BY city, country ORDER BY n DESC LIMIT 8'),
    q('SELECT COUNT(*) AS n, COUNT(DISTINCT visitor) AS u FROM scans WHERE code_id = ? AND ts > ?')
  ]);
  return json({ days, allTime: row.scans, total: tot[0]?.n || 0, unique: tot[0]?.u || 0, byDay, countries, devices, oses, browsers, cities });
}

async function scansCsv(req, env, id) {
  const u = await requireUser(req, env);
  const row = await ownCode(env, u, id);
  const { results } = await env.DB.prepare('SELECT ts, country, region, city, device, os, browser, referer FROM scans WHERE code_id = ? ORDER BY ts DESC LIMIT 100000').bind(id).all();
  const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
  const lines = ['time_utc,country,region,city,device,os,browser,referrer', ...results.map(r => [new Date(r.ts).toISOString(), r.country, r.region, r.city, r.device, r.os, r.browser, r.referer].map(cell).join(','))];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="scans-${row.slug}.csv"`, 'cache-control': 'no-store' } });
}

async function exportCodes(req, env) {
  const u = await requireUser(req, env);
  const { results } = await env.DB.prepare('SELECT * FROM codes WHERE user_id = ? ORDER BY created_at').bind(u.id).all();
  const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
  const lines = ['short_url,title,type,destination,scans,created_utc,updated_utc', ...results.map(r => [`${baseUrl(env)}/${r.slug}`, r.title, r.kind, r.kind === 'url' ? r.destination : 'hosted page', r.scans, new Date(r.created_at).toISOString(), new Date(r.updated_at).toISOString()].map(cell).join(','))];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="scancarrot-codes.csv"', 'cache-control': 'no-store' } });
}

function parseUA(ua) {
  ua = ua || '';
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? 'Tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'Mobile' : 'Desktop';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return { device, os, browser };
}

/* ------------------------------------------------------------------ scans + hosted pages */

async function scan(req, env, ctx, slug, wantVcf) {
  const row = await env.DB.prepare('SELECT id, kind, title, destination, page_json, status FROM codes WHERE slug = ?').bind(slug).first();
  if (!row) return notFoundPage(env, req);
  if (row.status === 'blocked') return disabledPage(env, slug);
  const ua = req.headers.get('user-agent') || '';
  if (!wantVcf && req.method === 'GET' && !BOT_RE.test(ua)) ctx.waitUntil(logScan(req, env, row.id, ua));
  const noStore = { 'cache-control': 'no-store, max-age=0', 'x-robots-tag': 'noindex' };
  if (row.kind === 'url') return new Response(null, { status: 302, headers: { location: row.destination, ...noStore, 'referrer-policy': 'no-referrer' } });
  const page = JSON.parse(row.page_json || '{}');
  if (row.kind === 'contact' && wantVcf) {
    const name = [page.first, page.last].filter(Boolean).join(' ') || page.org || 'contact';
    return new Response(vcard(page), { headers: { 'content-type': 'text/vcard; charset=utf-8', 'content-disposition': `attachment; filename="${name.replace(/[^\w .-]/g, '') || 'contact'}.vcf"`, ...noStore } });
  }
  const html = row.kind === 'links' ? linksPage(page, env, slug) : contactPage(page, slug, env);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', ...noStore } });
}

async function logScan(req, env, codeId, ua) {
  const cf = req.cf || {};
  const ip = req.headers.get('cf-connecting-ip') || '';
  const t = now(), day = new Date(t).toISOString().slice(0, 10);
  const visitor = (await sha256(`${env.IP_SALT || 'scancarrot'}|${ip}|${ua}|${day}`)).slice(0, 20);
  const { device, os, browser } = parseUA(ua);
  let ref = req.headers.get('referer') || null;
  try { if (ref) ref = new URL(ref).hostname; } catch { ref = null; }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO scans (code_id, ts, day, country, region, city, device, os, browser, referer, visitor) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(codeId, t, day, cf.country || null, cf.region || null, cf.city || null, device, os, browser, ref, visitor),
    env.DB.prepare('UPDATE codes SET scans = scans + 1 WHERE id = ?').bind(codeId)
  ]);
}

function vcard(p) {
  const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${e(p.last)};${e(p.first)};;;`, `FN:${e([p.first, p.last].filter(Boolean).join(' ') || p.org)}`];
  if (p.org) L.push(`ORG:${e(p.org)}`);
  if (p.title) L.push(`TITLE:${e(p.title)}`);
  if (p.phone) L.push(`TEL;TYPE=WORK,VOICE:${e(p.phone)}`);
  if (p.mobile) L.push(`TEL;TYPE=CELL:${e(p.mobile)}`);
  if (p.email) L.push(`EMAIL;TYPE=INTERNET:${e(p.email)}`);
  if (p.website) L.push(`URL:${e(p.website)}`);
  if (p.address) L.push(`ADR;TYPE=WORK:;;${e(p.address)};;;;`);
  if (p.note) L.push(`NOTE:${e(p.note)}`);
  L.push('END:VCARD');
  return L.join('\r\n') + '\r\n';
}

function pageShell(title, color, inner, env, slug = '') {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
:root{--c:${color}}*{box-sizing:border-box}body{margin:0;min-height:100vh;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#f4f2ee;color:#17171a;display:flex;flex-direction:column;align-items:center}
.top{width:100%;height:140px;background:var(--c)}.card{width:min(460px,92vw);margin:-90px auto 24px;background:#fff;border-radius:22px;padding:28px 22px;box-shadow:0 10px 40px rgba(0,0,0,.08);text-align:center}
.av{width:84px;height:84px;border-radius:50%;margin:-70px auto 12px;background:var(--c);color:#fff;display:grid;place-items:center;font-size:32px;font-weight:700;border:5px solid #fff}
h1{font-size:24px;margin:0 0 4px;line-height:1.2}p{margin:0 0 18px;color:#55555c}a.b{display:block;padding:15px 18px;margin:10px 0;border-radius:14px;background:#f4f2ee;color:#17171a;text-decoration:none;font-weight:600;border:1px solid #e7e4de}a.b:hover{border-color:var(--c)}
a.p{background:var(--c);color:#fff;border-color:var(--c)}.row{display:flex;gap:12px;text-align:left;padding:12px 4px;border-top:1px solid #eee}.row span{color:#77777e;min-width:74px;font-size:14px}.row a,.row div{color:#17171a;word-break:break-word}
.ft{font-size:12px;color:#8a8a90;margin:8px 0 28px}.ft a{color:inherit}</style></head><body><div class="top"></div>${inner}<div class="ft">Made with <a href="${esc(baseUrl(env) || '/')}">${esc(env.APP_NAME || 'ScanCarrot')}</a>${slug ? ` · <a href="/report?c=${esc(slug)}">Report this page</a>` : ''}</div></body></html>`;
}
function initials(s) { return esc(String(s || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?'); }
function linksPage(p, env, slug) {
  const links = (p.links || []).map(l => `<a class="b" href="${esc(l.url)}" rel="noopener">${esc(l.label)}</a>`).join('');
  return pageShell(p.name || 'Links', p.color || '#ff5a36', `<main class="card"><div class="av">${initials(p.name)}</div><h1>${esc(p.name || 'Links')}</h1>${p.bio ? `<p>${esc(p.bio)}</p>` : '<p></p>'}${links}</main>`, env, slug);
}
function contactPage(p, slug, env) {
  const name = [p.first, p.last].filter(Boolean).join(' ') || p.org;
  const row = (k, v, href) => v ? `<div class="row"><span>${k}</span>${href ? `<a href="${esc(href)}">${esc(v)}</a>` : `<div>${esc(v)}</div>`}</div>` : '';
  const sub = [p.title, name !== p.org ? p.org : ''].filter(Boolean).join(' · ');
  const inner = `<main class="card"><div class="av">${initials(name)}</div><h1>${esc(name)}</h1><p>${esc(sub)}</p>
<a class="b p" href="/${esc(slug)}.vcf">Save contact</a>
<div style="margin-top:14px">${row('Phone', p.phone, p.phone && 'tel:' + p.phone.replace(/[^\d+]/g, ''))}${row('Mobile', p.mobile, p.mobile && 'tel:' + p.mobile.replace(/[^\d+]/g, ''))}${row('Email', p.email, p.email && 'mailto:' + p.email)}${row('Website', p.website && p.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), p.website)}${row('Address', p.address, p.address && 'https://maps.google.com/?q=' + encodeURIComponent(p.address))}${row('Note', p.note)}</div></main>`;
  return pageShell(name || 'Contact', p.color || '#ff5a36', inner, env, slug);
}
async function notFoundPage(env, req) {
  if (env.ASSETS && req) {
    try {
      const r = await env.ASSETS.fetch(new URL('/404', req.url));
      if (r.ok) return new Response(r.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    } catch { /* fall through */ }
  }
  return new Response(pageShell('Code not found', '#2a2a30', `<main class="card"><div class="av">?</div><h1>This code isn't active</h1><p>The link may have been mistyped, or its owner deleted it.</p><a class="b p" href="/">Make your own QR code</a></main>`, env), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/* ------------------------------------------------------------------ payments (Stripe Checkout, one-time) */

async function stripe(env, path, params, method = 'POST') {
  const r = await fetch('https://api.stripe.com/v1/' + path + (method === 'GET' && params ? '?' + new URLSearchParams(params) : ''), {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? new URLSearchParams(params) : undefined
  });
  const data = await r.json();
  if (!r.ok) {
    console.error('Stripe', r.status, JSON.stringify(data));
    const e = data.error || {};
    if (r.status === 401 || e.type === 'authentication_error') fail(502, 'Payments are not set up correctly yet: Stripe rejected the secret key (it should start with sk_test_ or sk_live_).');
    fail(502, 'Payment provider error' + (e.message ? ': ' + String(e.message).slice(0, 200) : '. Please try again.'));
  }
  return data;
}

async function checkout(req, env) {
  const u = await requireUser(req, env);
  assertActive(u);
  if (!env.STRIPE_SECRET_KEY) fail(503, 'Payments are not configured yet.');
  const { pack: packId } = await body(req);
  const pack = packs(env).find(p => p.id === packId) || fail(400, 'Unknown pack.');
  const base = baseUrl(env);
  const s = await stripe(env, 'checkout/sessions', {
    mode: 'payment',
    customer_email: u.email,
    client_reference_id: u.id,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': env.CURRENCY || 'usd',
    'line_items[0][price_data][unit_amount]': String(pack.price),
    'line_items[0][price_data][product_data][name]': `${env.APP_NAME || 'ScanCarrot'} ${pack.name} (${pack.credits} dynamic QR code${pack.credits > 1 ? 's' : ''})`,
    'line_items[0][price_data][product_data][description]': 'One-time purchase. Codes never expire. No subscription.',
    // Stripe tax category (required by Managed Payments): Software as a service, business use
    'line_items[0][price_data][product_data][tax_code]': env.STRIPE_TAX_CODE || 'txcd_10103001',
    'metadata[user_id]': u.id, 'metadata[pack]': pack.id, 'metadata[credits]': String(pack.credits),
    success_url: `${base}/?paid={CHECKOUT_SESSION_ID}#dashboard`,
    cancel_url: `${base}/#pricing`
  });
  return json({ url: s.url });
}

async function fulfil(env, s) {
  if (s.payment_status !== 'paid' || !s.metadata || !s.metadata.user_id) return false;
  const credits = parseInt(s.metadata.credits, 10);
  if (!(credits > 0)) return false;
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO payments (session_id, user_id, pack, credits, amount, currency, applied, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
      .bind(s.id, s.metadata.user_id, s.metadata.pack || '', credits, s.amount_total || 0, s.currency || '', now()),
    env.DB.prepare('UPDATE users SET credits = credits + ? WHERE id = ? AND EXISTS (SELECT 1 FROM payments WHERE session_id = ? AND applied = 0)')
      .bind(credits, s.metadata.user_id, s.id),
    env.DB.prepare('UPDATE payments SET applied = 1 WHERE session_id = ?').bind(s.id)
  ]);
  return true;
}

// Called when the buyer lands back on the site, so credits show up even if the webhook is slow.
async function checkoutConfirm(req, env, url) {
  const u = await requireUser(req, env);
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_[\w]+$/.test(id) || !env.STRIPE_SECRET_KEY) fail(400, 'Unknown payment.');
  const s = await stripe(env, 'checkout/sessions/' + id, null, 'GET');
  if (s.metadata?.user_id !== u.id) fail(403, 'This payment belongs to another account.');
  await fulfil(env, s);
  const fresh = await env.DB.prepare('SELECT credits FROM users WHERE id = ?').bind(u.id).first();
  return json({ paid: s.payment_status === 'paid', credits: fresh.credits });
}

async function stripeWebhook(req, env) {
  const raw = await req.text();
  const sig = req.headers.get('stripe-signature') || '';
  if (!(await verifyStripe(raw, sig, env.STRIPE_WEBHOOK_SECRET))) return json({ error: 'Bad signature' }, 400);
  const evt = JSON.parse(raw);
  if (evt.type === 'checkout.session.completed' || evt.type === 'checkout.session.async_payment_succeeded') await fulfil(env, evt.data.object);
  return json({ received: true });
}

export async function verifyStripe(payload, header, secret, toleranceSec = 300) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map(kv => kv.split('=')).filter(x => x.length === 2).map(([k, v]) => [k.trim(), v]));
  const sigs = header.split(',').filter(x => x.trim().startsWith('v1=')).map(x => x.trim().slice(3));
  const t = parts.t;
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - +t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  const hex = [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
  return sigs.some(s => timingSafeEqual(s, hex));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
