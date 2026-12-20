/* App shell: auth, routing between the landing page and the dashboard,
   code list, scan analytics, pricing and checkout. */
(function (root) {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const on = (s, ev, fn) => { const e = $(s); if (e) e.addEventListener(ev, fn); };
  const txt = (s, v) => { const e = $(s); if (e) e.textContent = v; };
  const HOME = (window.SITE && window.SITE.home) || './';
  const HAS_DASH = !!document.getElementById('dashboard');
  const G = () => window.Gen || { setAuth() {}, clearEditing() {}, editingId: () => null, startDynamic() {}, loadCode() {}, miniFor: () => '' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let user = null, codes = [], afterSignIn = null, toastT = 0;

  const App = root.App = {
    toast(msg) {
      const t = $('#toast'); t.textContent = msg; t.hidden = false;
      clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3800);
    },
    signIn(then) { afterSignIn = then || null; openModal('#signin'); setTimeout(() => $('#email').focus(), 50); },
    setCredits(n) { if (user) user.credits = n; paintAuth(); },
    refreshCodes: () => loadCodes(),
    // Shared with tools.js (rules, bulk, sticker sheets, brand kit)
    user: () => user,
    codes: () => codes,
    setUser(patch) { if (user) Object.assign(user, patch); paintAuth(); },
    upsert(list) { list.forEach(c => { const i = codes.findIndex(x => x.id === c.id); if (i >= 0) codes[i] = c; else codes.unshift(c); }); drawCodes(); },
    redraw: () => drawCodes(),
    openModal, closeModal, confirm: confirmBox, esc,
    async save(name, blob) {
      const cap = root.claude && root.claude.use ? await root.claude.use('downloads').catch(() => null) : null;
      if (cap) await cap.save({ filename: name, data: blob });
      else { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
    }
  };

  /* ---------- modals ---------- */
  function openModal(sel) { $(sel).hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModal(el) { el.hidden = true; if (!$$('.modal:not([hidden]),.drawer:not([hidden])').length) document.body.style.overflow = ''; }
  document.addEventListener('click', e => {
    if (e.target.matches('[data-close]')) closeModal(e.target.closest('.modal,.drawer'));
    else if (e.target.matches('.modal,.drawer')) closeModal(e.target);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.modal:not([hidden]),.drawer:not([hidden])').forEach(closeModal); });
  function confirmBox(title, text, yes) {
    return new Promise(res => {
      $('#confirmTitle').textContent = title; $('#confirmText').textContent = text; $('#confirmYes').textContent = yes;
      openModal('#confirm');
      const m = $('#confirm');
      const done = v => { m.removeEventListener('click', onClick); closeModal(m); res(v); };
      const onClick = e => { if (e.target.id === 'confirmYes') done(true); else if (e.target.matches('[data-close]') || e.target === m) done(false); };
      m.addEventListener('click', onClick);
    });
  }

  /* ---------- auth ---------- */
  function paintAuth() {
    const signed = !!(user && user.email);
    $('#navAccount').textContent = signed ? 'Dashboard' : 'Sign in';
    $('#creditPill').hidden = !signed;
    if (signed) $('#creditPill').textContent = `${user.credits} code${user.credits === 1 ? '' : 's'} left`;
    txt('#dashCredits', signed ? user.credits : 0);
    txt('#dashWho', signed ? `Signed in as ${user.email}` : '');
    const hold = $('#holdNote'); if (hold) hold.hidden = !(signed && user.status === 'locked');
    G().setAuth(signed, signed ? user.credits : null);
    renderPlans();
    if (root.Tools) root.Tools.onAuth(signed ? user : null);
  }
  async function refreshMe() {
    try { const r = await API.me(); user = r.email ? r : null; } catch { user = null; }
    paintAuth();
  }
  on('#navAccount', 'click', () => { const go = () => { if (HAS_DASH) location.hash = 'dashboard'; else location.href = HOME.split('#')[0] + '#dashboard'; }; if (user) go(); else App.signIn(go); });
  on('#signinForm', 'submit', async e => {
    e.preventDefault();
    const email = $('#email').value.trim(), msg = $('#signinMsg'), btn = $('#signinBtn');
    btn.disabled = true; msg.textContent = '';
    try {
      const r = await API.requestLogin(email);
      if (r.demo) {
        await refreshMe(); closeModal($('#signin'));
        App.toast('Signed in (demo). You have 3 free codes to try.');
        const f = afterSignIn; afterSignIn = null; if (f) f();
      } else if (r.devLink) {
        msg.innerHTML = `Development mode: <a href="${esc(r.devLink)}">open your sign-in link</a>.`;
      } else {
        msg.textContent = `Check ${email} for your sign-in link. It expires in 20 minutes.`;
      }
    } catch (err) { msg.textContent = err.message; }
    finally { btn.disabled = false; }
  });
  on('#logout', 'click', async () => { await API.logout().catch(() => {}); user = null; codes = []; paintAuth(); G().clearEditing(); location.hash = 'create'; App.toast('Signed out'); });

  /* ---------- routing ---------- */
  function route() {
    const wantDash = location.hash === '#dashboard';
    if (!HAS_DASH) { if (wantDash) location.href = HOME.split('#')[0] + '#dashboard'; return; }
    $('#landing').hidden = wantDash; $('#dashboard').hidden = !wantDash;
    if (wantDash) {
      if (!user) { $('#landing').hidden = false; $('#dashboard').hidden = true; App.signIn(() => { route(); }); return; }
      window.scrollTo(0, 0); loadCodes();
    } else if (location.hash.length > 1) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) requestAnimationFrame(() => el.scrollIntoView());
    }
  }
  window.addEventListener('hashchange', route);
  // New codes start in the owner's brand kit when they have one.
  const goCreate = () => { G().startDynamic(); if (user && user.brand && G().applyDesign) G().applyDesign(user.brand); if (location.hash === '#create') route(); else location.hash = 'create'; };
  on('#exportCodes', 'click', async () => {
    try {
      const text = await API.exportCsv(codes);
      const blob = new Blob([text], { type: 'text/csv' });
      const name = `scancarrot-codes-${new Date().toISOString().slice(0, 10)}.csv`;
      const cap = root.claude && root.claude.use ? await root.claude.use('downloads').catch(() => null) : null;
      if (cap) await cap.save({ filename: name, data: blob });
      else { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
      App.toast('Exported your codes');
    } catch (e) { if (!e || e.code !== 'declined') App.toast((e && e.message) || 'Export failed'); }
  });
  on('#newDyn', 'click', goCreate);
  on('#emptyNew', 'click', goCreate);

  /* ---------- dashboard ---------- */
  async function loadCodes() {
    const list = $('#codeList');
    if (!codes.length) list.innerHTML = '<p class="mute">Loading your codes…</p>';
    try {
      const r = await API.listCodes();
      codes = r.codes; if (user) { user.credits = r.credits; paintAuth(); }
      drawCodes();
    } catch (e) {
      if (e.status === 401) { user = null; paintAuth(); location.hash = 'create'; App.signIn(() => { location.hash = 'dashboard'; }); }
      else list.innerHTML = `<p class="mute">${esc(e.message)}</p>`;
    }
  }
  const KIND = { url: 'Link', links: 'Link page', contact: 'Contact' };
  const fmtDate = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  // What is switched on for a code, as short tags next to its name.
  function badges(c) {
    const r = c.rules || {}, out = [];
    const now = Date.now();
    if (r.paused) out.push(['Paused', 'warn']);
    else if (r.startsAt && now < r.startsAt) out.push(['Starts ' + fmtDate(r.startsAt), '']);
    else if ((r.endsAt && now >= r.endsAt) || (r.maxScans && c.scans >= r.maxScans)) out.push(['Ended', 'warn']);
    else if (r.endsAt) out.push(['Ends ' + fmtDate(r.endsAt), '']);
    if (r.maxScans) out.push([`${Math.min(c.scans, r.maxScans).toLocaleString()} of ${r.maxScans.toLocaleString()} scans`, '']);
    if (r.schedule && r.schedule.length) out.push([`Scheduled · ${r.schedule.length} slot${r.schedule.length > 1 ? 's' : ''}`, 'on']);
    if (r.utm && r.utm.on) out.push(['Analytics tags', '']);
    if (c.hasPin) out.push(['PIN', '']);
    return out.map(([t, k]) => `<span class="kindtag ${k}">${esc(t)}</span>`).join('');
  }
  function visibleCodes() {
    const f = root.Tools ? root.Tools.filter() : { folder: '', tag: '', q: '' };
    const q = (f.q || '').toLowerCase();
    return codes.filter(c => (!f.folder || (f.folder === '\u0000' ? !c.folder : c.folder === f.folder))
      && (!f.tag || (c.tags || []).includes(f.tag))
      && (!q || [c.title, c.shortUrl, c.destination, c.folder, ...(c.tags || [])].join(' ').toLowerCase().includes(q)));
  }
  function drawCodes() {
    $('#emptyState').hidden = codes.length > 0;
    if (root.Tools) root.Tools.onCodes(codes);
    const shown = visibleCodes();
    const none = codes.length && !shown.length ? '<p class="mute">No codes match these filters.</p>' : '';
    $('#codeList').innerHTML = none + shown.map(c => {
      const dest = c.kind === 'url' ? c.destination : c.kind === 'links' ? `${(c.page && c.page.links || []).length} buttons · hosted page` : 'Hosted contact card';
      let thumb = '';
      try { thumb = G().miniFor(c); } catch { /* ignore */ }
      return `<article class="code" data-id="${esc(c.id)}">
        <div class="thumb">${thumb}</div>
        <div>
          <h3>${esc(c.title)}<span class="kindtag">${KIND[c.kind] || ''}</span>${c.status === 'blocked' ? '<span class="kindtag off">Switched off</span>' : badges(c)}</h3>
          ${c.folder || (c.tags && c.tags.length) ? `<div class="org">${c.folder ? `<span class="folder">${esc(c.folder)}</span>` : ''}${(c.tags || []).map(t => `<button type="button" class="tagchip" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
          <div class="short"><a href="${esc(c.shortUrl)}" target="_blank" rel="noopener">${esc(c.shortUrl.replace(/^https?:\/\//, ''))}</a><button class="linkbtn" data-copy="${esc(c.shortUrl)}">Copy</button></div>
          <div class="sub">${c.status === 'blocked' ? `Switched off because ${esc(c.blockedReason || 'it was flagged as unsafe')}. Reply to our email if this is a mistake.` : '→ ' + esc(dest)}</div>
          <div class="nums"><span><b>${c.scans.toLocaleString()}</b> scans</span><span>Created ${fmtDate(c.createdAt)}</span><span>Never expires</span></div>
        </div>
        <div class="acts">
          ${c.status === 'blocked' ? '' : '<button class="btn sm" data-act="edit">Edit &amp; download</button><button class="btn ghost sm" data-act="rules">Rules &amp; settings</button>'}
          <button class="btn ghost sm" data-act="stats">Scan stats</button>
          <button class="btn ghost sm" data-act="del" aria-label="Delete ${esc(c.title)}">Delete</button>
        </div></article>`;
    }).join('');
  }
  on('#codeList', 'click', async e => {
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); App.toast('Short link copied'); } catch { App.toast(cp.dataset.copy); } return; }
    const tg = e.target.closest('[data-tag]');
    if (tg && root.Tools) { root.Tools.setTag(tg.dataset.tag); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = codes.find(x => x.id === b.closest('.code').dataset.id); if (!c) return;
    if (b.dataset.act === 'edit') { G().loadCode(c); location.hash = 'create'; }
    if (b.dataset.act === 'stats') openStats(c);
    if (b.dataset.act === 'rules' && root.Tools) root.Tools.openRules(c);
    if (b.dataset.act === 'del') {
      // Codes scanned 3 times or fewer were never really printed, so their credit comes back.
      const ok = c.refundable
        ? await confirmBox(`Delete "${c.title}"?`, `This code has ${c.scans === 0 ? 'never been scanned' : `only ${c.scans} test scan${c.scans === 1 ? '' : 's'}`}, so you get its credit back to use on a new code. This cannot be undone.`, 'Delete and get my credit back')
        : await confirmBox(`Delete "${c.title}"?`, `This code has been scanned ${c.scans.toLocaleString()} times, so printed copies are probably out there. They stop working right away, its scan history is erased, and the credit is not refunded. This cannot be undone.`, 'Delete code');
      if (!ok) return;
      try {
        const r = await API.deleteCode(c.id);
        if (G().editingId() === c.id) G().clearEditing();
        codes = codes.filter(x => x.id !== c.id);
        if (typeof r.credits === 'number') App.setCredits(r.credits);
        drawCodes();
        App.toast(r.refunded ? 'Code deleted. Your credit is back.' : 'Code deleted');
      }
      catch (err) { App.toast(err.message); }
    }
  });

  /* ---------- stats drawer ---------- */
  let statCode = null, statDays = 30;
  function openStats(c) { statCode = c; $('#statsTitle').textContent = c.title; const a = $('#statsLink'); a.textContent = c.shortUrl.replace(/^https?:\/\//, ''); a.href = c.shortUrl; openModal('#stats'); loadStats(); }
  $$('#statsRange button').forEach(b => b.addEventListener('click', () => { statDays = +b.dataset.v; $$('#statsRange button').forEach(x => x.classList.toggle('on', x === b)); loadStats(); }));
  const COUNTRY = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return k => { try { return d.of(k) || k; } catch { return k; } }; } catch { return k => k; } })();
  async function loadStats() {
    $('#kpis').innerHTML = ''; $('#breakdowns').innerHTML = ''; $('#dayChart').innerHTML = '<p class="mute" style="margin:0">Loading…</p>';
    let s;
    try { s = await API.stats(statCode.id, statDays); } catch (e) { $('#dayChart').innerHTML = `<p class="mute">${esc(e.message)}</p>`; return; }
    $('#sampleNote').hidden = !s.sample;
    $('#kpis').innerHTML = [[s.total, `Scans, last ${statDays} days`], [s.unique, 'Unique visitors'], [s.allTime, 'All-time scans']]
      .map(([n, l]) => `<div class="kpi"><b>${Number(n || 0).toLocaleString()}</b><span>${l}</span></div>`).join('');
    // fill missing days so the chart is a true timeline
    const map = Object.fromEntries((s.byDay || []).map(d => [d.day, d.n])), days = [];
    for (let i = statDays - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; days.push([k, map[k] || 0]); }
    const max = Math.max(1, ...days.map(d => d[1]));
    const short = k => new Date(k + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    $('#dayChart').innerHTML = `<div class="peak">Peak ${max.toLocaleString()} / day</div><div class="bars">${days.map(([k, n]) => `<div class="bar${n === max && n > 0 ? ' hi' : ''}" style="height:${(n / max * 100).toFixed(1)}%" title="${short(k)}: ${n} scan${n === 1 ? '' : 's'}"></div>`).join('')}</div><div class="axis"><span>${short(days[0][0])}</span><span>${short(days[days.length - 1][0])}</span></div>`;
    const block = (title, rows, label) => {
      rows = (rows || []).filter(r => r.n);
      const tot = rows.reduce((a, r) => a + r.n, 0) || 1;
      return `<div class="bd"><h4>${title}</h4>${rows.length ? rows.map(r => `<div class="bdrow"><span>${esc(label ? label(r.k) : (r.k || 'Unknown'))}</span><span class="n">${r.n.toLocaleString()} · ${Math.round(r.n / tot * 100)}%</span><div class="track"><i style="width:${(r.n / tot * 100).toFixed(1)}%"></i></div></div>`).join('') : '<p class="mute small" style="margin:0">No scans yet</p>'}</div>`;
    };
    $('#breakdowns').innerHTML = block('Countries', s.countries, k => k ? COUNTRY(k) : 'Unknown') + block('Cities', s.cities) + block('Devices', s.devices) + block('Phone system', s.oses) + block('Browsers', s.browsers);
  }
  on('#csvBtn', 'click', async () => {
    try {
      const text = await API.csv(statCode.id);
      const blob = new Blob([text], { type: 'text/csv' });
      const cap = root.claude && root.claude.use ? await root.claude.use('downloads').catch(() => null) : null;
      const name = `scans-${statCode.slug}.csv`;
      if (cap) await cap.save({ filename: name, data: blob });
      else { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
    } catch (e) { if (!e || e.code !== 'declined') App.toast((e && e.message) || 'Export failed'); }
  });

  /* ---------- pricing ---------- */
  function renderPlans() {
    if (!$('#plans')) return;
    const P = API.config.packs || [];
    const per = p => API.money(Math.round(p.price / p.credits));
    const main = P.find(p => p.best) || P[0];
    if (main) {
      txt('#fromPrice', `${main.credits} for ${API.money(main.price)}`);
    }
    const free = API.config.freeCredits;
    txt('#freeDyn', free === 1 ? '1 dynamic code' : `${free} dynamic codes`);
  }
  on('#plans', 'click', async e => {
    const b = e.target.closest('[data-buy]'); if (!b) return;
    if (!user) return App.signIn(() => buy(b.dataset.buy, b));
    buy(b.dataset.buy, b);
  });
  async function buy(id, btn) {
    const btnEl = btn || $(`[data-buy="${id}"]`);
    const old = btnEl.textContent; btnEl.disabled = true; btnEl.textContent = 'Opening checkout…';
    try {
      const r = await API.checkout(id);
      if (r.url) { location.href = r.url; return; }
      if (r.demo) { user.credits = r.credits; paintAuth(); App.toast(`Demo purchase: ${user.credits} codes available. No payment was taken.`); }
    } catch (e) { App.toast(e.message); }
    finally { btnEl.disabled = false; btnEl.textContent = old; }
  }
  async function handleReturn() {
    const q = new URLSearchParams(location.search);
    const sid = q.get('paid');
    if (q.get('signin') === 'expired') App.toast('That sign-in link expired or was already used. Request a new one.');
    if (sid && API.mode === 'live') {
      try { const r = await API.confirm(sid); if (user) user.credits = r.credits; paintAuth(); App.toast(r.paid ? `Payment received. You now have ${r.credits} codes.` : 'Payment is still processing. Your codes will appear shortly.'); }
      catch (e) { App.toast(e.message); }
    }
    if (q.has('paid') || q.has('signin')) history.replaceState(null, '', location.pathname + location.hash);
  }

  /* ---------- boot ---------- */
  (async function boot() {
    txt('#yr', new Date().getFullYear());
    if (window.Gen) Gen.init();
    await API.init();
    const bar = $('#demoBar');
    if (API.mode === 'offline') { bar.textContent = 'Sign-in and dynamic codes are temporarily unavailable. Static codes and every download still work.'; bar.classList.add('offline'); }
    bar.hidden = API.mode === 'live';
    const ex = $('#exampleLink'); if (ex) ex.textContent = (API.config.base || 'https://scancarrot.com').replace(/^https?:\/\//, '') + '/Ab3xK9q';
    renderPlans();
    await refreshMe();
    await handleReturn();
    route();
  })();
})(window);
