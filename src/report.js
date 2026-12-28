import fs from 'node:fs';
import path from 'node:path';

/** Write bs2tw-report.md and bs2tw-report.json into the output directory. Returns the summary. */
export function writeReport(outRoot, { input, results, references, overrides, build, vendors = [], stripped = [], collisions = [] }) {
  const total = results.reduce(
    (a, r) => {
      for (const k of Object.keys(a)) a[k] += r.stats[k] ?? 0;
      return a;
    },
    { tokens: 0, converted: 0, kept: 0, unmapped: 0, dynamic: 0, elements: 0 },
  );
  const bsTokens = total.converted + total.unmapped;
  const pct = bsTokens ? Math.round((total.converted / bsTokens) * 1000) / 10 : 100;
  const keptNames = [...new Set(references.map((r) => r.cls))];
  const summary = { files: results.length, ...total, convertedPct: pct, references: references.length, keptForSite: keptNames.length, strippedRules: stripped.reduce((a, x) => a + x.rules, 0), vendors: vendors.length };

  const L = [];
  L.push('# Bootstrap → Tailwind conversion report', '');
  L.push(`Source: \`${input}\`  `, `Output: \`${outRoot}\``, '');
  L.push('## Summary', '');
  L.push('| | |', '|---|---|');
  L.push(`| Files converted | ${results.length} |`);
  L.push(`| Bootstrap classes converted | **${total.converted}** of ${bsTokens} (${pct}%) |`);
  L.push(`| Bootstrap classes left as-is (unmapped) | ${total.unmapped} |`);
  L.push(`| Custom classes kept | ${total.kept} |`);
  L.push(`| Template expressions in class attributes | ${total.dynamic} |`);
  L.push(`| Bootstrap class names kept for your CSS/JS | ${keptNames.length} |`);
  if (stripped.length) L.push(`| Bootstrap rules removed from your stylesheets | ${summary.strippedRules} |`);
  if (vendors.length) L.push(`| Third-party folders skipped | ${vendors.length} |`);
  if (build) L.push(`| CSS build | ${build.ok ? `OK (${(build.size / 1024).toFixed(1)} KB)` : '**failed**'} |`);
  L.push('');

  if (overrides.length) {
    L.push('## Theme values picked up from your CSS', '');
    for (const o of overrides) L.push(`- \`--bs-${o.name}: ${o.value}\` (from \`${o.file}\`)`);
    L.push('');
  }

  const unmapped = new Map();
  for (const r of results) for (const i of r.issues.filter((x) => x.type === 'unmapped')) {
    const k = i.detail;
    if (!unmapped.has(k)) unmapped.set(k, []);
    unmapped.get(k).push(`${r.file}:${i.line}`);
  }
  L.push('## What needs your attention', '');
  let n = 0;
  if (unmapped.size) {
    n++;
    L.push('### Unmapped Bootstrap classes', '', 'These were left in the markup unchanged. Restyle them with Tailwind utilities.', '');
    L.push('| Class | Where |', '|---|---|');
    for (const [k, where] of [...unmapped].sort((a, b) => b[1].length - a[1].length))
      L.push(`| \`${k}\` | ${where.slice(0, 6).join(', ')}${where.length > 6 ? ` … +${where.length - 6}` : ''} |`);
    L.push('');
  }
  const comps = results.flatMap((r) => r.issues.filter((i) => i.type === 'component').map((i) => ({ ...i, file: r.file })));
  if (comps.length) {
    n++;
    L.push('### JavaScript components', '');
    for (const c of comps) L.push(`- \`${c.file}:${c.line}\` — ${c.detail}`);
    L.push('');
  }
  const dyn = results.flatMap((r) => r.issues.filter((i) => i.type === 'dynamic').map((i) => ({ ...i, file: r.file })));
  if (dyn.length) {
    n++;
    L.push('### Template code inside class attributes', '',
      'The converter can\'t see what these output at runtime. If they print Bootstrap classes, change them to Tailwind classes.', '');
    for (const d of dyn.slice(0, 200)) L.push(`- \`${d.file}:${d.line}\` — \`${d.detail.replace(/`/g, "'").slice(0, 140)}\``);
    if (dyn.length > 200) L.push(`- … and ${dyn.length - 200} more (see bs2tw-report.json)`);
    L.push('');
  }
  if (!n) L.push('Nothing needs manual attention.', '');
  if (references.length) {
    L.push('## Bootstrap class names kept because your CSS/JS uses them', '',
      'These stay in the markup next to the Tailwind classes, so your own rules for them still apply. Your stylesheet loads after Tailwind\'s and wins where they overlap, as it did over Bootstrap. Rename them to your own classes when convenient.', '');
    const byCls = new Map();
    for (const r of references) {
      if (!byCls.has(r.cls)) byCls.set(r.cls, []);
      byCls.get(r.cls).push(`${r.file}:${r.line}`);
    }
    L.push('| Class | Used in |', '|---|---|');
    for (const [c, w] of byCls) L.push(`| \`.${c}\` | ${w.slice(0, 5).join(', ')}${w.length > 5 ? ` … +${w.length - 5}` : ''} |`);
    if (collisions.length) L.push('', `Tailwind is told not to generate its own utilities for ${collisions.map((c) => `\`${c}\``).join(', ')}, since those names now mean your/Bootstrap's class.`);
    L.push('');
  }


  if (stripped.length) {
    L.push('## Bootstrap CSS removed from your stylesheets', '',
      'These files contained a copy of Bootstrap\'s CSS, which would override the Tailwind classes. Its rules were removed from the converted copies; your own rules were kept.', '');
    for (const x of stripped) L.push(`- \`${x.file}\` — ${x.rules} Bootstrap rules removed`);
    L.push('');
  }
  if (vendors.length) {
    L.push('## Third-party folders (copied unchanged, not converted)', '');
    for (const v of vendors) L.push(`- \`${v}\``);
    L.push('');
  }

  const assets = results.flatMap((r) => r.issues.filter((i) => i.type === 'asset').map((i) => ({ ...i, file: r.file })));
  if (assets.length) {
    L.push('## Asset changes', '');
    for (const a of assets) L.push(`- \`${a.file}:${a.line}\` — ${a.detail}`);
    L.push('');
  }

  L.push('## Next steps', '');
  L.push('1. Rebuild the CSS whenever templates change: `bs2tw build <this-folder>`. (If the site has Tailwind installed itself, `npx @tailwindcss/cli -i bs2tw/tailwind.css -o bs2tw/bs2tw.css --watch` works too.)');
  L.push('2. Compare before/after screenshots: `bs2tw compare <old-url-or-dir> <new-url-or-dir>` (add `--wait 3000` if pages show a preloader).');
  L.push('3. `bs2tw/tailwind.css` holds the theme (Bootstrap colors and breakpoints) and a "reboot" compatibility layer. Trim it once you no longer need Bootstrap\'s defaults.');
  L.push('');

  if (build && !build.ok) L.push('## Build error', '', '```', build.stderr, '```', '');

  fs.writeFileSync(path.join(outRoot, 'bs2tw-report.md'), L.join('\n'));
  fs.writeFileSync(
    path.join(outRoot, 'bs2tw-report.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), input, outRoot, summary, overrides, references, files: results.map((r) => ({ file: r.file, stats: r.stats, issues: r.issues })) }, null, 2),
  );
  return summary;
}
