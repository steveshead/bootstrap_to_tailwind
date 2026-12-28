// Bootstrap 5 utility classes → Tailwind v4 classes.
import { THEME_COLORS } from '../theme.js';

export const BREAKPOINTS = { sm: 'sm', md: 'md', lg: 'lg', xl: 'xl', xxl: '2xl' };

// Bootstrap spacer scale (0, .25, .5, 1, 1.5, 3 rem) in Tailwind's .25rem units.
export const SPACE = { 0: '0', 1: '1', 2: '2', 3: '4', 4: '6', 5: '12' };
// Half a gutter, for row margins / column padding.
export const HALF_GUTTER = { 0: '0', 1: '0.5', 2: '1', 3: '2', 4: '3', 5: '6' };

const SIDES = { '': '', t: 't', b: 'b', s: 's', e: 'e', x: 'x', y: 'y' };

const DISPLAY = {
  none: 'hidden', inline: 'inline', 'inline-block': 'inline-block', block: 'block', grid: 'grid',
  'inline-grid': 'inline-grid', table: 'table', 'table-row': 'table-row', 'table-cell': 'table-cell',
  flex: 'flex', 'inline-flex': 'inline-flex', contents: 'contents', 'list-item': 'list-item',
};

const POS_VALUES = { 0: '0', 50: '1/2', 100: 'full' };

