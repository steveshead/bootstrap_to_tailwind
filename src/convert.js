// Converts one HTML/PHP/template document from Bootstrap 5 classes to Tailwind v4 classes.
// Only class attribute values (and Bootstrap <link>/<script> tags) are rewritten; every other
// byte of the source — formatting, template code, comments — is preserved.
import { MASK, maskTemplates, parseTree } from './parse.js';
import { mapUtility, applyOpacityModifiers } from './maps/utilities.js';
import { mapComponent, contextClasses, elementClasses, STATE_CLASSES, HOOK_CLASSES } from './maps/components.js';
import { resolveConflicts } from './classify.js';
import { THEME_COLORS } from './theme.js';
import { bootstrapClasses } from './bootstrap-data.js';

function lineIndex(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
  return (off) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= off) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}

function makeCtx() {
  const ctx = {
    has: (n, c) => !!n && Array.isArray(n.classes) && n.classes.includes(c),
    closest: (el, pred) => {
      for (let n = el?.parent; n && n.name !== '#root'; n = n.parent) if (pred(n)) return n;
      return null;
    },
    selfOrAncestor: (el, pred) => (el && pred(el) ? el : ctx.closest(el, pred)),
  };
  return ctx;
}

/** Priority of a component token: modifiers (btn-primary) beat their base (btn); color variants beat other modifiers. */
function componentPrio(tok) {
  const depth = tok.split('-').length;
  const color = THEME_COLORS.some((c) => tok.endsWith(`-${c}`));
  return 2 + depth * 0.1 + (color ? 0.05 : 0);
}

/**
 * @param {string} src     original file contents
 * @param {object} opts    { keepClasses, keep: Set (Bootstrap names to keep beside the Tailwind ones), cssHref, jsHref }
 * @returns {{ output, stats, issues, removedClasses:Set, keptClasses:Set, generated:Set }}
 */
export function convertDocument(src, opts = {}) {
  const masked = maskTemplates(src);
  const { elements } = parseTree(masked);
  const ctx = makeCtx();
  const lineOf = lineIndex(src);
  const edits = [];
  const issues = [];
  const removed = new Set();
  const kept = new Set();
  const generatedAll = new Set();
  const bsClasses = bootstrapClasses();
  const assets = { css: false, js: false };
  const keepTok = (tok) => opts.keepClasses || opts.keep?.has(tok);
  const stats = { elements: 0, tokens: 0, converted: 0, kept: 0, unmapped: 0, dynamic: 0 };
  const issue = (type, el, detail) => issues.push({ type, line: lineOf(el.start), detail });

  for (const el of elements) {
    handleAssetTag(el, src, edits, issues, lineOf, opts, assets);

    const parts = []; // { cls, prio } or { raw }
    let touched = false;
    const tokens = [];
    if (el.classAttr) {
      const v = masked.slice(el.classAttr.valueStart, el.classAttr.valueEnd);
      for (const m of v.matchAll(/\S+/g)) {
        const s = el.classAttr.valueStart + m.index;
        tokens.push({ masked: m[0], original: src.slice(s, s + m[0].length) });
      }
    }
    const staticTokens = tokens.filter((t) => !t.masked.includes(MASK)).map((t) => t.masked);

    for (const t of tokens) {
      const tok = t.masked;
      if (tok.includes(MASK)) {
        parts.push({ raw: t.original });
        stats.dynamic++;
        issue('dynamic', el, t.original.trim());
        continue;
      }
      stats.tokens++;
      if (STATE_CLASSES.has(tok)) {
        parts.push({ raw: tok });
        continue;
      }
      if (/^(bg|text|border)-opacity-/.test(tok)) continue; // merged below
      const comp = mapComponent(tok, el, ctx);
      if (comp !== undefined) {
        if (HOOK_CLASSES.has(tok) || keepTok(tok)) parts.push({ raw: tok });
        else removed.add(tok);
        if (keepTok(tok) && !HOOK_CLASSES.has(tok)) kept.add(tok);
        const prio = comp.prio ?? componentPrio(tok);
        comp.forEach((cls) => parts.push({ cls, prio }));
        stats.converted++;
        touched = true;
        continue;
      }
      const util = mapUtility(tok);
      if (util) {
        if (opts.keep?.has(tok) && !util.includes(tok)) {
          parts.push({ raw: tok });
          kept.add(tok);
        } else removed.add(tok);
        util.forEach((cls) => parts.push({ cls, prio: 3 }));
        stats.converted++;
        touched = true;
        continue;
      }
      parts.push({ raw: tok });
      if (bsClasses.has(tok)) {
        stats.unmapped++;
        issue('unmapped', el, tok);
      } else stats.kept++;
    }

    const ctxCls = contextClasses(el, ctx);
    const elCls = elementClasses(el, ctx);
    if (ctxCls.length || elCls.length) touched = true;
    ctxCls.forEach((cls) => parts.push({ cls, prio: 1 }));
    elCls.forEach((cls) => parts.push({ cls, prio: 2 }));
    if (!touched && !staticTokens.some((t) => /^(bg|text|border)-opacity-/.test(t))) continue;
    stats.elements++;

    // Where the site's own CSS styles a kept Bootstrap class on this element, Bootstrap's utilities
    // won through !important; give the converted utilities Tailwind's `!` so they still do.
    if (staticTokens.some((t) => opts.keep?.has(t))) for (const p of parts) if (p.prio === 3 && p.cls && !p.cls.endsWith('!')) p.cls += '!';
    // Resolve conflicts between generated classes, keeping raw tokens in place.
    const generated = parts.filter((p) => p.cls);
    const winners = new Set(resolveConflicts(generated).map((w) => w.i));
    let out = [];
    let gi = 0;
    for (const p of parts) {
      if (p.raw !== undefined) out.push(p.raw);
      else if (winners.has(gi++)) out.push(p.cls);
    }
    // Opacity modifiers (bg-opacity-50 …) fold into the color class.
    const op = applyOpacityModifiers(staticTokens, out);
    out = op.classes;
    op.consumed.forEach((t) => removed.add(t));
    for (const u of op.unresolved) issue('unmapped', el, `${u} (no color class to apply it to)`);
    out = dedupe(out);
    for (const p of parts) if (p.cls) generatedAll.add(p.cls);

    if (el.classAttr && !out.length) {
      edits.push({ start: el.classAttr.attrStart, end: el.classAttr.attrEnd, text: '' });
    } else if (el.classAttr) {
      edits.push(classValueEdit(el.classAttr, out, parts));
    } else if (out.length) {
      const tag = masked.slice(el.start, el.openEnd);
      if (tag.includes(MASK)) {
        issue('dynamic', el, `<${el.name}> has template-generated attributes; add these classes by hand: ${out.join(' ')}`);
        continue;
      }
      const at = el.start + 1 + el.name.length;
      edits.push({ start: at, end: at, text: ` class="${out.join(' ')}"` });
    }
  }

  detectJsComponents(elements, issues, lineOf);
  ensureAssets(masked, elements, edits, issues, lineOf, opts, assets, stats);
  return { output: applyEdits(src, edits), stats, issues, removedClasses: removed, keptClasses: kept, generated: generatedAll };
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((c) => (seen.has(c) ? false : (seen.add(c), true)));
}

