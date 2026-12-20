/* API client. Talks to the Worker when it is there; otherwise runs a
   browser-only demo so the site can be previewed anywhere. */
(function (root) {
  'use strict';
  const DEFAULT_PACKS = [
    { id: 'ten', credits: 10, price: 1500, name: '10-pack', best: true },
    { id: 'fifty', credits: 50, price: 4900, name: '50-pack' }
  ];

  async function call(method, path, data) {
    const r = await fetch(path, {
      method, credentials: 'same-origin',
      headers: data ? { 'content-type': 'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined
    });
    let out = {};
    try { out = await r.json(); } catch { /* empty */ }
    if (!r.ok) { const e = new Error(out.error || `Request failed (${r.status})`); e.status = r.status; throw e; }
    return out;
  }

  const live = {
    me: () => call('GET', '/api/me'),
    requestLogin: email => call('POST', '/api/auth/request', { email }),
    logout: () => call('POST', '/api/auth/logout', {}),
    listCodes: () => call('GET', '/api/codes'),
    createCode: d => call('POST', '/api/codes', d),
    updateCode: (id, d) => call('PATCH', '/api/codes/' + encodeURIComponent(id), d),
    deleteCode: id => call('DELETE', '/api/codes/' + encodeURIComponent(id)),
    stats: (id, days) => call('GET', `/api/codes/${encodeURIComponent(id)}/stats?days=${days}`),
    csv: async id => {
      const r = await fetch(`/api/codes/${encodeURIComponent(id)}/scans.csv`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Export failed');
      return r.text();
    },
    exportCsv: async () => {
      const r = await fetch('/api/codes/export.csv', { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Export failed');
      return r.text();
    },
    bulkCreate: d => call('POST', '/api/codes/bulk', d),
    saveBrand: brand => call('PUT', '/api/brand', { brand }),
    clearBrand: () => call('DELETE', '/api/brand'),
    checkout: pack => call('POST', '/api/checkout', { pack }),
    confirm: sid => call('GET', '/api/checkout/confirm?session_id=' + encodeURIComponent(sid))
  };

  /* ---------- demo backend (browser only) ---------- */
  const KEY = 'scancarrot-demo-v1';
  let mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || null; } catch { mem = null; }
    if (!mem) mem = { user: null, codes: [] };
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage full or blocked: keep in memory */ } }
  const wait = (ms = 220) => new Promise(r => setTimeout(r, ms));
  const SL = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const slug = () => Array.from(crypto.getRandomValues(new Uint8Array(7)), b => SL[b % SL.length]).join('');
  function need() { const s = load(); if (!s.user) { const e = new Error('Please sign in first.'); e.status = 401; throw e; } return s; }
  function rng(seed) { let x = 0; for (const c of seed) x = (x * 31 + c.charCodeAt(0)) >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const pad = n => String(n).padStart(2, '0');
  const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function fakeStats(code, days) {
    const R = rng(code.slug), byDay = [];
    const age = Math.max(1, Math.ceil((Date.now() - code.createdAt) / 864e5));
    const base = 3 + R() * 14;
    let total = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5), wk = d.getDay();
      const n = Math.round(base * (wk === 5 || wk === 6 ? 1.7 : 1) * (0.5 + R()));
      byDay.push({ day: dayStr(d), n, u: Math.round(n * 0.82) });
      total += n;
    }
    const split = (labels, w) => labels.map((k, i) => ({ k, n: Math.round(total * w[i]) })).filter(x => x.n);
    return {
      days, allTime: total + Math.round(R() * 40) + age, total, unique: Math.round(total * 0.82), byDay, sample: true,
      countries: split(['US', 'CA', 'GB', 'MX', 'DE'], [0.71, 0.11, 0.08, 0.06, 0.04]),
      cities: split(['Austin, US', 'Chicago, US', 'Toronto, CA', 'London, GB'], [0.34, 0.2, 0.11, 0.08]),
      devices: split(['Mobile', 'Tablet', 'Desktop'], [0.9, 0.06, 0.04]),
      oses: split(['iOS', 'Android', 'Other'], [0.58, 0.38, 0.04]),
      browsers: split(['Safari', 'Chrome', 'Samsung Internet', 'Other'], [0.55, 0.33, 0.08, 0.04])
    };
  }
  const REFUND_MAX = 3;
  const cleanTags = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map(t => String(t).trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').slice(0, 24)).filter(Boolean))].slice(0, 10);
  const fresh = c => Object.assign({ rules: null, hasPin: false, folder: '', tags: [] }, c, { refundable: (c.scans || 0) <= REFUND_MAX && c.status !== 'blocked' });
  const demo = {
    me: async () => { await wait(60); const s = load(); return s.user ? { email: s.user.email, credits: s.user.credits, brand: s.user.brand || null, canBulk: !!s.user.fifty } : { email: null }; },
    requestLogin: async email => { await wait(); const s = load(); s.user = { email, credits: 3 }; save(); return { sent: false, demo: true }; },
    logout: async () => { const s = load(); s.user = null; save(); return { ok: true }; },
    listCodes: async () => { await wait(80); const s = need(); return { codes: s.codes.map(fresh), credits: s.user.credits }; },
    createCode: async d => {
      await wait(); const s = need();
      if (s.user.credits < 1) { const e = new Error('You are out of dynamic codes. Buy a pack to create more.'); e.status = 402; throw e; }
      if (d.kind === 'url') { try { const u = new URL(/^https?:/i.test(d.destination) ? d.destination : 'https://' + d.destination); d.destination = u.toString(); } catch { throw new Error('That web address does not look right.'); } }
      const sl = slug();
      const code = { id: 'demo-' + sl, slug: sl, kind: d.kind, title: d.title || (d.kind === 'url' ? new URL(d.destination).hostname : d.kind === 'links' ? 'Link page' : 'Contact card'), shortUrl: 'https://scancarrot.com/' + sl, destination: d.destination || null, page: d.page || null, design: d.design || null, scans: 0, createdAt: Date.now(), updatedAt: Date.now() };
      Object.assign(code, fresh(code));
      s.user.credits--; s.codes.unshift(code); save();
      return { code, credits: s.user.credits };
    },
    updateCode: async (id, d) => {
      await wait(); const s = need(); const c = s.codes.find(x => x.id === id);
      if (!c) throw new Error('Code not found.');
      const { pin, tags, folder, ...rest } = d;
      Object.assign(c, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), { updatedAt: Date.now() });
      if (pin === null) c.hasPin = false; else if (pin !== undefined) { if (String(pin).trim().length < 4) throw new Error('Use a PIN or password of 4 to 32 characters.'); c.hasPin = true; }
      if (folder !== undefined) c.folder = String(folder || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (tags !== undefined) c.tags = cleanTags(tags);
      Object.assign(c, fresh(c)); save();
      return { code: c };
    },
    deleteCode: async id => {
      await wait(); const s = need(); const c = s.codes.find(x => x.id === id);
      const refunded = !!c && (c.scans || 0) <= REFUND_MAX && c.status !== 'blocked';
      s.codes = s.codes.filter(x => x.id !== id); if (refunded) s.user.credits++; save();
      return { ok: true, refunded, credits: s.user.credits };
    },
    bulkCreate: async d => {
      await wait(500); const s = need();
      if (!s.user.fifty) { const e = new Error('Creating codes from a spreadsheet is included with the 50-pack.'); e.status = 403; throw e; }
      const rows = d.rows || [];
      if (rows.length > s.user.credits) { const e = new Error(`This sheet needs ${rows.length} codes and you have ${s.user.credits}. Remove some rows or buy another pack.`); e.status = 402; throw e; }
      const made = rows.map((r, i) => {
        let u; try { u = new URL(/^https?:/i.test(r.destination) ? r.destination : 'https://' + r.destination); } catch { throw new Error(`Row ${i + 1}: That web address does not look right.`); }
        const sl = slug();
        return fresh({ id: 'demo-' + sl, slug: sl, kind: 'url', title: r.title || u.hostname, shortUrl: 'https://scancarrot.com/' + sl, destination: u.toString(), page: null, design: d.design || null, scans: 0, createdAt: Date.now(), updatedAt: Date.now(), status: 'active', folder: String((r.folder || d.folder) || '').trim(), tags: cleanTags(r.tags || d.tags) });
      });
      s.user.credits -= made.length; s.codes = made.concat(s.codes); save();
      return { codes: made, credits: s.user.credits };
    },
    saveBrand: async brand => { await wait(); const s = need(); s.user.brand = brand; save(); return { brand }; },
    clearBrand: async () => { await wait(); const s = need(); s.user.brand = null; save(); return { brand: null }; },
    stats: async (id, days) => { await wait(150); const s = need(); const c = s.codes.find(x => x.id === id); if (!c) throw new Error('Code not found.'); return fakeStats(c, days); },
    csv: async id => {
      const s = need(); const c = s.codes.find(x => x.id === id); const st = fakeStats(c, 30);
      const rows = ['time_utc,country,region,city,device,os,browser,referrer'];
      st.byDay.forEach(d => { for (let i = 0; i < Math.min(d.n, 3); i++) rows.push(`${d.day}T1${i}:2${i}:00.000Z,US,TX,Austin,Mobile,iOS,Safari,`); });
      return rows.join('\n');
    },
    exportCsv: async () => {
      const s = need(), cell = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      return ['short_url,title,type,destination,scans,created_utc', ...s.codes.map(c => [c.shortUrl, c.title, c.kind, c.kind === 'url' ? c.destination : 'hosted page', c.scans, new Date(c.createdAt).toISOString()].map(cell).join(','))].join('\n');
    },
    checkout: async packId => {
      await wait(400); const s = need();
      const p = (API.config.packs || DEFAULT_PACKS).find(x => x.id === packId);
      s.user.credits += p ? p.credits : 1; if (packId === 'fifty') s.user.fifty = true; save();
      return { demo: true, credits: s.user.credits };
    },
    confirm: async () => ({ paid: true, credits: load().user?.credits || 0 })
  };

  /* ---------- offline (real domain, backend unreachable) ---------- */
  const down = async () => { const e = new Error('Sign-in and dynamic codes are temporarily unavailable. Static codes and downloads still work. Please try again in a few minutes.'); e.status = 503; throw e; };
  const offline = {
    me: async () => ({ email: null }),
    requestLogin: down, logout: async () => ({ ok: true }), listCodes: down, createCode: down, updateCode: down, deleteCode: down, bulkCreate: down, saveBrand: down, clearBrand: down,
    stats: down, csv: down, exportCsv: down, checkout: down, confirm: down
  };

  const API = {
    mode: 'demo',
    config: { name: 'ScanCarrot', base: 'https://scancarrot.com', currency: 'usd', freeCredits: 1, packs: DEFAULT_PACKS, payments: false },
    async init() {
      const health = async () => {
        const r = await fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' });
        const j = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
        return j && j.ok && j.mode === 'live' ? j : null;
      };
      let j = null;
      try { j = await health(); } catch { /* retry below */ }
      // On the real domain, never fall back to the demo: retry once, then go offline.
      const host = (window.SITE && window.SITE.host) || '';
      const onProduction = !!host && host !== 'localhost' && (location.hostname === host || location.hostname.endsWith('.' + host));
      if (!j && onProduction) {
        await new Promise(r => setTimeout(r, 1500));
        try { j = await health(); } catch { /* still down */ }
      }
      if (j) { this.mode = 'live'; this.config = j; Object.assign(this, live); }
      if (j) this.track({ t: 'view', p: location.pathname, r: document.referrer || '' });
      else if (onProduction) { this.mode = 'offline'; Object.assign(this, offline); }
      else { this.mode = 'demo'; Object.assign(this, demo); }
      return this;
    },
    // Private visit counting: no cookies, only on the live site. Bots rarely run scripts, so this counts real browsers.
    track(ev) {
      if (this.mode !== 'live') return;
      try {
        const body = JSON.stringify(ev);
        if (!(navigator.sendBeacon && navigator.sendBeacon('/api/hit', body))) fetch('/api/hit', { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(() => {});
      } catch { /* never let counting break the page */ }
    },
    money(cents) {
      const cur = (this.config.currency || 'usd').toUpperCase();
      const v = cents / 100;
      try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: v % 1 ? 2 : 0 }).format(v); } catch { return '$' + v; }
    }
  };
  root.API = API;
})(window);