// One-to-one names.
const STATIC = {
  // flex
  'flex-row': 'flex-row', 'flex-column': 'flex-col', 'flex-row-reverse': 'flex-row-reverse',
  'flex-column-reverse': 'flex-col-reverse', 'flex-wrap': 'flex-wrap', 'flex-nowrap': 'flex-nowrap',
  'flex-wrap-reverse': 'flex-wrap-reverse', 'flex-fill': 'flex-auto', 'flex-grow-0': 'grow-0',
  'flex-grow-1': 'grow', 'flex-shrink-0': 'shrink-0', 'flex-shrink-1': 'shrink',
  'justify-content-start': 'justify-start', 'justify-content-end': 'justify-end',
  'justify-content-center': 'justify-center', 'justify-content-between': 'justify-between',
  'justify-content-around': 'justify-around', 'justify-content-evenly': 'justify-evenly',
  'align-items-start': 'items-start', 'align-items-end': 'items-end', 'align-items-center': 'items-center',
  'align-items-baseline': 'items-baseline', 'align-items-stretch': 'items-stretch',
  'align-self-auto': 'self-auto', 'align-self-start': 'self-start', 'align-self-end': 'self-end',
  'align-self-center': 'self-center', 'align-self-baseline': 'self-baseline', 'align-self-stretch': 'self-stretch',
  'align-content-start': 'content-start', 'align-content-end': 'content-end', 'align-content-center': 'content-center',
  'align-content-between': 'content-between', 'align-content-around': 'content-around', 'align-content-stretch': 'content-stretch',
  'order-first': '-order-1', 'order-last': 'order-6',
  // float / alignment
  'float-start': 'float-left', 'float-end': 'float-right', 'float-none': 'float-none',
  'align-baseline': 'align-baseline', 'align-top': 'align-top', 'align-middle': 'align-middle',
  'align-bottom': 'align-bottom', 'align-text-top': 'align-text-top', 'align-text-bottom': 'align-text-bottom',
  // text
  'text-start': 'text-left', 'text-end': 'text-right', 'text-center': 'text-center',
  'text-wrap': 'text-wrap', 'text-nowrap': 'text-nowrap', 'text-truncate': 'truncate', 'text-break': 'wrap-break-word',
  'text-lowercase': 'lowercase', 'text-uppercase': 'uppercase', 'text-capitalize': 'capitalize',
  'text-decoration-none': 'no-underline', 'text-decoration-underline': 'underline', 'text-decoration-line-through': 'line-through',
  'fw-bold': 'font-bold', 'fw-bolder': 'font-[bolder]', 'fw-semibold': 'font-semibold', 'fw-medium': 'font-medium',
  'fw-normal': 'font-normal', 'fw-light': 'font-light', 'fw-lighter': 'font-[lighter]',
  'fst-italic': 'italic', 'fst-normal': 'not-italic', 'font-monospace': 'font-mono',
  'lh-1': 'leading-none', 'lh-sm': 'leading-tight', 'lh-base': 'leading-normal', 'lh-lg': 'leading-loose',
  'text-reset': 'text-inherit',
  'text-body': 'text-body', 'text-muted': 'text-body-secondary', 'text-body-secondary': 'text-body-secondary',
  'text-body-tertiary': 'text-body-tertiary', 'text-body-emphasis': 'text-body-emphasis',
  'text-white': 'text-white', 'text-black': 'text-black', 'text-white-50': 'text-white/50', 'text-black-50': 'text-black/50',
  // backgrounds
  'bg-body': 'bg-body-bg', 'bg-body-secondary': 'bg-secondary-bg', 'bg-body-tertiary': 'bg-tertiary-bg',
  'bg-white': 'bg-white', 'bg-black': 'bg-black', 'bg-transparent': 'bg-transparent',
  'bg-gradient': 'bg-linear-to-b from-white/15 to-white/0',
  // borders
  border: 'border', 'border-0': 'border-0', 'border-top': 'border-t', 'border-end': 'border-e',
  'border-bottom': 'border-b', 'border-start': 'border-s', 'border-top-0': 'border-t-0', 'border-end-0': 'border-e-0',
  'border-bottom-0': 'border-b-0', 'border-start-0': 'border-s-0',
  'border-1': 'border', 'border-2': 'border-2', 'border-3': 'border-3', 'border-4': 'border-4', 'border-5': 'border-5',
  'border-white': 'border-white', 'border-black': 'border-black',
  rounded: 'rounded-md', 'rounded-0': 'rounded-none', 'rounded-1': 'rounded-sm', 'rounded-2': 'rounded-md',
  'rounded-3': 'rounded-lg', 'rounded-4': 'rounded-2xl', 'rounded-5': 'rounded-[2rem]',
  'rounded-circle': 'rounded-full', 'rounded-pill': 'rounded-full',
  'rounded-top': 'rounded-t-md', 'rounded-end': 'rounded-e-md', 'rounded-bottom': 'rounded-b-md', 'rounded-start': 'rounded-s-md',
  'rounded-sm': 'rounded-sm', 'rounded-lg': 'rounded-lg', 'rounded-xl': 'rounded-2xl', 'rounded-xxl': 'rounded-[2rem]',
  // shadows
  shadow: 'shadow-bs', 'shadow-sm': 'shadow-bs-sm', 'shadow-lg': 'shadow-bs-lg', 'shadow-none': 'shadow-none',
  // sizing
  'w-25': 'w-1/4', 'w-50': 'w-1/2', 'w-75': 'w-3/4', 'w-100': 'w-full', 'w-auto': 'w-auto',
  'h-25': 'h-1/4', 'h-50': 'h-1/2', 'h-75': 'h-3/4', 'h-100': 'h-full', 'h-auto': 'h-auto',
  'mw-100': 'max-w-full', 'mh-100': 'max-h-full', 'vw-100': 'w-screen', 'vh-100': 'h-screen',
  'min-vw-100': 'min-w-screen', 'min-vh-100': 'min-h-screen',
  // position
  'position-static': 'static', 'position-relative': 'relative', 'position-absolute': 'absolute',
  'position-fixed': 'fixed', 'position-sticky': 'sticky',
  'translate-middle': '-translate-x-1/2 -translate-y-1/2', 'translate-middle-x': '-translate-x-1/2',
  'translate-middle-y': '-translate-y-1/2',
  'fixed-top': 'fixed top-0 inset-x-0 z-1030', 'fixed-bottom': 'fixed bottom-0 inset-x-0 z-1030',
  'sticky-top': 'sticky top-0 z-1020', 'sticky-bottom': 'sticky bottom-0 z-1020',
  // overflow / visibility / interaction
  'overflow-auto': 'overflow-auto', 'overflow-hidden': 'overflow-hidden', 'overflow-visible': 'overflow-visible',
  'overflow-scroll': 'overflow-scroll', 'overflow-x-auto': 'overflow-x-auto', 'overflow-x-hidden': 'overflow-x-hidden',
  'overflow-x-visible': 'overflow-x-visible', 'overflow-x-scroll': 'overflow-x-scroll', 'overflow-y-auto': 'overflow-y-auto',
  'overflow-y-hidden': 'overflow-y-hidden', 'overflow-y-visible': 'overflow-y-visible', 'overflow-y-scroll': 'overflow-y-scroll',
  visible: 'visible', invisible: 'invisible',
  'visually-hidden': 'sr-only', 'visually-hidden-focusable': 'sr-only focus:not-sr-only focus-within:not-sr-only',
  'user-select-all': 'select-all', 'user-select-auto': 'select-auto', 'user-select-none': 'select-none',
  'pe-none': 'pointer-events-none', 'pe-auto': 'pointer-events-auto',
  'opacity-0': 'opacity-0', 'opacity-25': 'opacity-25', 'opacity-50': 'opacity-50', 'opacity-75': 'opacity-75', 'opacity-100': 'opacity-100',
  'z-n1': '-z-1', 'z-0': 'z-0', 'z-1': 'z-1', 'z-2': 'z-2', 'z-3': 'z-3',
  'object-fit-contain': 'object-contain', 'object-fit-cover': 'object-cover', 'object-fit-fill': 'object-fill',
  'object-fit-scale': 'object-scale-down', 'object-fit-none': 'object-none',
  'focus-ring': 'focus:outline-0 focus:ring-4 focus:ring-primary/25',
  // helpers
  clearfix: "after:table after:clear-both after:content-['']",
  'stretched-link': "after:absolute after:inset-0 after:z-1 after:content-['']",
  hstack: 'flex flex-row items-center self-stretch',
  vstack: 'flex flex-1 flex-col self-stretch',
  vr: 'inline-block self-stretch w-px min-h-[1em] bg-current opacity-25',
  'link-offset-1': 'underline-offset-[.125em]', 'link-offset-2': 'underline-offset-[.25em]', 'link-offset-3': 'underline-offset-[.375em]',
  'link-underline-opacity-0': 'decoration-transparent',
  'icon-link': 'inline-flex items-center gap-1.5 underline-offset-[.25em] [&>svg]:shrink-0 [&>svg]:size-[1em]',
  'icon-link-hover': 'hover:[&>svg]:translate-x-1 [&>svg]:transition-transform',
  'link-body-emphasis': 'text-body-emphasis hover:text-body-emphasis/75',
  // typography helpers (also usable as utilities on any element)
  'list-unstyled': 'ps-0 list-none',
  'list-inline': 'ps-0 list-none',
  'list-inline-item': 'inline-block [&:not(:last-child)]:me-2',
  lead: 'text-fs-5 font-light',
  small: 'text-[.875em]',
  mark: 'p-[.1875em] bg-[#fff3cd]',
  initialism: 'text-[.875em] uppercase',
  'img-fluid': 'max-w-full h-auto',
  'img-thumbnail': 'p-1 bg-body-bg border border-line rounded-md max-w-full h-auto',
  figure: 'inline-block',
  'figure-img': 'mb-2 leading-none',
  'figure-caption': 'text-[.875em] text-body-secondary',
  blockquote: 'mb-4 text-fs-5',
  'blockquote-footer': "-mt-4 mb-4 text-[.875em] text-body-secondary before:content-['—\\00a0']",
  ratio: 'relative w-full',
  'ratio-1x1': 'aspect-square', 'ratio-4x3': 'aspect-[4/3]', 'ratio-16x9': 'aspect-video', 'ratio-21x9': 'aspect-[21/9]',
  placeholder: 'inline-block min-h-[1em] align-middle cursor-wait bg-current opacity-50',
  'placeholder-xs': 'min-h-[.6em]', 'placeholder-sm': 'min-h-[.8em]', 'placeholder-lg': 'min-h-[1.2em]',
  'placeholder-glow': '[&_*]:animate-placeholder-glow',
  'placeholder-wave': '[&_*]:animate-placeholder-glow',
};

