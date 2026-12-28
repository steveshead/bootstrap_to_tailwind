// Generates the Tailwind v4 entry stylesheet: Bootstrap-compatible theme tokens,
// breakpoints, a "reboot" compatibility base layer, icons and keyframes.

export const THEME_COLORS = ['primary', 'secondary', 'success', 'danger', 'warning', 'info', 'light', 'dark'];

export const DEFAULTS = {
  colors: {
    primary: '#0d6efd', secondary: '#6c757d', success: '#198754', danger: '#dc3545',
    warning: '#ffc107', info: '#0dcaf0', light: '#f8f9fa', dark: '#212529',
  },
  bodyColor: '#212529',
  bodyBg: '#ffffff',
  emphasisColor: '#000000',
  secondaryBg: '#e9ecef',
  tertiaryBg: '#f8f9fa',
  borderColor: '#dee2e6',
  borderRadius: '.375rem',
  fontSans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", "Liberation Sans", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
  fontMono: 'SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  // Bootstrap's breakpoints; Tailwind's differ (lg 1024 / xl 1280 / 2xl 1536).
  breakpoints: { sm: '576px', md: '768px', lg: '992px', xl: '1200px', '2xl': '1400px' },
};

// ---------- color math (mirrors Bootstrap's Sass tint-color / shade-color / color-contrast) ----------

function hexToRgb(hex) {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, w) => toHex(hexToRgb(a).map((v, i) => v * (1 - w) + hexToRgb(b)[i] * w));
export const tint = (c, w) => mix(c, '#ffffff', w);
export const shade = (c, w) => mix(c, '#000000', w);

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrastRatio = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};
/** Bootstrap's color-contrast(): white if it reaches 4.5:1, otherwise black. */
export const contrastColor = (bg) => (contrastRatio(bg, '#ffffff') >= 4.49 ? '#ffffff' : '#000000');

const isHex = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v?.trim() ?? '');

/** Derive every color token the converter's output classes reference. */
export function colorTokens(theme) {
  const t = {};
  for (const name of THEME_COLORS) {
    const c = theme.colors[name];
    const contrast = contrastColor(c);
    const lightText = contrast === '#ffffff';
    // Bootstrap button-variant(): shade dark-on-light buttons, tint the rest; light/dark are special-cased.
    const hoverFn = name === 'light' ? shade : name === 'dark' ? tint : lightText ? shade : tint;
    t[name] = c;
    t[`${name}-contrast`] = contrast;
    t[`${name}-hover`] = hoverFn(c, 0.15);
    t[`${name}-hover-border`] = hoverFn(c, name === 'light' || lightText ? 0.2 : 0.1);
    t[`${name}-active`] = hoverFn(c, 0.2);
    t[`${name}-active-border`] = hoverFn(c, name === 'light' || lightText ? 0.25 : 0.1);
    t[`${name}-subtle`] = name === 'light' ? '#fcfcfd' : name === 'dark' ? '#ced4da' : tint(c, 0.8);
    t[`${name}-border-subtle`] = name === 'light' ? '#e9ecef' : name === 'dark' ? '#adb5bd' : tint(c, 0.6);
    t[`${name}-emphasis`] = name === 'light' ? '#495057' : name === 'dark' ? '#495057' : shade(c, 0.6);
  }
  t['primary-focus'] = tint(theme.colors.primary, 0.5); // focused input border
  // Link hover color = primary shaded 20% (same as -active).
  t['body'] = theme.bodyColor;
  t['body-bg'] = theme.bodyBg;
  t['body-emphasis'] = theme.emphasisColor;
  t['body-secondary'] = isHex(theme.bodyColor) ? `rgb(${hexToRgb(theme.bodyColor).join(' ')} / .75)` : theme.bodyColor;
  t['body-tertiary'] = isHex(theme.bodyColor) ? `rgb(${hexToRgb(theme.bodyColor).join(' ')} / .5)` : theme.bodyColor;
  t['secondary-bg'] = theme.secondaryBg;
  t['tertiary-bg'] = theme.tertiaryBg;
  t['line'] = theme.borderColor; // Bootstrap's --bs-border-color
  t['line-translucent'] = 'rgb(0 0 0 / .175)';
  return t;
}

// ---------- extracting a site's customized Bootstrap variables from its CSS ----------

const VAR_MAP = {
  'body-color': 'bodyColor', 'body-bg': 'bodyBg', 'emphasis-color': 'emphasisColor',
  'secondary-bg': 'secondaryBg', 'tertiary-bg': 'tertiaryBg', 'border-color': 'borderColor',
  'border-radius': 'borderRadius', 'body-font-family': 'fontSans', 'font-sans-serif': 'fontSans',
  'font-monospace': 'fontMono',
};

