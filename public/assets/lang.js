/* Languages.
   1. Remembers the language a visitor picks from the header menu.
   2. On English pages, offers the visitor's browser language in one line, once, without redirecting.
   3. On translated pages, translates text the scripts add while the page runs (toasts, dashboard rows,
      generator hints), using the dictionary in assets/i18n/<lang>.js: exact sentences first, then
      patterns with numbers and names in them. */
(() => {
  'use strict';
  const SITE = window.SITE || {};
  const lang = SITE.lang || document.documentElement.lang.slice(0, 2) || 'en';
  const store = {
    get() { try { return localStorage.getItem('sc-lang'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem('sc-lang', v); } catch (e) { /* private mode */ } }
  };

  /* ---------- the header menu ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('.langmenu a[data-lang]');
    if (a) store.set(a.dataset.lang);
    document.querySelectorAll('.langmenu[open]').forEach(d => { if (!d.contains(e.target)) d.removeAttribute('open'); });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const d = document.querySelector('.langmenu[open]');
    if (d) { d.removeAttribute('open'); d.querySelector('summary').focus(); }
  });

  /* ---------- back from sign-in or checkout ----------
     The sign-in email and Stripe return people to the English home page. If they had picked a
     language from the menu, send them on to the same place in that language. */
  const saved = store.get();
  if (lang === 'en' && saved && saved !== 'en' && (/[?&]paid=/.test(location.search) || /^#(dashboard|pricing)$/.test(location.hash))) {
    const a = document.querySelector(`.langmenu a[data-lang="${saved}"]`);
    if (a) { const u = new URL(a.getAttribute('href'), location.href); u.search = location.search; u.hash = location.hash; location.replace(u.href); return; }
  }

  /* ---------- the one-line offer ---------- */
  const OFFER = {
    es: ['Esta página también está en español.', 'Ver en español', 'No, gracias'],
    pt: ['Esta página também está em português.', 'Ver em português', 'Não, obrigado'],
    de: ['Diese Seite gibt es auch auf Deutsch.', 'Auf Deutsch ansehen', 'Nein, danke']
  };
  if (lang === 'en' && !store.get()) {
    const want = (navigator.languages || [navigator.language || 'en']).map(l => String(l).slice(0, 2).toLowerCase()).find(c => c === 'en' || OFFER[c]);
    const target = want && want !== 'en' && document.querySelector(`.langmenu a[data-lang="${want}"]`);
    if (target) {
      const [msg, go, no] = OFFER[want];
      const bar = document.createElement('div');
      bar.className = 'langoffer';
      bar.lang = target.getAttribute('lang');
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', msg);
      bar.innerHTML = `<p>${msg}</p><a class="btn sm" href="${target.getAttribute('href')}"><span>${go}</span></a><button type="button" class="linkbtn">${no}</button>`;
      bar.querySelector('a').addEventListener('click', () => store.set(want));
      bar.querySelector('button').addEventListener('click', () => { store.set('en'); bar.remove(); });
      const header = document.querySelector('header.nav');
      if (header) header.after(bar); else document.body.prepend(bar);
    }
  }

  /* ---------- text the scripts add ---------- */
  const I = window.I18N;
  if (!I || lang === 'en') return;
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const D = I.d || {};
  const P = (I.p || []).map(([en, to]) => {
    const names = [];
    const src = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\d+)\\\}/g, (m, n) => { names.push(n); return '([\\s\\S]*?)'; });
    return { re: new RegExp('^' + src + '$'), names, to };
  });
  const tr = s => {
    const k = norm(s);
    if (!k || !/\p{L}/u.test(k)) return null;
    if (D[k] != null) return D[k];
    for (const p of P) {
      const m = k.match(p.re);
      if (m) {
        const v = {};
        p.names.forEach((n, i) => { v[n] = m[i + 1]; });
        return p.to.replace(/\{(\d+)\|([^|}]*)\|([^}]*)\}/g, (x, n, one, many) => (v[n] ? many : one)).replace(/\{(\d+)\}/g, (x, n) => (v[n] != null ? (tr(v[n]) || v[n]) : x));
      }
    }
    return null;
  };
  const INLINE = /^(A|B|STRONG|I|EM|SPAN|BR|CODE|SMALL|KBD|SUP|SUB|ABBR|TIME|MARK|U|S|WBR)$/;
  const SKIP = /^(SCRIPT|STYLE|SVG|TEXTAREA|SELECT|INPUT|PRE|CANVAS|IMG)$/;
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const quiet = el => el.closest && el.closest('[translate="no"],.notranslate,[contenteditable]');
  const inlineOnly = el => [...el.children].every(c => INLINE.test(c.tagName) && inlineOnly(c));
  const directText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
  const busy = new WeakSet();

  const attrs = el => {
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = tr(v); if (t != null && t !== v) el.setAttribute(a, t); }
    }
  };
  const visit = el => {
    if (!el || el.nodeType !== 1 || quiet(el)) return;
    attrs(el); // fields and images too: their placeholder, title and alt
    if (SKIP.test(el.tagName)) return;
    if (directText(el) && inlineOnly(el)) {
      const t = tr(el.innerHTML);
      if (t != null && norm(t) !== norm(el.innerHTML)) { busy.add(el); el.innerHTML = t; return; }
    }
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3) { const t = tr(n.nodeValue); if (t != null && t !== norm(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, t); }
      else visit(n);
    }
  };
  const textChanged = node => {
    const el = node.parentElement;
    if (!el || busy.has(el)) return;
    if (inlineOnly(el)) visit(el);
    else { const t = tr(node.nodeValue); if (t != null && t !== norm(node.nodeValue)) node.nodeValue = node.nodeValue.replace(/\S[\s\S]*\S|\S/, t); }
  };
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'attributes') { if (!quiet(m.target)) attrs(m.target); continue; }
      if (m.type === 'characterData') { textChanged(m.target); continue; }
      if (busy.has(m.target)) { busy.delete(m.target); continue; }
      for (const n of m.addedNodes) n.nodeType === 3 ? textChanged(n) : visit(n);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  window.T = s => tr(s) ?? s; // for scripts that need a string outside the page (downloads, confirm text)
})();