/**
 * Build the edit for a class attribute. Generated classes may contain quotes (content-['']); Tailwind
 * reads them straight from the file, so they must not be HTML-escaped. Instead pick an attribute quote
 * style that doesn't clash, switching ' ↔ " (or adding quotes to an unquoted attribute) when needed.
 */
function classValueEdit(attr, out, parts) {
  const raws = parts.filter((p) => p.raw !== undefined).map((p) => p.raw).join(' ');
  const gen = out.join(' ');
  const q = attr.quote;
  const fits = (c) => !raws.includes(c);
  const needs = (c) => gen.includes(c);
  let quote = q;
  if (!q || needs(q)) quote = !needs('"') && fits('"') ? '"' : !needs("'") && fits("'") ? "'" : q || '"';
  let text = gen;
  if (needs(quote)) {
    // Last resort: escape inside generated classes only (raw template code stays byte-for-byte).
    const rawSet = new Set(parts.filter((p) => p.raw !== undefined).map((p) => p.raw));
    text = out.map((c) => (rawSet.has(c) ? c : c.replaceAll(quote, quote === '"' ? '&quot;' : '&#39;'))).join(' ');
  }
  if (quote === q) return { start: attr.valueStart, end: attr.valueEnd, text };
  const s = attr.valueStart - (q ? 1 : 0);
  const e = attr.valueEnd + (q ? 1 : 0);
  return { start: s, end: e, text: quote + text + quote };
}