/**
 * Read `--bs-*` custom properties from the site's CSS (first :root/[data-bs-theme=light] blocks).
 * Later files win, so a custom stylesheet overriding Bootstrap's defaults is respected.
 */
export function extractTheme(cssSources) {
  const theme = structuredClone(DEFAULTS);
  const found = [];
  for (const { file, css } of cssSources) {
    // Only light-mode root declarations; dark-mode blocks would clobber the palette.
    const blocks = css.match(/(?::root|\[data-bs-theme=["']?light["']?\])[^{]*\{[^}]*\}/g) ?? [];
    for (const block of blocks) {
      for (const [, name, raw] of block.matchAll(/--bs-([\w-]+)\s*:\s*([^;}]+)/g)) {
        const value = raw.trim();
        if (THEME_COLORS.includes(name) && isHex(value)) {
          if (theme.colors[name] !== value) found.push({ file, name, value });
          theme.colors[name] = value;
        } else if (VAR_MAP[name] && !value.includes('var(')) {
          const key = VAR_MAP[name];
          if (theme[key] !== value) found.push({ file, name, value });
          theme[key] = value;
        }
      }
    }
  }
  return { theme, overrides: dedupeOverrides(found) };
}

/** Normalize a CSS value for comparison: #fff ≡ #ffffff, 0.375rem ≡ .375rem, whitespace/quotes in font lists. */
function norm(v) {
  let x = String(v ?? '').trim().toLowerCase().replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').replace(/'/g, '"');
  if (/^#[0-9a-f]{3}$/.test(x)) x = '#' + x.slice(1).split('').map((c) => c + c).join('');
  return x.replace(/(^|[\s,(])0\./g, '$1.');
}

function dedupeOverrides(list) {
  const m = new Map();
  for (const o of list) m.set(o.name, o);
  return [...m.values()].filter((o) => {
    const d = THEME_COLORS.includes(o.name) ? DEFAULTS.colors[o.name] : DEFAULTS[VAR_MAP[o.name]];
    return norm(d) !== norm(o.value);
  });
}

// ---------- SVG icons Bootstrap ships as data URIs ----------

const svg = (s) => `url("data:image/svg+xml,${encodeURIComponent(s).replace(/'/g, '%27')}")`;

function icons(t) {
  const body = t['body'];
  return {
    'close-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='#000'><path d='M.293.293a1 1 0 0 1 1.414 0L8 6.586 14.293.293a1 1 0 1 1 1.414 1.414L9.414 8l6.293 6.293a1 1 0 0 1-1.414 1.414L8 9.414l-6.293 6.293a1 1 0 0 1-1.414-1.414L6.586 8 .293 1.707a1 1 0 0 1 0-1.414z'/></svg>`),
    'select-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='none' stroke='#343a40' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='m2 5 6 6 6-6'/></svg>`),
    'check-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><path fill='none' stroke='#fff' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/></svg>`),
    'indeterminate-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><path fill='none' stroke='#fff' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='M6 10h8'/></svg>`),
    'radio-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-4 -4 8 8'><circle r='2' fill='#fff'/></svg>`),
    'switch-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-4 -4 8 8'><circle r='3' fill='rgba(0,0,0,.25)'/></svg>`),
    'switch-focus-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-4 -4 8 8'><circle r='3' fill='${t['primary-focus']}'/></svg>`),
    'switch-checked-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-4 -4 8 8'><circle r='3' fill='#fff'/></svg>`),
    'toggler-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'><path stroke='rgba(33, 37, 41, 0.75)' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/></svg>`),
    'toggler-icon-dark': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'><path stroke='rgba(255, 255, 255, 0.55)' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/></svg>`),
    'accordion-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='${body}' stroke-linecap='round' stroke-linejoin='round'><path d='M2 5L8 11L14 5'/></svg>`),
    'accordion-icon-active': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='${t['primary-emphasis']}' stroke-linecap='round' stroke-linejoin='round'><path d='M2 5L8 11L14 5'/></svg>`),
    'invalid-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' width='12' height='12' fill='none' stroke='${t['danger']}'><circle cx='6' cy='6' r='4.5'/><path stroke-linejoin='round' d='M5.8 3.6h.4L6 6.5z'/><circle cx='6' cy='8.2' r='.6' fill='${t['danger']}' stroke='none'/></svg>`),
    'valid-icon': svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'><path fill='${t['success']}' d='M2.3 6.73.6 4.53c-.4-1.04.46-1.4 1.1-.8l1.1 1.4 3.4-3.8c.6-.63 1.6-.27 1.2.7l-4 4.6c-.43.5-.8.4-1.1.1z'/></svg>`),
  };
}

