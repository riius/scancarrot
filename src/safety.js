import { statsOverview } from './stats.js';
// ScanCarrot safety: link screening, reports, auto-blocking, alerts, daily rescans and a small admin page.
//
// Settings (wrangler.toml [vars] or secrets):
//   WEB_RISK_API_KEY   secret. Google Web Risk key: checks links against Google's phishing/malware lists.
//   ADMIN_EMAIL        where alerts go (uses the same Resend setup as sign-in emails).
//   ALERT_WEBHOOK_URL  secret, optional. Slack or Discord incoming webhook for instant alerts.
//   ADMIN_TOKEN        secret. Password for /admin. If unset, the admin page is switched off.
//   BLOCKED_DOMAINS    comma list of domains you never allow (subdomains included).
//   REPORT_THRESHOLD   distinct reports within 14 days that switch a code off pending review (default 3).
//   STRIKES_TO_LOCK    flagged links an account may submit before it is locked (default 2).
//   DAILY_RECHECKS     codes re-checked by the daily job (default 2000, about 60,000 a month).

const DAY = 86400000;
const THREATS = ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE'];
const now = () => Date.now();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const base = env => String(env.BASE_URL || '').replace(/\/$/, '');
const num = (v, d) => { const n = parseInt(v, 10); return n > 0 ? n : d; };

