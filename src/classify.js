// Classifies Tailwind classes by the CSS property they set, so that conflicting classes on
// one element can be resolved deterministically (Tailwind gives no ordering guarantee between
// two classes that set the same property).

const ALL4 = ['t', 'r', 'b', 'l'];
const SIDE_MAP = { '': ALL4, x: ['l', 'r'], y: ['t', 'b'], t: ['t'], b: ['b'], s: ['l'], e: ['r'], l: ['l'], r: ['r'] };
const CORNER_MAP = {
  '': ['tl', 'tr', 'br', 'bl'], t: ['tl', 'tr'], b: ['bl', 'br'], s: ['tl', 'bl'], e: ['tr', 'br'], l: ['tl', 'bl'], r: ['tr', 'br'],
  tl: ['tl'], tr: ['tr'], br: ['br'], bl: ['bl'], ss: ['tl'], se: ['tr'], es: ['bl'], ee: ['br'],
};

const DISPLAY = new Set(['block', 'inline-block', 'inline', 'flex', 'inline-flex', 'grid', 'inline-grid', 'hidden', 'table',
  'table-row', 'table-cell', 'contents', 'flow-root', 'list-item', 'table-caption', 'table-column', 'table-header-group']);
const POSITION = new Set(['static', 'fixed', 'absolute', 'relative', 'sticky']);
const FONT_WEIGHT = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[(bolder|lighter|\d+)\])$/;
const FONT_SIZE = /^text-(xs|sm|base|lg|xl|\dxl|fs-\d|display-\d|\[(\.?\d|calc|min|clamp|length:)[^\]]*\])$/;

/** Split "md:hover:[&>*]:px-3" → { variant: "md:hover:[&>*]", util: "px-3" } respecting brackets. */
export function splitVariant(cls) {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i];
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth--;
    else if (ch === ':' && depth === 0) last = i;
  }
  return last === -1 ? { variant: '', util: cls } : { variant: cls.slice(0, last), util: cls.slice(last + 1) };
}

/**
 * @returns {{ key: string, parts: string[] } | null}  key = variant + property group;
 *   parts = which sides/corners it covers (a class is overridden when later classes cover all its parts).
 */
export function classify(cls) {
  const { variant, util: raw } = splitVariant(cls);
  const util = raw.replace(/!$/, '').replace(/^-/, '');
  const g = group(util);
  if (!g) return null;
  return { key: `${variant}|${g.group}`, parts: g.parts ?? ['*'] };
}

