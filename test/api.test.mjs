// End-to-end API test against `wrangler dev` (DEV_MODE=true, STRIPE_WEBHOOK_SECRET=whsec_test123)
import crypto from 'node:crypto';
const B = process.env.BASE || 'http://127.0.0.1:8787';
let cookie = '';
let pass = 0, failed = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { failed++; console.log('  ✗', m); } };
async function req(method, path, body, extra = {}) {
  const r = await fetch(B + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc && sc.startsWith('oqr_session=')) cookie = sc.split(';')[0];
  let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j, h: r.headers };
}
const email = `t${Date.now()}@example.com`;
console.log('auth');
ok((await req('GET', '/api/codes')).s === 401, 'codes need sign-in');
ok((await req('POST', '/api/auth/request', { email: 'bad' })).s === 400, 'rejects bad email');
const a = await req('POST', '/api/auth/request', { email });
ok(a.s === 200 && a.j.devLink, 'dev link issued');
const v = await req('GET', new URL(a.j.devLink).pathname + new URL(a.j.devLink).search);
ok(v.s === 302 && cookie, 'verify sets session cookie');
ok((await req('GET', new URL(a.j.devLink).pathname + new URL(a.j.devLink).search)).h.get('location').includes('expired'), 'link is single use');
let me = await req('GET', '/api/me');
ok(me.j.email === email && me.j.credits === 1, 'new account gets 1 free credit');
ok((await req('POST', '/api/codes', { kind: 'url', destination: 'x' }, { origin: 'https://evil.example' })).s === 403, 'cross-origin POST blocked');

console.log('codes');
ok((await req('POST', '/api/codes', { kind: 'url', destination: 'javascript:alert(1)' })).s === 400, 'javascript: URL rejected');
const c1 = await req('POST', '/api/codes', { kind: 'url', destination: 'example.com/menu', design: { dots: 'dots' } });
ok(c1.s === 201 && c1.j.code.destination === 'https://example.com/menu' && c1.j.credits === 0, 'url code created, credit spent');
const slug = c1.j.code.slug;
ok((await req('POST', '/api/codes', { kind: 'url', destination: 'https://a.com' })).s === 402, 'no credits -> 402');

console.log('payments (webhook)');
const { execSync } = await import('node:child_process');
const q = JSON.parse(execSync(`npx wrangler d1 execute scancarrot --local --json --command "SELECT id FROM users WHERE email='${email}'"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const uid = q[0].results[0].id;
const evt2 = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_' + Date.now(), payment_status: 'paid', amount_total: 1500, currency: 'usd', metadata: { user_id: uid, pack: 'ten', credits: '10' } } } });
const t = Math.floor(Date.now() / 1000);
const sig = crypto.createHmac('sha256', 'whsec_test123').update(`${t}.${evt2}`).digest('hex');
ok((await req('POST', '/api/stripe/webhook', null, { 'stripe-signature': `t=${t},v1=${'0'.repeat(64)}` })).s === 400, 'bad signature rejected');
const w = await fetch(B + '/api/stripe/webhook', { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${sig}` }, body: evt2 });
ok(w.status === 200, 'signed webhook accepted');
await fetch(B + '/api/stripe/webhook', { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${sig}` }, body: evt2 });
me = await req('GET', '/api/me');
ok(me.j.credits === 10, `credits added exactly once (got ${me.j.credits})`);

const c2 = await req('POST', '/api/codes', { kind: 'links', page: { name: 'Bluebird <Cafe>', color: '#123456', links: [{ label: 'Menu', url: 'example.com/m' }, { label: 'Bad', url: 'javascript:x' }] } });
ok(c2.s === 201 && c2.j.code.page.links.length === 1, 'links page created, unsafe link dropped');
const c3 = await req('POST', '/api/codes', { kind: 'contact', page: { first: 'Maya', last: 'Ortiz', org: 'Ortiz Realty', phone: '+1 512 555 0142', email: 'm@example.com' } });
ok(c3.s === 201, 'contact page created');

console.log('scans');
const ua = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' };
const r1 = await fetch(`${B}/${slug}`, { redirect: 'manual', headers: ua });
ok(r1.status === 302 && r1.headers.get('location') === 'https://example.com/menu' && /no-store/.test(r1.headers.get('cache-control')), 'redirect 302, not cached');
await fetch(`${B}/${slug}`, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36' } });
await fetch(`${B}/${slug}`, { redirect: 'manual', headers: { 'user-agent': 'Googlebot/2.1' } });
const lp = await fetch(`${B}/${c2.j.code.slug}`, { headers: ua }); const lpt = await lp.text();
ok(lp.status === 200 && lpt.includes('Bluebird &lt;Cafe&gt;') && lpt.includes('https://example.com/m'), 'link page renders, escaped');
const vc = await fetch(`${B}/${c3.j.code.slug}.vcf`); const vct = await vc.text();
ok(vc.headers.get('content-type').includes('vcard') && vct.includes('FN:Maya Ortiz'), 'contact .vcf download');
ok((await fetch(`${B}/Zzzzzzz9`)).status === 404, 'unknown code -> 404 page');
await new Promise(r => setTimeout(r, 800));
const st = await req('GET', `/api/codes/${c1.j.code.id}/stats?days=30`);
ok(st.j.total === 2 && st.j.unique === 2, `stats count humans only (total ${st.j.total})`);
ok(st.j.oses.some(o => o.k === 'iOS') && st.j.oses.some(o => o.k === 'Android'), 'OS breakdown');
const csv = await req('GET', `/api/codes/${c1.j.code.id}/scans.csv`);
ok(typeof csv.j === 'string' && csv.j.split('\n').length === 3, 'CSV export');

console.log('edit + delete');
const up = await req('PATCH', `/api/codes/${c1.j.code.id}`, { destination: 'https://example.org/new-menu', title: 'Table tents' });
ok(up.s === 200 && up.j.code.title === 'Table tents', 'update');
const r2 = await fetch(`${B}/${slug}`, { redirect: 'manual', headers: ua });
ok(r2.headers.get('location') === 'https://example.org/new-menu', 'same code now goes to new destination');
ok((await req('DELETE', `/api/codes/${c3.j.code.id}`)).s === 200, 'delete');
ok((await req('GET', '/api/codes')).j.codes.length === 2, 'list after delete');
ok((await req('POST', '/api/auth/logout', {})).s === 200, 'logout');
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