class SafetyError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- link screening ---------- */
function blocklist(env) {
  return String(env.BLOCKED_DOMAINS || '').split(',').map(s => s.trim().toLowerCase().replace(/^\*\./, '')).filter(Boolean);
}
// Every address a code can send someone to, so nothing reachable skips screening:
// the main destination, link-page buttons, a contact's website, scheduled
// destinations and the "after it ends" link.
export function urlsOf(kind, destination, page, rules) {
  const out = [];
  if (kind === 'url' && destination) out.push(destination);
  if (page && kind === 'links') (page.links || []).forEach(l => l && /^https?:/i.test(l.url) && out.push(l.url));
  if (page && kind === 'contact' && /^https?:/i.test(page.website || '')) out.push(page.website);
  if (rules && typeof rules === 'object') {
    (Array.isArray(rules.schedule) ? rules.schedule : []).forEach(r => r && /^https?:/i.test(r.url || '') && out.push(r.url));
    if (rules.ended && /^https?:/i.test(rules.ended.url || '')) out.push(rules.ended.url);
  }
  return [...new Set(out)];
}
export function rulesOf(row) {
  try { return row && row.rules_json ? JSON.parse(row.rules_json) : null; } catch { return null; }
}
export async function checkUrl(env, url) {
  let host = '';
  try { host = new URL(url).hostname.toLowerCase(); } catch { return { flagged: false }; }
  const hit = blocklist(env).find(d => host === d || host.endsWith('.' + d));
  if (hit) return { flagged: true, source: 'blocklist', reason: `domain ${hit} is on your block list`, url };
  if (!env.WEB_RISK_API_KEY) return { flagged: false };
  try {
    const q = THREATS.map(t => 'threatTypes=' + t).join('&');
    const r = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${q}&uri=${encodeURIComponent(url)}&key=${encodeURIComponent(env.WEB_RISK_API_KEY)}`);
    if (!r.ok) { console.error('Web Risk', r.status, await r.text()); return { flagged: false, error: true }; }
    const j = await r.json();
    const types = (j.threat && j.threat.threatTypes) || [];
    if (types.length) return { flagged: true, source: 'web-risk', reason: 'Google Web Risk lists it as ' + types.map(t => t.toLowerCase().replace(/_/g, ' ')).join(', '), url };
  } catch (e) { console.error('Web Risk error', e); return { flagged: false, error: true }; }
  return { flagged: false };
}
// First flagged link, or { error: true } if a check could not run, or null if all clean.
async function firstFlag(env, urls) {
  let err = false;
  for (const u of urls) { const r = await checkUrl(env, u); if (r.flagged) return r; if (r.error) err = true; }
  return err ? { flagged: false, error: true } : null;
}

/* ---------- alerts ---------- */
async function sendEmail(env, to, subject, html, text) {
  if (!env.RESEND_API_KEY || !to) return;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.FROM_EMAIL, to: [to], subject, html, text })
  });
  if (!r.ok) console.error('Alert email failed', r.status, await r.text());
}
export async function alertAdmin(env, subject, lines) {
  const name = env.APP_NAME || 'ScanCarrot';
  const text = `${subject}\n\n${lines.join('\n')}\n\nReview: ${base(env)}/admin`;
  const jobs = [];
  if (env.ADMIN_EMAIL) jobs.push(sendEmail(env, env.ADMIN_EMAIL, `[${name}] ${subject}`,
    `<div style="font-family:Arial,sans-serif;max-width:560px;padding:20px"><h2 style="margin:0 0 12px">${esc(subject)}</h2>${lines.map(l => `<p style="margin:0 0 8px">${esc(l)}</p>`).join('')}<p><a href="${esc(base(env))}/admin" style="display:inline-block;background:#111214;color:#fff;padding:10px 16px;border-radius:999px;text-decoration:none">Open the review page</a></p></div>`, text));
  if (env.ALERT_WEBHOOK_URL) jobs.push(fetch(env.ALERT_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text.slice(0, 1900) }) }).catch(e => console.error('Webhook failed', e)));
  await Promise.all(jobs);
}
async function logEvent(env, kind, { codeId = null, userId = null, detail = '' } = {}) {
  await env.DB.prepare('INSERT INTO abuse_events (kind, code_id, user_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').bind(kind, codeId, userId, String(detail).slice(0, 1000), now()).run();
}

/* ---------- actions ---------- */
export async function blockCode(env, code, reason, { tellOwner = true } = {}) {
  await env.DB.prepare("UPDATE codes SET status = 'blocked', blocked_reason = ?, updated_at = ? WHERE id = ?").bind(reason, now(), code.id).run();
  await logEvent(env, 'code_blocked', { codeId: code.id, userId: code.user_id, detail: reason });
  if (tellOwner) {
    const owner = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(code.user_id).first();
    if (owner) await sendEmail(env, owner.email, `Your QR code ${base(env)}/${code.slug} was switched off`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;padding:20px"><p>We switched off your dynamic QR code <b>${esc(base(env))}/${esc(code.slug)}</b> because ${esc(reason)}.</p><p>If you believe this is a mistake, reply to this email and we will review it quickly.</p></div>`,
      `We switched off your dynamic QR code ${base(env)}/${code.slug} because ${reason}. If you believe this is a mistake, reply to this email and we will review it.`);
  }
}
export async function lockUser(env, userId, reason) {
  await env.DB.prepare("UPDATE users SET status = 'locked', locked_reason = ? WHERE id = ?").bind(reason, userId).run();
  await logEvent(env, 'user_locked', { userId, detail: reason });
}

