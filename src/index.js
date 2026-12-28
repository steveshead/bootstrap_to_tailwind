import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { convertDocument } from './convert.js';
import { extractTheme, buildStylesheet } from './theme.js';
import { writeReport } from './report.js';
import { bootstrapClasses, bootstrapFingerprints } from './bootstrap-data.js';
import { stripRules } from './css-rules.js';
import { twGenerates } from './tw-compile.js';
import { STATE_CLASSES as STATE } from './maps/components.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export const TEMPLATE_EXT = /\.(html?|php|phtml|twig|blade\.php|hbs|handlebars|njk|liquid|erb|ejs|tpl|mustache)$/i;
const SKIP_DIRS = new Set(['node_modules', '.git', '.idea', '.vscode', 'vendor-cache']);
const BS_ASSET = /(^|[\\/])bootstrap(\.bundle|\.rtl|-grid|-reboot|-utilities)?(\.esm)?(\.min)?\.(css|js)(\.map)?$/i;
const MINIFIED = /\.min\.(css|js)$/i;

function walk(dir, base = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') && ent.name !== '.htaccess') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) walk(full, base, out);
    } else out.push(path.relative(base, full));
  }
  return out;
}

const toUrlPath = (p) => p.split(path.sep).join('/');

/** Subfolders that are third-party packages (have their own package.json / bower.json). */
function vendorDirs(root, files, extra = []) {
  const dirs = new Set(extra.map((d) => d.replace(/[\\/]+$/, '')).filter(Boolean));
  for (const f of files) {
    const base = path.basename(f);
    const dir = path.dirname(f);
    if ((base === 'package.json' || base === 'bower.json') && dir !== '.') dirs.add(dir);
  }
  // Keep only the outermost folders.
  const list = [...dirs].sort((a, b) => a.length - b.length);
  return list.filter((d, i) => !list.slice(0, i).some((p) => d.startsWith(p + path.sep)));
}

/** The output folder a conversion of `input` will write to. */
export function outputFolder(input, out) {
  const inputAbs = path.resolve(input);
  const root = fs.existsSync(inputAbs) && fs.statSync(inputAbs).isFile() ? path.dirname(inputAbs) : inputAbs;
  return path.resolve(out ?? root + '-tw');
}

/**
 * What's already in an output folder: nothing, unrelated files, or an earlier bs2tw conversion
 * (recognised by its bs2tw-report.json).
 */
export function inspectOutput(outRoot) {
  if (!fs.existsSync(outRoot)) return { exists: false, empty: true, conversion: null };
  if (!fs.statSync(outRoot).isDirectory()) return { exists: true, empty: false, conversion: null, notFolder: true };
  const entries = fs.readdirSync(outRoot).filter((e) => e !== '.DS_Store');
  const reportFile = path.join(outRoot, 'bs2tw-report.json');
  let conversion = null;
  if (fs.existsSync(reportFile)) {
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch {}
    conversion = { date: meta.createdAt ?? fs.statSync(reportFile).mtime.toISOString(), input: meta.input ?? null };
  }
  return { exists: true, empty: entries.length === 0, conversion };
}

/** First free sibling name: site-tw → site-tw-2, site-tw-3, … */
export function nextFreeFolder(outRoot) {
  for (let i = 2; ; i++) {
    const p = `${outRoot.replace(/-\d{1,2}$/, '')}-${i}`;
    if (!fs.existsSync(p) || inspectOutput(p).empty) return p;
  }
}

/** Delete an earlier conversion, refusing anything that isn't clearly one. */
function removeEarlierConversion(outRoot, root) {
  const info = inspectOutput(outRoot);
  if (!info.exists) return;
  if (!info.conversion) throw new Error(`Won't replace ${outRoot}: it wasn't created by bs2tw (no bs2tw-report.json). Choose another output folder.`);
  const home = path.resolve(process.env.HOME || process.env.USERPROFILE || '/');
  if (outRoot === path.parse(outRoot).root || outRoot === home || root === outRoot || root.startsWith(outRoot + path.sep))
    throw new Error(`Won't replace ${outRoot}: it contains your site or is a top-level folder.`);
  fs.rmSync(outRoot, { recursive: true, force: true });
}

