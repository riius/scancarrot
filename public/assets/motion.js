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
  // Big carrots (hero and footer): their floating QR codes drift with the pointer over the section
  // (one short rAF loop per carrot, running only while it eases).
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) document.querySelectorAll('.fqhost').forEach(host => {
    const area = host.closest('section, footer') || host.parentElement;
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const clamp = v => Math.max(-1, Math.min(1, v));
    const tick = () => {
      cx += (tx - cx) * 0.09; cy += (ty - cy) * 0.09;
      host.style.setProperty('--mx', cx.toFixed(3)); host.style.setProperty('--my', cy.toFixed(3));
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
    area.addEventListener('pointermove', e => {
      const r = host.getBoundingClientRect();
      tx = clamp((e.clientX - (r.left + r.width / 2)) / 420); ty = clamp((e.clientY - (r.top + r.height / 2)) / 260); go();
    });
    area.addEventListener('pointerleave', () => { tx = 0; ty = 0; go(); });
  });
  if (reduce || !('IntersectionObserver' in window)) { document.documentElement.classList.remove('js'); return; }
  const groups = new Map();
  els.forEach(el => { el.classList.add('rv'); const p = el.parentElement; const i = groups.get(p) || 0; groups.set(p, i + 1); el.style.transitionDelay = Math.min(i, 6) * 45 + 'ms'; });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(el => io.observe(el));
  document.addEventListener('focusin', e => { const r = e.target.closest && e.target.closest('.rv:not(.in)'); if (r) r.classList.add('in'); });
})();
