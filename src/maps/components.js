// Bootstrap 5 components → Tailwind v4 classes, context-aware.
//
// Each handler receives (token, el, ctx) and returns a class string/array, or undefined if it
// doesn't handle the token. `ctx` exposes tree helpers (see makeCtx in convert.js).
//
// State classes Bootstrap's JS toggles (active, show, collapsed, …) are kept in the markup and
// styled with arbitrary variants like [&.active]:bg-primary, so JS that toggles them keeps working.
import { THEME_COLORS } from '../theme.js';
import { BREAKPOINTS, HALF_GUTTER, SPACE } from './utilities.js';

const BP = Object.keys(BREAKPOINTS); // sm md lg xl xxl
const tw = (bp) => BREAKPOINTS[bp];
const pre = (variant, s) => split(s).map((c) => (variant ? `${variant}:${c}` : c));
const withPrio = (arr, prio) => Object.assign(arr, { prio });
export const split = (s) => (Array.isArray(s) ? s.flatMap(split) : String(s || '').split(/\s+/).filter(Boolean));

/** Classes Bootstrap JS (or the bs2tw runtime) looks up, or toggles: always kept in the output. */
export const STATE_CLASSES = new Set([
  'active', 'show', 'showing', 'hiding', 'disabled', 'collapsed', 'collapsing',
  'is-valid', 'is-invalid', 'was-validated', 'needs-validation',
]);
/** Component classes kept as JS hooks (the runtime queries them), in addition to their Tailwind classes. */
export const HOOK_CLASSES = new Set([
  'collapse', 'dropdown-menu', 'modal', 'fade', 'tab-pane', 'alert', 'toast', 'offcanvas',
  'offcanvas-start', 'offcanvas-end', 'offcanvas-top', 'offcanvas-bottom', 'btn-check', 'navbar-collapse',
  ...BP.map((b) => `offcanvas-${b}`),
]);

