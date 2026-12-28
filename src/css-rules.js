// A small, forgiving CSS rule walker: finds rule blocks (including inside @media/@supports/@layer/
// @container) with their exact offsets, so rules can be removed without touching anything else.

/** Normalize CSS text for comparison: no comments, minimal whitespace, `0.5` ≡ `.5`, no trailing `;`. */
export function normalizeCss(s) {
  return s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>+~()])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/;$/, '')
    .replace(/(^|[\s:,(\-])0\.(\d)/g, '$1.$2')
    .trim();
}

/**
 * Canonical form of a declaration block for fingerprinting: vendor-prefixed properties and values
 * (Autoprefixer output) are dropped, the last value per property wins, and properties are sorted.
 * So Bootstrap's rules still match after a theme's build pipeline has prefixed or reordered them.
 */
export function canonicalDecls(body) {
  const decls = new Map();
  for (const part of normalizeCss(body).split(/;(?![^(]*\))/)) {
    const i = part.indexOf(':');
    if (i < 1) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    let val = part.slice(i + 1).trim();
    if (prop.startsWith('-') && !prop.startsWith('--')) continue;
    if (/(^|[\s(,])-(webkit|moz|ms|o)-/.test(val)) continue;
    val = val.replace(/\b(flex:)?1 0 0%/, '$11 0 0').replace(/\s*!\s*important$/i, ' !important');
    decls.set(prop, `${prop}:${val}`);
  }
  return [...decls.values()].sort().join(';');
}

const GROUPING = /^@(media|supports|layer|container|document)\b/i;

/**
 * Walk the rules in css[start, end). Calls visit({ kind, start, end, prelude, body, key, parentAt }).
 * kind: 'rule' | 'at-block' (e.g. @keyframes/@font-face) | 'group' (@media …, recursed into).
 */
export function forEachRule(css, visit, start = 0, end = css.length, parentAt = '') {
  let i = start;
  let itemStart = start;
  while (i < end) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      i = close === -1 ? end : close + 2;
      if (css.slice(itemStart, i).trim().startsWith('/*')) itemStart = i; // a standalone comment
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipString(css, i, end);
      continue;
    }
    if (ch === ';') {
      // A statement at-rule (@import, @charset) or stray semicolon.
      i++;
      itemStart = i;
      continue;
    }
    if (ch === '{') {
      const close = matchBrace(css, i, end);
      const prelude = css.slice(itemStart, i).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const bodyStart = i + 1;
      const bodyEnd = close;
      const blockEnd = Math.min(close + 1, end);
      const rStart = itemStart + (css.slice(itemStart, i).length - css.slice(itemStart, i).trimStart().length);
      if (GROUPING.test(prelude)) {
        visit({ kind: 'group', start: rStart, end: blockEnd, prelude, bodyStart, bodyEnd, parentAt });
        forEachRule(css, visit, bodyStart, bodyEnd, normalizeCss(prelude));
      } else {
        const body = css.slice(bodyStart, bodyEnd);
        const kind = prelude.startsWith('@') ? 'at-block' : 'rule';
        // Minifiers may reorder a selector list; compare it as a sorted set.
        let pre = normalizeCss(prelude).replace(/^@-(webkit|moz|o)-/, '@');
        if (kind === 'rule') pre = pre.split(/,(?![^(]*\))/).sort().join(',');
        const key = `${parentAt}|${pre}{${kind === 'rule' ? canonicalDecls(body) : normalizeCss(body).replace(/-(webkit|moz|ms|o)-/g, '')}}`;
        visit({ kind, start: rStart, end: blockEnd, prelude, body, key, parentAt });
      }
      i = blockEnd;
      itemStart = i;
      continue;
    }
    if (ch === '}') {
      // Unbalanced closing brace; skip it.
      i++;
      itemStart = i;
      continue;
    }
    i++;
  }
}

function skipString(css, i, end) {
  const q = css[i];
  for (let j = i + 1; j < end; j++) {
    if (css[j] === '\\') j++;
    else if (css[j] === q || css[j] === '\n') return j + 1;
  }
  return end;
}

function matchBrace(css, open, end) {
  let depth = 0;
  for (let i = open; i < end; i++) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      i = close === -1 ? end : close + 1;
    } else if (ch === '"' || ch === "'") i = skipString(css, i, end) - 1;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return i;
  }
  return end;
}

/**
 * Remove rules whose fingerprint is in `fingerprints` (Bootstrap's own rules), keeping :root /
 * [data-bs-theme] custom-property blocks (the site's CSS may use var(--bs-…)). Grouping blocks left
 * empty are removed too. Returns { css, removed }.
 */
export function stripRules(css, fingerprints) {
  const cuts = [];
  const groups = [];
  forEachRule(css, (r) => {
    if (r.kind === 'group') return groups.push(r);
    if (/^(:root|\[data-bs-theme)/.test(r.prelude)) return;
    if (fingerprints.has(r.key)) cuts.push([r.start, r.end]);
  });
  if (!cuts.length) return { css, removed: 0 };
  let out = css;
  // Cut from the end so offsets stay valid; then drop @media blocks that became empty.
  for (const [s, e] of cuts.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + out.slice(e);
  let prev;
  do {
    prev = out;
    out = out.replace(/@(media|supports|container)\b[^{};]*\{(\s|\/\*[\s\S]*?\*\/)*\}/g, '');
  } while (out !== prev);
  return { css: out.replace(/\n{3,}/g, '\n\n'), removed: cuts.length };
}
