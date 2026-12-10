// Private, cookie-free visit counting for the owner's /admin page.
// The browser sends one small beacon per page view (and per free static download). Bots rarely run
// scripts, and known bot user agents are dropped, so these numbers are close to real people.
// Nothing personal is stored: a visitor is a salted daily hash of IP + browser, which cannot be reversed
// and changes every day.

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|headless|lighthouse|monitor|phantom|selenium|puppeteer|playwright/i;
const STATIC_KINDS = new Set(['url', 'text', 'wifi', 'vcard', 'email', 'sms', 'phone', 'geo', 'event']);
const FORMATS = new Set(['png', 'jpg', 'webp', 'svg', 'pdf', 'eps', 'zip']);

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const bump = (env, day, metric, key) =>
  env.DB.prepare('INSERT INTO stats (day, metric, key, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, metric, key) DO UPDATE SET n = n + 1').bind(day, metric, String(key).slice(0, 80));

export async function recordHit(req, env) {
  const ua = req.headers.get('user-agent') || '';
  if (!ua || BOT_RE.test(ua)) return;
  let ev; try { ev = JSON.parse((await req.text()).slice(0, 2000)); } catch { return; }
  const day = new Date().toISOString().slice(0, 10);
  const cf = req.cf || {};
  if (ev.t === 'view') {
    const path = String(ev.p || '/').replace(/\.html$/, '').replace(/\/index$/, '/');
    if (!/^\/[a-z0-9/_-]{0,80}$/i.test(path)) return;
    const ip = req.headers.get('cf-connecting-ip') || '';
    const vh = (await sha(`${env.IP_SALT || 'scancarrot'}|visit|${ip}|${ua}|${day}`)).slice(0, 20);
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO visitors (day, vh) VALUES (?, ?)').bind(day, vh).run();
    const jobs = [bump(env, day, 'view', path)];
    if (ins.meta && ins.meta.changes) {
      jobs.push(bump(env, day, 'visitor', ''));
      if (cf.country) jobs.push(bump(env, day, 'country', cf.country));
      jobs.push(bump(env, day, 'device', /mobile|iphone|android/i.test(ua) ? 'Phone' : /ipad|tablet/i.test(ua) ? 'Tablet' : 'Computer'));
      let src = 'Direct';
      try {
        const h = new URL(ev.r).hostname.replace(/^www\./, '');
        const own = new URL(req.url).hostname.replace(/^www\./, '');
        if (h && h !== own) src = h;
      } catch { /* no referrer */ }
      jobs.push(bump(env, day, 'source', src));
    }
    await env.DB.batch(jobs);
  } else if (ev.t === 'static') {
    const k = STATIC_KINDS.has(ev.k) ? ev.k : 'other', f = FORMATS.has(ev.f) ? ev.f : 'other';
    await env.DB.batch([bump(env, day, 'static', k), bump(env, day, 'static_format', f)]);
  }
}

// Last `days` days of numbers for the admin page.
export async function statsOverview(env, days = 14) {
  const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const all = (await env.DB.prepare('SELECT day, metric, key, n FROM stats WHERE day >= ? ORDER BY day').bind(since).all()).results;
  const sum = metric => {
    const m = {}; for (const r of all) if (r.metric === metric) m[r.key] = (m[r.key] || 0) + r.n;
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([key, n]) => ({ key, n }));
  };
  const byDay = {};
  for (let i = 0; i < days; i++) { const d = new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10); byDay[d] = { day: d, visitors: 0, views: 0, static: 0 }; }
  for (const r of all) {
    const d = byDay[r.day]; if (!d) continue;
    if (r.metric === 'visitor') d.visitors += r.n; else if (r.metric === 'view') d.views += r.n; else if (r.metric === 'static') d.static += r.n;
  }
  const sinceMs = Date.parse(since);
  const q = sql => env.DB.prepare(sql).bind(sinceMs).first();
  const [signups, codes, paid] = await Promise.all([
    q('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?'),
    q('SELECT COUNT(*) AS n FROM codes WHERE created_at >= ?'),
    q('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS cents FROM payments WHERE applied = 1 AND created_at >= ?')
  ]);
  return {
    days, daily: Object.values(byDay),
    pages: sum('view'), sources: sum('source'), countries: sum('country'), devices: sum('device'),
    staticKinds: sum('static'), staticFormats: sum('static_format'),
    signups: signups.n, dynamicCodes: codes.n, payments: paid.n, revenueCents: paid.cents
  };
}