const pct = (n, of = 12) => {
  const v = +((n / of) * 100).toFixed(6);
  return `${v}%`;
};
const frac = (n, of = 12) => {
  const g = gcd(n, of);
  return n === of ? 'full' : `${n / g}/${of / g}`;
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

const isDark = (ctx, el) =>
  ctx.selfOrAncestor(el, (n) => n.attribs?.['data-bs-theme'] === 'dark' || ctx.has(n, 'navbar-dark') || ctx.has(n, 'dropdown-menu-dark')) &&
  !ctx.selfOrAncestor(el, (n) => n.attribs?.['data-bs-theme'] === 'light' || ctx.has(n, 'navbar-light'), true);

// ---------------------------------------------------------------- grid ----

function gridGutters(row, ctx) {
  // Returns { row: [...], child: [...] } for a .row's gutter classes (g-*, gx-*, gy-*, responsive).
  const rowC = [];
  const childC = [];
  let defaultX = true;
  for (const t of row.classes) {
    const m = t.match(/^g([xy]?)(?:-(sm|md|lg|xl|xxl))?-([0-5])$/);
    if (!m) continue;
    const [, axis, bp, n] = m;
    const v = bp ? tw(bp) : '';
    if (axis !== 'y') {
      if (!bp) defaultX = false;
      rowC.push(...pre(v, `-mx-${HALF_GUTTER[n]}`));
      childC.push(...pre(v, `px-${HALF_GUTTER[n]}`));
    }
    if (axis !== 'x') {
      rowC.push(...pre(v, `-mt-${SPACE[n]}`));
      childC.push(...pre(v, `mt-${SPACE[n]}`));
    }
  }
  if (defaultX) {
    rowC.unshift('-mx-3');
    childC.unshift('px-3');
  }
  return { row: rowC, child: childC };
}

function rowColsFor(row) {
  const out = [];
  for (const t of row.classes) {
    const m = t.match(/^row-cols(?:-(sm|md|lg|xl|xxl))?-(auto|[1-6])$/);
    if (!m) continue;
    const v = m[1] ? tw(m[1]) : '';
    out.push(...pre(v, m[2] === 'auto' ? 'flex-none w-auto' : `flex-none w-${frac(1, +m[2])}`));
  }
  return out;
}

function grid(token, el, ctx) {
  if (token === 'row') return ['flex', 'flex-wrap', ...gridGutters(el, ctx).row];
  if (/^(g[xy]?|row-cols)(-(sm|md|lg|xl|xxl))?-(\d|auto)$/.test(token) && ctx.has(el, 'row')) return [];
  let m = token.match(/^col(?:-(sm|md|lg|xl|xxl))?(?:-(auto|\d{1,2}))?$/);
  if (m) {
    const v = m[1] ? tw(m[1]) : '';
    const n = m[2];
    // Plain .col loses to the parent's row-cols-* (as in Bootstrap's CSS order); col-N beats it.
    if (!n) return withPrio(pre(v, 'flex-[1_0_0%]'), 0.5);
    if (n === 'auto') return pre(v, 'flex-none w-auto');
    return pre(v, `flex-none w-${frac(+n)}`);
  }
  m = token.match(/^offset(?:-(sm|md|lg|xl|xxl))?-(\d{1,2})$/);
  if (m) {
    const v = m[1] ? tw(m[1]) : '';
    return pre(v, m[2] === '0' ? 'ms-0' : `ms-[${pct(+m[2])}]`);
  }
  m = token.match(/^container(?:-(sm|md|lg|xl|xxl|fluid))?$/);
  if (m) {
    const widths = { sm: '540px', md: '720px', lg: '960px', xl: '1140px', xxl: '1320px' };
    const from = m[1] === 'fluid' ? null : m[1] ?? 'sm';
    const out = ['w-full', 'mx-auto', 'px-3'];
    if (from) for (const bp of BP.slice(BP.indexOf(from))) out.push(`${tw(bp)}:max-w-[${widths[bp]}]`);
    // Direct container inside a navbar is a flex row.
    if (ctx.has(el.parent, 'navbar')) out.push('flex', 'flex-wrap', 'items-center', 'justify-between', ...navbarExpandOn(el.parent, ctx).map((v) => `${v}:flex-nowrap`));
    return out;
  }
}

// ------------------------------------------------------------- buttons ----

function btnSize(el, ctx) {
  const own = el.classes.includes('btn-lg') ? 'lg' : el.classes.includes('btn-sm') ? 'sm' : null;
  if (own) return own;
  const p = el.parent;
  if (ctx.has(p, 'btn-group-lg') || ctx.has(p, 'input-group-lg')) return 'lg';
  if (ctx.has(p, 'btn-group-sm') || ctx.has(p, 'input-group-sm')) return 'sm';
  return 'md';
}

const BTN_SIZE = {
  md: 'px-3 py-1.5 text-[1rem] rounded-md',
  lg: 'px-4 py-2 text-fs-5 rounded-lg',
  sm: 'px-2 py-1 text-[.875rem] rounded-sm',
};

function btnVariant(c, outline) {
  // Applies on hover, :active, .active, and when it's the label of a checked .btn-check.
  const activeOn = (s) => [...pre('active', s), ...pre('[&.active]', s), ...pre('[:checked+&]', s)];
  if (outline) {
    return [
      `text-${c}`, `border-${c}`,
      ...pre('hover', `text-${c}-contrast bg-${c} border-${c}`),
      ...activeOn(`text-${c}-contrast bg-${c} border-${c}`),
      `focus-visible:ring-${c}/50`,
      ...pre('disabled', `text-${c} bg-transparent`), ...pre('[&.disabled]', `text-${c} bg-transparent`),
    ];
  }
  return [
    `text-${c}-contrast`, `bg-${c}`, `border-${c}`,
    ...pre('hover', `text-${c}-contrast bg-${c}-hover border-${c}-hover-border`),
    ...activeOn(`text-${c}-contrast bg-${c}-active border-${c}-active-border`),
    `focus-visible:ring-${c}/50`,
  ];
}

function buttons(token, el, ctx) {
  if (token === 'btn') {
    const size = btnSize(el, ctx);
    const out = [
      'inline-block', ...split(BTN_SIZE[size]), 'font-normal', 'leading-normal', 'text-center', 'align-middle',
      'no-underline', 'cursor-pointer', 'select-none', 'border', 'border-transparent',
      'transition-[color,background-color,border-color,box-shadow]', 'duration-150', 'ease-in-out',
      'focus-visible:outline-0', 'focus-visible:ring-4',
      'disabled:pointer-events-none', 'disabled:opacity-65', '[&.disabled]:pointer-events-none', '[&.disabled]:opacity-65',
    ];
    const hasVariant = el.classes.some((c) => /^btn-(outline-)?(primary|secondary|success|danger|warning|info|light|dark|link)$/.test(c));
    if (!hasVariant) out.push('text-body', 'hover:text-body', 'focus-visible:ring-primary/25');
    if (ctx.has(el.parent, 'btn-group') || ctx.has(el.parent, 'btn-group-vertical')) out.push('relative', 'flex-auto', 'hover:z-1', 'focus:z-1', '[&.active]:z-1');
    if (ctx.has(el.parent, 'input-group')) out.push('relative', 'z-2', 'focus:z-5');
    if (ctx.has(el.parent, 'btn-group-vertical')) out.push('w-full');
    if (ctx.has(el.parent, 'modal-footer')) out.push('m-1');
    return out;
  }
  if (token === 'btn-lg' || token === 'btn-sm') return [];
  let m = token.match(/^btn-(outline-)?(primary|secondary|success|danger|warning|info|light|dark)$/);
  if (m) return btnVariant(m[2], !!m[1]);
  if (token === 'btn-link')
    return ['font-normal', 'text-primary', 'underline', 'hover:text-primary-active', 'focus-visible:ring-primary/25', 'disabled:text-body-secondary', '[&.disabled]:text-body-secondary'];
  if (token === 'btn-close') {
    const out = [
      'box-content', 'w-[1em]', 'h-[1em]', 'p-[.25em]', 'text-black', 'border-0', 'rounded-md', 'opacity-50',
      'bg-transparent', 'bg-(image:--bs2tw-close-icon)', 'bg-center', 'bg-no-repeat', 'bg-size-[1em]', 'cursor-pointer',
      'hover:opacity-75', 'focus:outline-0', 'focus:ring-4', 'focus:ring-primary/25', 'focus:opacity-100',
      'disabled:pointer-events-none', 'disabled:opacity-25',
    ];
    if (el.classes.includes('btn-close-white') || isDark(ctx, el)) out.push('invert', 'grayscale', 'brightness-200');
    const p = el.parent;
    if (ctx.has(p, 'alert-dismissible')) out.push('absolute', 'top-0', 'right-0', 'z-2', 'px-4', 'py-5');
    else if (ctx.has(p, 'modal-header') || ctx.has(p, 'offcanvas-header')) out.push('p-2', '-my-2', '-me-2', 'ms-auto');
    else if (ctx.has(p, 'toast-header')) out.push('-me-1.5', 'ms-3');
    return out;
  }
  if (token === 'btn-close-white') return [];
  if (token === 'btn-check') return ['absolute', '[clip:rect(0,0,0,0)]', 'pointer-events-none'];
  if (token === 'btn-group' || token === 'btn-group-vertical') {
    const vertical = token === 'btn-group-vertical';
    const out = vertical
      ? ['relative', 'inline-flex', 'flex-col', 'items-start', 'justify-center', 'align-middle',
        '[&>*:not(:last-child)]:rounded-b-none', '[&>*:not(:first-child)]:rounded-t-none', '[&>*:not(:first-child)]:-mt-px']
      : ['relative', 'inline-flex', 'align-middle',
        '[&>*:not(:last-child):not(.dropdown-menu)]:rounded-e-none', '[&>*:not(:first-child)]:rounded-s-none', '[&>*:not(:first-child)]:-ms-px'];
    return out;
  }
  if (token === 'btn-group-lg' || token === 'btn-group-sm') return [];
  if (token === 'btn-toolbar') return ['flex', 'flex-wrap', 'justify-start'];
}

// --------------------------------------------------------------- forms ----

const CONTROL_SIZE = {
  md: 'px-3 py-1.5 text-[1rem] rounded-md',
  lg: 'px-4 py-2 text-fs-5 rounded-lg',
  sm: 'px-2 py-1 text-[.875rem] rounded-sm',
};

function controlSize(el, ctx, kind) {
  if (el.classes.includes(`${kind}-lg`) || ctx.has(el.parent, 'input-group-lg')) return 'lg';
  if (el.classes.includes(`${kind}-sm`) || ctx.has(el.parent, 'input-group-sm')) return 'sm';
  return 'md';
}

function validationStates(el, ctx) {
  const inForm = ctx.closest(el, (n) => ctx.has(n, 'was-validated') || ctx.has(n, 'needs-validation'));
  const own = el.classes.includes('is-invalid') || el.classes.includes('is-valid');
  if (!inForm && !own) return [];
  const icon = (state, icn) => [
    `[&.is-${state}]:border-${state === 'invalid' ? 'danger' : 'success'}`,
    `[&.is-${state}]:focus:ring-${state === 'invalid' ? 'danger' : 'success'}/25`,
    `[&.is-${state}]:focus:border-${state === 'invalid' ? 'danger' : 'success'}`,
    ...(el.name === 'select' || el.classes.includes('form-check-input') ? [] : [
      `[&.is-${state}]:pe-[calc(1.5em+.75rem)]`, `[&.is-${state}]:bg-(image:--bs2tw-${icn})`,
      `[&.is-${state}]:bg-no-repeat`, `[&.is-${state}]:bg-position-[right_calc(.375em+.1875rem)_center]`,
      `[&.is-${state}]:bg-size-[calc(.75em+.375rem)_calc(.75em+.375rem)]`]),
  ];
  const out = [...icon('invalid', 'invalid-icon'), ...icon('valid', 'valid-icon')];
  if (inForm) {
    out.push('[.was-validated_&:invalid]:border-danger', '[.was-validated_&:valid]:border-success');
  }
  return out;
}

function forms(token, el, ctx) {
  const p = el.parent;
  const inInputGroup = ctx.has(p, 'input-group');
  const floating = ctx.has(p, 'form-floating');
  if (token === 'form-control' || token === 'form-select') {
    const kind = token;
    const size = controlSize(el, ctx, kind);
    const out = [
      'block', 'w-full', ...split(CONTROL_SIZE[size]), 'font-normal', 'leading-normal', 'text-body', 'bg-body-bg',
      'bg-clip-padding', 'border', 'border-line', 'appearance-none', 'transition-[border-color,box-shadow]',
      'duration-150', 'ease-in-out', 'focus:text-body', 'focus:bg-body-bg', 'focus:border-primary-focus',
      'focus:outline-0', 'focus:ring-4', 'focus:ring-primary/25', 'disabled:bg-secondary-bg', 'disabled:opacity-100',
    ];
    if (kind === 'form-control') {
      out.push('placeholder:text-body-secondary', 'placeholder:opacity-100');
      if (el.attribs.type === 'file')
        out.push('overflow-hidden', 'file:-my-1.5', 'file:-ms-3', 'file:me-3', 'file:px-3', 'file:py-1.5', 'file:border-0',
          'file:border-e', 'file:border-solid', 'file:border-line', 'file:bg-tertiary-bg', 'file:text-body', 'hover:file:bg-secondary-bg');
      if (el.name === 'textarea') out.push('min-h-[calc(1.5em+.75rem+2px)]');
    } else {
      out.push('pe-9', 'bg-(image:--bs2tw-select-icon)', 'bg-no-repeat', 'bg-position-[right_.75rem_center]',
        'bg-size-[16px_12px]', '[&[multiple]]:pe-3', '[&[multiple]]:bg-none');
    }
    if (el.classes.includes('form-control-color')) out.push('w-12', 'h-[calc(1.5em+.75rem+2px)]', 'p-1.5');
    if (inInputGroup) out.push('relative', 'flex-auto', 'w-[1%]', 'min-w-0', 'focus:z-5');
    if (floating) {
      out.splice(out.indexOf('py-1.5'), 1);
      out.push('peer', 'h-[calc(3.5rem+2px)]', 'min-h-[calc(3.5rem+2px)]', 'leading-tight', 'py-4',
        'placeholder:text-transparent', 'focus:pt-[1.625rem]', 'focus:pb-[.625rem]',
        '[&:not(:placeholder-shown)]:pt-[1.625rem]', '[&:not(:placeholder-shown)]:pb-[.625rem]');
      if (kind === 'form-select') out.push('pt-[1.625rem]', 'pb-[.625rem]');
    }
    out.push(...validationStates(el, ctx));
    return out;
  }
  if (/^form-(control|select)-(lg|sm)$/.test(token)) return [];
  if (token === 'form-control-color') return [];
  if (token === 'form-control-plaintext')
    return ['block', 'w-full', 'py-1.5', 'mb-0', 'leading-normal', 'text-body', 'bg-transparent', 'border-y', 'border-transparent', 'focus:outline-0'];
  if (token === 'form-label') return ['inline-block', 'mb-2'];
  if (token === 'form-text') return ['block', 'mt-1', 'text-[.875em]', 'text-body-secondary'];
  if (token === 'col-form-label') return ['pt-[calc(.375rem+1px)]', 'pb-[calc(.375rem+1px)]', 'mb-0', 'leading-normal'];
  if (token === 'col-form-label-lg') return ['pt-[calc(.5rem+1px)]', 'pb-[calc(.5rem+1px)]', 'text-fs-5'];
  if (token === 'col-form-label-sm') return ['pt-[calc(.25rem+1px)]', 'pb-[calc(.25rem+1px)]', 'text-[.875rem]'];
  if (token === 'form-check') {
    const out = ['block', 'min-h-6', 'mb-0.5'];
    out.push(el.classes.includes('form-switch') ? 'ps-[2.5em]' : 'ps-[1.5em]');
    if (el.classes.includes('form-check-reverse')) out.push('text-right', 'pe-[1.5em]', 'ps-0');
    return out;
  }
  if (token === 'form-check-inline') return ['inline-block', 'me-4'];
  if (token === 'form-switch' || token === 'form-check-reverse') return [];
  if (token === 'form-check-input') {
    const type = el.attribs.type || 'checkbox';
    const sw = ctx.has(p, 'form-switch');
    const reverse = ctx.has(p, 'form-check-reverse');
    const out = [
      'peer', 'shrink-0', 'w-[1em]', 'h-[1em]', 'mt-[.25em]', 'align-top', 'appearance-none', 'bg-body-bg', 'bg-no-repeat',
      'bg-center', 'bg-contain', 'border', 'border-black/25', 'print:[color-adjust:exact]',
      'checked:bg-primary', 'checked:border-primary', 'focus:border-primary-focus', 'focus:outline-0', 'focus:ring-4',
      'focus:ring-primary/25', 'disabled:pointer-events-none', 'disabled:opacity-50',
    ];
    if (ctx.has(p, 'form-check') || sw) out.push(reverse ? 'float-right' : 'float-left', reverse ? '-me-[1.5em]' : '-ms-[1.5em]');
    if (sw) {
      out.splice(out.indexOf('w-[1em]'), 1);
      out.splice(out.indexOf(reverse ? '-me-[1.5em]' : '-ms-[1.5em]'), 1);
      out.push('w-[2em]', reverse ? '-me-[2.5em]' : '-ms-[2.5em]', 'rounded-[2em]', 'bg-(image:--bs2tw-switch-icon)', 'bg-position-[left_center]',
        'transition-[background-position]', 'duration-150', 'focus:bg-(image:--bs2tw-switch-focus-icon)',
        'checked:bg-position-[right_center]', 'checked:bg-(image:--bs2tw-switch-checked-icon)');
    } else if (type === 'radio') {
      out.push('rounded-full', 'checked:bg-(image:--bs2tw-radio-icon)');
    } else {
      out.push('rounded-[.25em]', 'checked:bg-(image:--bs2tw-check-icon)', 'indeterminate:bg-primary',
        'indeterminate:border-primary', 'indeterminate:bg-(image:--bs2tw-indeterminate-icon)');
    }
    if (ctx.has(p, 'input-group-text')) out.push('mt-0');
    out.push(...validationStates(el, ctx));
    return out;
  }
  if (token === 'form-check-label') return ['cursor-pointer', 'peer-disabled:opacity-50', 'peer-disabled:cursor-default'];
  if (token === 'form-range')
    return ['w-full', 'h-6', 'p-0', 'bg-transparent', 'accent-primary', 'cursor-pointer', 'focus:outline-0', 'disabled:pointer-events-none'];
  if (token === 'form-floating') return ['relative'];
  if (token === 'input-group')
    return ['relative', 'flex', 'flex-wrap', 'items-stretch', 'w-full',
      '[&>*:not(:last-child):not(.dropdown-menu):not(.valid-feedback):not(.invalid-feedback)]:rounded-e-none',
      '[&>*:not(:first-child):not(.dropdown-menu):not(.valid-feedback):not(.invalid-feedback)]:rounded-s-none',
      '[&>*:not(:first-child):not(.dropdown-menu):not(.valid-feedback):not(.invalid-feedback)]:-ms-px'];
  if (token === 'input-group-lg' || token === 'input-group-sm' || token === 'has-validation') return [];
  if (token === 'input-group-text') {
    const size = controlSize(el, ctx, 'input-group-text');
    return ['flex', 'items-center', ...split(CONTROL_SIZE[size]), 'font-normal', 'leading-normal', 'text-body', 'text-center',
      'whitespace-nowrap', 'bg-tertiary-bg', 'border', 'border-line'];
  }
  if (token === 'invalid-feedback' || token === 'valid-feedback') {
    const s = token === 'invalid-feedback' ? 'invalid' : 'valid';
    return ['hidden', 'w-full', 'mt-1', 'text-[.875em]', s === 'invalid' ? 'text-danger' : 'text-success',
      `[.is-${s}~&]:block`, `[.was-validated_:${s}~&]:block`, `[.is-${s}~*~&]:block`];
  }
  if (token === 'invalid-tooltip' || token === 'valid-tooltip') {
    const s = token === 'invalid-tooltip' ? 'invalid' : 'valid';
    return ['absolute', 'top-full', 'z-5', 'hidden', 'max-w-full', 'px-2', 'py-1', 'mt-1', 'text-[.875rem]', 'text-white',
      s === 'invalid' ? 'bg-danger' : 'bg-success', 'rounded-md', `[.is-${s}~&]:block`, `[.was-validated_:${s}~&]:block`];
  }
}

/** A <label> directly inside .form-floating. */
function floatingLabel(el, ctx) {
  if (el.name !== 'label' || !ctx.has(el.parent, 'form-floating')) return [];
  const floated = 'scale-85 -translate-y-2 translate-x-[.15rem] text-body/65';
  return ['absolute', 'top-0', 'left-0', 'z-2', 'h-full', 'px-3', 'py-4', 'overflow-hidden', 'text-start', 'text-ellipsis',
    'whitespace-nowrap', 'pointer-events-none', 'border', 'border-transparent', 'origin-[0_0]',
    'transition-[opacity,transform]', 'duration-100', 'ease-in-out',
    ...pre('peer-focus', floated), ...pre('peer-[:not(:placeholder-shown)]', floated), ...pre('peer-[select]', floated)];
}

// ---------------------------------------------------------------- tables ----

const CELLS = '[&>:not(caption)>*>*]';

function tables(token, el, ctx) {
  if (token === 'table') {
    const sm = el.classes.includes('table-sm');
    const bordered = el.classes.includes('table-bordered');
    const borderless = el.classes.includes('table-borderless');
    const dark = el.classes.includes('table-dark');
    const out = ['w-full', 'mb-4', 'align-top', 'caption-bottom', dark ? 'text-white' : 'text-body-emphasis', dark ? 'border-[#4d5154]' : 'border-line',
      `${CELLS}:${sm ? 'p-1' : 'p-2'}`, '[&>thead]:align-bottom', '[&>tbody]:align-[inherit]'];
    if (dark) out.push(`${CELLS}:bg-dark`);
    if (bordered) out.push(`${CELLS}:border`, '[&>:not(caption)>*]:border-y');
    else if (!borderless) out.push(`${CELLS}:border-b`);
    for (const c of THEME_COLORS) if (el.classes.includes(`table-${c}`) && c !== 'dark') out.push(`${CELLS}:bg-${c}-subtle`, `${CELLS}:text-black`);
    if (el.classes.includes('table-striped')) out.push(`[&>tbody>tr:nth-of-type(odd)>*]:bg-black/5`);
    if (el.classes.includes('table-striped-columns')) out.push(`[&>:not(caption)>tr>:nth-child(even)]:bg-black/5`);
    if (el.classes.includes('table-hover')) out.push(`[&>tbody>tr:hover>*]:bg-black/[.075]`);
    return out;
  }
  if (/^table-(sm|bordered|borderless|striped|striped-columns|hover)$/.test(token)) return [];
  const m = token.match(/^table-(primary|secondary|success|danger|warning|info|light|dark)$/);
  if (m) {
    if (ctx.has(el, 'table')) return [];
    const c = m[1];
    const s = c === 'dark' ? 'bg-dark text-white' : `bg-${c}-subtle text-black`;
    return el.name === 'td' || el.name === 'th' ? split(s) : pre('[&>*]', s);
  }
  if (token === 'table-active') return el.name === 'td' || el.name === 'th' ? ['bg-black/10'] : ['[&>*]:bg-black/10'];
  if (token === 'table-group-divider') return ['border-t-2', 'border-t-current'];
  const r = token.match(/^table-responsive(?:-(sm|md|lg|xl|xxl))?$/);
  if (r) return r[1] ? [`max-${tw(r[1])}:overflow-x-auto`] : ['overflow-x-auto'];
  if (token === 'caption-top') return ['caption-top'];
}

// ----------------------------------------------------------------- cards ----

const INNER = 'calc(.375rem-1px)';

function cards(token, el, ctx) {
  const p = el.parent;
  if (token === 'card') {
    const out = ['relative', 'flex', 'flex-col', 'min-w-0', 'break-words', 'bg-body-bg', 'bg-clip-border', 'border',
      'border-line-translucent', 'rounded-md'];
    if (ctx.has(p, 'card-group'))
      out.push('mb-3', 'sm:mb-0', 'sm:flex-[1_0_0%]', 'sm:[&+*]:ms-0', 'sm:[&:not(:first-child)]:border-s-0',
        'sm:[&:not(:last-child)]:rounded-e-none', 'sm:[&:not(:first-child)]:rounded-s-none');
    return out;
  }
  if (token === 'card-body') return ['flex-auto', 'p-4'];
  if (token === 'card-title') return ['mb-2'];
  if (token === 'card-subtitle') return ['-mt-1', 'mb-0'];
  if (token === 'card-text') return ['last:mb-0'];
  if (token === 'card-link') return ['hover:no-underline', '[&+&]:ms-4'];
  if (token === 'card-header')
    return ['px-4', 'py-2', 'mb-0', 'bg-body/[.03]', 'border-b', 'border-line-translucent', `first:rounded-t-[${INNER}]`];
  if (token === 'card-footer')
    return ['px-4', 'py-2', 'bg-body/[.03]', 'border-t', 'border-line-translucent', `last:rounded-b-[${INNER}]`];
  if (token === 'card-header-tabs' || token === 'card-header-pills') return ['-mx-2', '-mb-2', 'border-b-0'];
  if (token === 'card-img-overlay') return ['absolute', 'inset-0', 'p-4', `rounded-[${INNER}]`];
  if (token === 'card-img') return ['w-full', `rounded-[${INNER}]`];
  if (token === 'card-img-top') return ['w-full', `rounded-t-[${INNER}]`];
  if (token === 'card-img-bottom') return ['w-full', `rounded-b-[${INNER}]`];
  if (token === 'card-group') return ['flex', 'flex-col', 'sm:flex-row', 'sm:flex-wrap'];
}

// --------------------------------------------------------- small components ----

function misc(token, el, ctx) {
  // Alerts
  if (token === 'alert') {
    const out = ['relative', 'p-4', 'mb-4', 'border', 'border-transparent', 'rounded-md'];
    if (el.classes.includes('alert-dismissible')) out.push('pe-12');
    return out;
  }
  let m = token.match(/^alert-(primary|secondary|success|danger|warning|info|light|dark)$/);
  if (m) return [`text-${m[1]}-emphasis`, `bg-${m[1]}-subtle`, `border-${m[1]}-border-subtle`];
  if (token === 'alert-dismissible') return [];
  if (token === 'alert-heading') return ['text-inherit'];
  if (token === 'alert-link') {
    const alert = ctx.selfOrAncestor(el, (n) => ctx.has(n, 'alert'));
    const c = alert?.classes.map((x) => x.match(/^alert-(primary|secondary|success|danger|warning|info|light|dark)$/)?.[1]).find(Boolean);
    return ['font-bold', c ? `text-${c}-emphasis` : 'text-inherit', c ? `hover:text-${c}-emphasis` : 'hover:text-inherit'];
  }
  // Badge
  if (token === 'badge') {
    const out = ['inline-block', 'px-[.65em]', 'py-[.35em]', 'text-[.75em]', 'font-bold', 'leading-none', 'text-white',
      'text-center', 'whitespace-nowrap', 'align-baseline', 'rounded-md', 'empty:hidden'];
    if (ctx.closest(el, (n) => ctx.has(n, 'btn'))) out.push('relative', '-top-px');
    return out;
  }
  // Fade (kept as a JS hook; opacity follows .show)
  if (token === 'fade') return ['transition-opacity', 'duration-150', 'ease-linear', '[&:not(.show)]:opacity-0'];
  // Collapse
  if (token === 'collapse') return el.classes.includes('navbar-collapse') ? [] : ['[&:not(.show)]:hidden'];
  if (token === 'collapse-horizontal') return ['[&:not(.show)]:hidden'];
  // Breadcrumb
  if (token === 'breadcrumb') return ['flex', 'flex-wrap', 'p-0', 'mb-4', 'list-none'];
  if (token === 'breadcrumb-item')
    return ['[&+&]:ps-2', '[&+&]:before:float-left', '[&+&]:before:pe-2', '[&+&]:before:text-body-secondary',
      "[&+&]:before:content-[var(--bs-breadcrumb-divider,'/')]", '[&.active]:text-body-secondary'];
  // Pagination
  if (token === 'pagination') return ['flex', 'ps-0', 'list-none'];
  if (token === 'pagination-lg' || token === 'pagination-sm') return [];
  if (token === 'page-item') {
    const pg = ctx.closest(el, (n) => ctx.has(n, 'pagination'));
    const r = ctx.has(pg, 'pagination-lg') ? 'lg' : ctx.has(pg, 'pagination-sm') ? 'sm' : 'md';
    return ['[&:not(:first-child)]:-ms-px', `[&:first-child>*]:rounded-s-${r}`, `[&:last-child>*]:rounded-e-${r}`];
  }
  if (token === 'page-link') {
    const pg = ctx.closest(el, (n) => ctx.has(n, 'pagination'));
    const size = ctx.has(pg, 'pagination-lg') ? 'px-6 py-3 text-fs-5' : ctx.has(pg, 'pagination-sm') ? 'px-2 py-1 text-[.875rem]' : 'px-3 py-1.5';
    return ['relative', 'block', ...split(size), 'text-primary', 'no-underline', 'bg-body-bg', 'border', 'border-line',
      'transition-colors', 'duration-150', 'hover:z-2', 'hover:text-primary-active', 'hover:bg-secondary-bg',
      'focus:z-3', 'focus:outline-0', 'focus:ring-4', 'focus:ring-primary/25',
      ...pre('[.active>&]', 'z-3 text-white bg-primary border-primary'), ...pre('[&.active]', 'z-3 text-white bg-primary border-primary'),
      ...pre('[.disabled>&]', 'text-body-secondary pointer-events-none bg-secondary-bg'), ...pre('[&.disabled]', 'text-body-secondary pointer-events-none bg-secondary-bg')];
  }
  // Progress
  if (token === 'progress' || token === 'progress-stacked')
    return ['flex', 'h-4', 'overflow-hidden', 'text-[.75rem]', 'bg-secondary-bg', 'rounded-md'];
  if (token === 'progress-bar')
    return ['flex', 'flex-col', 'justify-center', 'overflow-hidden', 'text-white', 'text-center', 'whitespace-nowrap',
      'bg-primary', 'transition-[width]', 'duration-600', 'ease-in-out'];
  if (token === 'progress-bar-striped')
    return ['bg-[linear-gradient(45deg,rgb(255_255_255/.15)_25%,transparent_25%,transparent_50%,rgb(255_255_255/.15)_50%,rgb(255_255_255/.15)_75%,transparent_75%,transparent)]', 'bg-size-[1rem_1rem]'];
  if (token === 'progress-bar-animated') return ['animate-progress-stripes', 'motion-reduce:animate-none'];
  // Spinners
  if (token === 'spinner-border')
    return ['inline-block', ...(el.classes.includes('spinner-border-sm') ? ['w-4', 'h-4', 'border-[.2em]'] : ['w-8', 'h-8', 'border-[.25em]']),
      'align-[-0.125em]', 'border-current', 'border-e-transparent', 'rounded-full', 'animate-spinner-border'];
  if (token === 'spinner-grow')
    return ['inline-block', ...(el.classes.includes('spinner-grow-sm') ? ['w-4', 'h-4'] : ['w-8', 'h-8']),
      'align-[-0.125em]', 'bg-current', 'rounded-full', 'opacity-0', 'animate-spinner-grow'];
  if (token === 'spinner-border-sm' || token === 'spinner-grow-sm') return [];
  // Close-to-the-metal helpers that only make sense with context
  if (token === 'ratio') return ['relative', 'w-full'];
  // Toast
  if (token === 'toast')
    return ['w-[350px]', 'max-w-full', 'text-[.875rem]', 'bg-white/85', 'bg-clip-padding', 'border', 'border-line-translucent',
      'shadow-bs', 'rounded-md', 'pointer-events-auto', '[&:not(.show)]:hidden'];
  if (token === 'toast-header')
    return ['flex', 'items-center', 'px-3', 'py-2', 'text-body-secondary', 'bg-white/85', 'bg-clip-padding', 'border-b',
      'border-line-translucent', `rounded-t-[${INNER}]`];
  if (token === 'toast-body') return ['p-3', 'break-words'];
  if (token === 'toast-container') return ['absolute', 'z-1090', 'w-max', 'max-w-full', 'pointer-events-none', '[&>*:not(:last-child)]:mb-3'];
}

// --------------------------------------------------------- list groups ----

function listGroups(token, el, ctx) {
  const p = el.parent;
  if (token === 'list-group') {
    const out = ['flex', 'flex-col', 'ps-0', 'mb-0', 'rounded-md'];
    if (el.classes.includes('list-group-flush')) out.push('rounded-none');
    for (const t of el.classes) {
      const h = t.match(/^list-group-horizontal(?:-(sm|md|lg|xl|xxl))?$/);
      if (h) out.push(h[1] ? `${tw(h[1])}:flex-row` : 'flex-row');
    }
    if (ctx.has(p, 'card'))
      out.push('border-y', 'border-line-translucent', 'first:border-t-0', 'last:border-b-0', `first:rounded-t-[${INNER}]`, `last:rounded-b-[${INNER}]`);
    return out;
  }
  if (token === 'list-group-flush' || token === 'list-group-numbered' || /^list-group-horizontal/.test(token)) return [];
  if (token === 'list-group-item') {
    const flush = ctx.has(p, 'list-group-flush');
    const horiz = p?.classes?.map((t) => t.match(/^list-group-horizontal(?:-(sm|md|lg|xl|xxl))?$/)).find(Boolean);
    const out = ['relative', 'block', 'px-4', 'py-2', 'text-body', 'no-underline', 'bg-body-bg', 'border', 'border-line',
      ...pre('[&.active]', 'z-2 text-white bg-primary border-primary'),
      ...pre('[&.disabled]', 'text-body-secondary pointer-events-none bg-body-bg'),
      ...pre('disabled', 'text-body-secondary pointer-events-none bg-body-bg')];
    if (flush) {
      out.push('border-x-0', 'border-t-0', 'last:border-b-0', 'rounded-none');
    } else if (horiz) {
      const v = horiz[1] ? tw(horiz[1]) : '';
      out.push('first:rounded-t-[inherit]', 'last:rounded-b-[inherit]', '[&+&]:border-t-0', '[&+&.active]:-mt-px', '[&+&.active]:border-t');
      out.push(...pre(v, `first:rounded-bl-[inherit] first:rounded-tr-none last:rounded-tr-[inherit] last:rounded-bl-none [&+&]:border-t [&+&]:border-s-0 [&+&.active]:mt-0 [&+&.active]:-ms-px [&+&.active]:border-s`));
    } else {
      out.push('first:rounded-t-[inherit]', 'last:rounded-b-[inherit]', '[&+&]:border-t-0', '[&+&.active]:-mt-px', '[&+&.active]:border-t');
    }
    if (ctx.has(p, 'list-group-numbered')) out.push('[counter-increment:section]', "before:content-[counters(section,'.')'.\\00a0']");
    return out;
  }
  if (token === 'list-group-item-action')
    return ['w-full', 'text-start', 'text-body-secondary', 'hover:z-1', 'hover:text-body-secondary', 'hover:bg-tertiary-bg',
      'focus:z-1', 'focus:bg-tertiary-bg', 'active:text-body', 'active:bg-secondary-bg', 'cursor-pointer'];
  const m = token.match(/^list-group-item-(primary|secondary|success|danger|warning|info|light|dark)$/);
  if (m) {
    const c = m[1];
    const out = [`text-${c}-emphasis`, `bg-${c}-subtle`, `border-${c}-border-subtle`];
    if (el.classes.includes('list-group-item-action')) out.push(`hover:text-${c}-emphasis`, `hover:bg-${c}-border-subtle`);
    return out;
  }
}

// ------------------------------------------------------------ nav/navbar ----

/** Tailwind variants at which the closest navbar is expanded ('' = always). */
function navbarExpandOn(navbar, ctx) {
  if (!navbar) return null;
  for (const t of navbar.classes) {
    if (t === 'navbar-expand') return [''];
    const m = t.match(/^navbar-expand-(sm|md|lg|xl|xxl)$/);
    if (m) return [tw(m[1])];
  }
  return [];
}
const atExpand = (exp, s) => (exp ?? []).flatMap((v) => pre(v, s));

function navs(token, el, ctx) {
  const p = el.parent;
  const navbar = ctx.closest(el, (n) => ctx.has(n, 'navbar'));
  const exp = navbarExpandOn(ctx.has(el, 'navbar') ? el : navbar, ctx);
  const dark = isDark(ctx, el);

  if (token === 'nav') {
    const out = ['flex', 'flex-wrap', 'ps-0', 'mb-0', 'list-none'];
    if (el.classes.includes('nav-tabs')) out.push('border-b', 'border-line');
    if (el.classes.includes('nav-underline')) out.push('gap-4');
    return out;
  }
  if (/^nav-(tabs|pills|underline|fill|justified)$/.test(token)) return [];
  if (token === 'nav-item') {
    if (ctx.has(p, 'nav-fill')) return ['flex-auto', 'text-center'];
    if (ctx.has(p, 'nav-justified')) return ['basis-0', 'grow', 'text-center'];
    return [];
  }
  if (token === 'nav-link') {
    const nav = ctx.closest(el, (n) => ctx.has(n, 'nav') || ctx.has(n, 'navbar-nav'));
    const tabs = ctx.has(nav, 'nav-tabs');
    const pills = ctx.has(nav, 'nav-pills');
    const underline = ctx.has(nav, 'nav-underline');
    const inNavbar = ctx.has(nav, 'navbar-nav') || (!nav && navbar);
    const out = ['block', 'px-4', 'py-2', 'no-underline', 'bg-transparent', 'border-0', 'transition-colors', 'duration-150',
      'focus-visible:outline-0', 'focus-visible:ring-4', 'focus-visible:ring-primary/25',
      ...pre('[&.disabled]', 'pointer-events-none cursor-default'), ...pre('disabled', 'pointer-events-none cursor-default')];
    if (inNavbar) {
      out.splice(out.indexOf('px-4'), 1);
      out.push('px-0', ...atExpand(exp, 'px-2'));
      if (dark) out.push('text-white/55', 'hover:text-white/75', 'focus:text-white/75', '[&.active]:text-white', '[.show>&]:text-white', '[&.disabled]:text-white/25');
      else out.push('text-black/65', 'hover:text-black/80', 'focus:text-black/80', '[&.active]:text-black', '[.show>&]:text-black', '[&.disabled]:text-black/30');
    } else {
      out.push('text-primary', 'hover:text-primary-active', 'focus:text-primary-active', '[&.disabled]:text-body-secondary', 'disabled:text-body-secondary');
    }
    if (tabs) {
      out.push('-mb-px', 'border', 'border-transparent', 'rounded-t-md',
        ...pre('hover', 'isolate border-x-secondary-bg border-t-secondary-bg border-b-line'),
        ...pre('[&.active]', 'text-body-emphasis bg-body-bg border-x-line border-t-line border-b-body-bg'),
        ...pre('[.show>&]', 'text-body-emphasis bg-body-bg border-x-line border-t-line border-b-body-bg'),
        ...pre('[&.disabled]', 'bg-transparent border-transparent'));
    }
    if (pills) out.push('rounded-md', ...pre('[&.active]', 'text-white bg-primary'), ...pre('[.show>&]', 'text-white bg-primary'));
    if (underline) {
      out.splice(out.indexOf('px-4'), 1);
      out.push('px-0', 'border-b-[.125em]', 'border-transparent', 'hover:border-b-current', 'focus:border-b-current',
        ...pre('[&.active]', 'font-bold border-b-current'));
    }
    if (ctx.has(p, 'nav-fill') || ctx.has(nav, 'nav-fill') && p === nav) out.push('flex-auto', 'text-center');
    if (ctx.has(p, 'nav-justified')) out.push('basis-0', 'grow', 'text-center');
    if (ctx.closest(el, (n) => ctx.has(n, 'nav-fill') || ctx.has(n, 'nav-justified')) && !ctx.has(p, 'nav-fill') && !ctx.has(p, 'nav-justified')) out.push('w-full');
    return out;
  }
  if (token === 'tab-content') return [];
  if (token === 'tab-pane') return ['[&:not(.active)]:hidden'];

  // Navbar
  if (token === 'navbar') return ['relative', 'flex', 'flex-wrap', 'items-center', 'justify-between', 'py-2', ...atExpand(exp, 'flex-nowrap justify-start')];
  if (/^navbar-expand(-(sm|md|lg|xl|xxl))?$/.test(token) || token === 'navbar-light' || token === 'navbar-dark') return [];
  if (token === 'navbar-brand')
    return ['py-[.3125rem]', 'me-4', 'text-fs-5', 'no-underline', 'whitespace-nowrap', ...(dark ? ['text-white', 'hover:text-white'] : ['text-black/90', 'hover:text-black/90'])];
  if (token === 'navbar-nav') return ['flex', 'flex-col', 'ps-0', 'mb-0', 'list-none', ...atExpand(exp, 'flex-row')];
  if (token === 'navbar-nav-scroll') return ['max-h-[75vh]', 'overflow-y-auto'];
  if (token === 'navbar-text') return ['py-2', ...(dark ? ['text-white/55'] : ['text-black/65'])];
  if (token === 'navbar-collapse') return ['basis-full', 'grow', 'items-center', '[&:not(.show)]:hidden', ...atExpand(exp, 'flex! basis-auto')];
  if (token === 'navbar-toggler')
    return ['px-3', 'py-1', 'text-fs-5', 'leading-none', 'bg-transparent', 'border', 'rounded-md', 'transition-shadow', 'duration-150',
      'cursor-pointer', 'hover:no-underline', 'focus:no-underline', 'focus:outline-0', 'focus:ring-4', 'focus:ring-primary/25',
      ...(dark ? ['text-white/55', 'border-white/10'] : ['text-black/65', 'border-black/15']), ...atExpand(exp, 'hidden')];
  if (token === 'navbar-toggler-icon')
    return ['inline-block', 'w-[1.5em]', 'h-[1.5em]', 'align-middle', 'bg-no-repeat', 'bg-center', 'bg-size-[100%]',
      dark ? 'bg-(image:--bs2tw-toggler-icon-dark)' : 'bg-(image:--bs2tw-toggler-icon)'];
}

// --------------------------------------------------------------- dropdown ----

function dropdowns(token, el, ctx) {
  const p = el.parent;
  if (['dropdown', 'dropup', 'dropend', 'dropstart', 'dropdown-center', 'dropup-center'].includes(token)) return ['relative'];
  if (token === 'dropdown-toggle') {
    const wrap = ctx.closest(el, (n) => ['dropup', 'dropend', 'dropstart', 'dropup-center'].some((c) => ctx.has(n, c)));
    const dir = wrap ? ['dropup', 'dropend', 'dropstart', 'dropup-center'].find((c) => ctx.has(wrap, c)) : 'dropdown';
    const caret = {
      dropdown: "after:border-t-[.3em] after:border-t-current after:border-x-[.3em] after:border-x-transparent after:border-b-0",
      dropup: "after:border-b-[.3em] after:border-b-current after:border-x-[.3em] after:border-x-transparent after:border-t-0",
      'dropup-center': "after:border-b-[.3em] after:border-b-current after:border-x-[.3em] after:border-x-transparent after:border-t-0",
      dropend: "after:border-s-[.3em] after:border-s-current after:border-y-[.3em] after:border-y-transparent after:border-e-0 after:align-[0]",
      dropstart: "before:inline-block before:me-[.255em] before:align-[0] before:content-[''] before:border-e-[.3em] before:border-e-current before:border-y-[.3em] before:border-y-transparent",
    }[dir];
    const out = ['whitespace-nowrap'];
    if (dir !== 'dropstart') out.push('after:inline-block', 'after:ms-[.255em]', 'after:align-[.255em]', "after:content-['']", 'empty:after:ms-0');
    out.push(...split(caret));
    if (el.classes.includes('dropdown-toggle-split')) out.push('after:ms-0');
    return out;
  }
  if (token === 'dropdown-toggle-split') return ['px-2'];
  if (token === 'dropdown-menu') {
    const wrap = el.parent;
    const dark = el.classes.includes('dropdown-menu-dark') || isDark(ctx, el);
    const out = ['absolute', 'z-1000', 'hidden', '[&.show]:block', 'min-w-40', 'py-2', 'm-0', 'text-[1rem]', 'text-start',
      'list-none', 'bg-clip-padding', 'border', 'border-line-translucent', 'rounded-md',
      ...(dark ? ['text-[#dee2e6]', 'bg-[#343a40]'] : ['text-body', 'bg-body-bg'])];
    if (ctx.has(wrap, 'dropup') || ctx.has(wrap, 'dropup-center')) out.push('bottom-full', 'mb-0.5', ctx.has(wrap, 'dropup-center') ? 'left-1/2 -translate-x-1/2' : 'left-0');
    else if (ctx.has(wrap, 'dropend')) out.push('top-0', 'left-full', 'ms-0.5');
    else if (ctx.has(wrap, 'dropstart')) out.push('top-0', 'right-full', 'me-0.5');
    else if (ctx.has(wrap, 'dropdown-center')) out.push('top-full', 'mt-0.5', 'left-1/2', '-translate-x-1/2');
    else out.push('top-full', 'mt-0.5', el.classes.includes('dropdown-menu-end') ? 'right-0' : 'left-0');
    for (const t of el.classes) {
      const m = t.match(/^dropdown-menu-(sm|md|lg|xl|xxl)-(start|end)$/);
      if (m) out.push(...pre(tw(m[1]), m[2] === 'end' ? 'right-0 left-auto' : 'left-0 right-auto'));
    }
    // Inside a collapsed navbar the menu flows inline; it pops over once the navbar is expanded.
    const navbarNav = ctx.closest(el, (n) => ctx.has(n, 'navbar-nav'));
    if (navbarNav) {
      const navbar = ctx.closest(navbarNav, (n) => ctx.has(n, 'navbar'));
      out.push('static', ...atExpand(navbarExpandOn(navbar, ctx), 'absolute'));
    }
    return out;
  }
  if (/^dropdown-menu-((sm|md|lg|xl|xxl)-)?(start|end)$/.test(token) || token === 'dropdown-menu-dark') return [];
  if (token === 'dropdown-item') {
    const dark = isDark(ctx, el) || !!ctx.closest(el, (n) => ctx.has(n, 'dropdown-menu-dark'));
    return ['block', 'w-full', 'px-4', 'py-1', 'clear-both', 'font-normal', 'text-start', 'whitespace-nowrap', 'no-underline',
      'bg-transparent', 'border-0', 'cursor-pointer',
      ...(dark
        ? ['text-[#dee2e6]', 'hover:text-white', 'hover:bg-white/15', 'focus:text-white', 'focus:bg-white/15', '[&.disabled]:text-[#adb5bd]']
        : ['text-body', 'hover:text-body', 'hover:bg-tertiary-bg', 'focus:text-body', 'focus:bg-tertiary-bg', '[&.disabled]:text-body-tertiary']),
      ...pre('active', 'text-white bg-primary'), ...pre('[&.active]', 'text-white bg-primary'),
      '[&.disabled]:pointer-events-none', '[&.disabled]:bg-transparent', 'disabled:pointer-events-none', 'disabled:opacity-50'];
  }
  if (token === 'dropdown-item-text') return ['block', 'px-4', 'py-1', 'text-body'];
  if (token === 'dropdown-divider') return ['h-0', 'my-2', 'overflow-hidden', 'border-t', 'border-line-translucent', 'opacity-100'];
  if (token === 'dropdown-header') return ['block', 'px-4', 'py-2', 'mb-0', 'text-[.875rem]', 'text-body-secondary', 'whitespace-nowrap'];
}

// ----------------------------------------------------- modal / offcanvas ----

function overlays(token, el, ctx) {
  const p = el.parent;
  if (token === 'modal')
    return ['fixed', 'top-0', 'left-0', 'z-1055', 'hidden', '[&.show]:block', 'w-full', 'h-full', 'overflow-x-hidden', 'overflow-y-auto', 'outline-0'];
  if (token === 'modal-dialog') {
    const has = (c) => el.classes.includes(c);
    const out = ['relative', 'w-auto', 'm-2', 'pointer-events-none', 'sm:mx-auto', 'sm:my-7'];
    let max = 'sm:max-w-[500px]';
    if (has('modal-sm')) max = 'sm:max-w-[300px]';
    if (has('modal-lg')) max = 'sm:max-w-[500px] lg:max-w-[800px]';
    if (has('modal-xl')) max = 'sm:max-w-[500px] lg:max-w-[800px] xl:max-w-[1140px]';
    out.push(...split(max));
    if (has('modal-dialog-centered')) out.push('flex', 'items-center', 'min-h-[calc(100%-1rem)]', 'sm:min-h-[calc(100%-3.5rem)]');
    if (has('modal-dialog-scrollable')) out.push('h-[calc(100%-1rem)]', 'sm:h-[calc(100%-3.5rem)]', '[&>*]:max-h-full', '[&>*]:overflow-hidden');
    if (ctx.has(p, 'fade')) out.push('transition-transform', 'duration-300', 'ease-out', '-translate-y-[50px]', '[.show>&]:translate-y-0');
    for (const t of el.classes) {
      const m = t.match(/^modal-fullscreen(?:-(sm|md|lg|xl|xxl)-down)?$/);
      if (!m) continue;
      const v = m[1] ? `max-${tw(BP[BP.indexOf(m[1]) + 1] ?? m[1])}` : '';
      out.push(...pre(v, 'w-screen max-w-none! h-full m-0! [&>*]:h-full [&>*]:border-0 [&>*]:rounded-none'));
    }
    return out;
  }
  if (/^modal-(sm|lg|xl|dialog-centered|dialog-scrollable)$/.test(token) || /^modal-fullscreen/.test(token)) return [];
  if (token === 'modal-content')
    return ['relative', 'flex', 'flex-col', 'w-full', 'text-body', 'pointer-events-auto', 'bg-body-bg', 'bg-clip-padding', 'border',
      'border-line-translucent', 'rounded-lg', 'outline-0'];
  if (token === 'modal-header') return ['flex', 'shrink-0', 'items-center', 'p-4', 'border-b', 'border-line', 'rounded-t-[calc(.5rem-1px)]'];
  if (token === 'modal-title') return ['mb-0', 'leading-normal'];
  if (token === 'modal-body') {
    const out = ['relative', 'flex-auto', 'p-4'];
    if (ctx.closest(el, (n) => ctx.has(n, 'modal-dialog-scrollable'))) out.push('overflow-y-auto');
    return out;
  }
  if (token === 'modal-footer')
    return ['flex', 'shrink-0', 'flex-wrap', 'items-center', 'justify-end', 'p-3', 'bg-body-bg', 'border-t', 'border-line', 'rounded-b-[calc(.5rem-1px)]'];

  // Offcanvas
  const placement = (c) => ({
    'offcanvas-start': 'top-0 left-0 w-[400px] border-e border-line-translucent -translate-x-full',
    'offcanvas-end': 'top-0 right-0 w-[400px] border-s border-line-translucent translate-x-full',
    'offcanvas-top': 'top-0 inset-x-0 h-[30vh] max-h-full border-b border-line-translucent -translate-y-full',
    'offcanvas-bottom': 'bottom-0 inset-x-0 h-[30vh] max-h-full border-t border-line-translucent translate-y-full',
  })[c];
  const resp = token.match(/^offcanvas(?:-(sm|md|lg|xl|xxl))?$/);
  if (resp) {
    const pl = el.classes.find((c) => placement(c));
    const base = ['fixed', 'z-1045', 'flex', 'flex-col', 'max-w-full', 'text-body', 'bg-body-bg', 'bg-clip-padding', 'outline-0',
      'invisible', 'transition-[transform,visibility]', 'duration-300', 'ease-in-out', ...split(placement(pl) ?? placement('offcanvas-start')),
      ...pre('[&.show]', 'visible transform-none'), ...pre('[&.showing]', 'visible transform-none')];
    if (!resp[1]) return base;
    const v = tw(resp[1]);
    // Below the breakpoint it's an off-canvas panel; at/above it renders inline.
    return [...base, ...pre(v, 'static z-auto visible! flex-row grow w-auto h-auto max-h-none border-0 bg-transparent! transform-none! transition-none')];
  }
  if (placement(token)) return [];
  if (token === 'offcanvas-header') {
    const oc = ctx.closest(el, (n) => n.classes?.some((c) => /^offcanvas(-(sm|md|lg|xl|xxl))?$/.test(c)));
    const bp = oc?.classes.map((c) => c.match(/^offcanvas-(sm|md|lg|xl|xxl)$/)?.[1]).find(Boolean);
    return ['flex', 'items-center', 'p-4', ...(bp ? [`${tw(bp)}:hidden`] : [])];
  }
  if (token === 'offcanvas-title') return ['mb-0', 'leading-normal'];
  if (token === 'offcanvas-body') {
    const oc = ctx.closest(el, (n) => n.classes?.some((c) => /^offcanvas(-(sm|md|lg|xl|xxl))?$/.test(c)));
    const bp = oc?.classes.map((c) => c.match(/^offcanvas-(sm|md|lg|xl|xxl)$/)?.[1]).find(Boolean);
    return ['grow', 'p-4', 'overflow-y-auto', ...(bp ? pre(tw(bp), 'flex grow-0 p-0 overflow-y-visible') : [])];
  }

  // Accordion
  if (token === 'accordion') return [];
  if (token === 'accordion-item') {
    const flush = ctx.has(p, 'accordion-flush');
    return flush
      ? ['text-body', 'bg-body-bg', 'border-b', 'border-line', 'last:border-b-0', 'rounded-none']
      : ['text-body', 'bg-body-bg', 'border', 'border-line', 'overflow-hidden', 'first:rounded-t-md', 'last:rounded-b-md', '[&:not(:first-child)]:border-t-0'];
  }
  if (token === 'accordion-flush') return [];
  if (token === 'accordion-header') return ['mb-0'];
  if (token === 'accordion-button')
    return ['relative', 'flex', 'items-center', 'w-full', 'px-5', 'py-4', 'text-[1rem]', 'text-body', 'text-start', 'bg-body-bg',
      'border-0', 'rounded-none', '[overflow-anchor:none]', 'cursor-pointer', 'transition-[color,background-color,border-color,box-shadow]',
      'duration-150', 'ease-in-out', 'focus:z-3', 'focus:outline-0', 'focus:ring-4', 'focus:ring-primary/25',
      ...pre('[&:not(.collapsed)]', 'text-primary-emphasis bg-primary-subtle shadow-[inset_0_-1px_0_var(--color-line)]'),
      'after:shrink-0', 'after:w-5', 'after:h-5', 'after:ms-auto', "after:content-['']", 'after:bg-(image:--bs2tw-accordion-icon)',
      'after:bg-no-repeat', 'after:bg-size-[1.25rem]', 'after:transition-transform', 'after:duration-200',
      '[&:not(.collapsed)]:after:bg-(image:--bs2tw-accordion-icon-active)', '[&:not(.collapsed)]:after:-rotate-180'];
  if (token === 'accordion-collapse') return [];
  if (token === 'accordion-body') return ['px-5', 'py-4'];
}

const HANDLERS = [grid, buttons, forms, tables, cards, listGroups, navs, dropdowns, overlays, misc];

/** Map a component token. Returns string[] or undefined if not a known component class. */
export function mapComponent(token, el, ctx) {
  for (const h of HANDLERS) {
    const r = h(token, el, ctx);
    if (r !== undefined) return Object.assign(split(r), r.prio !== undefined ? { prio: r.prio } : {});
  }
  return undefined;
}

/**
 * Classes an element receives from its parent's Bootstrap classes (e.g. every child of .row,
 * of .ratio, of .modal-footer), even when it has no Bootstrap class of its own.
 */
export function contextClasses(el, ctx) {
  const p = el.parent;
  if (!p || p.name === '#root') return [];
  const out = [];
  if (ctx.has(p, 'row')) {
    out.push('shrink-0', 'w-full', 'max-w-full', ...gridGutters(p, ctx).child, ...rowColsFor(p));
  }
  if (ctx.has(p, 'ratio')) out.push('absolute', 'top-0', 'left-0', 'w-full', 'h-full');
  if (ctx.has(p, 'modal-footer') && !ctx.has(el, 'btn')) out.push('m-1');
  if (ctx.has(p, 'input-group')) out.push('relative');
  if (ctx.has(p, 'list-group-numbered')) {
    // handled on the item
  }
  if (ctx.has(p, 'card') && el.name === 'hr') out.push('mx-0');
  out.push(...floatingLabel(el, ctx));
  return out;
}

/** Extra classes for an element based on its own combination of classes (not tied to one token). */
export function elementClasses(el, ctx) {
  const out = [];
  if (ctx.has(el, 'list-group-numbered')) out.push('[counter-reset:section]');
  return out;
}
