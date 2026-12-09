/* Light motion layer: sheets press into place as they scroll in (one IntersectionObserver, no scroll listeners). */
(function () {
  'use strict';
  const mb = document.getElementById('menuBtn'), sn = document.getElementById('sheetNav');
  if (mb && sn) {
    const set = open => { mb.setAttribute('aria-expanded', open); sn.hidden = !open; document.body.style.overflow = open ? 'hidden' : ''; };
    mb.addEventListener('click', () => set(sn.hidden));
    sn.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sn.hidden) { set(false); mb.focus(); } });
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sel = '.sechead,.howhead,.step,.idxrow,.plan,.faqlist details,.promises li,.pledgelist li,.gsteps li,.stmtcopy,.stmtnum,.tips,.relist';
  const els = Array.from(document.querySelectorAll(sel));
  // Smooth scroll only for clicked in-page links (keyboard focus jumps instantly).
  if (!reduce) document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href*="#"]'); if (!a || e.defaultPrevented) return;
    const url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || !url.hash || url.hash === '#dashboard') return;
    const el = document.getElementById(url.hash.slice(1)); if (!el || el.closest('[hidden]')) return;
    e.preventDefault(); el.scrollIntoView({ behavior: 'smooth' }); history.pushState(null, '', url.hash);
  });
  if (reduce || !('IntersectionObserver' in window)) { document.documentElement.classList.remove('js'); return; }
  const groups = new Map();
  els.forEach(el => { el.classList.add('rv'); const p = el.parentElement; const i = groups.get(p) || 0; groups.set(p, i + 1); el.style.transitionDelay = Math.min(i, 6) * 45 + 'ms'; });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(el => io.observe(el));
  document.addEventListener('focusin', e => { const r = e.target.closest && e.target.closest('.rv:not(.in)'); if (r) r.classList.add('in'); });
})();