for (let i = 1; i <= 6; i++) {
  STATIC[`fs-${i}`] = `text-fs-${i}`;
  STATIC[`h${i}`] = `mt-0 mb-2 font-medium leading-[1.2] text-fs-${i}`;
  STATIC[`display-${i}`] = `text-display-${i} font-light leading-[1.2]`;
}
for (let i = 0; i <= 5; i++) STATIC[`order-${i}`] = `order-${i}`;
for (const v of [10, 25, 50, 75, 100]) STATIC[`link-opacity-${v}`] = `text-current/${v === 100 ? 100 : v}`;

const TEXT_ON_BG_DARK = new Set(['warning', 'info', 'light']);

for (const c of THEME_COLORS) {
  STATIC[`text-${c}`] = `text-${c}`;
  STATIC[`text-${c}-emphasis`] = `text-${c}-emphasis`;
  STATIC[`bg-${c}`] = `bg-${c}`;
  STATIC[`bg-${c}-subtle`] = `bg-${c}-subtle`;
  STATIC[`border-${c}`] = `border-${c}`;
  STATIC[`border-${c}-subtle`] = `border-${c}-border-subtle`;
  STATIC[`text-bg-${c}`] = `bg-${c} text-${c}-contrast`;
  STATIC[`link-${c}`] = `text-${c} decoration-${c} hover:text-${TEXT_ON_BG_DARK.has(c) ? c : c + '-active'}`;
}

