// Safety tests. Needs `wrangler dev --test-scheduled` with .dev.vars:
// BLOCKED_DOMAINS=evil.test ADMIN_TOKEN=admintest REPORT_THRESHOLD=2 DEV_MODE=true
import { execSync } from 'node:child_process';
const B = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, failed = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { failed++; console.log('  ✗', m); } };
function client() {
  let cookie = '';
  const req = async (method, path, body, extra = {}) => {
    const r = await fetch(B + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie, ...extra }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc && sc.startsWith('oqr_session=')) cookie = sc.split(';')[0];
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { s: r.status, j, h: r.headers };
  };
  req.signIn = async email => { const a = await req('POST', '/api/auth/request', { email }); const u = new URL(a.j.devLink); await req('GET', u.pathname + u.search); };
  return req;
}
const sql = q => JSON.parse(execSync(`npx wrangler d1 execute scancarrot --local --json --command "${q}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
const stamp = Date.now();

console.log('flagged links + account lock');
const A = client(); await A.signIn(`a${stamp}@example.com`);
await fetch(B + '/api/stripe/webhook'); // warm
sql(`UPDATE users SET credits = 5 WHERE email = 'a${stamp}@example.com'`);
let r = await A('POST', '/api/codes', { kind: 'url', destination: 'https://login.evil.test/bank' });
ok(r.s === 400 && /potentially unsafe/.test(r.j.error), 'blocked-domain link refused');
r = await A('POST', '/api/codes', { kind: 'links', page: { name: 'x', links: [{ label: 'a', url: 'https://ok.example.com' }, { label: 'b', url: 'evil.test/x' }] } });
ok(r.s === 400, 'flagged link inside a link page refused (strike 2)');
r = await A('GET', '/api/me');
ok(r.j.status === 'locked', 'account locked after 2 strikes');
r = await A('POST', '/api/codes', { kind: 'url', destination: 'https://example.com' });
ok(r.s === 403 && /on hold/.test(r.j.error), 'locked account cannot create codes');
ok(sql(`SELECT credits FROM users WHERE email = 'a${stamp}@example.com'`)[0].credits === 5, 'no credits spent on refused links');

console.log('reports');
const Bc = client(); await Bc.signIn(`b${stamp}@example.com`);
r = await Bc('POST', '/api/codes', { kind: 'url', destination: 'https://example.com/menu' });
const slug = r.j.code.slug;
ok(r.s === 201, 'clean link accepted');
ok((await fetch(`${B}/report?c=${slug}`)).status === 200, 'report page loads');
const rep = (ip, extra = {}) => fetch(B + '/api/report', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ code: `${B}/${slug}`, reason: 'phishing', details: 'fake bank login', ...extra }) }).then(x => x.json().then(j => ({ s: x.status, j })));
ok((await rep('1.1.1.1')).s === 200, 'first report accepted');
ok((await rep('1.1.1.1')).j.duplicate, 'same person reporting twice counts once');
let s1 = await fetch(`${B}/${slug}`, { redirect: 'manual' });
ok(s1.status === 302, 'code still live after 1 report');
await rep('2.2.2.2');
s1 = await fetch(`${B}/${slug}`, { redirect: 'manual' });
ok(s1.status === 410 && /switched off/.test(await s1.text()), 'code switched off after 2 distinct reports');
r = await Bc('GET', '/api/codes');
ok(r.j.codes[0].status === 'blocked' && r.j.codes[0].blockedReason, 'owner sees it as switched off');
r = await Bc('PATCH', `/api/codes/${r.j.codes[0].id}`, { destination: 'https://example.org' });
ok(r.s === 403, 'switched-off code cannot be edited');
ok([400, 404].includes((await rep('3.3.3.3', { code: 'not a code!' })).s) && (await rep('3.3.3.4', { code: 'zzzzzzzz' })).s === 404, 'bad or unknown codes rejected');

console.log('admin');
ok((await fetch(B + '/api/admin/overview')).status === 401, 'admin API needs the password');
ok((await fetch(B + '/api/admin/overview', { headers: { authorization: 'Bearer wrong' } })).status === 401, 'wrong password refused');
const adm = (path, body) => fetch(B + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer admintest' }, body: body ? JSON.stringify(body) : undefined }).then(x => x.json().then(j => ({ s: x.status, j })));
r = await adm('/api/admin/overview');
ok(r.s === 200 && r.j.reports.length >= 2 && r.j.blocked.some(c => c.slug === slug) && r.j.locked.some(u => u.email === `a${stamp}@example.com`), 'overview lists reports, switched-off codes and locked accounts');
ok((await fetch(B + '/admin')).status === 200, 'admin page loads');
await adm('/api/admin/action', { action: 'unblock', slug });
ok((await fetch(`${B}/${slug}`, { redirect: 'manual' })).status === 302, 'admin can turn a code back on');
await adm('/api/admin/action', { action: 'unlock', email: `a${stamp}@example.com` });
ok((await A('POST', '/api/codes', { kind: 'url', destination: 'https://example.com' })).s === 201, 'admin can unlock an account');

console.log('daily re-check');
const Cc = client(); await Cc.signIn(`c${stamp}@example.com`);
r = await Cc('POST', '/api/codes', { kind: 'url', destination: 'https://fine.example.com' });
const cslug = r.j.code.slug;
sql(`UPDATE codes SET destination = 'https://evil.test/now-bad' WHERE slug = '${cslug}'`);
await fetch(B + '/__scheduled?cron=23+7+*+*+*');
await new Promise(x => setTimeout(x, 1500));
ok((await fetch(`${B}/${cslug}`, { redirect: 'manual' })).status === 410, 'daily check switches off a code whose link went bad');
ok((await Cc('GET', '/api/me')).j.status === 'locked', 'and locks its owner');

console.log('hosted pages');
r = await A('POST', '/api/codes', { kind: 'links', page: { name: 'Cafe', links: [{ label: 'Menu', url: 'https://example.com' }] } });
const lp = await (await fetch(`${B}/${r.j.code.slug}`)).text();
ok(lp.includes(`/report?c=${r.j.code.slug}`), 'hosted pages carry a "Report this page" link');
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