function group(u) {
  let m;
  if ((m = u.match(/^([pm])([xytbserl]?)-/))) return { group: m[1] === 'p' ? 'padding' : 'margin', parts: SIDE_MAP[m[2]] };
  if (DISPLAY.has(u)) return { group: 'display' };
  if (POSITION.has(u)) return { group: 'position' };
  if ((m = u.match(/^(top|right|bottom|left|start|end|inset|inset-x|inset-y)-/))) {
    const s = { top: ['t'], right: ['r'], bottom: ['b'], left: ['l'], start: ['l'], end: ['r'], inset: ALL4, 'inset-x': ['l', 'r'], 'inset-y': ['t', 'b'] }[m[1]];
    return { group: 'inset', parts: s };
  }
  if (/^text-(left|center|right|justify|start|end)$/.test(u)) return { group: 'text-align' };
  if (/^text-(wrap|nowrap|balance|pretty)$/.test(u)) return { group: 'text-wrap' };
  if (FONT_SIZE.test(u)) return { group: 'font-size' };
  if (/^text-(ellipsis|clip)$/.test(u)) return { group: 'text-overflow' };
  if (u.startsWith('text-')) return { group: 'color' };
  if (/^bg-(\(image:|none$|linear-|radial-|conic-|\[(linear|radial|url))/.test(u)) return { group: 'bg-image' };
  if (u.startsWith('bg-clip-')) return { group: 'bg-clip' };
  if (/^bg-(no-repeat|repeat)/.test(u)) return { group: 'bg-repeat' };
  if (/^bg-(center|top|bottom|left|right|position-)/.test(u)) return { group: 'bg-position' };
  if (/^bg-(size-|cover$|contain$|auto$)/.test(u)) return { group: 'bg-size' };
  if (u.startsWith('bg-')) return { group: 'bg-color' };
  if ((m = u.match(/^border(?:-([xytbserl]))?(?:-(\d+|px|\[(?:length:)?\d*\.?\d+(?:px|em|rem)?\]))?$/))) return { group: 'border-width', parts: SIDE_MAP[m[1] ?? ''] };
  if (/^border-(solid|dashed|dotted|double|none|hidden)$/.test(u)) return { group: 'border-style' };
  if (/^border-(collapse|separate)$/.test(u)) return { group: 'border-collapse' };
  if ((m = u.match(/^border-([xytbserl])-/))) return { group: 'border-color', parts: SIDE_MAP[m[1]] };
  if (u.startsWith('border-')) return { group: 'border-color', parts: ALL4 };
  if ((m = u.match(/^rounded(?:-(tl|tr|br|bl|ss|se|es|ee|[tbserl]))?(?:-.+)?$/))) return { group: 'radius', parts: CORNER_MAP[m[1] ?? ''] };
  if (FONT_WEIGHT.test(u)) return { group: 'font-weight' };
  if (/^font-(sans|serif|mono)$/.test(u)) return { group: 'font-family' };
  if (u.startsWith('leading-')) return { group: 'leading' };
  if (/^shadow(-|$)/.test(u) && !/^shadow-(black|white|primary)/.test(u)) return { group: 'shadow' };
  if ((m = u.match(/^(w|min-w|max-w|h|min-h|max-h|size)-/))) return { group: m[1] };
  if (/^flex-(row|col|row-reverse|col-reverse)$/.test(u)) return { group: 'flex-direction' };
  if (/^flex-(wrap|nowrap|wrap-reverse)$/.test(u)) return { group: 'flex-wrap' };
  if (/^flex-(1|auto|initial|none|\[.*\])$/.test(u)) return { group: 'flex' };
  if (/^(grow|shrink)(-|$)/.test(u)) return { group: u.split('-')[0] };
  if ((m = u.match(/^(justify|items|self|content|place-content|place-items|basis|order|opacity|z|cursor|whitespace|float|align|select)-/))) {
    if (m[1] === 'content' && u.startsWith('content-[')) return { group: 'content' };
    return { group: m[1] };
  }
  if ((m = u.match(/^gap(-[xy])?-/))) return { group: 'gap', parts: m[1] === '-x' ? ['x'] : m[1] === '-y' ? ['y'] : ['x', 'y'] };
  if ((m = u.match(/^overflow(-[xy])?-/))) return { group: 'overflow', parts: m[1] === '-x' ? ['x'] : m[1] === '-y' ? ['y'] : ['x', 'y'] };
  if (/^(no-underline|underline|line-through|overline)$/.test(u)) return { group: 'decoration-line' };
  if (/^(visible|invisible|collapse)$/.test(u)) return { group: 'visibility' };
  if (/^(uppercase|lowercase|capitalize|normal-case)$/.test(u)) return { group: 'text-transform' };
  if (/^(italic|not-italic)$/.test(u)) return { group: 'font-style' };
  if (/^pointer-events-/.test(u)) return { group: 'pointer-events' };
  if (/^(sr-only|not-sr-only)$/.test(u)) return { group: 'sr' };
  return null;
}

/**
 * Resolve conflicts among a list of { cls, prio } (higher prio wins; at equal prio the later one wins).
 * A class is dropped when winning classes in the same variant+group cover all of its sides.
 */
export function resolveConflicts(items) {
  const info = items.map((it, i) => ({ ...it, i, c: classify(it.cls) }));
  const keep = info.map(() => true);
  for (const a of info) {
    if (!a.c) continue;
    const covered = new Set();
    for (const b of info) {
      if (b === a || !b.c || b.c.key !== a.c.key) continue;
      const ai = a.cls.endsWith('!'), bi = b.cls.endsWith('!');
      const wins = bi !== ai ? bi : b.prio > a.prio || (b.prio === a.prio && b.i > a.i);
      if (wins) b.c.parts.forEach((p) => covered.add(p));
    }
    if (a.c.parts.every((p) => covered.has(p) || covered.has('*'))) keep[a.i] = false;
  }
  return info.filter((_, i) => keep[i]);
}
