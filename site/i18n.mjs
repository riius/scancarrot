// Translation of built pages. The English pages are built as before; this module finds every
// piece of visible text in them (sentences with their inline markup, button and link labels,
// titles, alt text, tooltips, meta and JSON-LD descriptions) and swaps in a translation from a
// per-language dictionary, editing the HTML in place by source offsets so nothing else moves.
import { parse } from 'parse5';

const INLINE = new Set(['a', 'b', 'strong', 'i', 'em', 'span', 'br', 'code', 'small', 'kbd', 'sup', 'sub', 'abbr', 'time', 'mark', 'u', 's', 'wbr', 'bdi', 'q', 'cite', 'dfn', 'var', 'del', 'ins']);
const SKIP = new Set(['style', 'svg', 'math', 'textarea', 'select', 'pre']);
const ATTRS = ['title', 'alt', 'aria-label', 'placeholder', 'aria-description', 'data-tip', 'data-label', 'data-confirm'];
const META = new Set(['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description', 'og:image:alt', 'twitter:image:alt']);
const LD_KEYS = new Set(['name', 'text', 'description', 'headline', 'alternativeHeadline', 'abstract']);

export const norm = s => s.replace(/\s+/g, ' ').trim();
const hasWords = s => /\p{L}{2,}/u.test(s.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ''));
const attr = (n, k) => n.attrs && (n.attrs.find(a => a.name === k) || {}).value;
const noTranslate = n => attr(n, 'translate') === 'no' || /(^|\s)notranslate(\s|$)/.test(attr(n, 'class') || '');

function inlineOnly(n) {
  for (const c of n.childNodes || []) {
    if (c.nodeName === '#text' || c.nodeName === '#comment') continue;
    if (!INLINE.has(c.tagName) || !inlineOnly(c)) return false;
  }
  return true;
}
const directText = n => (n.childNodes || []).some(c => c.nodeName === '#text' && c.value.trim());

// Every translatable span of the page: { start, end, text (normalised key), kind }
export function units(html) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const out = [];
  const add = (start, end, kind) => {
    const raw = html.slice(start, end);
    const lead = raw.match(/^\s*/)[0].length, trail = raw.match(/\s*$/)[0].length;
    const text = norm(raw);
    if (!text || !hasWords(text)) return;
    out.push({ start: start + lead, end: end - trail, text, kind });
  };
  const walk = (n, quiet) => {
    const tag = n.tagName;
    if (tag && (SKIP.has(tag) || noTranslate(n))) quiet = true;
    if (tag && !quiet) {
      const loc = n.sourceCodeLocation;
      for (const a of ATTRS) {
        const al = loc && loc.attrs && loc.attrs[a];
        const v = attr(n, a);
        if (al && v && hasWords(v)) {
          const s = html.slice(al.startOffset, al.endOffset);
          const q = s.indexOf('=') + 1, quote = s[q];
          const vs = al.startOffset + q + (quote === '"' || quote === "'" ? 1 : 0);
          const ve = al.endOffset - (quote === '"' || quote === "'" ? 1 : 0);
          add(vs, ve, 'attr');
        }
      }
      if (tag === 'meta' && (META.has(attr(n, 'name')) || META.has(attr(n, 'property')))) {
        const al = loc && loc.attrs && loc.attrs.content;
        if (al) { const s = html.slice(al.startOffset, al.endOffset); const q = s.indexOf('=') + 1; add(al.startOffset + q + 1, al.endOffset - 1, 'attr'); }
      }
      if (tag === 'script') {
        if (attr(n, 'type') === 'application/ld+json' && n.childNodes[0]) {
          const st = loc.startTag.endOffset, en = loc.endTag.startOffset;
          out.push({ start: st, end: en, text: null, kind: 'ld', json: html.slice(st, en) });
        }
        return;
      }
    }
    if (tag === 'script' || tag === 'style') return;
    const kids = n.tagName === 'template' && n.content ? n.content.childNodes : n.childNodes;
    if (tag && !quiet && tag !== 'html' && tag !== 'head' && tag !== 'body' && directText(n) && inlineOnly(n) && n.sourceCodeLocation && n.sourceCodeLocation.startTag && n.sourceCodeLocation.endTag) {
      add(n.sourceCodeLocation.startTag.endOffset, n.sourceCodeLocation.endTag.startOffset, 'block');
      return;
    }
    for (const c of kids || []) {
      if (c.nodeName === '#text') { if (!quiet && c.value.trim() && c.sourceCodeLocation) add(c.sourceCodeLocation.startOffset, c.sourceCodeLocation.endOffset, 'text'); }
      else if (c.nodeName !== '#comment') walk(c, quiet);
    }
  };
  walk(doc, false);
  return out.sort((a, b) => a.start - b.start);
}

// Strings inside JSON-LD that a reader sees (names, answers, descriptions), never URLs or types.
export function ldStrings(json, cb) {
  const v = JSON.parse(json);
  const visit = o => {
    if (Array.isArray(o)) return o.map(visit);
    if (o && typeof o === 'object') {
      for (const k of Object.keys(o)) {
        if (LD_KEYS.has(k) && typeof o[k] === 'string' && hasWords(o[k])) o[k] = cb(o[k]);
        else o[k] = visit(o[k]);
      }
    }
    return o;
  };
  return JSON.stringify(visit(v));
}

// Every distinct string a page needs translated.
export function strings(html) {
  const set = new Set();
  for (const u of units(html)) {
    if (u.kind === 'ld') ldStrings(u.json, s => { set.add(norm(s)); return s; });
    else set.add(u.text);
  }
  return set;
}

// The page with every unit swapped for its translation; returns { html, missing }.
export function translate(html, dict) {
  const missing = new Set();
  // Links differ between builds (/qr/x/ vs qr/x.html), so a key also matches with its hrefs set aside,
  // and the translation then takes this page's hrefs in order.
  const HREF = /href="[^"]*"/g;
  if (!dict.__byShape) Object.defineProperty(dict, '__byShape', { value: new Map(Object.entries(dict).filter(([k]) => k.includes('href="')).map(([k, v]) => [k.replace(HREF, 'href=""'), v])) });
  const look = t => {
    const k = norm(t);
    if (dict[k] != null) return dict[k];
    const v = dict.__byShape.get(k.replace(HREF, 'href=""'));
    if (v != null) { const hrefs = k.match(HREF) || []; let i = 0; return v.replace(HREF, m => hrefs[i++] || m); }
    missing.add(k); return t;
  };
  let out = '', at = 0;
  for (const u of units(html)) {
    out += html.slice(at, u.start);
    if (u.kind === 'ld') out += ldStrings(u.json, look).replace(/</g, '\\u003c');
    else {
      let t = look(u.text);
      if (u.kind === 'attr') t = t.replace(/"/g, '&quot;');
      out += t;
    }
    at = u.end;
  }
  return { html: out + html.slice(at), missing };
}
