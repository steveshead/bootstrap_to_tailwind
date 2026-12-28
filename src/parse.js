import { Parser } from 'htmlparser2';

/** Placeholder char used to blank out template code while keeping string offsets identical. */
export const MASK = '\uE000';

// Template syntaxes whose contents must never be parsed or rewritten.
const TEMPLATE_PATTERNS = [
  /<\?(?:php|=)?[\s\S]*?(?:\?>|$)/g, // PHP (unterminated block runs to EOF, as PHP does)
  /<%[\s\S]*?%>/g,                  // ERB / EJS / ASP
  /\{\{--[\s\S]*?--\}\}/g,          // Blade comments
  /\{!![\s\S]*?!!\}/g,              // Blade raw echo
  /\{\{[\s\S]*?\}\}/g,              // Blade / Twig / Handlebars / Vue / Angular
  /\{%[\s\S]*?%\}/g,                // Twig / Jinja / Liquid
  /\{#[\s\S]*?#\}/g,                // Twig comments
];

/**
 * Replace template code with MASK chars (newlines kept) so the HTML parser sees
 * plain markup but every offset still points at the same place in the original.
 */
export function maskTemplates(src) {
  let out = src;
  for (const re of TEMPLATE_PATTERNS) {
    out = out.replace(re, (m) => m.replace(/[^\n]/g, MASK));
  }
  return out;
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/**
 * Parse (masked) markup into a light tree with parent links and source offsets.
 * Each element: { name, attribs, start, openEnd, parent, children, classes, classAttr }
 *   classAttr: { valueStart, valueEnd, quote } | null  (offsets of the value inside the quotes)
 */
export function parseTree(masked) {
  const root = { name: '#root', children: [], parent: null, attribs: {}, classes: [] };
  let current = root;
  const all = [];

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const start = parser.startIndex;
        const openEnd = parser.endIndex + 1;
        const el = {
          name,
          attribs,
          start,
          openEnd,
          parent: current,
          children: [],
          classAttr: locateClassAttr(masked, start, openEnd),
        };
        el.classes = el.classAttr ? splitClasses(masked.slice(el.classAttr.valueStart, el.classAttr.valueEnd)) : [];
        current.children.push(el);
        all.push(el);
        if (!VOID.has(name)) current = el;
      },
      onclosetag(name) {
        if (VOID.has(name)) return;
        // Walk up to the matching open element (tolerates unclosed/misnested tags).
        let n = current;
        while (n && n !== root && n.name !== name) n = n.parent;
        if (n && n !== root) current = n.parent;
      },
    },
    { lowerCaseTags: true, lowerCaseAttributeNames: true, recognizeSelfClosing: true, decodeEntities: false },
  );
  parser.write(masked);
  parser.end();
  return { root, elements: all };
}

/** Find the class="..." attribute inside an open tag, returning offsets of its value. */
function locateClassAttr(src, start, end) {
  const tag = src.slice(start, end);
  const re = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
  const m = re.exec(tag);
  if (!m) return null;
  const quote = m[1] !== undefined ? '"' : m[2] !== undefined ? "'" : '';
  const value = m[1] ?? m[2] ?? m[3];
  const valueStart = start + m.index + m[0].length - value.length - quote.length;
  // attrStart/attrEnd span the whole ` class="…"` (leading whitespace included) so it can be removed.
  return { valueStart, valueEnd: valueStart + value.length, quote, attrStart: start + m.index, attrEnd: start + m.index + m[0].length };
}

/** Split a class value into tokens. Tokens containing template code are returned as-is (they contain MASK). */
export function splitClasses(value) {
  return value.split(/\s+/).filter(Boolean);
}

/** 1-based line number for an offset. */
export function lineAt(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

export function hasClass(el, c) {
  return !!el && Array.isArray(el.classes) && el.classes.includes(c);
}

export function closest(el, pred) {
  for (let n = el?.parent; n && n.name !== '#root'; n = n.parent) if (pred(n)) return n;
  return null;
}
