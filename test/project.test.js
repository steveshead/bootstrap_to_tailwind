// Project-level behaviour found on a real theme: bundled Bootstrap, vendor folders, theme overrides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { convertProject } from '../src/index.js';
import { stripRules } from '../src/css-rules.js';
import { bootstrapFingerprints } from '../src/bootstrap-data.js';

function site(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs2tw-site-'));
  for (const [f, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), c);
  }
  return dir;
}
const page = (body, head = '<link rel="stylesheet" href="css/theme.css">') =>
  `<!doctype html><html><head><meta charset="utf-8">\n  ${head}\n</head><body>${body}</body></html>`;

test('fingerprinting strips Bootstrap even when autoprefixed, reordered or minified', () => {
  const fp = bootstrapFingerprints();
  const css = `/* theme */ .mine{color:red}
.row{--bs-gutter-x:1.5rem;--bs-gutter-y:0;display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;margin-top:calc(-1 * var(--bs-gutter-y));margin-right:calc(-.5 * var(--bs-gutter-x));margin-left:calc(-.5 * var(--bs-gutter-x))}
.col{-ms-flex:1 0 0%;flex:1 0 0%}
.d-inline{display:inline!important}
@media (min-width:576px){.container-sm,.container{max-width:540px}}
.btn{padding:2rem}`;
  const r = stripRules(css, fp);
  assert.equal(r.removed, 4, r.css);
  assert.ok(r.css.includes('.mine{color:red}') && r.css.includes('.btn{padding:2rem}'));
  assert.ok(!r.css.includes('@media'));
});

test('theme bundling Bootstrap: CSS linked, Bootstrap stripped, overrides kept, vendors skipped', async () => {
  const bsCss = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'node_modules/bootstrap/dist/css/bootstrap-grid.css'), 'utf8');
  const root = site({
    'index.html': page('<div class="container px-4"><div class="row"><div class="col-6"><a class="btn btn-primary px-4 my-widget">Go</a></div></div></div>'),
    'css/theme.css': `/* Theme */\n${bsCss}\n* { margin: 0; padding: 0 }\n.btn { letter-spacing: 1px }\n.my-widget { color: red }`,
    'source-files/lib/package.json': '{}',
    'source-files/lib/demo.html': '<div class="row"><div class="col">untouched</div></div>',
  });
  const out = root + '-tw';
  const r = await convertProject(root, { out, build: true });
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  // Tailwind CSS linked before the theme stylesheet even though no bootstrap.css link existed.
  assert.match(html, /<link rel="stylesheet" href="bs2tw\/bs2tw.css">\n\s*<link rel="stylesheet" href="css\/theme.css">/);
  // .btn kept for the theme's rule; utilities on that element become important; custom class kept.
  assert.match(html, /class="[^"]*\bbtn\b[^"]*"/);
  assert.match(html, /px-6!/);
  assert.match(html, /my-widget/);
  // Embedded Bootstrap removed from the theme CSS copy; theme rules intact.
  const css = fs.readFileSync(path.join(out, 'css/theme.css'), 'utf8');
  assert.ok(!css.includes('.row {') && css.includes('.btn { letter-spacing: 1px }') && css.includes('* { margin: 0; padding: 0 }'));
  assert.ok(r.stripped[0].rules > 100);
  // Vendor package untouched and reported.
  assert.deepEqual(r.vendors, [path.join('source-files', 'lib')]);
  assert.equal(fs.readFileSync(path.join(out, 'source-files/lib/demo.html'), 'utf8'), '<div class="row"><div class="col">untouched</div></div>');
  // Utilities are unlayered so the theme's `* { padding: 0 }` can't override them.
  const built = fs.readFileSync(path.join(out, 'bs2tw/bs2tw.css'), 'utf8');
  assert.match(built, /(^|})\.px-6\\!\{/m);
  assert.ok(!/@layer utilities\{[^]*\.px-6\\!/.test(built));
  assert.equal(r.report.unmapped, 0);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(out, { recursive: true, force: true });
});

test('own classes that merely look like Bootstrap are not reported as unconverted', async () => {
  const root = site({ 'index.html': page('<div class="form-container bg-medium row--wide my-gallery__item btn-caption">x</div>', '') });
  const r = await convertProject(root, { out: root + '-tw' });
  assert.equal(r.report.unmapped, 0);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(root + '-tw', { recursive: true, force: true });
});
