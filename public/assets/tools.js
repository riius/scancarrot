/* Dashboard tools: per-code rules (schedule, start/stop, scan limit, pause,
   analytics tags, PIN, folder, tags), bulk creation from a spreadsheet,
   sticker-sheet PDFs, filters and the brand kit. Loaded after app.js. */
(function (root) {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const A = () => root.App;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MAX_SLOTS = 12;
  const filter = { folder: '', tag: '', q: '' };
  if (!document.getElementById('dashboard')) { root.Tools = { onAuth() {}, onCodes() {}, filter: () => filter, setTag() {}, openRules() {} }; return; }

  /* ---------- helpers ---------- */
  const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
  function zones(current) {
    let list = [];
    try { list = Intl.supportedValuesOf('timeZone'); } catch { /* older browsers */ }
    if (!list.length) list = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
    if (current && !list.includes(current)) list = [current, ...list];
    return list;
  }
  const pad = n => String(n).padStart(2, '0');
  const toLocalInput = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocalInput = v => { if (!v) return null; const t = new Date(v).getTime(); return Number.isFinite(t) ? t : null; };
  const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const fileSafe = s => String(s || 'qr-code').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'qr-code';
  function sceneFor(code, design) {
    if (root.Gen && root.Gen.sceneFor) return root.Gen.sceneFor(code, design);
    return QRE.build(code.shortUrl, Object.assign({}, QRE.DEFAULTS, design || code.design || {}));
  }
  const usable = list => list.filter(c => c.status !== 'blocked');

  /* ---------- filters ---------- */
  function onCodes(codes) {
    const sel = $('#fFolder'); if (!sel) return;
    const folders = [...new Set(codes.map(c => c.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const hasLoose = codes.some(c => !c.folder);
    if (filter.folder && filter.folder !== '\u0000' && !folders.includes(filter.folder)) filter.folder = '';
    sel.innerHTML = `<option value="">All folders</option>${folders.map(f => `<option value="${esc(f)}">${esc(f)}</option>`).join('')}${folders.length && hasLoose ? '<option value="\u0000">Not in a folder</option>' : ''}`;
    sel.value = filter.folder;
    sel.parentElement.hidden = false;
    const tags = [...new Set(codes.flatMap(c => c.tags || []))].sort();
    if (filter.tag && !tags.includes(filter.tag)) filter.tag = '';
    const bar = $('#tagBar');
    bar.hidden = !tags.length;
    bar.innerHTML = tags.map(t => `<button type="button" class="tagchip${filter.tag === t ? ' on' : ''}" data-filtertag="${esc(t)}" aria-pressed="${filter.tag === t}">#${esc(t)}</button>`).join('');
  }
  $('#fFolder').addEventListener('change', e => { filter.folder = e.target.value; A().redraw(); });
  let qT = 0;
  $('#fSearch').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { filter.q = e.target.value.trim(); A().redraw(); }, 120); });
  $('#tagBar').addEventListener('click', e => { const b = e.target.closest('[data-filtertag]'); if (b) setTag(b.dataset.filtertag); });
  function setTag(t) { filter.tag = filter.tag === t ? '' : t; A().redraw(); }

  /* ---------- rules & settings ---------- */
  let editing = null;
  function slotRow(s, i) {
    return `<fieldset class="slot" data-i="${i}">
      <legend class="vh">Time slot ${i + 1}</legend>
      <div class="days" role="group" aria-label="Days for slot ${i + 1}">${DAYS.map((d, k) => `<label class="day"><input type="checkbox" value="${k}"${(s.days || []).includes(k) ? ' checked' : ''}><span>${d}</span></label>`).join('')}</div>
      <div class="slotrow">
        <label class="field">From<input type="time" class="from" value="${esc(s.from || '11:00')}" required></label>
        <label class="field">Until<input type="time" class="to" value="${esc(s.to || '15:00')}" required></label>
        <label class="field grow">Open this link<input type="url" class="url" value="${esc(s.url || '')}" placeholder="https://yoursite.com/lunch-menu" required></label>
        <button type="button" class="linkbtn rm" aria-label="Remove time slot ${i + 1}">Remove</button>
      </div>
    </fieldset>`;
  }
  function openRules(c) {
    editing = c;
    const r = c.rules || {};
    const tz = r.tz || browserTz();
    const isUrl = c.kind === 'url';
    $('#rulesFor').textContent = c.shortUrl.replace(/^https?:\/\//, '');
    const folders = [...new Set(A().codes().map(x => x.folder).filter(Boolean))];
    $('#rulesForm').innerHTML = `
      <section class="rsec">
        <h4>Organise</h4>
        <div class="two">
          <label class="field">Folder<input name="folder" list="folderList" maxlength="60" value="${esc(c.folder || '')}" placeholder="Main Street location"><datalist id="folderList">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist></label>
          <label class="field">Tags<input name="tags" maxlength="200" value="${esc((c.tags || []).join(', '))}" placeholder="lunch, table tent"></label>
        </div>
        <p class="hint">Separate tags with commas. Use them to filter your codes and to print sheets for one group.</p>
      </section>
      ${isUrl ? `<section class="rsec">
        <h4>Scheduled destinations</h4>
        <p class="hint">Send scans to a different link at set times, like a lunch menu from 11 to 3 and dinner after 5. Outside every slot, the code opens its main link: <b>${esc((c.destination || '').replace(/^https?:\/\//, ''))}</b>.</p>
        <div id="slots">${(r.schedule || []).map(slotRow).join('')}</div>
        <button type="button" class="btn sm ghost" id="addSlot">Add a time slot</button>
        <label class="field tz">Times are in this time zone<select name="tz">${zones(tz).map(z => `<option${z === tz ? ' selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
      </section>` : ''}
      <section class="rsec">
        <h4>Start and stop</h4>
        <p class="hint">Good for coupons and limited offers. Leave a box empty to skip it.</p>
        <div class="two">
          <label class="field">Starts<input type="datetime-local" name="startsAt" value="${toLocalInput(r.startsAt)}"></label>
          <label class="field">Ends<input type="datetime-local" name="endsAt" value="${toLocalInput(r.endsAt)}"></label>
        </div>
        <label class="field">Stop after this many scans<input type="number" name="maxScans" min="1" max="10000000" step="1" inputmode="numeric" value="${r.maxScans || ''}" placeholder="For example 200"></label>
        <p class="hint">${c.scans.toLocaleString()} scan${c.scans === 1 ? '' : 's'} so far.</p>
        <label class="chk"><input type="checkbox" name="paused"${r.paused ? ' checked' : ''}><span><b>Pause this code now</b><br>Scans show a "taking a short break" page until you switch it back on.</span></label>
        <label class="field">When it ends, show this message<textarea name="endedMsg" maxlength="280" placeholder="This offer has ended. Thanks for scanning!">${esc((r.ended && r.ended.message) || '')}</textarea></label>
        <label class="field">Or send people to this link instead<input type="url" name="endedUrl" value="${esc((r.ended && r.ended.url) || '')}" placeholder="https://yoursite.com/next-offer"></label>
      </section>
      ${c.kind !== 'contact' ? `<section class="rsec">
        <h4>Google Analytics tags</h4>
        <label class="chk"><input type="checkbox" name="utmOn"${r.utm && r.utm.on ? ' checked' : ''}><span><b>Tag scans so they show up in your analytics</b><br>Adds utm_source=qr, utm_medium=qr_code and a campaign name to ${isUrl ? 'the link' : 'every button'}. Tags already in your link are kept.</span></label>
        <label class="field">Campaign name<input name="utmCampaign" maxlength="60" value="${esc((r.utm && r.utm.campaign) || '')}" placeholder="${esc(slugify(c.title) || 'qr')}"></label>
        <p class="hint mono" id="utmPreview"></p>
      </section>` : ''}
      <section class="rsec">
        <h4>PIN protection</h4>
        <label class="chk"><input type="checkbox" name="pinOn"${c.hasPin ? ' checked' : ''}><span><b>Ask for a PIN before opening</b><br>For staff instructions, guest Wi-Fi details or a members-only menu. People enter it once per device every 12 hours.</span></label>
        <label class="field" id="pinField"${c.hasPin ? ' hidden' : ''}>${c.hasPin ? 'New PIN or password' : 'PIN or password'}<input name="pin" type="text" autocomplete="off" minlength="4" maxlength="32" placeholder="4 to 32 characters"></label>
        ${c.hasPin ? '<button type="button" class="linkbtn" id="changePin">Change the PIN</button>' : ''}
      </section>
      <p class="err" id="rulesErr" role="alert" hidden></p>
      <div class="rfoot"><button type="submit" class="btn primary" id="rulesSave">Save rules</button><button type="button" class="btn ghost" data-close>Cancel</button></div>`;
    wireRules(c);
    A().openModal('#rules');
  }
  function wireRules(c) {
    const f = $('#rulesForm');
    const add = $('#addSlot');
    const renumber = () => { $$('#slots .slot').forEach((el, i) => { el.dataset.i = i; }); if (add) add.hidden = $$('#slots .slot').length >= MAX_SLOTS; };
    if (add) {
      add.addEventListener('click', () => {
        const n = $$('#slots .slot').length;
        const preset = n === 0 ? { days: [1, 2, 3, 4, 5], from: '11:00', to: '15:00', url: '' } : { days: [0, 1, 2, 3, 4, 5, 6], from: '17:00', to: '22:00', url: '' };
        $('#slots').insertAdjacentHTML('beforeend', slotRow(preset, n));
        renumber();
        $$('#slots .slot .url').pop().focus();
      });
      $('#slots').addEventListener('click', e => { if (e.target.closest('.rm')) { e.target.closest('.slot').remove(); renumber(); } });
      renumber();
    }
    const pinOn = f.elements.pinOn, pinField = $('#pinField');
    pinOn.addEventListener('change', () => { if (!c.hasPin) pinField.hidden = !pinOn.checked; });
    const ch = $('#changePin'); if (ch) ch.addEventListener('click', () => { pinField.hidden = false; f.elements.pin.focus(); ch.hidden = true; });
    if (!c.hasPin) pinField.hidden = !pinOn.checked;
    const prev = $('#utmPreview');
    const paintUtm = () => {
      if (!prev) return;
      const on = f.elements.utmOn.checked;
      prev.hidden = !on;
      if (!on) return;
      const base = c.kind === 'url' ? (c.destination || 'https://example.com') : 'https://your-button-link.com';
      try {
        const u = new URL(base);
        const camp = slugify(f.elements.utmCampaign.value) || slugify(c.title) || 'qr';
        if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'qr');
        if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'qr_code');
        if (!u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', camp);
        prev.textContent = 'Opens: ' + u.toString();
      } catch { prev.textContent = ''; }
    };
    if (prev) { f.elements.utmOn.addEventListener('change', paintUtm); f.elements.utmCampaign.addEventListener('input', paintUtm); paintUtm(); }
    f.onsubmit = e => { e.preventDefault(); saveRules(c); };
  }
  function readRules(c) {
    const f = $('#rulesForm'), err = msg => { throw new Error(msg); };
    const rules = { tz: f.elements.tz ? f.elements.tz.value : ((c.rules && c.rules.tz) || browserTz()) };
    const slots = $$('#slots .slot').map((el, i) => {
      const days = $$('input[type=checkbox]:checked', el).map(x => +x.value);
      const url = $('.url', el).value.trim();
      if (!days.length) err(`Time slot ${i + 1}: pick at least one day.`);
      if (!url) err(`Time slot ${i + 1}: add the link it should open.`);
      return { days, from: $('.from', el).value, to: $('.to', el).value, url };
    });
    if (slots.length) rules.schedule = slots;
    rules.startsAt = fromLocalInput(f.elements.startsAt.value);
    rules.endsAt = fromLocalInput(f.elements.endsAt.value);
    if (rules.startsAt && rules.endsAt && rules.endsAt <= rules.startsAt) err('The end has to be after the start.');
    const ms = f.elements.maxScans.value.trim();
    if (ms) { if (!(+ms >= 1)) err('The scan limit has to be 1 or more.'); rules.maxScans = Math.round(+ms); }
    rules.paused = f.elements.paused.checked;
    rules.ended = { message: f.elements.endedMsg.value.trim(), url: f.elements.endedUrl.value.trim() };
    if (f.elements.utmOn) rules.utm = { on: f.elements.utmOn.checked, campaign: slugify(f.elements.utmCampaign.value) };
    const body = { rules, folder: f.elements.folder.value.trim(), tags: f.elements.tags.value };
    const pinOn = f.elements.pinOn.checked, pin = f.elements.pin.value.trim();
    if (!pinOn && c.hasPin) body.pin = null;
    else if (pinOn && (!c.hasPin || pin)) {
      if (pin.length < 4) err('Use a PIN or password of 4 to 32 characters.');
      body.pin = pin;
    }
    return body;
  }
  async function saveRules(c) {
    const e = $('#rulesErr'), btn = $('#rulesSave');
    e.hidden = true;
    let body;
    try { body = readRules(c); } catch (x) { e.textContent = x.message; e.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const r = await API.updateCode(c.id, body);
      A().upsert([r.code]);
      A().closeModal($('#rules'));
      A().toast('Rules saved. They apply to the very next scan.');
    } catch (x) { e.textContent = x.message; e.hidden = false; }
    finally { btn.disabled = false; btn.textContent = 'Save rules'; }
  }

  /* ---------- bulk from a spreadsheet (50-pack) ---------- */
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = String(text || '').replace(/^\uFEFF/, '');
    const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : (text.includes('\t') && !text.includes(',') ? '\t' : ',');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
  }
  function toRows(table) {
    if (!table.length) return [];
    const head = table[0].map(h => h.toLowerCase().replace(/[^a-z]/g, ''));
    const idx = n => head.findIndex(h => n.includes(h));
    let iT = idx(['title', 'name', 'label']), iD = idx(['destination', 'url', 'link', 'website', 'address']), iF = idx(['folder', 'group', 'location']), iG = idx(['tags', 'tag']);
    let body = table;
    if (iD >= 0) body = table.slice(1);
    else { // no header row: guess the columns
      iD = table[0].findIndex(v => /^(https?:\/\/|www\.)|\.[a-z]{2,}(\/|$)/i.test(v));
      iT = iD === 0 ? 1 : 0;
      iF = -1; iG = -1;
      if (iD < 0) iD = 1;
    }
    return body.map(r => ({ title: iT >= 0 ? (r[iT] || '') : '', destination: r[iD] || '', folder: iF >= 0 ? (r[iF] || '') : '', tags: iG >= 0 ? (r[iG] || '') : '' }));
  }
  function looksLikeUrl(v) {
    let u = String(v || '').trim(); if (!u) return false;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.'); } catch { return false; }
  }
  let bulkRows = [], lastBulk = [];
  function openBulk() {
    const u = A().user();
    if (!u) return A().signIn(() => openBulk());
    const body = $('#bulkBody');
    if (!u.canBulk) {
      body.innerHTML = `<div class="locked">
        <h4>Make a whole set of codes in one go</h4>
        <p>Upload a spreadsheet with one row per code, like table 1, table 2 and table 3 each opening your menu, or every room in a building opening its own check-in page. You get all of them back at once, named, in one ZIP.</p>
        <p class="mute">This is included with the 50-pack. Everything else, like scheduling, start and stop dates, PINs and sticker sheets, comes with every pack.</p>
        <a class="btn primary" href="#pricing" data-close>See the 50-pack</a></div>`;
      A().openModal('#bulk'); return;
    }
    const brand = !!u.brand;
    body.innerHTML = `
      <ol class="steps3">
        <li><b>Fill in a spreadsheet.</b> Columns: <span class="mono">title, destination, folder, tags</span>. Only destination is required. <button type="button" class="linkbtn" id="bulkTpl">Download a template</button></li>
        <li><b>Upload it or paste it below.</b> Excel and Google Sheets both save as CSV.</li>
      </ol>
      <label class="drop" id="bulkDrop"><input type="file" id="bulkFile" accept=".csv,text/csv,text/plain,.tsv" class="vh"><span>Choose a CSV file</span> or drop it here</label>
      <label class="field">Or paste rows<textarea id="bulkPaste" rows="5" placeholder="title,destination&#10;Table 1,https://yourcafe.com/menu&#10;Table 2,https://yourcafe.com/menu"></textarea></label>
      <div class="two">
        <label class="field">Put them all in this folder<input id="bulkFolder" maxlength="60" placeholder="Optional"></label>
        <label class="field">Tag them all with<input id="bulkTags" maxlength="200" placeholder="Optional, comma-separated"></label>
      </div>
      <p class="lbl">Style</p>
      <div class="seg" id="bulkStyle">${brand ? '<button type="button" data-v="brand" class="on">My brand kit</button>' : ''}<button type="button" data-v="current"${brand ? '' : ' class="on"'}>Current style in the editor</button><button type="button" data-v="plain">Plain black</button></div>
      <div id="bulkPreview"></div>
      <p class="err" id="bulkErr" role="alert" hidden></p>
      <div class="rfoot"><button type="button" class="btn primary" id="bulkGo" disabled>Create codes</button><button type="button" class="btn ghost" data-close>Cancel</button></div>`;
    bulkRows = [];
    $('#bulkTpl').addEventListener('click', () => A().save('scancarrot-bulk-template.csv', new Blob(['title,destination,folder,tags\nTable 1,https://yourcafe.com/menu,Main Street,table\nTable 2,https://yourcafe.com/menu,Main Street,table\nRoom 104,https://yourhotel.com/check-in/104,Floor 1,room\n'], { type: 'text/csv' })));
    const load = text => { bulkRows = toRows(parseCsv(text)).slice(0, 201); paintBulk(); };
    $('#bulkFile').addEventListener('change', async e => { const f = e.target.files[0]; if (f) load(await f.text()); });
    const drop = $('#bulkDrop');
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', async e => { const f = e.dataTransfer.files[0]; if (f) load(await f.text()); });
    let pT = 0;
    $('#bulkPaste').addEventListener('input', e => { clearTimeout(pT); pT = setTimeout(() => load(e.target.value), 200); });
    $('#bulkStyle').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#bulkStyle button').forEach(x => x.classList.toggle('on', x === b)); });
    $('#bulkGo').addEventListener('click', runBulk);
    A().openModal('#bulk');
  }
  function paintBulk() {
    const u = A().user(), box = $('#bulkPreview'), go = $('#bulkGo');
    if (!bulkRows.length) { box.innerHTML = ''; go.disabled = true; go.textContent = 'Create codes'; return; }
    const over = bulkRows.length > 200;
    const rows = bulkRows.slice(0, 200);
    const bad = rows.map((r, i) => looksLikeUrl(r.destination) ? -1 : i).filter(i => i >= 0);
    const short = rows.length > u.credits;
    box.innerHTML = `<p class="lbl">${rows.length} row${rows.length === 1 ? '' : 's'}${bad.length ? `, <span class="errtxt">${bad.length} need${bad.length === 1 ? 's' : ''} fixing</span>` : ''}</p>
      <div class="tablewrap"><table class="ptable"><thead><tr><th>#</th><th>Title</th><th>Opens</th><th>Folder</th><th>Tags</th></tr></thead><tbody>
      ${rows.slice(0, 60).map((r, i) => `<tr${bad.includes(i) ? ' class="bad"' : ''}><td>${i + 1}</td><td>${esc(r.title || '—')}</td><td>${esc(r.destination || 'Missing link')}</td><td>${esc(r.folder)}</td><td>${esc(r.tags)}</td></tr>`).join('')}
      </tbody></table>${rows.length > 60 ? `<p class="hint">…and ${rows.length - 60} more.</p>` : ''}</div>
      ${over ? '<p class="hint">Only the first 200 rows are used. Split bigger lists into several sheets.</p>' : ''}
      ${short ? `<p class="hint errtxt">You have ${u.credits} code${u.credits === 1 ? '' : 's'} left, so ${rows.length} is too many. Remove rows or <a href="#pricing" data-close>buy another pack</a>.</p>` : ''}`;
    go.disabled = !!bad.length || short;
    go.textContent = `Create ${rows.length} code${rows.length === 1 ? '' : 's'} (uses ${rows.length} of your ${u.credits})`;
  }
  function bulkDesign() {
    const v = ($('#bulkStyle .on') || {}).dataset ? $('#bulkStyle .on').dataset.v : 'current';
    if (v === 'brand') return A().user().brand;
    if (v === 'plain') return Object.assign({}, QRE.DEFAULTS);
    return root.Gen && root.Gen.getDesign ? root.Gen.getDesign() : Object.assign({}, QRE.DEFAULTS);
  }
  async function runBulk() {
    const go = $('#bulkGo'), e = $('#bulkErr');
    e.hidden = true; go.disabled = true; go.textContent = 'Creating…';
    try {
      const rows = bulkRows.slice(0, 200).map(r => ({ title: r.title, destination: r.destination.trim(), folder: r.folder, tags: r.tags }));
      const r = await API.bulkCreate({ rows, folder: $('#bulkFolder').value.trim(), tags: $('#bulkTags').value, design: bulkDesign() });
      lastBulk = r.codes;
      A().setCredits(r.credits);
      A().upsert(r.codes.slice().reverse());
      $('#bulkBody').innerHTML = `<div class="done">
        <h4>${r.codes.length} code${r.codes.length === 1 ? ' is' : 's are'} live</h4>
        <p>Download them all at once, or lay them out on sticker paper ready to print.</p>
        <div class="rfoot"><button type="button" class="btn primary" id="bulkZip">Download all (ZIP)</button><button type="button" class="btn" id="bulkPrint">Print sticker sheets</button></div>
        <p class="hint">The ZIP has a vector SVG for print shops and a PNG for screens, for every code, named after its title.</p></div>`;
      $('#bulkZip').addEventListener('click', () => zipCodes(lastBulk, $('#bulkZip')));
      $('#bulkPrint').addEventListener('click', () => { A().closeModal($('#bulk')); openPrints(lastBulk); });
      A().toast(`Created ${r.codes.length} codes.`);
    } catch (x) {
      e.textContent = x.message; e.hidden = false;
      go.disabled = false; paintBulk();
    }
  }
  async function zipCodes(list, btn) {
    const label = btn ? btn.textContent : '';
    try {
      if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
      await QRE.loadJSZip();
      const zip = new root.JSZip(), used = {};
      for (const c of usable(list)) {
        let name = fileSafe(c.title) + '-' + c.slug;
        if (used[name]) name += '-' + (++used[name]); else used[name] = 1;
        const sc = sceneFor(c);
        zip.file(name + '.svg', QRE.toSVG(sc));
        zip.file(name + '.png', await QRE.exportAs(sc, 'png', 1200));
      }
      const csv = ['title,short_url,destination,folder,tags', ...usable(list).map(c => [c.title, c.shortUrl, c.destination || '', c.folder || '', (c.tags || []).join(' ')].map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(','))].join('\n');
      zip.file('codes.csv', csv);
      await A().save(`scancarrot-codes-${new Date().toISOString().slice(0, 10)}.zip`, await zip.generateAsync({ type: 'blob' }));
      A().toast('Downloaded your codes');
    } catch (x) { A().toast(x.message || 'Download failed'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = label; } }
  }

  /* ---------- sticker sheets (every pack) ---------- */
  function openPrints(preset) {
    const u = A().user();
    if (!u) return A().signIn(() => openPrints());
    const all = usable(A().codes());
    const folders = [...new Set(all.map(c => c.folder).filter(Boolean))].sort();
    const tags = [...new Set(all.flatMap(c => c.tags || []))].sort();
    const body = $('#printsBody');
    if (!all.length) { body.innerHTML = '<p>Create a dynamic code first, then come back to print it on sticker paper.</p>'; A().openModal('#prints'); return; }
    const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    body.innerHTML = `
      <label class="field">Which codes<select id="pWhich">
        ${preset ? opt('preset', `The ${preset.length} codes you just made`, true) : ''}
        ${opt('all', `All your codes (${all.length})`, !preset)}
        ${folders.map(f => opt('f:' + f, `Folder: ${f} (${all.filter(c => c.folder === f).length})`)).join('')}
        ${tags.map(t => opt('t:' + t, `Tag: #${t} (${all.filter(c => (c.tags || []).includes(t)).length})`)).join('')}
      </select></label>
      <label class="field">Sticker paper<select id="pSheet">${Object.entries(QRE.SHEETS).map(([id, t]) => opt(id, t.name)).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="pCaps" checked><span><b>Print each code's name under it</b><br>So you can tell table 3 from table 4 once they're on the wall.</span></label>
      <label class="field">Copies of each code<input type="number" id="pCopies" min="1" max="20" value="1" inputmode="numeric"></label>
      <p class="hint" id="pCount"></p>
      <div class="note"><b>Before you print:</b> choose <b>Actual size</b> or <b>100%</b> in the print dialog, never "Fit to page", or the stickers drift off the labels. Try one sheet on plain paper first and hold it up to a label sheet against the light.</div>
      <div class="rfoot"><button type="button" class="btn primary" id="pGo">Download sticker PDF</button><button type="button" class="btn ghost" data-close>Cancel</button></div>`;
    const pick = () => {
      const v = $('#pWhich').value;
      if (v === 'preset') return usable(preset);
      if (v.startsWith('f:')) return all.filter(c => c.folder === v.slice(2));
      if (v.startsWith('t:')) return all.filter(c => (c.tags || []).includes(v.slice(2)));
      return all;
    };
    const count = () => {
      const T = QRE.SHEETS[$('#pSheet').value], n = pick().length * Math.max(1, Math.min(20, +$('#pCopies').value || 1));
      const per = T.cols * T.rows;
      $('#pCount').textContent = `${n} sticker${n === 1 ? '' : 's'} on ${Math.ceil(n / per)} sheet${Math.ceil(n / per) === 1 ? '' : 's'} of ${per}.`;
    };
    ['#pWhich', '#pSheet', '#pCopies'].forEach(s => $(s).addEventListener('input', count));
    count();
    $('#pGo').addEventListener('click', async () => {
      const btn = $('#pGo'), label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Building your PDF…';
      try {
        const copies = Math.max(1, Math.min(20, +$('#pCopies').value || 1));
        const cells = [];
        pick().forEach(c => { const sc = sceneFor(c); for (let i = 0; i < copies; i++) cells.push({ scene: sc, caption: c.title }); });
        const id = $('#pSheet').value;
        const pdf = await QRE.toSheetPDF(cells, id, { captions: $('#pCaps').checked });
        await A().save(`scancarrot-stickers-${id}.pdf`, pdf);
        A().toast('Sticker sheet ready. Print at 100% (Actual size).');
      } catch (x) { A().toast(x.message || 'Could not build the PDF'); }
      finally { btn.disabled = false; btn.textContent = label; }
    });
    A().openModal('#prints');
  }

  /* ---------- brand kit (Style tab) ---------- */
  function paintBrand(u) {
    const row = $('#brandRow'); if (!row) return;
    row.hidden = !u;
    if (!u) return;
    $('#brandUse').hidden = !u.brand;
    $('#brandNote').textContent = u.brand ? 'Your brand kit is saved. Every new dynamic code starts with it.' : 'Save your logo, colours and shapes once. Every new dynamic code starts with them.';
    $('#brandSave').textContent = u.brand ? 'Replace my brand kit with this style' : 'Save this style as my brand kit';
  }
  const bs = $('#brandSave'), bu = $('#brandUse');
  if (bs) bs.addEventListener('click', async () => {
    if (!root.Gen || !root.Gen.getDesign) return;
    const u = A().user();
    if (u && u.brand && !(await A().confirm('Replace your brand kit?', 'Your saved logo, colours and shapes will be replaced with the style in the editor now. Codes you already made keep their own look.', 'Replace brand kit'))) return;
    bs.disabled = true;
    try { const r = await API.saveBrand(root.Gen.getDesign()); A().setUser({ brand: r.brand }); A().toast('Brand kit saved. New codes start with it.'); }
    catch (x) { A().toast(x.message); }
    finally { bs.disabled = false; }
  });
  if (bu) bu.addEventListener('click', () => { const u = A().user(); if (u && u.brand && root.Gen) { root.Gen.applyDesign(u.brand); A().toast('Brand kit applied'); } });

  $('#bulkBtn').addEventListener('click', openBulk);
  $('#printBtn').addEventListener('click', () => openPrints());

  root.Tools = { onAuth: paintBrand, onCodes, filter: () => filter, setTag, openRules };
})(window);