const yieldNow = () => new Promise((r) => setImmediate(r));

/**
 * Convert a site directory (or a single file).
 * @param {string} input
 * @param {object} o  { out, replace, build, keepClasses, assetUrl, reboot, minify, exclude: string[], log,
 *                      progress({ stage, done, total, file }) }
 */
export async function convertProject(input, o = {}) {
  const log = o.log ?? (() => {});
  // Progress events are flushed by yielding to the event loop (the conversion itself is synchronous).
  const progress = o.progress ? async (e) => { o.progress(e); await yieldNow(); } : async () => {};
  const inputAbs = path.resolve(input);
  const isFile = fs.statSync(inputAbs).isFile();
  const root = isFile ? path.dirname(inputAbs) : inputAbs;
  const outRoot = outputFolder(input, o.out);
  if (outRoot === root) throw new Error('Output directory must differ from the input directory (the converter never edits files in place).');
  if (outRoot.startsWith(root + path.sep)) throw new Error('Output directory must not be inside the site folder.');
  if (o.replace) removeEarlierConversion(outRoot, root);
  await progress({ stage: 'scan' });
  const files = isFile ? [path.basename(inputAbs)] : walk(root);
  const assetDir = path.join(outRoot, 'bs2tw');

  // Third-party packages are copied untouched and not scanned.
  const vendors = isFile ? [] : vendorDirs(root, files, o.exclude ?? []);
  const inVendor = (f) => vendors.some((d) => f === d || f.startsWith(d + path.sep));
  const isSite = (f) => !inVendor(f) && !BS_ASSET.test(f);
  if (vendors.length) log(`  skipping third-party folders: ${vendors.join(', ')}`);

  // 1. Theme from the site's CSS (Bootstrap's own files first, so custom overrides win).
  const cssFiles = files.filter((f) => f.endsWith('.css') && !inVendor(f));
  cssFiles.sort((a, b) => Number(!BS_ASSET.test(a)) - Number(!BS_ASSET.test(b)));
  const cssText = new Map(cssFiles.map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
  const cssSources = cssFiles.map((f) => ({ file: f, css: cssText.get(f) }));
  const templates = files.filter((f) => TEMPLATE_EXT.test(f) && !inVendor(f));
  for (const f of templates) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) cssSources.push({ file: f, css: m[1] });
  }
  const { theme, overrides } = extractTheme(cssSources);

  // 2. Bootstrap copied into the site's own stylesheets (themes often bundle it) would fight
  //    Tailwind, so strip Bootstrap's rules from the output copies. The theme's own rules stay.
  await progress({ stage: 'strip' });
  const stripped = [];
  const fingerprints = bootstrapFingerprints();
  for (const f of cssFiles.filter(isSite)) {
    const css = cssText.get(f);
    const r = stripRules(css, fingerprints);
    const banner = /\*\s*Bootstrap[^\n]*v[45]\./.test(css);
    if (r.removed >= 25 || (banner && r.removed > 0)) {
      cssText.set(f, r.css);
      stripped.push({ file: f, rules: r.removed });
    }
  }

  // 3. Bootstrap classes the site's own CSS/JS still targets are kept in the markup (next to the
  //    Tailwind classes), so theme customizations like `.btn { … }` keep applying.
  const siteRefs = findReferences(root, files.filter(isSite), bootstrapClasses(), cssText);
  const keep = new Set(siteRefs.map((r) => r.cls));

  // 4. Convert templates; copy everything else.
  fs.mkdirSync(assetDir, { recursive: true });
  const results = [];
  const generated = new Set();
  const keptUsed = new Set();
  const toConvert = files.filter((f) => TEMPLATE_EXT.test(f) && !inVendor(f)).length;
  let convertedCount = 0;
  for (const f of files) {
    const srcPath = path.join(root, f);
    const dstPath = path.join(outRoot, f);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    if (cssText.has(f) && stripped.some((x) => x.file === f)) {
      fs.writeFileSync(dstPath, cssText.get(f));
      continue;
    }
    if (!TEMPLATE_EXT.test(f) || inVendor(f)) {
      fs.copyFileSync(srcPath, dstPath);
      continue;
    }
    await progress({ stage: 'convert', done: convertedCount++, total: toConvert, file: f });
    const src = fs.readFileSync(srcPath, 'utf8');
    const rel = toUrlPath(path.relative(path.dirname(dstPath), assetDir)) || '.';
    const base = o.assetUrl ? o.assetUrl.replace(/\/$/, '') : rel;
    const r = convertDocument(src, { keepClasses: o.keepClasses, keep, cssHref: `${base}/bs2tw.css`, jsHref: `${base}/bs2tw.js` });
    r.generated.forEach((c) => generated.add(c));
    r.keptClasses.forEach((c) => keptUsed.add(c));
    fs.writeFileSync(dstPath, r.output);
    results.push({ file: f, ...r });
    log(`  converted ${f}  (${r.stats.converted} classes, ${r.issues.filter((i) => i.type === 'unmapped').length} unmapped)`);
  }

  // 5. Kept Bootstrap names that Tailwind also has as utilities (container, table, border, …)
  //    must not generate Tailwind CSS, unless that same utility is also wanted by the output.
  const collisions = (await twGenerates([...keptUsed].filter((c) => !generated.has(c)))).sort();

  // 6. Assets: runtime + Tailwind entry stylesheet.
  fs.copyFileSync(path.join(here, 'runtime', 'bs2tw.js'), path.join(assetDir, 'bs2tw.js'));
  const notSources = [
    ...files.filter((f) => BS_ASSET.test(f) || MINIFIED.test(f)),
    ...vendors,
  ].map((f) => toUrlPath(path.relative(assetDir, path.join(outRoot, f))));
  const sheet = buildStylesheet(theme, { sources: ['../'], reboot: o.reboot !== false, notInline: collisions })
    .replace(/(@source "\.\.\/";)/, (m) => [m, '@source not "./bs2tw.css";', '@source not "../bs2tw-report.md";', '@source not "../bs2tw-report.json";', ...notSources.map((s) => `@source not "${s}";`)].join('\n'));
  fs.writeFileSync(path.join(assetDir, 'tailwind.css'), sheet);

  // 7. Build.
  let build = null;
  if (o.build) {
    await progress({ stage: 'build' });
    build = buildCss(assetDir, o.minify !== false, log);
  }
  await progress({ stage: 'report' });

  const references = siteRefs.filter((r) => keptUsed.has(r.cls) || o.keepClasses);
  const extras = { vendors, stripped, collisions };
  const report = writeReport(outRoot, { input: inputAbs, outRoot, results, references, overrides, build, theme, ...extras });
  return { outRoot, results, references, overrides, build, report, ...extras };
}

