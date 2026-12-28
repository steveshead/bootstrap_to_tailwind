// In-process Tailwind compilation for quick previews (no CLI, no file scanning):
// candidates are taken straight from the class attributes of the converted markup.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { compile } from 'tailwindcss';
import { buildStylesheet, DEFAULTS } from './theme.js';

const require = createRequire(import.meta.url);
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));

async function loadStylesheet(id, base) {
  const file = id === 'tailwindcss' ? path.join(twDir, 'index.css') : id.startsWith('tailwindcss/') ? path.join(twDir, id.slice(12)) : path.resolve(base, id);
  return { path: file, base: path.dirname(file), content: fs.readFileSync(file, 'utf8') };
}

let compilerPromise = null;
function compiler() {
  // One compiler for the default Bootstrap theme; build() is incremental and cheap.
  compilerPromise ??= compile(buildStylesheet(DEFAULTS, { sources: [] }), { base: twDir, loadStylesheet });
  return compilerPromise;
}

/** Every token in every class attribute of the markup, minus names Tailwind must not generate. */
export function candidatesFrom(html) {
  const set = new Set();
  for (const m of html.matchAll(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) for (const t of (m[1] ?? m[2]).split(/\s+/)) if (t) set.add(t);
  set.delete('collapse'); // JS hook class; Tailwind's `collapse` would hide the element
  return [...set];
}

// Classes the runtime adds at runtime (modal/offcanvas backdrop).
const RUNTIME = ['fixed', 'inset-0', 'z-1040', 'z-1050', 'bg-black', 'opacity-0', 'opacity-50', 'transition-opacity', 'duration-150', 'overflow-hidden', 'scale-[1.02]', 'transition-transform'];

/** Compile CSS for the given (converted) markup. */
export async function cssFor(html) {
  const c = await compiler();
  // Build fresh each time from all candidates; Tailwind caches per-candidate work internally.
  return c.build([...candidatesFrom(html), ...RUNTIME]);
}

/** Which of these class names Tailwind would generate CSS for (fresh compiler, default theme). */
export async function twGenerates(names) {
  if (!names.length) return [];
  const c = await compile(buildStylesheet(DEFAULTS, { sources: [], reboot: false, notInline: [] }), { base: twDir, loadStylesheet });
  const css = c.build(names);
  return names.filter((n) => new RegExp(`\\.${n.replace(/[^\w-]/g, (ch) => '\\\\' + ch)}(?![\\w-])`).test(css));
}