/* ---------- hooks used by the main worker ---------- */
export function assertActive(user) {
  if (user.status === 'locked') throw new SafetyError(403, 'Your account is on hold while we review it. If you think this is a mistake, reply to any email from us.');
}
export function assertEditable(row) {
  if (row.status === 'blocked') throw new SafetyError(403, 'This code was switched off for safety and cannot be edited. Reply to our email if you think this is a mistake.');
}
// Screen links before saving. Flagged links are refused; repeat offenders are locked.
export async function screenOrRefuse(env, user, kind, destination, page, rules) {
  return screenList(env, user, urlsOf(kind, destination, page, rules));
}
// Screen a list of addresses (used directly by bulk creation).
export async function screenList(env, user, urls) {
  const flag = await firstFlag(env, urls);
  if (!flag || !flag.flagged) return; // fail open if the checker is down
  await logEvent(env, 'link_refused', { userId: user.id, detail: `${flag.url} (${flag.reason})` });
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM abuse_events WHERE user_id = ? AND kind = 'link_refused' AND created_at > ?").bind(user.id, now() - 30 * DAY).first();
  const locked = n >= num(env.STRIKES_TO_LOCK, 2);
  if (locked) await lockUser(env, user.id, `submitted ${n} flagged links`);
  await alertAdmin(env, locked ? 'Account locked for flagged links' : 'Flagged link refused', [
    `Account: ${user.email}`, `Link: ${flag.url}`, `Why: ${flag.reason}`, locked ? `The account is now locked after ${n} flagged links in 30 days.` : `Strike ${n} of ${num(env.STRIKES_TO_LOCK, 2)} before the account locks.`
  ]);
  throw new SafetyError(400, 'That link was flagged as potentially unsafe (phishing, malware or a scam), so it can\'t be used. If you think this is wrong, contact support.');
}
// Rate limit code creation. Bulk creation passes how many it is about to make,
// with a higher hourly ceiling, so a 50-code sheet is not refused.
export async function assertCreateRate(env, user, adding = 1) {
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM codes WHERE user_id = ? AND created_at > ?').bind(user.id, now() - 3600000).first();
  const cap = adding > 1 ? 250 : 30;
  if (n + adding > cap) throw new SafetyError(429, 'You have created a lot of codes in the last hour. Please wait a little and try again.');
}