export function buildCss(assetDir, minify = true, log = () => {}) {
  const cliPkg = require.resolve('@tailwindcss/cli/package.json');
  const bin = path.join(path.dirname(cliPkg), JSON.parse(fs.readFileSync(cliPkg, 'utf8')).bin.tailwindcss);
  const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
  // tailwind.css imports "tailwindcss", which only resolves if the site has it installed. Build from a
  // sibling copy that imports our own Tailwind by absolute path (same folder, so @source paths still hold).
  const src = fs.readFileSync(path.join(assetDir, 'tailwind.css'), 'utf8');
  const tmp = path.join(assetDir, '.tailwind.build.css');
  const twIndex = toUrlPath(path.join(twDir, 'index.css'));
  fs.writeFileSync(tmp, src.replace(/@import\s+["']tailwindcss(\/[\w.-]+)?["']/g, (m, sub) => `@import "${sub ? toUrlPath(path.join(twDir, sub)) : twIndex}"`).replace(/(@source not "\.\/bs2tw\.css";)/, '$1\n@source not "./.tailwind.build.css";'));
  const args = [bin, '-i', tmp, '-o', path.join(assetDir, 'bs2tw.css')];
  if (minify) args.push('--minify');
  log('  building CSS with Tailwind…');
  const r = spawnSync(process.execPath, args, { cwd: assetDir, encoding: 'utf8' });
  fs.rmSync(tmp, { force: true });
  const ok = r.status === 0 && !/Error:/.test(r.stderr || '');
  const size = ok ? fs.statSync(path.join(assetDir, 'bs2tw.css')).size : 0;
  return { ok, size, stderr: (r.stderr || '').replace(/\x1b\[[0-9;]*m/g, '').trim() };
}

/**
 * Bootstrap class names used by the site's own CSS selectors and JS class lookups.
 * `cssText` holds already-stripped CSS (embedded Bootstrap removed) for the site's stylesheets.
 */
function findReferences(root, files, bsClasses, cssText) {
  const refs = [];
  const cssRe = /\.(-?[_a-zA-Z][\w-]*)/g;
  const jsRe = /(?:classList\.(?:add|remove|toggle|contains|replace)|addClass|removeClass|toggleClass|hasClass|getElementsByClassName|querySelector(?:All)?|closest|matches|\$|jQuery)\(\s*(['"`])([^'"`\n]*)\1/g;
  const add = (file, line, kind, cls, text) => {
    if (!bsClasses.has(cls) || STATE.has(cls)) return;
    refs.push({ file, line, kind, cls, text: text.trim().slice(0, 160) });
  };
  const scanCss = (file, css, lineOffset = 0) => {
    // Only selectors: blank out comments and declaration blocks' contents, keeping line breaks.
    const sel = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\{[^{}]*\}/g, (m) => m.replace(/[^\n]/g, ' '));
    const lines = sel.split('\n');
    const orig = css.split('\n');
    lines.forEach((line, i) => {
      const seen = new Set();
      for (const m of line.matchAll(cssRe)) if (!seen.has(m[1])) { seen.add(m[1]); add(file, i + 1 + lineOffset, 'css', m[1], orig[i] ?? ''); }
    });
  };
  const scanJs = (file, js, lineOffset = 0) => {
    js.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(jsRe)) {
        const arg = m[2];
        const names = /^[\w-\s]+$/.test(arg) && !/[.#\[]/.test(arg) && /classList|Class\(|getElementsByClassName/.test(m[0])
          ? arg.split(/\s+/)
          : [...arg.matchAll(cssRe)].map((x) => x[1]);
        for (const n of new Set(names)) add(file, i + 1 + lineOffset, 'js', n, line);
      }
    });
  };
  for (const f of files) {
    if (MINIFIED.test(f)) continue;
    const full = path.join(root, f);
    if (f.endsWith('.css')) scanCss(f, cssText.get(f) ?? fs.readFileSync(full, 'utf8'));
    else if (f.endsWith('.scss')) scanCss(f, fs.readFileSync(full, 'utf8'));
    else if (/\.(m?js|ts)$/.test(f)) scanJs(f, fs.readFileSync(full, 'utf8'));
    else if (TEMPLATE_EXT.test(f)) {
      const src = fs.readFileSync(full, 'utf8');
      for (const m of src.matchAll(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
        if (/<script[^>]*\bsrc=/i.test(m[0].slice(0, m[0].indexOf('>') + 1))) continue;
        const offset = src.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1;
        (m[1].toLowerCase() === 'style' ? scanCss : scanJs)(f, m[2], offset);
      }
    }
  }
  return refs;
}