function applyEdits(src, edits) {
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let out = src;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

// ------------------------------------------------------- asset tags -----

const BS_CSS = /(^|[/@])bootstrap(\.rtl)?(\.min)?\.css(\?|$)|bootstrap@[\d.]+\/dist\/css\/bootstrap|\/bootstrap\/[\d.]+\/css\/bootstrap/i;
const BS_JS = /(^|[/@])bootstrap(\.bundle)?(\.min)?\.js(\?|$)|bootstrap@[\d.]+\/dist\/js\/bootstrap|\/bootstrap\/[\d.]+\/js\/bootstrap/i;

function handleAssetTag(el, src, edits, issues, lineOf, opts, assets = {}) {
  if (el.name === 'link' && /stylesheet/i.test(el.attribs.rel ?? '') && BS_CSS.test(el.attribs.href ?? '') && !/icons/i.test(el.attribs.href)) {
    edits.push({ start: el.start, end: el.openEnd, text: assets.css ? '' : `<link rel="stylesheet" href="${opts.cssHref ?? 'bs2tw/bs2tw.css'}">` });
    assets.css = true;
    issues.push({ type: 'asset', line: lineOf(el.start), detail: `Replaced Bootstrap stylesheet (${el.attribs.href})` });
  }
  if (el.name === 'script' && BS_JS.test(el.attribs.src ?? '')) {
    edits.push({ start: el.start, end: el.openEnd, text: `<script src="${opts.jsHref ?? 'bs2tw/bs2tw.js'}" defer>` });
    assets.js = true;
    issues.push({ type: 'asset', line: lineOf(el.start), detail: `Replaced Bootstrap JS (${el.attribs.src}) with the bs2tw runtime` });
  }
  if (el.name === 'script' && /popper/i.test(el.attribs.src ?? '')) {
    issues.push({ type: 'asset', line: lineOf(el.start), detail: `Popper (${el.attribs.src}) is no longer needed unless other code uses it` });
  }
}

/**
 * Pages that never linked bootstrap.css (e.g. a theme bundling Bootstrap into its own stylesheet)
 * still need the Tailwind CSS: link it before the first stylesheet, so the theme's CSS keeps the
 * last word as before. Likewise add the runtime when the page uses data-bs-* but loaded no Bootstrap JS.
 */
function ensureAssets(masked, elements, edits, issues, lineOf, opts, assets, stats) {
  if (!stats.converted) return;
  const head = elements.find((e) => e.name === 'head');
  if (!assets.css && head) {
    const firstSheet = elements.find((e) => e.name === 'link' && /stylesheet/i.test(e.attribs.rel ?? '') && e.start > head.start);
    const closeHead = masked.search(/<\/head\s*>/i);
    const at = firstSheet ? firstSheet.start : closeHead;
    if (at > -1) {
      const indent = firstSheet ? (masked.slice(masked.lastIndexOf('\n', at) + 1, at).match(/^\s*/)?.[0] ?? '') : '';
      edits.push({ start: at, end: at, text: `<link rel="stylesheet" href="${opts.cssHref ?? 'bs2tw/bs2tw.css'}">\n${firstSheet ? indent : ''}` });
      issues.push({ type: 'asset', line: lineOf(at), detail: 'Linked the Tailwind CSS (bs2tw.css); this page had no Bootstrap stylesheet link to replace' });
    }
  }
  const usesBsJs = elements.some((e) => e.attribs['data-bs-toggle'] || e.attribs['data-bs-dismiss']);
  const closeBody = masked.search(/<\/body\s*>/i);
  if (!assets.js && usesBsJs && closeBody > -1) {
    edits.push({ start: closeBody, end: closeBody, text: `<script src="${opts.jsHref ?? 'bs2tw/bs2tw.js'}" defer></script>\n` });
    issues.push({ type: 'asset', line: lineOf(closeBody), detail: 'Added the bs2tw runtime for data-bs-* components' });
  }
}

// -------------------------------------------- JS components needing work -----

function detectJsComponents(elements, issues, lineOf) {
  const seen = new Set();
  const note = (el, key, detail) => {
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({ type: 'component', line: lineOf(el.start), detail });
  };
  for (const el of elements) {
    const t = el.attribs['data-bs-toggle'];
    if (t === 'tooltip' || t === 'popover') note(el, t, `${t}s need a replacement (e.g. Floating UI, Flowbite or Alpine). The bs2tw runtime only shows the title natively.`);
    if (el.classes.includes('carousel')) note(el, 'carousel', 'Carousel is not converted: replace with a Tailwind/Alpine carousel or keep Bootstrap\'s carousel CSS for it.');
    if (el.attribs['data-bs-spy'] === 'scroll') note(el, 'scrollspy', 'Scrollspy is not supported by the bs2tw runtime.');
    const theme = el.attribs['data-bs-theme'];
    if (theme === 'dark' && ['html', 'body'].includes(el.name)) note(el, 'dark', 'Site-wide data-bs-theme="dark" is not converted: only navbars and dropdowns get dark styles. Use Tailwind dark: variants for the rest.');
  }
}