/**
 * Map one Bootstrap utility token. Returns an array of Tailwind classes, or null if not a utility.
 * Handles responsive infixes (mt-md-3, d-lg-none) and print (d-print-none).
 */
export function mapUtility(token) {
  const direct = mapBase(token);
  if (direct) return direct;
  // Responsive: <prefix>-<bp>-<value> or <prefix>-<bp>
  const m = token.match(/^(.+?)-(sm|md|lg|xl|xxl|print)(?:-(.+))?$/);
  if (!m) return null;
  const [, prefix, bp, rest] = m;
  const base = rest === undefined ? prefix : `${prefix}-${rest}`;
  const mapped = mapBase(base);
  if (!mapped) return null;
  const variant = bp === 'print' ? 'print' : BREAKPOINTS[bp];
  return mapped.map((c) => `${variant}:${c}`);
}

function mapBase(token) {
  if (STATIC[token]) return STATIC[token].split(' ');

  // Display
  let m = token.match(/^d-(.+)$/);
  if (m && DISPLAY[m[1]]) return [DISPLAY[m[1]]];

  // Margin / padding: m-3, mt-0, mx-auto, ms-n2
  m = token.match(/^([mp])([tbsexy]?)-(n?[0-5]|auto)$/);
  if (m) {
    const [, prop, side, val] = m;
    if (val === 'auto') return prop === 'm' ? [`m${SIDES[side]}-auto`] : null;
    if (val.startsWith('n')) return prop === 'm' ? [`-m${SIDES[side]}-${SPACE[val[1]]}`] : null;
    return [`${prop}${SIDES[side]}-${SPACE[val]}`];
  }

  // Gap
  m = token.match(/^(gap|row-gap|column-gap)-([0-5])$/);
  if (m) {
    const p = { gap: 'gap', 'row-gap': 'gap-y', 'column-gap': 'gap-x' }[m[1]];
    return [`${p}-${SPACE[m[2]]}`];
  }

  // Position offsets: top-0, start-50, bottom-100
  m = token.match(/^(top|bottom|start|end)-(0|50|100)$/);
  if (m) {
    const side = { top: 'top', bottom: 'bottom', start: 'left', end: 'right' }[m[1]];
    return [`${side}-${POS_VALUES[m[2]]}`];
  }

  // Opacity modifiers are merged at element level (see applyOpacityModifiers).
  return null;
}

/**
 * Bootstrap's bg-opacity-*, text-opacity-*, border-opacity-* modify the element's color utility.
 * Merge them into Tailwind's slash syntax: bg-primary + bg-opacity-50 → bg-primary/50.
 * Returns { classes, consumed: Set<token>, unresolved: token[] }.
 */
export function applyOpacityModifiers(tokens, classes) {
  const consumed = new Set();
  const unresolved = [];
  const out = [...classes];
  for (const tok of tokens) {
    const m = tok.match(/^(bg|text|border)-opacity-(10|25|50|75|100)$/);
    if (!m) continue;
    consumed.add(tok);
    const [, kind, val] = m;
    const idx = out.findIndex((c) => isColorClass(c, kind));
    if (idx === -1) {
      unresolved.push(tok);
      continue;
    }
    out[idx] = out[idx].replace(/\/\d+$/, '') + (val === '100' ? '' : `/${val}`);
  }
  return { classes: out, consumed, unresolved };
}

const COLOR_WORDS = new Set([...THEME_COLORS.flatMap((c) => [c, `${c}-subtle`, `${c}-emphasis`, `${c}-contrast`, `${c}-border-subtle`]),
  'white', 'black', 'body', 'body-bg', 'body-secondary', 'body-tertiary', 'body-emphasis', 'secondary-bg', 'tertiary-bg', 'line']);

function isColorClass(c, kind) {
  if (c.includes(':')) return false;
  const m = c.match(new RegExp(`^${kind}-(.+?)(?:/\\d+)?$`));
  return !!m && COLOR_WORDS.has(m[1]);
}