/* ---------- public reports ---------- */
const REASONS = { phishing: 'Phishing or fake login page', scam: 'Scam or fraud', malware: 'Malware or unwanted download', other: 'Something else' };
export async function handleReport(req, env) {
  let b; try { b = await req.json(); } catch { throw new SafetyError(400, 'Expected JSON.'); }
  const raw = String(b.code || '').trim();
  const m = raw.match(/([A-Za-z0-9]{5,12})\/?(?:\.vcf)?\s*$/);
  if (!m) throw new SafetyError(400, 'Paste the link the QR code opened, for example ' + base(env) + '/Ab3xK9q.');
  const code = await env.DB.prepare('SELECT * FROM codes WHERE slug = ?').bind(m[1]).first();
  if (!code) throw new SafetyError(404, 'We could not find that code. Check the link and try again.');
  const reason = REASONS[b.reason] ? b.reason : 'other';
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || '';
  const day = new Date().toISOString().slice(0, 10);
  const reporter = (await sha(`${env.IP_SALT || 'scancarrot'}|report|${ip}|${day}`)).slice(0, 24);
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter = ? AND created_at > ?').bind(reporter, now() - DAY).first();
  if (today.n >= 10) throw new SafetyError(429, 'Thanks, we have your reports. Please try again tomorrow.');
  const dupe = await env.DB.prepare('SELECT 1 FROM reports WHERE reporter = ? AND code_id = ?').bind(reporter, code.id).first();
  if (dupe) return { ok: true, duplicate: true };
  await env.DB.prepare('INSERT INTO reports (code_id, reason, details, contact, reporter, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(code.id, reason, String(b.details || '').slice(0, 1000), String(b.contact || '').slice(0, 200), reporter, now()).run();
  const { n } = await env.DB.prepare('SELECT COUNT(DISTINCT reporter) AS n FROM reports WHERE code_id = ? AND created_at > ? AND dismissed = 0').bind(code.id, now() - 14 * DAY).first();
  const threshold = num(env.REPORT_THRESHOLD, 3);
  let blocked = false;
  if (code.status !== 'blocked' && n >= threshold) { await blockCode(env, code, `it was reported ${n} times as unsafe`); blocked = true; }
  const owner = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(code.user_id).first();
  await alertAdmin(env, blocked ? `Code switched off after ${n} reports` : `New report (${n} of ${threshold})`, [
    `Code: ${base(env)}/${code.slug}  (${code.title})`, `Owner: ${owner ? owner.email : 'unknown'}`, `Opens: ${code.destination || 'hosted ' + code.kind + ' page'}`,
    `Reason: ${REASONS[reason]}`, b.details ? `Details: ${String(b.details).slice(0, 400)}` : '', b.contact ? `Reporter contact: ${String(b.contact).slice(0, 200)}` : ''
  ].filter(Boolean));
  return { ok: true };
}
async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- daily re-check ---------- */
export async function rescan(env) {
  if (!env.WEB_RISK_API_KEY && !blocklist(env).length) return { checked: 0, blocked: 0 };
  const limit = num(env.DAILY_RECHECKS, 2000);
  // Only codes not checked in the last 20 hours, oldest first
  const { results } = await env.DB.prepare("SELECT * FROM codes WHERE status = 'active' AND COALESCE(checked_at, 0) < ? ORDER BY COALESCE(checked_at, 0) ASC LIMIT ?").bind(now() - 20 * 3600000, limit).all();
  let blocked = 0, checked = 0;
  for (const code of results) {
    const page = code.page_json ? JSON.parse(code.page_json) : null;
    const flag = await firstFlag(env, urlsOf(code.kind, code.destination, page, rulesOf(code)));
    if (flag && flag.error) break; // checker unavailable or request limit reached: try again next run
    checked++;
    await env.DB.prepare('UPDATE codes SET checked_at = ? WHERE id = ?').bind(now(), code.id).run();
    if (!flag) continue;
    blocked++;
    await blockCode(env, code, `its destination was flagged: ${flag.reason}`);
    await lockUser(env, code.user_id, `code ${code.slug} pointed at a flagged link`);
    const owner = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(code.user_id).first();
    await alertAdmin(env, 'Daily check switched off a code', [`Code: ${base(env)}/${code.slug}`, `Owner: ${owner ? owner.email : 'unknown'} (account locked)`, `Link: ${flag.url}`, `Why: ${flag.reason}`]);
  }
  return { checked, blocked };
}

// For hosts without cron (Cloudflare Pages): a small batch at most every 10 minutes,
// started in the background by ordinary visits. Stays under the free plan's request limits.
export async function rescanTick(env) {
  if (!env.WEB_RISK_API_KEY && !blocklist(env).length) return;
  const last = await env.DB.prepare("SELECT MAX(created_at) AS t FROM abuse_events WHERE kind = 'rescan_tick'").first();
  if (last && last.t && now() - last.t < 600000) return;
  await env.DB.prepare("DELETE FROM abuse_events WHERE kind = 'rescan_tick'").run();
  await logEvent(env, 'rescan_tick');
  await rescan({ ...env, DAILY_RECHECKS: '25' });
}

/* ---------- pages ---------- */
const shell = (env, title, inner, extraHead = '') => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>${extraHead}
<style>*{box-sizing:border-box}body{margin:0;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#f1f2f4;color:#111214}main{max-width:860px;margin:0 auto;padding:48px 20px}h1{font-size:32px;line-height:1.1;letter-spacing:-.02em;margin:0 0 12px}p{color:#5d6169}a{color:#111214}label{display:block;font-size:14px;font-weight:600;margin:16px 0 6px}input,select,textarea{width:100%;font:16px inherit;padding:12px 14px;border:1.5px solid #dfe1e5;border-radius:10px;background:#fff;font-family:inherit}textarea{min-height:110px}button{margin-top:18px;min-height:46px;padding:0 22px;border-radius:999px;border:0;background:#111214;color:#fff;font:600 15px inherit;font-family:inherit;cursor:pointer}button:hover{background:#ff4a1c}.card{background:#fff;border-radius:14px;padding:24px;box-shadow:0 12px 30px -12px rgba(17,18,20,.14)}.msg{margin-top:14px;font-weight:600}.warn{background:#fdecea;color:#8f1b11;border-radius:12px;padding:14px 16px}.small{font-size:13px}table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:8px 6px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}th{color:#5d6169;font-weight:600}td button{margin:0 4px 4px 0;min-height:32px;padding:0 12px;font-size:13px}code{font-size:13px;word-break:break-all}</style></head><body><main>${inner}<p class="small"><a href="${esc(base(env) || '/')}">${esc(env.APP_NAME || 'ScanCarrot')}</a></p></main></body></html>`;

export function disabledPage(env, slug) {
  return new Response(shell(env, 'This QR code is switched off', `<div class="card"><h1>This QR code has been switched off</h1><p class="warn">It was reported or flagged as potentially unsafe, so we stopped it from opening. Don't enter passwords or payment details on any page it led to.</p><p>If you own this code and think this is a mistake, reply to the email we sent you.</p><p class="small">Code: <code>${esc(base(env))}/${esc(slug)}</code></p></div>`),
    { status: 410, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

export function reportPage(env, url) {
  const pre = String(url.searchParams.get('c') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  const inner = `<h1>Report a suspicious QR code</h1><p>Scanned a ${esc(env.APP_NAME || 'ScanCarrot')} code that led to a scam, a fake login page or something harmful? Tell us and we will look at it. Codes reported by several people are switched off automatically while we review them.</p>
<form class="card" id="f"><label for="code">Link the code opened</label><input id="code" name="code" required placeholder="${esc(base(env))}/Ab3xK9q" value="${pre ? esc(base(env) + '/' + pre) : ''}">
<label for="reason">What is wrong?</label><select id="reason" name="reason"><option value="phishing">${REASONS.phishing}</option><option value="scam">${REASONS.scam}</option><option value="malware">${REASONS.malware}</option><option value="other">${REASONS.other}</option></select>
<label for="details">Details (optional)</label><textarea id="details" name="details" maxlength="1000" placeholder="Where you found the code and what happened"></textarea>
<label for="contact">Your email (optional, only if you want a reply)</label><input id="contact" name="contact" type="email" maxlength="200">
<button type="submit">Send report</button><p class="msg" id="msg" role="status"></p></form>
<script>document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,m=document.getElementById('msg'),b=f.querySelector('button');b.disabled=true;m.textContent='Sending...';try{const r=await fetch('/api/report',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const j=await r.json();m.textContent=r.ok?'Thank you. We have your report and will review it.':(j.error||'Something went wrong.');if(r.ok)f.reset()}catch{m.textContent='Could not send. Please try again.'}b.disabled=false})</script>`;
  return new Response(shell(env, 'Report a suspicious QR code', inner), { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/* ---------- admin ---------- */
function adminOk(req, env) {
  const h = req.headers.get('authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!env.ADMIN_TOKEN || !t || t.length !== env.ADMIN_TOKEN.length) return false;
  let r = 0; for (let i = 0; i < t.length; i++) r |= t.charCodeAt(i) ^ env.ADMIN_TOKEN.charCodeAt(i);
  return r === 0;
}
export async function adminApi(req, env, path) {
  if (!env.ADMIN_TOKEN) throw new SafetyError(404, 'Not found');
  if (!adminOk(req, env)) throw new SafetyError(401, 'Wrong admin password.');
  if (path === '/api/admin/overview' && req.method === 'GET') {
    const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results);
    const [reports, blocked, locked, events] = await Promise.all([
      q("SELECT r.id, r.reason, r.details, r.contact, r.created_at, c.slug, c.title, c.status, c.destination, c.kind, u.email AS owner FROM reports r JOIN codes c ON c.id = r.code_id JOIN users u ON u.id = c.user_id WHERE r.dismissed = 0 ORDER BY r.created_at DESC LIMIT 100"),
      q("SELECT c.slug, c.title, c.destination, c.kind, c.blocked_reason, c.updated_at, u.email AS owner FROM codes c JOIN users u ON u.id = c.user_id WHERE c.status = 'blocked' ORDER BY c.updated_at DESC LIMIT 100"),
      q("SELECT email, locked_reason, created_at FROM users WHERE status = 'locked' ORDER BY created_at DESC LIMIT 100"),
      q("SELECT e.kind, e.detail, e.created_at, u.email FROM abuse_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.kind != 'rescan_tick' ORDER BY e.created_at DESC LIMIT 50")
    ]);
    const traffic = await statsOverview(env, 14).catch(e => { console.error('stats', e); return null; });
    return { reports, blocked, locked, events, traffic };
  }
  if (path === '/api/admin/action' && req.method === 'POST') {
    const b = await req.json();
    if (b.action === 'block' || b.action === 'unblock') {
      const code = await env.DB.prepare('SELECT * FROM codes WHERE slug = ?').bind(String(b.slug || '')).first();
      if (!code) throw new SafetyError(404, 'Code not found.');
      if (b.action === 'block') await blockCode(env, code, 'it was reviewed and found to be unsafe');
      else {
        await env.DB.prepare("UPDATE codes SET status = 'active', blocked_reason = NULL, checked_at = ? WHERE id = ?").bind(now(), code.id).run();
        await env.DB.prepare('UPDATE reports SET dismissed = 1 WHERE code_id = ?').bind(code.id).run();
        await logEvent(env, 'code_unblocked', { codeId: code.id, userId: code.user_id, detail: 'by admin' });
      }
      return { ok: true };
    }
    if (b.action === 'lock' || b.action === 'unlock') {
      const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(String(b.email || '').toLowerCase()).first();
      if (!u) throw new SafetyError(404, 'Account not found.');
      if (b.action === 'lock') await lockUser(env, u.id, 'locked by admin');
      else { await env.DB.prepare("UPDATE users SET status = 'active', locked_reason = NULL WHERE id = ?").bind(u.id).run(); await logEvent(env, 'user_unlocked', { userId: u.id, detail: 'by admin' }); }
      return { ok: true };
    }
    if (b.action === 'dismiss') { await env.DB.prepare('UPDATE reports SET dismissed = 1 WHERE id = ?').bind(+b.id || 0).run(); return { ok: true }; }
    throw new SafetyError(400, 'Unknown action.');
  }
  throw new SafetyError(404, 'Not found');
}
export function adminPage(env) {
  if (!env.ADMIN_TOKEN) return null;
  const inner = `<h1>Safety review</h1><p>Reports, switched-off codes and locked accounts. Your admin password is the <code>ADMIN_TOKEN</code> secret.</p>
<form class="card" id="login"><label for="t">Admin password</label><input id="t" type="password" autocomplete="current-password" required><button>Open</button><p class="msg" id="lm"></p></form>
<div id="app" hidden></div>
<script>
const $=s=>document.querySelector(s),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let T=sessionStorage.getItem('sc-admin')||'';
const api=(p,o={})=>fetch(p,{...o,headers:{'content-type':'application/json',authorization:'Bearer '+T}}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);return j});
const when=t=>new Date(t).toLocaleString();
async function load(){const d=await api('/api/admin/overview');$('#login').hidden=true;const a=$('#app');a.hidden=false;
const T=d.traffic;let tr='';
if(T){const tot=k=>T.daily.reduce((x,y)=>x+y[k],0),mx=Math.max(1,...T.daily.map(x=>x.visitors));
const list=(t,rows,emp)=>'<div class="card"><h3 style="margin:0 0 8px;font-size:15px">'+t+'</h3><table>'+(rows.length?rows.map(r=>'<tr><td>'+e(r.key||'(home)')+'</td><td style="text-align:right"><b>'+r.n+'</b></td></tr>').join(''):'<tr><td class="small">'+emp+'</td></tr>')+'</table></div>';
tr='<h2>Traffic, last '+T.days+' days</h2><div class="card"><p style="margin:0 0 4px;color:#111214;font-size:20px"><b>'+tot('visitors')+'</b> real visitors &middot; <b>'+tot('views')+'</b> page views &middot; <b>'+tot('static')+'</b> free static downloads</p><p class="small" style="margin:0 0 14px">'+T.signups+' new sign-ups &middot; '+T.dynamicCodes+' dynamic codes created &middot; '+T.payments+' payments ($'+(T.revenueCents/100).toFixed(2)+')</p><div style="display:flex;align-items:flex-end;gap:4px;height:90px">'+T.daily.map(x=>'<div title="'+x.day+': '+x.visitors+' visitors, '+x.views+' views" style="flex:1;background:#ff4a1c;border-radius:4px 4px 0 0;height:'+Math.max(2,Math.round(x.visitors/mx*90))+'px"></div>').join('')+'</div><p class="small" style="display:flex;justify-content:space-between;margin:6px 0 0"><span>'+T.daily[0].day+'</span><span>today</span></p></div>'
+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:14px">'+list('Top pages',T.pages,'No visits yet')+list('Where visitors came from',T.sources,'No visits yet')+list('Free static codes, by type',T.staticKinds,'No static downloads yet')+list('Static downloads, by format',T.staticFormats,'No static downloads yet')+list('Countries',T.countries,'No visits yet')+list('Devices',T.devices,'No visits yet')+'</div>';}
a.innerHTML=tr+'<h2>Open reports ('+d.reports.length+')</h2><div class="card"><table><tr><th>Code</th><th>Report</th><th></th></tr>'+(d.reports.map(r=>'<tr><td><code>/'+e(r.slug)+'</code><br>'+e(r.title)+'<br><span class="small">'+e(r.destination||('hosted '+r.kind))+'</span><br><span class="small">owner '+e(r.owner)+'</span></td><td><b>'+e(r.reason)+'</b> '+(r.status==='blocked'?'(code off)':'')+'<br>'+e(r.details)+'<br><span class="small">'+when(r.created_at)+(r.contact?' · '+e(r.contact):'')+'</span></td><td><button data-a="block" data-slug="'+e(r.slug)+'">Switch off</button><button data-a="dismiss" data-id="'+r.id+'">Dismiss</button><button data-a="lock" data-email="'+e(r.owner)+'">Lock owner</button></td></tr>').join('')||'<tr><td colspan=3>Nothing to review.</td></tr>')+'</table></div>'
+'<h2>Switched-off codes</h2><div class="card"><table>'+(d.blocked.map(c=>'<tr><td><code>/'+e(c.slug)+'</code> '+e(c.title)+'<br><span class="small">'+e(c.destination||'')+'</span></td><td>'+e(c.blocked_reason)+'<br><span class="small">'+e(c.owner)+'</span></td><td><button data-a="unblock" data-slug="'+e(c.slug)+'">Turn back on</button></td></tr>').join('')||'<tr><td>None.</td></tr>')+'</table></div>'
+'<h2>Locked accounts</h2><div class="card"><table>'+(d.locked.map(u=>'<tr><td>'+e(u.email)+'</td><td>'+e(u.locked_reason)+'</td><td><button data-a="unlock" data-email="'+e(u.email)+'">Unlock</button></td></tr>').join('')||'<tr><td>None.</td></tr>')+'</table></div>'
+'<h2>Recent activity</h2><div class="card"><table>'+d.events.map(v=>'<tr><td class="small">'+when(v.created_at)+'</td><td>'+e(v.kind.replace(/_/g,' '))+'</td><td class="small">'+e(v.email||'')+' '+e(v.detail)+'</td></tr>').join('')+'</table></div>';}
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-a]');if(!b)return;b.disabled=true;try{await api('/api/admin/action',{method:'POST',body:JSON.stringify({action:b.dataset.a,slug:b.dataset.slug,email:b.dataset.email,id:b.dataset.id})});await load()}catch(x){alertBox(x.message)}b.disabled=false});
function alertBox(m){$('#lm').textContent=m}
$('#login').addEventListener('submit',async ev=>{ev.preventDefault();T=$('#t').value;try{await load();sessionStorage.setItem('sc-admin',T)}catch(x){$('#lm').textContent=x.message}});
if(T)load().catch(()=>{sessionStorage.removeItem('sc-admin')});
</script>`;
  return new Response(shell(env, 'Safety review', inner), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
export { SafetyError };