// Bootstrap's responsive (RFS) type scale, capped at the 1200px breakpoint.
const FONT_SIZES = {
  'fs-1': 'min(calc(1.375rem + 1.5vw), 2.5rem)',
  'fs-2': 'min(calc(1.325rem + .9vw), 2rem)',
  'fs-3': 'min(calc(1.3rem + .6vw), 1.75rem)',
  'fs-4': 'min(calc(1.275rem + .3vw), 1.5rem)',
  'fs-5': '1.25rem',
  'fs-6': '1rem',
  'display-1': 'min(calc(1.625rem + 4.5vw), 5rem)',
  'display-2': 'min(calc(1.575rem + 3.9vw), 4.5rem)',
  'display-3': 'min(calc(1.525rem + 3.3vw), 4rem)',
  'display-4': 'min(calc(1.475rem + 2.7vw), 3.5rem)',
  'display-5': 'min(calc(1.425rem + 2.1vw), 3rem)',
  'display-6': 'min(calc(1.375rem + 1.5vw), 2.5rem)',
};

/**
 * Build the Tailwind entry CSS.
 * @param theme      result of extractTheme().theme
 * @param sourceGlob relative path(s) Tailwind should scan, from the stylesheet's location
 * @param reboot     include the Bootstrap-reboot compatibility layer
 */
export function buildStylesheet(theme, { sources = ['../'], reboot = true, notInline = [] } = {}) {
  const t = colorTokens(theme);
  const ic = icons(t);
  const L = [];
  L.push('/* Generated by bs2tw — Bootstrap 5 → Tailwind CSS v4 */');
  // Tailwind's utilities are imported *unlayered*: unlayered CSS (like your site's own stylesheets)
  // beats every cascade layer regardless of specificity, so a layered utility would lose even to a
  // theme's `* { padding: 0 }` reset. Unlayered, utilities compete by specificity and source order,
  // exactly as Bootstrap's CSS did against your stylesheets. Theme tokens and base styles stay layered.
  L.push('@layer theme, base, components, utilities;');
  L.push('@import "tailwindcss/theme.css" layer(theme);');
  L.push('@import "tailwindcss/preflight.css" layer(base);');
  L.push('@import "tailwindcss/utilities.css" source(none);');
  for (const s of sources) L.push(`@source "${s}";`);
  // Bootstrap class names kept in the markup (JS hooks, or because your own CSS targets them) that
  // Tailwind would otherwise treat as its own utilities — e.g. Tailwind's `collapse` is visibility: collapse.
  const collisions = [...new Set(['collapse', ...notInline])];
  L.push(`@source not inline("${collisions.length > 1 ? `{${collisions.join(',')}}` : collisions[0]}");`);
  L.push('');
  L.push('@theme {');
  L.push('  /* Bootstrap breakpoints, so layouts switch at the same widths as before. */');
  for (const [k, v] of Object.entries(theme.breakpoints)) L.push(`  --breakpoint-${k}: ${v};`);
  L.push('');
  L.push(`  --font-sans: ${theme.fontSans};`);
  L.push(`  --font-mono: ${theme.fontMono};`);
  L.push('');
  L.push('  /* Bootstrap theme colors and the shades its components derive from them. */');
  for (const [k, v] of Object.entries(t)) L.push(`  --color-${k}: ${v};`);
  L.push('');
  L.push('  /* Bootstrap type scale (fluid below 1200px, like Bootstrap\'s RFS). */');
  for (const [k, v] of Object.entries(FONT_SIZES)) L.push(`  --text-${k}: ${v};`);
  L.push('');
  if (theme.borderRadius !== DEFAULTS.borderRadius) L.push(`  --radius-md: ${theme.borderRadius};`);
  L.push('  --shadow-bs-sm: 0 .125rem .25rem rgb(0 0 0 / .075);');
  L.push('  --shadow-bs: 0 .5rem 1rem rgb(0 0 0 / .15);');
  L.push('  --shadow-bs-lg: 0 1rem 3rem rgb(0 0 0 / .175);');
  L.push('  --shadow-bs-inset: inset 0 1px 2px rgb(0 0 0 / .075);');
  L.push('');
  L.push('  --animate-spinner-border: spin .75s linear infinite;');
  L.push('  --animate-spinner-grow: spinner-grow .75s linear infinite;');
  L.push('  --animate-progress-stripes: progress-stripes 1s linear infinite;');
  L.push('  --animate-placeholder-glow: placeholder-glow 2s ease-in-out infinite;');
  L.push('}');
  L.push('');
  L.push('@keyframes spinner-grow { 0% { transform: scale(0); } 50% { opacity: 1; transform: none; } }');
  L.push('@keyframes progress-stripes { 0% { background-position-x: 1rem; } }');
  L.push('@keyframes placeholder-glow { 50% { opacity: .2; } }');
  L.push('');
  L.push(':root {');
  for (const [k, v] of Object.entries(ic)) L.push(`  --bs2tw-${k}: ${v};`);
  L.push('}');
  if (reboot) L.push('', REBOOT);
  return L.join('\n') + '\n';
}

