/* Generator UI: content forms, styling controls, live preview, scan check, exports. */
(function (root) {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const h = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; };
  const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- icons (chips + logos) ---------- */
  const IC = {
    url: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    text: '<path d="M5 6h14M5 12h14M5 18h9"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r="1.3" fill="currentColor" stroke="none"/>',
    vcard: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16.5a3.6 3.6 0 0 1 6.4 0M14.5 10h4M14.5 13.5h3"/>',
    email: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    sms: '<path d="M4 5h16v11H9l-5 4z"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
    geo: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    event: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    links: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M9 8.5h6M9 12h6M9 15.5h6"/>',
    contact: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    menu: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16.5 21V3c-2.2 1.3-3.5 3.8-3.5 7v3h3.5"/>',
    home: '<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
    heart: '<path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
    cart: '<path d="M3 4h2.5l2.2 11h10.6L20.5 7.5H6.4"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>'
  };
  const icon = (k, cls) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''} aria-hidden="true">${IC[k]}</svg>`;
  const LOGO_KEYS = ['wifi', 'menu', 'home', 'heart', 'star', 'cart', 'phone', 'email', 'geo', 'event'];
  function logoData(key, color) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[key].replace('fill="currentColor"', `fill="${color}"`)}</svg>`;
    return { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), w: 240, h: 240 };
  }

  /* ---------- content types ---------- */
  const normUrl = u => { u = String(u || '').trim(); if (!u) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u; };
  const vEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const wEsc = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  const icsDate = v => (v || '').replace(/[-:]/g, '').slice(0, 13) + '00';
  const CONTACT_FIELDS = [
    { k: 'first', label: 'First name' }, { k: 'last', label: 'Last name' },
    { k: 'org', label: 'Company' }, { k: 'title', label: 'Job title' },
    { k: 'phone', label: 'Work phone', type: 'tel' }, { k: 'mobile', label: 'Mobile', type: 'tel' },
    { k: 'email', label: 'Email', type: 'email' }, { k: 'website', label: 'Website' },
    { k: 'address', label: 'Address', full: true }
  ];
  const STATIC = [
    { id: 'url', label: 'Link', fields: [{ k: 'url', label: 'Website address', ph: 'https://yourbusiness.com', full: true }],
      sample: { url: 'https://example.com/menu' }, build: v => normUrl(v.url) },
    { id: 'text', label: 'Text', fields: [{ k: 'text', label: 'Text', type: 'textarea', full: true, max: 900 }],
      sample: { text: 'Thanks for visiting! Show this screen at the counter for a free coffee refill.' }, build: v => v.text || '' },
    { id: 'wifi', label: 'Wi-Fi', fields: [{ k: 'ssid', label: 'Network name' }, { k: 'pass', label: 'Password' },
      { k: 'sec', label: 'Security', type: 'select', opts: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'None (open)']] }, { k: 'hidden', label: 'Hidden network', type: 'check' }],
      sample: { ssid: 'Cafe Guest', pass: 'espresso2026', sec: 'WPA' },
      build: v => v.ssid ? `WIFI:T:${v.sec || 'WPA'};S:${wEsc(v.ssid)};${v.sec === 'nopass' ? '' : `P:${wEsc(v.pass)};`}${v.hidden ? 'H:true;' : ''};` : '' },
    { id: 'vcard', label: 'Contact', fields: CONTACT_FIELDS, sample: { first: 'Maya', last: 'Ortiz', org: 'Ortiz Realty', title: 'Broker', phone: '+1 512 555 0142', email: 'maya@example.com' },
      build: v => (v.first || v.last || v.org) ? ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(v.last)};${vEsc(v.first)};;;`, `FN:${vEsc([v.first, v.last].filter(Boolean).join(' ') || v.org)}`,
        v.org && `ORG:${vEsc(v.org)}`, v.title && `TITLE:${vEsc(v.title)}`, v.phone && `TEL;TYPE=WORK,VOICE:${vEsc(v.phone)}`, v.mobile && `TEL;TYPE=CELL:${vEsc(v.mobile)}`,
        v.email && `EMAIL:${vEsc(v.email)}`, v.website && `URL:${vEsc(normUrl(v.website))}`, v.address && `ADR;TYPE=WORK:;;${vEsc(v.address)};;;;`, 'END:VCARD'].filter(Boolean).join('\n') : '' },
    { id: 'email', label: 'Email', fields: [{ k: 'to', label: 'Send to', type: 'email' }, { k: 'subject', label: 'Subject' }, { k: 'body', label: 'Message', type: 'textarea', full: true }],
      sample: { to: 'hello@example.com', subject: 'Booking enquiry' },
      build: v => v.to ? `mailto:${v.to.trim()}${(v.subject || v.body) ? '?' + [v.subject && 'subject=' + encodeURIComponent(v.subject), v.body && 'body=' + encodeURIComponent(v.body)].filter(Boolean).join('&') : ''}` : '' },
    { id: 'sms', label: 'SMS', fields: [{ k: 'phone', label: 'Phone number', type: 'tel' }, { k: 'msg', label: 'Message', type: 'textarea', full: true }],
      sample: { phone: '+15125550142', msg: 'JOIN' }, build: v => v.phone ? `SMSTO:${v.phone.replace(/[^\d+]/g, '')}:${v.msg || ''}` : '' },
    { id: 'phone', label: 'Call', fields: [{ k: 'phone', label: 'Phone number', type: 'tel', full: true }],
      sample: { phone: '+1 512 555 0142' }, build: v => v.phone ? 'tel:' + v.phone.replace(/[^\d+]/g, '') : '' },
    { id: 'geo', label: 'Location', fields: [{ k: 'q', label: 'Address, place or coordinates', full: true, ph: '600 Congress Ave, Austin, TX' }],
      sample: { q: '600 Congress Ave, Austin, TX' }, build: v => v.q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.q.trim()) : '' },
    { id: 'event', label: 'Event', fields: [{ k: 'title', label: 'Event name', full: true }, { k: 'start', label: 'Starts', type: 'datetime-local' }, { k: 'end', label: 'Ends', type: 'datetime-local' }, { k: 'loc', label: 'Location', full: true }, { k: 'desc', label: 'Details', type: 'textarea', full: true }],
      sample: { title: 'Grand opening party', start: '2027-03-14T18:00', end: '2027-03-14T21:00', loc: 'Bluebird Cafe' },
      build: v => v.title && v.start ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `SUMMARY:${vEsc(v.title)}`, `DTSTART:${icsDate(v.start)}`, v.end && `DTEND:${icsDate(v.end)}`, v.loc && `LOCATION:${vEsc(v.loc)}`, v.desc && `DESCRIPTION:${vEsc(v.desc)}`, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\n') : '' }
  ];
  const TITLE = { k: 'title', label: 'Name for your dashboard', ph: 'Table tent menu', full: true };
  const DYNAMIC = [
    { id: 'url', label: 'Website link', fields: [{ k: 'destination', label: 'Where should it go?', ph: 'https://yourbusiness.com/menu', full: true }, TITLE], sample: { destination: 'https://example.com/menu', title: '' } },
    { id: 'links', label: 'Link page', fields: [{ k: 'name', label: 'Page title', ph: 'Bluebird Cafe' }, { k: 'color', label: 'Page colour', type: 'color' }, { k: 'bio', label: 'Short description', full: true }, { k: 'links', label: 'Buttons', type: 'links', full: true }, TITLE],
      sample: { name: 'Bluebird Cafe', color: '#ff5a36', bio: 'Coffee, brunch and natural wine on South Congress.', links: [{ label: 'See the menu', url: 'https://example.com/menu' }, { label: 'Book a table', url: 'https://example.com/book' }, { label: 'Leave a review', url: 'https://example.com/review' }] } },
    { id: 'contact', label: 'Contact page', fields: [...CONTACT_FIELDS, { k: 'note', label: 'Note', type: 'textarea', full: true }, { k: 'color', label: 'Page colour', type: 'color' }],
      sample: { first: 'Maya', last: 'Ortiz', org: 'Ortiz Realty', title: 'Broker', phone: '+1 512 555 0142', email: 'maya@example.com', website: 'example.com', color: '#0f5257' } }
  ];

  /* ---------- design presets ---------- */
  const solid = c => ({ type: 'solid', c });
  const TEMPLATES = [
    { id: 'classic', name: 'Classic', d: { dots: 'square', eyeOuter: 'square', eyeInner: 'square', fg: solid('#111111'), eyeColor: null, bg: '#ffffff', frame: 'none', logo: null } },
    { id: 'soft', name: 'Soft', d: { dots: 'rounded', eyeOuter: 'rounded', eyeInner: 'rounded', fg: solid('#1b1b1f'), eyeColor: null, bg: '#ffffff', frame: 'none', logo: null } },
    { id: 'coral', name: 'Coral dots', d: { dots: 'dots', eyeOuter: 'circle', eyeInner: 'circle', fg: solid('#1b1b1f'), eyeColor: '#e8431f', bg: '#ffffff', frame: 'pill-bottom', frameColor: '#e8431f', frameText: 'SCAN ME', frameTextColor: '#ffffff', logo: null } },
    { id: 'menu', name: 'Restaurant', d: { dots: 'rounded', eyeOuter: 'leaf', eyeInner: 'leaf', fg: { type: 'linear', c1: '#3b2314', c2: '#a8481f', angle: 45 }, eyeColor: '#3b2314', bg: '#fffaf2', frame: 'box-bottom', frameColor: '#3b2314', frameText: 'SEE OUR MENU', frameTextColor: '#fffaf2', logo: { key: 'menu' }, logoPlate: true } },
    { id: 'estate', name: 'Real estate', d: { dots: 'classy', eyeOuter: 'soft', eyeInner: 'square', fg: solid('#0f3d3e'), eyeColor: null, bg: '#ffffff', frame: 'box-top', frameColor: '#0f3d3e', frameText: 'SCAN FOR TOUR', frameTextColor: '#ffffff', logo: { key: 'home' }, logoPlate: true } },
    { id: 'wedding', name: 'Wedding', d: { dots: 'dots', eyeOuter: 'circle', eyeInner: 'circle', fg: solid('#5b4636'), eyeColor: '#b0855b', bg: '#fffaf3', frame: 'caption', frameColor: '#5b4636', frameText: 'RSVP HERE', logo: { key: 'heart' }, logoPlate: true } },
    { id: 'retail', name: 'Retail', d: { dots: 'soft', eyeOuter: 'rounded', eyeInner: 'rounded', fg: { type: 'linear', c1: '#e8431f', c2: '#b3124a', angle: 135 }, eyeColor: null, bg: '#ffffff', frame: 'box-bottom', frameColor: '#b3124a', frameText: '10% OFF TODAY', frameTextColor: '#ffffff', logo: { key: 'cart' }, logoPlate: true } },
    { id: 'wifi', name: 'Guest Wi-Fi', d: { dots: 'vbars', eyeOuter: 'rounded', eyeInner: 'square', fg: solid('#16324f'), eyeColor: null, bg: '#ffffff', frame: 'box-bottom', frameColor: '#16324f', frameText: 'FREE WI-FI', frameTextColor: '#ffffff', logo: { key: 'wifi' }, logoPlate: true } },
    { id: 'event', name: 'Events', d: { dots: 'hbars', eyeOuter: 'square', eyeInner: 'diamond', fg: solid('#0b5a43'), eyeColor: null, bg: '#ffffff', frame: 'pill-bottom', frameColor: '#0b5a43', frameText: 'GET TICKETS', frameTextColor: '#ffffff', logo: { key: 'event' }, logoPlate: true } }
  ];
  const INDUSTRIES = [
    { tpl: 'menu', mode: 'dynamic', type: 'links', title: 'Restaurants & cafes', text: 'A table-tent menu you can update when the specials change.', bg: '#f3e6d6' },
    { tpl: 'estate', mode: 'dynamic', type: 'url', title: 'Real estate signs', text: 'Point the yard sign at the next listing when this one sells.', bg: '#d9e8e6' },
    { tpl: 'wedding', mode: 'static', type: 'event', title: 'Weddings & events', text: 'Save-the-dates, RSVPs and tickets that match your stationery.', bg: '#f1e7dc' },
    { tpl: 'wifi', mode: 'static', type: 'wifi', title: 'Guest Wi-Fi', text: 'Guests join your network in one scan, with no password typing.', bg: '#dde5ee' },
    { tpl: 'retail', mode: 'dynamic', type: 'url', title: 'Shops and offers', text: 'Coupons and product pages on shelf talkers and packaging.', bg: '#f6e1e6' }
  ];

  /* ---------- state ---------- */
  const S = {
    mode: 'static', type: 'url', values: {}, editing: null, credits: null, signedIn: false,
    design: Object.assign({}, QRE.DEFAULTS, TEMPLATES[1].d, { logo: null }),
    px: 1200, fname: 'qr-code'
  };
  const types = () => S.mode === 'static' ? STATIC : DYNAMIC;
  const curType = () => types().find(t => t.id === S.type) || types()[0];
  const vals = () => { const key = S.mode + ':' + S.type; if (!S.values[key]) S.values[key] = JSON.parse(JSON.stringify(curType().sample || {})); return S.values[key]; };

  function designOpts() {
    const d = Object.assign({}, S.design);
    if (d.logo && d.logo.key) d.logo = logoData(d.logo.key, d.fg.type === 'solid' ? d.fg.c : d.fg.c1);
    return d;
  }
  function payload() {
    if (S.mode === 'dynamic') return S.editing ? S.editing.shortUrl : (API.config.base || 'https://scancarrot.com') + '/xxxxxxx';
    return curType().build(vals());
  }

  /* ---------- content UI ---------- */
  function renderChips() {
    const box = $('#typeChips');
    const list = S.editing ? DYNAMIC.filter(t => t.id === S.editing.kind) : types();
    box.innerHTML = list.map(t => `<button type="button" class="chip${t.id === S.type ? ' on' : ''}" data-type="${t.id}">${icon(S.mode === 'static' ? t.id : t.id === 'url' ? 'url' : t.id)}${escH(t.label)}</button>`).join('');
  }
  function renderFields() {
    const f = $('#fields'), v = vals();
    f.innerHTML = '';
    for (const fd of curType().fields) {
      if (fd.type === 'check') {
        const l = h('label', { class: 'check' }, `<input type="checkbox" data-k="${fd.k}"${v[fd.k] ? ' checked' : ''}> ${escH(fd.label)}`);
        f.appendChild(l); continue;
      }
      if (fd.type === 'links') {
        const wrap = h('div', { class: 'field full' }, `<span>${escH(fd.label)}</span>`);
        const rows = h('div', { class: 'linkrows' });
        const links = v.links || (v.links = []);
        const draw = () => {
          rows.innerHTML = links.map((l, i) => `<div class="linkrow"><input aria-label="Button label" placeholder="Button label" data-li="${i}" data-lk="label" value="${escH(l.label)}"><input aria-label="Link" placeholder="https://" data-li="${i}" data-lk="url" value="${escH(l.url)}"><button type="button" class="iconbtn" data-rm="${i}" aria-label="Remove link">×</button></div>`).join('')
            + (links.length < 12 ? '<button type="button" class="btn ghost sm" data-add>+ Add button</button>' : '');
        };
        rows.addEventListener('input', e => { const i = e.target.dataset.li; if (i != null) { links[i][e.target.dataset.lk] = e.target.value; } });
        rows.addEventListener('click', e => {
          if (e.target.dataset.rm != null) { links.splice(+e.target.dataset.rm, 1); draw(); }
          if (e.target.hasAttribute('data-add')) { links.push({ label: '', url: '' }); draw(); rows.querySelector(`[data-li="${links.length - 1}"]`).focus(); }
        });
        draw(); wrap.appendChild(rows); f.appendChild(wrap); continue;
      }
      const lab = h('label', { class: 'field' + (fd.full ? ' full' : '') });
      lab.appendChild(h('span', null, escH(fd.label)));
      let inp;
      if (fd.type === 'textarea') inp = h('textarea', { maxlength: fd.max || 1200 });
      else if (fd.type === 'select') { inp = h('select'); inp.innerHTML = fd.opts.map(([k, l]) => `<option value="${k}">${escH(l)}</option>`).join(''); }
      else inp = h('input', { type: fd.type || 'text', maxlength: 2048 });
      if (fd.ph) inp.placeholder = fd.ph;
      inp.dataset.k = fd.k;
      inp.value = v[fd.k] != null ? v[fd.k] : (fd.type === 'color' ? '#ff5a36' : fd.type === 'select' ? fd.opts[0][0] : '');
      if (fd.type === 'color') { inp.style.padding = '4px'; inp.style.height = '44px'; }
      lab.appendChild(inp); f.appendChild(lab);
    }
  }
  function syncModeUI() {
    $$('.mode').forEach(b => { const on = b.dataset.mode === S.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.disabled = !!S.editing && !on; });
    const dyn = S.mode === 'dynamic';
    $('#editingBar').hidden = !S.editing;
    if (S.editing) { $('#editingTitle').textContent = S.editing.title; const a = $('#editingLink'); a.textContent = S.editing.shortUrl.replace(/^https?:\/\//, ''); a.href = S.editing.shortUrl; }
    $('#exportBox').hidden = dyn && !S.editing;
    $('#dynBox').hidden = !dyn || !!S.editing;
    $('#saveBox').hidden = !S.editing;
    $('#dynOverlay').hidden = !dyn || !!S.editing;
    const hint = $('#dynHint');
    if (dyn && !S.editing) {
      const free = API.config.freeCredits;
      hint.textContent = !S.signedIn ? (free ? `Sign in to get ${free} dynamic code free, no card needed.` : 'Sign in to create dynamic codes.')
        : S.credits > 0 ? `Uses 1 of your ${S.credits} available code${S.credits === 1 ? '' : 's'}.` : 'You have no codes left. Buy a pack below. Nothing recurring.';
      $('#createDyn').textContent = !S.signedIn ? 'Sign in & create code' : S.credits > 0 ? 'Create dynamic code' : 'Buy codes';
    }
  }

  /* ---------- style UI ---------- */
  const SAMPLE = 'ScanCarrot';
  function miniSVG(opts, crop) {
    const sc = QRE.build(SAMPLE, Object.assign({}, QRE.DEFAULTS, { margin: crop ? 0 : 1, ecl: 'L', fg: solid('#1b1b1f') }, opts));
    let s = QRE.toSVG(sc);
    if (crop) s = s.replace(/viewBox="[^"]+"/, 'viewBox="0 0 70 70"');
    return s;
  }
  function renderSwatches() {
    const dots = [['square', 'Square'], ['rounded', 'Fluid'], ['dots', 'Dots'], ['soft', 'Soft'], ['classy', 'Classy'], ['diamond', 'Diamond'], ['vbars', 'Columns'], ['hbars', 'Rows']];
    $('#dotSw').innerHTML = dots.map(([v, l]) => `<button type="button" class="sw" data-set="dots" data-v="${v}" title="${l}" aria-label="${l} dots">${miniSVG({ dots: v, eyeOuter: 'square', eyeInner: 'square' })}</button>`).join('');
    const eo = [['square', 'Square'], ['soft', 'Soft'], ['rounded', 'Rounded'], ['leaf', 'Leaf'], ['circle', 'Circle']];
    $('#eyeOSw').innerHTML = eo.map(([v, l]) => `<button type="button" class="sw" data-set="eyeOuter" data-v="${v}" title="${l}" aria-label="${l} corner frame">${miniSVG({ eyeOuter: v, eyeInner: 'square' }, true)}</button>`).join('');
    const ei = [['square', 'Square'], ['rounded', 'Rounded'], ['circle', 'Circle'], ['leaf', 'Leaf'], ['diamond', 'Diamond']];
    $('#eyeISw').innerHTML = ei.map(([v, l]) => `<button type="button" class="sw" data-set="eyeInner" data-v="${v}" title="${l}" aria-label="${l} corner dot">${miniSVG({ eyeOuter: 'square', eyeInner: v }, true)}</button>`).join('');
    const fr = [['none', 'None'], ['ring', 'Circle'], ['ring-dots', 'Circle, speckled'], ['box-bottom', 'Box, label below'], ['box-top', 'Box, label above'], ['pill-bottom', 'Pill button'], ['caption', 'Caption']];
    $('#frameSw').innerHTML = fr.map(([v, l]) => `<button type="button" class="sw" data-set="frame" data-v="${v}" title="${l}" aria-label="Frame: ${l}">${miniSVG({ frame: v, frameColor: '#1b1b1f', dots: 'square', eyeOuter: 'square', eyeInner: 'square' })}</button>`).join('');
    $('#logoSw').innerHTML = `<button type="button" class="logo" data-logo="" aria-label="No logo" style="color:#6b7079;font:600 11px Inter,sans-serif;padding:0">None</button>` + LOGO_KEYS.map(k => `<button type="button" class="logo" data-logo="${k}" aria-label="${k} icon" style="color:#1b1b1f">${icon(k)}</button>`).join('');
    $('#templates').innerHTML = TEMPLATES.map(t => `<button type="button" class="tpl" data-tpl="${t.id}">${tplSVG(t)}<span>${escH(t.name)}</span></button>`).join('');
    $$('[data-tplthumb]').forEach(el => { const t = TEMPLATES.find(y => y.id === el.dataset.tplthumb); if (t) el.innerHTML = tplSVG(t); });
  }
  function tplSVG(t) {
    const d = Object.assign({}, QRE.DEFAULTS, t.d, { margin: 2 });
    if (d.logo && d.logo.key) d.logo = logoData(d.logo.key, d.fg.type === 'solid' ? d.fg.c : d.fg.c1);
    return QRE.toSVG(QRE.build(SAMPLE, d));
  }
  function syncStyleUI() {
    const d = S.design;
    $$('.sw[data-set]').forEach(b => b.classList.toggle('on', d[b.dataset.set] === b.dataset.v));
    $$('.logo').forEach(b => b.classList.toggle('on', (d.logo && d.logo.key ? d.logo.key : (d.logo ? '__up' : '')) === b.dataset.logo));
    $$('#fillType button').forEach(b => b.classList.toggle('on', b.dataset.v === d.fg.type));
    $$('.grad').forEach(e => e.hidden = d.fg.type === 'solid');
    $$('.lin').forEach(e => e.hidden = d.fg.type !== 'linear');
    $('#fg1').value = d.fg.type === 'solid' ? d.fg.c : d.fg.c1;
    if (d.fg.type !== 'solid') { $('#fg2').value = d.fg.c2; $('#angle').value = d.fg.angle || 0; }
    $('#eyeCustom').checked = !!d.eyeColor; $('#eyeColorWrap').hidden = !d.eyeColor; if (d.eyeColor) $('#eyeColor').value = d.eyeColor;
    $('#bg').value = d.bg; $('#transparent').checked = !!d.transparent;
    $('#margin').value = d.margin; $('#marginOut').textContent = d.margin;
    $('#bgRadius').value = d.bgRadius; $('#radiusOut').textContent = d.bgRadius;
    $$('#ecl button').forEach(b => b.classList.toggle('on', b.dataset.v === d.ecl));
    $('#frameText').value = d.frameText; $('#frameColor').value = d.frameColor; $('#frameTextColor').value = d.frameTextColor;
    $('.framefields').hidden = d.frame === 'none';
    $('#logoPlate').checked = !!d.logoPlate; $('#logoSize').value = Math.round(d.logoSize * 100); $('#logoSizeOut').textContent = Math.round(d.logoSize * 100) + '%';
    $('#logoRemove').hidden = !d.logo;
  }

  /* ---------- preview + verify ---------- */
  let raf = 0, vTimer = 0, vToken = 0, scene = null;
  function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); }
  function render() {
    const p = payload();
    const out = $('#qrOut');
    if (!p) {
      scene = null;
      out.innerHTML = '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="8" fill="#fff" stroke="#e8e9ed"/><text x="50" y="54" fill="#6b7079" font-size="6" text-anchor="middle" font-family="Inter,sans-serif">Fill in the content to see your code</text></svg>';
      setVerify('wait', 'Waiting for content'); $('#meta').textContent = ''; $('#warnings').innerHTML = ''; toggleExports(false); return;
    }
    try { scene = QRE.build(p, designOpts()); }
    catch (e) {
      scene = null; setVerify('bad', 'Too much content for one QR code'); $('#meta').textContent = `${p.length} characters`; toggleExports(false);
      $('#warnings').innerHTML = '<li>QR codes hold about 2,900 characters at most, and fewer with a logo or high error correction. Shorten the content, or use a dynamic code.</li>'; return;
    }
    out.innerHTML = QRE.toSVG(scene);
    out.classList.toggle('checker', !!S.design.transparent);
    paintInks();
    if (pressNext) { pressNext = false; press(); }
    $('#meta').textContent = `Version ${scene.version} · ${scene.n}×${scene.n} · EC ${scene.ecl} · ${p.length} chars`;
    $('#warnings').innerHTML = scene.warnings.map(w => `<li>${escH(w)}</li>`).join('');
    toggleExports(true);
    setVerify('wait', 'Checking scan…');
    clearTimeout(vTimer);
    const tok = ++vToken, sc = scene;
    vTimer = setTimeout(async () => {
      if (!root.ZXingWASM) { if (root.QRE && root.QRE.loadZXing) root.QRE.loadZXing(); setVerify('wait', 'Scan check loading…'); vTimer = setTimeout(() => tok === vToken && schedule(), 600); return; }
      try {
        const r = await QRE.verify(sc);
        if (tok !== vToken) return;
        if (!r) setVerify('wait', 'Scan check unavailable');
        else if (r.ok) setVerify('ok', S.mode === 'dynamic' && !S.editing ? 'Scans correctly (preview link)' : 'Scans correctly');
        else setVerify('bad', 'Hard to scan. Try more contrast, a smaller logo, or simpler corners.');
      } catch { if (tok === vToken) setVerify('wait', 'Scan check unavailable'); }
    }, 380);
    persist();
  }
  let pressNext = true;
  function press() {
    const pf = $('#proof'); if (!pf) return;
    pf.classList.remove('press'); void pf.offsetWidth; pf.classList.add('press');
  }
  function paintInks() {
    const box = $('#inks'); if (!box) return;
    const d = S.design, inks = [];
    if (d.fg.type === 'solid') inks.push(['Code', d.fg.c]); else inks.push(['Code', d.fg.c1], ['Blend', d.fg.c2]);
    if (d.eyeColor) inks.push(['Corners', d.eyeColor]);
    inks.push(['Paper', d.transparent ? 'none' : d.bg]);
    if (d.frame !== 'none') inks.push(['Frame', d.frameColor]);
    box.innerHTML = inks.map(([k, c]) => `<li><i style="background:${c === 'none' ? 'repeating-conic-gradient(#e4e6ea 0 25%,#fff 0 50%) 0 0/8px 8px' : escH(c)}"></i><b>${k}</b>${c === 'none' ? 'clear' : escH(c.toUpperCase())}</li>`).join('');
  }
  function setVerify(cls, text) { const v = $('#verify'); v.className = 'verify ' + cls; v.textContent = text; }
  function toggleExports(on) { $$('.fmt, #dlAll').forEach(b => b.disabled = !on); }

  /* ---------- downloads ---------- */
  let dlCap;
  function downloadsCap() {
    if (dlCap !== undefined) return dlCap;
    dlCap = (root.claude && typeof root.claude.use === 'function') ? root.claude.use('downloads').catch(() => null) : Promise.resolve(null);
    return dlCap;
  }
  async function saveFile(blob, name) {
    const cap = await downloadsCap();
    if (cap) {
      try { await cap.save({ filename: name, data: blob }); return true; }
      catch (e) {
        if (e && e.code === 'declined') return false;
        if (e && e.code === 'rejected_extension') { App.toast('This preview cannot save that file type. It is included in the .zip download.'); return false; }
        throw e;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }
  const baseName = () => ($('#fname').value.trim() || 'qr-code').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'qr-code';
  async function doExport(fmt, btn) {
    if (!scene) return;
    const old = btn.innerHTML; btn.disabled = true; btn.querySelector('span').textContent = 'Preparing…';
    if (S.mode === 'static' && window.API) API.track({ t: 'static', k: S.type, f: fmt });
    try {
      if (fmt === 'zip') { const b = await QRE.exportZip(scene, baseName(), S.px); if (await saveFile(b, baseName() + '.zip')) App.toast('Downloaded all formats'); }
      else { const b = await QRE.exportAs(scene, fmt, S.px); if (await saveFile(b, `${baseName()}.${QRE.FORMATS[fmt].ext}`)) App.toast(`Downloaded ${QRE.FORMATS[fmt].label}`); }
    } catch (e) { App.toast(e.message || 'Export failed'); }
    finally { btn.innerHTML = old; btn.disabled = false; }
  }

  /* ---------- persistence (just the visitor's own convenience) ---------- */
  let pTimer = 0;
  function persist() {
    clearTimeout(pTimer);
    pTimer = setTimeout(() => {
      try {
        const d = Object.assign({}, S.design); if (d.logo && !d.logo.key) d.logo = null; // uploaded logos are not kept
        localStorage.setItem('scancarrot-gen', JSON.stringify({ mode: S.editing ? 'static' : S.mode, type: S.editing ? 'url' : S.type, values: S.values, design: d, px: S.px }));
      } catch { /* ignore */ }
    }, 500);
  }
  function restore() {
    try {
      const j = JSON.parse(localStorage.getItem('scancarrot-gen'));
      if (!j) return;
      Object.assign(S.design, j.design || {}); S.values = j.values || {}; S.mode = j.mode === 'dynamic' ? 'dynamic' : 'static'; S.type = j.type || 'url'; S.px = j.px || 1200;
      if (!types().some(t => t.id === S.type)) S.type = 'url';
    } catch { /* ignore */ }
  }

  /* ---------- dynamic create / save ---------- */
  function dynPayload() {
    const v = vals(), t = S.type;
    const design = Object.assign({}, S.design);
    if (design.logo && !design.logo.key) {
      // uploaded logos are saved with the code (already downscaled on upload)
      design.logo = { src: design.logo.src, w: design.logo.w, h: design.logo.h };
    }
    const out = { kind: t, title: (v.title || '').trim(), design };
    if (t === 'url') out.destination = (v.destination || '').trim();
    else if (t === 'links') out.page = { name: v.name, bio: v.bio, color: v.color, links: (v.links || []).filter(l => l.url && l.url.trim()) };
    else { out.page = {}; ['first', 'last', 'org', 'title', 'phone', 'mobile', 'email', 'website', 'address', 'note', 'color'].forEach(k => out.page[k] = v[k] || ''); out.title = ''; out.page.title = v.title || ''; }
    if (t === 'contact') out.title = [v.first, v.last].filter(Boolean).join(' ') || v.org || '';
    return out;
  }
  function validateDyn(d) {
    if (d.kind === 'url' && !d.destination) return 'Add the web address the code should open.';
    if (d.kind === 'links' && !d.page.links.length) return 'Add at least one button with a link.';
    if (d.kind === 'contact' && !d.page.first && !d.page.last && !d.page.org) return 'Add a name or a company.';
    return null;
  }
  async function createDynamic() {
    if (!S.signedIn) return App.signIn(() => createDynamic());
    if (!(S.credits > 0)) { location.hash = 'pricing'; App.toast('Pick a pack to add dynamic codes.'); return; }
    const d = dynPayload(), err = validateDyn(d);
    if (err) return App.toast(err);
    const btn = $('#createDyn'); btn.disabled = true; btn.textContent = 'Creating…';
    try {
      const r = await API.createCode(d);
      S.credits = r.credits; App.setCredits(r.credits);
      loadCode(r.code, true);
      App.toast('Created! Your code is live. Download it below.');
    } catch (e) {
      if (e.status === 401) { S.signedIn = false; App.signIn(() => createDynamic()); }
      else if (e.status === 402) { location.hash = 'pricing'; App.toast(e.message); }
      else App.toast(e.message);
    } finally { btn.disabled = false; syncModeUI(); }
  }
  async function saveDynamic() {
    if (!S.editing) return;
    const d = dynPayload(), err = validateDyn(d);
    if (err) return App.toast(err);
    const btn = $('#saveDyn'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const body = { title: S.editing.kind === 'contact' ? d.title : (d.title || S.editing.title), design: d.design };
      if (d.kind === 'url') body.destination = d.destination; else body.page = d.page;
      const r = await API.updateCode(S.editing.id, body);
      S.editing = r.code; syncModeUI(); App.toast('Saved. Scans now go to the new destination.'); App.refreshCodes();
    } catch (e) { App.toast(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Save changes'; }
  }
  function loadCode(code, keepDesign) {
    S.editing = code; S.mode = 'dynamic'; S.type = code.kind;
    const key = 'dynamic:' + code.kind, v = {};
    if (code.kind === 'url') { v.destination = code.destination; v.title = code.title; }
    else if (code.kind === 'links') Object.assign(v, code.page, { links: JSON.parse(JSON.stringify(code.page.links || [])), title: code.title });
    else Object.assign(v, code.page, { title: code.page.title || '' });
    S.values[key] = v;
    if (code.design && !keepDesign) Object.assign(S.design, QRE.DEFAULTS, code.design);
    $('#fname').value = (code.title || 'qr-code').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'qr-code';
    refreshAll();
    showTab('content');
  }
  function stopEditing() {
    S.editing = null; S.mode = 'dynamic'; S.type = 'url';
    S.values['dynamic:url'] = JSON.parse(JSON.stringify(DYNAMIC[0].sample));
    refreshAll();
  }

  /* ---------- events ---------- */
  function showTab(name) {
    $$('.tab').forEach(t => { const on = t.dataset.tab === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    $$('.pane').forEach(p => p.hidden = p.dataset.pane !== name);
  }
  function setD(k, v) { S.design[k] = v; syncStyleUI(); schedule(); }
  function applyTemplate(id) {
    const t = TEMPLATES.find(x => x.id === id); if (!t) return;
    Object.assign(S.design, { frameColor: '#111111', frameText: 'SCAN ME', frameTextColor: '#ffffff', logoPlate: true, transparent: false, bgRadius: 0, ecl: 'auto' }, JSON.parse(JSON.stringify(t.d)));
    pressNext = true; syncStyleUI(); schedule();
  }
  function refreshAll() { renderChips(); renderFields(); syncModeUI(); syncStyleUI(); schedule(); }

  function bind() {
    $$('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
    $$('.mode').forEach(b => b.addEventListener('click', () => { if (S.editing) return; S.mode = b.dataset.mode; if (!types().some(t => t.id === S.type)) S.type = types()[0].id; refreshAll(); }));
    $('#typeChips').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b || S.editing) return; S.type = b.dataset.type; renderChips(); renderFields(); schedule(); });
    const onField = e => { const k = e.target.dataset.k; if (!k) return; vals()[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; schedule(); };
    $('#fields').addEventListener('input', onField); $('#fields').addEventListener('change', onField);
    $('#fields').addEventListener('input', e => { if (e.target.dataset.li != null) schedule(); });
    $('#stopEditing').addEventListener('click', stopEditing);
    document.addEventListener('click', e => {
      const sw = e.target.closest('.sw[data-set]'); if (sw) setD(sw.dataset.set, sw.dataset.v);
      const tp = e.target.closest('[data-tpl]'); if (tp) applyTemplate(tp.dataset.tpl);
      const lg = e.target.closest('.logo[data-logo]'); if (lg) setD('logo', lg.dataset.logo ? { key: lg.dataset.logo } : null);
      const ind = e.target.closest('[data-ind]');
      if (ind) {
        const x = INDUSTRIES[+ind.dataset.ind];
        if (!S.editing) { S.mode = x.mode; S.type = x.type; }
        applyTemplate(x.tpl); refreshAll(); showTab('content');
        document.getElementById('create').scrollIntoView({ behavior: 'smooth' });
      }
    });
    $$('#fillType button').forEach(b => b.addEventListener('click', () => {
      const cur = S.design.fg, c1 = cur.type === 'solid' ? cur.c : cur.c1;
      S.design.fg = b.dataset.v === 'solid' ? solid(c1) : { type: b.dataset.v, c1, c2: cur.c2 || '#ff5a36', angle: cur.angle || 45 };
      syncStyleUI(); schedule();
    }));
    const fgUp = () => { const t = S.design.fg.type; S.design.fg = t === 'solid' ? solid($('#fg1').value) : { type: t, c1: $('#fg1').value, c2: $('#fg2').value, angle: +$('#angle').value }; schedule(); };
    ['#fg1', '#fg2', '#angle'].forEach(s => $(s).addEventListener('input', fgUp));
    $('#eyeCustom').addEventListener('change', e => setD('eyeColor', e.target.checked ? $('#eyeColor').value : null));
    $('#eyeColor').addEventListener('input', e => { S.design.eyeColor = e.target.value; schedule(); });
    $('#bg').addEventListener('input', e => { S.design.bg = e.target.value; schedule(); });
    $('#transparent').addEventListener('change', e => setD('transparent', e.target.checked));
    $('#swapColors').addEventListener('click', () => { const f = S.design.fg.type === 'solid' ? S.design.fg.c : S.design.fg.c1; const b = S.design.bg; S.design.bg = f; S.design.fg = solid(b); S.design.eyeColor = null; syncStyleUI(); schedule(); });
    $('#margin').addEventListener('input', e => { S.design.margin = +e.target.value; $('#marginOut').textContent = e.target.value; schedule(); });
    $('#bgRadius').addEventListener('input', e => { S.design.bgRadius = +e.target.value; $('#radiusOut').textContent = e.target.value; schedule(); });
    $$('#ecl button').forEach(b => b.addEventListener('click', () => setD('ecl', b.dataset.v)));
    $('#frameText').addEventListener('input', e => { S.design.frameText = e.target.value.toUpperCase().slice(0, 24); schedule(); });
    $('#frameColor').addEventListener('input', e => { S.design.frameColor = e.target.value; schedule(); });
    $('#frameTextColor').addEventListener('input', e => { S.design.frameTextColor = e.target.value; schedule(); });
    $('#logoPlate').addEventListener('change', e => setD('logoPlate', e.target.checked));
    $('#logoSize').addEventListener('input', e => { S.design.logoSize = +e.target.value / 100; $('#logoSizeOut').textContent = e.target.value + '%'; schedule(); });
    $('#logoRemove').addEventListener('click', () => setD('logo', null));
    $('#logoFile').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 5e6) return App.toast('That image is over 5 MB. Try a smaller file.');
      try { setD('logo', await readLogo(f)); App.toast('Logo added. Error correction switched to H.'); }
      catch { App.toast('Could not read that image.'); }
    });
    $('#px').addEventListener('input', e => { S.px = +e.target.value; $('#pxOut').textContent = S.px + ' px'; });
    $('#formats').innerHTML = Object.entries(QRE.FORMATS).map(([k, f]) => `<button type="button" class="fmt" data-fmt="${k}"${k === 'webp' && !QRE.supportsWebP() ? ' disabled title="Not supported in this browser"' : ''}><b>${f.label}</b><span>${f.note}</span></button>`).join('');
    $('#formats').addEventListener('click', e => { const b = e.target.closest('[data-fmt]'); if (b) doExport(b.dataset.fmt, b); });
    $('#dlAll').innerHTML = '<span>Download all formats (.zip)</span>';
    $('#dlAll').addEventListener('click', e => doExport('zip', e.currentTarget));
    $('#createDyn').addEventListener('click', createDynamic);
    $('#saveDyn').addEventListener('click', saveDynamic);
  }
  async function readLogo(file) {
    const src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const w = img.naturalWidth || 240, hh = img.naturalHeight || 240;
    const s = Math.min(1, 512 / Math.max(w, hh));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(hh * s));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return { src: cv.toDataURL('image/png'), w: cv.width, h: cv.height };
  }

  /* ---------- public ---------- */
  root.Gen = {
    init() {
      restore();
      const gen = $('#gen');
      if (gen && gen.dataset.preset) {
        try {
          const pr = JSON.parse(gen.dataset.preset);
          S.mode = pr.mode === 'dynamic' ? 'dynamic' : 'static'; S.type = pr.type || 'url';
          if (pr.tpl) { const t = TEMPLATES.find(x => x.id === pr.tpl); if (t) Object.assign(S.design, { frameColor: '#111111', frameText: 'SCAN ME', frameTextColor: '#ffffff', logoPlate: true, transparent: false, bgRadius: 0, ecl: 'auto' }, JSON.parse(JSON.stringify(t.d))); }
          if (pr.frameText) S.design.frameText = String(pr.frameText).slice(0, 24);
          if (pr.transparent) S.design.transparent = true;
          if (pr.logo === null) S.design.logo = null; else if (pr.logo && IC[pr.logo]) S.design.logo = { key: pr.logo };
          if (!types().some(t => t.id === S.type)) S.type = types()[0].id;
        } catch { /* ignore */ }
      }
      renderSwatches(); bind();
      $('#px').value = S.px; $('#pxOut').textContent = S.px + ' px';
      refreshAll();
    },
    setAuth(signedIn, credits) { S.signedIn = signedIn; S.credits = credits; if (!signedIn && S.editing) stopEditing(); syncModeUI(); },
    startDynamic() { if (S.editing) S.editing = null; S.mode = 'dynamic'; if (!DYNAMIC.some(t => t.id === S.type)) S.type = 'url'; refreshAll(); showTab('content'); },
    loadCode, miniFor(code) {
      const d = Object.assign({}, QRE.DEFAULTS, code.design || {}, { frame: 'none', margin: 1 });
      if (d.logo && d.logo.key) d.logo = logoData(d.logo.key, d.fg.type === 'solid' ? d.fg.c : d.fg.c1);
      return QRE.toSVG(QRE.build(code.shortUrl, d));
    },
    editingId: () => S.editing && S.editing.id,
    clearEditing() { if (S.editing) stopEditing(); },
    // The current style, ready to save as a brand kit (uploaded logos travel with it).
    getDesign() {
      const d = JSON.parse(JSON.stringify(S.design));
      if (d.logo && !d.logo.key) d.logo = { src: d.logo.src, w: d.logo.w, h: d.logo.h };
      return d;
    },
    applyDesign(d) { if (!d) return; Object.assign(S.design, QRE.DEFAULTS, JSON.parse(JSON.stringify(d))); refreshAll(); },
    // Full-size scene for a saved code, frame and logo included, for ZIPs and sticker sheets.
    sceneFor(code, design) {
      const d = Object.assign({}, QRE.DEFAULTS, design || code.design || {});
      if (d.logo && d.logo.key) d.logo = logoData(d.logo.key, d.fg.type === 'solid' ? d.fg.c : d.fg.c1);
      return QRE.build(code.shortUrl, d);
    }
  };
})(window);
