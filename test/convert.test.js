import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertDocument } from '../src/convert.js';
import { extractTheme, contrastColor, colorTokens, DEFAULTS } from '../src/theme.js';
import { resolveConflicts } from '../src/classify.js';

const classesOf = (html, sel = 0) => {
  const all = [...convertDocument(html).output.matchAll(/class="([^"]*)"/g)].map((m) => m[1].split(' '));
  return all[sel];
};

test('maps spacing to the Tailwind scale (Bootstrap 3 = 1rem = Tailwind 4)', () => {
  assert.deepEqual(classesOf('<div class="mt-3 px-5 mb-md-0 ms-n2"></div>'), ['mt-4', 'px-12', 'md:mb-0', '-ms-2']);
});

test('responsive display, xxl → 2xl, print', () => {
  assert.deepEqual(classesOf('<div class="d-none d-lg-flex d-xxl-block d-print-none"></div>'), ['hidden', 'lg:flex', '2xl:block', 'print:hidden']);
});

test('keeps custom classes, order, and unknown attributes', () => {
  const out = convertDocument('<p data-x="1" class="my-thing text-center  other">Hi</p>').output;
  assert.equal(out, '<p data-x="1" class="my-thing text-center other">Hi</p>');
});

test('preserves PHP inside class attributes and reports it', () => {
  const src = `<a class="nav-link <?= $on ? "active" : '' ?>" href="/<?= $k ?>">x</a>`;
  const r = convertDocument(src);
  assert.match(r.output, /<\?= \$on \? "active" : '' \?>" href="\/<\?= \$k \?>"/);
  assert.ok(r.issues.some((i) => i.type === 'dynamic'));
  assert.ok(!r.output.includes('nav-link'));
});

test('PHP with -> and > does not confuse the parser', () => {
  const src = `<?php if ($user->age > 3): ?><div class="row"><div class="col-6"><?= $a->b ?></div></div><?php endif; ?>`;
  const out = convertDocument(src).output;
  assert.ok(out.startsWith('<?php if ($user->age > 3): ?><div class="flex flex-wrap -mx-3">'));
  assert.match(out, /class="shrink-0 max-w-full px-3 flex-none w-1\/2"|class="flex-none w-1\/2[^"]*"/);
  assert.ok(out.endsWith('<?php endif; ?>'));
});

test('Blade/Twig expressions are left untouched', () => {
  const src = `<div class="card {{ $extra }}">{% if x %}<span class="badge bg-danger">{{ n }}</span>{% endif %}</div>`;
  const out = convertDocument(src).output;
  assert.ok(out.includes('{{ $extra }}') && out.includes('{% if x %}') && out.includes('{{ n }}'));
  assert.ok(!/\bcard\b/.test(out.split('{{')[0]));
});

test('utilities beat component classes, like Bootstrap\'s !important', () => {
  const c = classesOf('<div class="card-body p-0"></div>');
  assert.ok(c.includes('p-0') && !c.includes('p-4'));
});

test('button variant wins over base regardless of class order', () => {
  const a = classesOf('<a class="btn-primary btn"></a>');
  assert.ok(a.includes('border-primary') && !a.includes('border-transparent'));
});

test('btn-lg changes padding; btn-group-sm sizes its children', () => {
  assert.ok(classesOf('<a class="btn btn-lg btn-primary"></a>').includes('px-4'));
  const child = classesOf('<div class="btn-group btn-group-sm"><a class="btn btn-secondary">x</a></div>', 1);
  assert.ok(child.includes('px-2') && child.includes('py-1'));
});

test('grid: row children get column defaults; row-cols beats .col; col-N beats row-cols', () => {
  const html = '<div class="row row-cols-1 row-cols-md-3 g-4"><div class="col">a</div><div class="col-6">b</div><p>c</p></div>';
  const [row, col, col6, p] = [0, 1, 2, 3].map((i) => classesOf(html, i));
  assert.ok(row.includes('-mx-3') && row.includes('-mt-6'), row.join(' '));
  assert.ok(col.includes('w-full') && col.includes('flex-none') && col.includes('md:w-1/3') && !col.includes('flex-[1_0_0%]'), col.join(' '));
  assert.ok(col6.includes('w-1/2') && !col6.includes('w-full'), col6.join(' '));
  assert.ok(p.includes('px-3') && p.includes('mt-6') && p.includes('shrink-0'), p.join(' '));
});

test('adds a class attribute to children that had none', () => {
  const out = convertDocument('<div class="ratio ratio-16x9"><iframe src="x"></iframe></div>').output;
  assert.match(out, /<iframe class="absolute top-0 left-0 w-full h-full" src="x">/);
});

test('state and JS hook classes are kept', () => {
  const c = classesOf('<div class="collapse show navbar-collapse"></div>');
  for (const k of ['collapse', 'show', 'navbar-collapse']) assert.ok(c.includes(k), k);
});

test('navbar expand breakpoint drives descendants', () => {
  const html = '<nav class="navbar navbar-expand-md"><button class="navbar-toggler"></button><ul class="navbar-nav"><li class="nav-item"><a class="nav-link">x</a></li></ul></nav>';
  assert.ok(classesOf(html, 1).includes('md:hidden'));
  assert.ok(classesOf(html, 2).includes('md:flex-row'));
});

test('opacity modifiers fold into the color class', () => {
  assert.deepEqual(classesOf('<div class="bg-success bg-opacity-25"></div>'), ['bg-success/25']);
});

test('empty class attribute is removed when nothing remains', () => {
  assert.equal(convertDocument('<ul class="nav"><li class="nav-item">x</li></ul>').output.includes('<li>x</li>'), true);
});

test('unmapped Bootstrap classes are reported and kept', () => {
  const r = convertDocument('<div class="carousel-inner"></div>');
  assert.ok(r.output.includes('carousel-inner'));
  assert.ok(r.issues.some((i) => i.type === 'unmapped' && i.detail === 'carousel-inner'));
});

test('replaces Bootstrap CDN link and script tags', () => {
  const src = `<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-x" crossorigin="anonymous">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-y"></script>`;
  const out = convertDocument(src, { cssHref: 'a.css', jsHref: 'b.js' }).output;
  assert.ok(out.includes('<link rel="stylesheet" href="a.css">'));
  assert.ok(out.includes('bootstrap-icons'), 'icons stylesheet must be kept');
  assert.ok(out.includes('<script src="b.js" defer></script>'));
});

test('quotes in generated classes switch the attribute quote style instead of escaping', () => {
  const out = convertDocument(`<li class='breadcrumb-item'>x</li>`).output;
  assert.match(out, /^<li class="[^"]*content-\[var\(--bs-breadcrumb-divider,'\/'\)\][^"]*">x<\/li>$/);
  const unq = convertDocument(`<span class=clearfix>x</span>`).output;
  assert.match(unq, /^<span class="[^"]+">x<\/span>$/);
});

test('theme: derived colors match Bootstrap 5.3 defaults', () => {
  const t = colorTokens(DEFAULTS);
  assert.equal(t['primary-hover'], '#0b5ed7');
  assert.equal(t['primary-active'], '#0a58ca');
  assert.equal(t['primary-subtle'], '#cfe2ff');
  assert.equal(t['primary-emphasis'], '#052c65');
  assert.equal(contrastColor('#0d6efd'), '#ffffff');
  assert.equal(contrastColor('#ffc107'), '#000000');
  assert.equal(contrastColor('#0dcaf0'), '#000000');
});

test('theme: custom --bs-primary from site CSS is picked up', () => {
  const { theme, overrides } = extractTheme([
    { file: 'bootstrap.css', css: ':root{--bs-primary:#0d6efd;--bs-border-radius:.375rem}' },
    { file: 'custom.css', css: ':root{--bs-primary:#6f42c1} [data-bs-theme=dark]{--bs-primary:#000}' },
  ]);
  assert.equal(theme.colors.primary, '#6f42c1');
  assert.deepEqual(overrides.map((o) => o.name), ['primary']);
});

test('conflict resolution respects sides', () => {
  const r = resolveConflicts([{ cls: 'border', prio: 2 }, { cls: 'border-t-0', prio: 2 }, { cls: 'px-4', prio: 2 }, { cls: 'p-0', prio: 3 }]);
  assert.deepEqual(r.map((x) => x.cls), ['border', 'border-t-0', 'p-0']);
});