// Restores what Bootstrap's reboot gives unclassed elements and Tailwind's preflight removes.
const REBOOT = `/* Bootstrap "reboot" compatibility: unclassed elements look as they did under Bootstrap.
   Safe to trim once the site no longer relies on these defaults. */
@layer base {
  *, ::before, ::after { border-color: var(--color-line); }
  body {
    font-family: var(--font-sans); font-size: 1rem; font-weight: 400; line-height: 1.5;
    color: var(--color-body); background-color: var(--color-body-bg);
    -webkit-text-size-adjust: 100%; -webkit-tap-highlight-color: transparent;
  }
  hr { margin: 1rem 0; color: inherit; border: 0; border-top: 1px solid; opacity: .25; }
  h1, h2, h3, h4, h5, h6 { margin-top: 0; margin-bottom: .5rem; font-weight: 500; line-height: 1.2; }
  h1 { font-size: var(--text-fs-1); } h2 { font-size: var(--text-fs-2); } h3 { font-size: var(--text-fs-3); }
  h4 { font-size: var(--text-fs-4); } h5 { font-size: var(--text-fs-5); } h6 { font-size: var(--text-fs-6); }
  p { margin-top: 0; margin-bottom: 1rem; }
  abbr[title] { text-decoration: underline dotted; cursor: help; text-decoration-skip-ink: none; }
  address { margin-bottom: 1rem; font-style: normal; line-height: inherit; }
  ol, ul { padding-left: 2rem; }
  ul { list-style: disc; } ol { list-style: decimal; }
  ol, ul, dl { margin-top: 0; margin-bottom: 1rem; }
  ol ol, ul ul, ol ul, ul ol { margin-bottom: 0; }
  dt { font-weight: 700; } dd { margin-bottom: .5rem; margin-left: 0; }
  blockquote { margin: 0 0 1rem; }
  b, strong { font-weight: bolder; }
  small { font-size: .875em; }
  mark { padding: .1875em; background-color: #fff3cd; }
  sub, sup { position: relative; font-size: .75em; line-height: 0; vertical-align: baseline; }
  sub { bottom: -.25em; } sup { top: -.5em; }
  a { color: var(--color-primary); text-decoration: underline; }
  a:hover { color: var(--color-primary-active); }
  a:not([href]):not([class]), a:not([href]):not([class]):hover { color: inherit; text-decoration: none; }
  pre, code, kbd, samp { font-family: var(--font-mono); font-size: 1em; }
  pre { display: block; margin-top: 0; margin-bottom: 1rem; overflow: auto; font-size: .875em; }
  pre code { font-size: inherit; color: inherit; word-break: normal; }
  code { font-size: .875em; color: #d63384; word-wrap: break-word; }
  a > code { color: inherit; }
  kbd { padding: .1875rem .375rem; font-size: .875em; color: #fff; background-color: #212529; border-radius: .25rem; }
  figure { margin: 0 0 1rem; }
  img, svg, video, canvas, audio, iframe, embed, object { display: revert; vertical-align: middle; }
  img, video { max-width: revert; height: revert; }
  table { caption-side: bottom; border-collapse: collapse; }
  caption { padding-top: .5rem; padding-bottom: .5rem; color: var(--color-body-secondary); text-align: left; }
  th { text-align: inherit; text-align: -webkit-match-parent; }
  thead, tbody, tfoot, tr, td, th { border-color: inherit; border-style: solid; border-width: 0; }
  label { display: inline-block; }
  button:focus:not(:focus-visible) { outline: 0; }
  button, select { text-transform: none; }
  [role="button"] { cursor: pointer; }
  button:not(:disabled), [type="button"]:not(:disabled), [type="reset"]:not(:disabled), [type="submit"]:not(:disabled) { cursor: pointer; }
  /* Unclassed form controls keep their native look, as under Bootstrap. */
  :where(button, select, textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"])):not([class]) {
    border-width: revert; border-style: revert; border-color: revert; background-color: revert; padding: revert; border-radius: revert;
  }
  textarea { resize: vertical; }
  fieldset { min-width: 0; padding: 0; margin: 0; border: 0; }
  legend { float: left; width: 100%; padding: 0; margin-bottom: .5rem; font-size: var(--text-fs-4); line-height: inherit; }
  legend + * { clear: left; }
  summary { display: list-item; cursor: pointer; }
  body.modal-open { overflow: hidden; }
}
`;
