// Facts derived from Bootstrap's own distributed CSS (the installed `bootstrap` package):
//  - the exact set of class names Bootstrap defines (to tell Bootstrap classes from a site's own), and
//  - a fingerprint of every rule, to find Bootstrap's CSS copied/embedded inside a site's stylesheets.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { forEachRule, normalizeCss } from './css-rules.js';

const require = createRequire(import.meta.url);
let cache = null;

function load() {
  if (cache) return cache;
  const dist = path.join(path.dirname(require.resolve('bootstrap/package.json')), 'dist', 'css');
  const files = ['bootstrap.css', 'bootstrap-grid.css', 'bootstrap-utilities.css', 'bootstrap-reboot.css',
    'bootstrap.rtl.css', 'bootstrap-grid.rtl.css', 'bootstrap-utilities.rtl.css'];
  const classes = new Set();
  const fingerprints = new Set();
  for (const f of files) {
    const p = path.join(dist, f);
    if (!fs.existsSync(p)) continue;
    const css = fs.readFileSync(p, 'utf8');
    forEachRule(css, (r) => {
      if (r.kind === 'group') return;
      fingerprints.add(r.key);
      if (r.kind === 'rule') for (const m of r.prelude.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.add(m[1]);
    });
  }
  // Classes Bootstrap's markup/JS uses that have no CSS rule of their own.
  for (const c of ['nav-item', 'dropdown-header', 'needs-validation', 'was-validated', 'accordion', 'tab-content']) classes.add(c);
  cache = { classes, fingerprints, version: require('bootstrap/package.json').version };
  return cache;
}

export const bootstrapClasses = () => load().classes;
export const bootstrapFingerprints = () => load().fingerprints;
export const bootstrapVersion = () => load().version;
export { normalizeCss };
