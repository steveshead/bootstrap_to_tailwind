#!/usr/bin/env node
import { parseArgs } from 'node:util';
import path from 'node:path';
import { convertProject, buildCss, outputFolder, inspectOutput } from '../src/index.js';

const HELP = `bs2tw — convert a Bootstrap 5 site to Tailwind CSS v4

Usage:
  bs2tw ui [--port 4321] [--no-open]
  bs2tw convert <site-dir|file> [--out <dir>] [--build] [--keep-classes] [--asset-url <url>] [--no-reboot] [--replace]
  bs2tw build <output-dir>
  bs2tw compare <before> <after> [--pages a.html,b.php] [--widths 375,768,1280] [--wait ms] [--out .compare]

ui
  Opens the converter in your browser (runs locally on 127.0.0.1; nothing is uploaded).

convert
  Copies the site to --out (default: <site-dir>-tw), rewriting Bootstrap classes in
  .html/.php/.twig/.blade.php/… files to Tailwind classes, and writes:
    bs2tw/tailwind.css   Tailwind entry: Bootstrap theme, breakpoints, reboot compatibility
    bs2tw/bs2tw.js       small runtime replacing bootstrap.bundle.js (collapse, modal, …)
    bs2tw-report.md      what was converted and what needs manual work
  --build          also compile bs2tw/bs2tw.css with Tailwind
  --keep-classes   keep the original Bootstrap class names next to the Tailwind ones
                   (useful when your own CSS/JS targets .card, .btn, …)
  --asset-url      URL prefix for bs2tw.css/js instead of relative paths (e.g. /assets/bs2tw)
  --no-reboot      omit the Bootstrap-reboot compatibility layer
  --exclude a,b    extra folders to copy unchanged (subfolders with their own
                   package.json/bower.json are skipped automatically)
  --replace        if --out already holds an earlier conversion, delete it first
                   (refused for folders bs2tw didn't create)

compare
  Screenshots both versions (directories of .html files, or URLs such as a local PHP
  server) at each width using your installed Chrome, and writes a visual diff report.
  Pages showing a loading screen are waited for automatically; --wait adds a fixed delay.
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' },
    build: { type: 'boolean', default: false },
    'keep-classes': { type: 'boolean', default: false },
    'asset-url': { type: 'string' },
    'no-reboot': { type: 'boolean', default: false },
    'no-minify': { type: 'boolean', default: false },
    pages: { type: 'string' },
    widths: { type: 'string' },
    channel: { type: 'string' },
    port: { type: 'string' },
    wait: { type: 'string' },
    exclude: { type: 'string' },
    replace: { type: 'boolean', default: false },
    'no-open': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h' },
  },
});

const [cmd, ...args] = positionals;
const log = (s) => console.log(s);

try {
  if (values.help || !cmd) {
    console.log(HELP);
  } else if (cmd === 'ui') {
    const { startServer } = await import('../src/server.js');
    const { url } = await startServer({ port: values.port ? +values.port : 4321 }).catch((e) => {
      if (e.code === 'EADDRINUSE') throw new Error(`Port ${values.port ?? 4321} is in use. Try --port 4322.`);
      throw e;
    });
    console.log(`bs2tw UI running at ${url}  (Ctrl+C to stop)`);
    if (!values['no-open']) (await import('../src/open.js')).openExternal(url);
  } else if (cmd === 'convert') {
    if (!args[0]) throw new Error('convert: missing <site-dir|file>');
    console.log(`Converting ${args[0]}`);
    const target = outputFolder(args[0], values.out);
    const existing = inspectOutput(target);
    if (existing.conversion && !values.replace)
      console.log(`  note: ${target} already holds a conversion; files are updated in place and old files are kept. Use --replace to start fresh.`);
    const r = await convertProject(args[0], {
      out: values.out, replace: values.replace, build: values.build, keepClasses: values['keep-classes'], assetUrl: values['asset-url'],
      reboot: !values['no-reboot'], minify: !values['no-minify'], exclude: values.exclude?.split(',').map((x) => x.trim()), log,
    });
    const s = r.report;
    console.log(`\nDone: ${s.files} files, ${s.converted} Bootstrap classes converted (${s.convertedPct}%), ${s.unmapped} unmapped, ${s.dynamic} template expressions.`);
    if (s.keptForSite) console.log(`Kept ${s.keptForSite} Bootstrap class name(s) your own CSS/JS styles.`);
    if (s.strippedRules) console.log(`Removed ${s.strippedRules} embedded Bootstrap rules from your stylesheets.`);
    if (r.build) console.log(r.build.ok ? `CSS built: ${path.join(r.outRoot, 'bs2tw', 'bs2tw.css')}` : `CSS build FAILED:\n${r.build.stderr}`);
    else console.log(`Build the CSS with: bs2tw build ${r.outRoot}`);
    console.log(`Report: ${path.join(r.outRoot, 'bs2tw-report.md')}`);
    if (r.build && !r.build.ok) process.exitCode = 1;
  } else if (cmd === 'build') {
    if (!args[0]) throw new Error('build: missing <output-dir>');
    const b = buildCss(path.resolve(args[0], 'bs2tw'), !values['no-minify'], log);
    console.log(b.ok ? `Built ${(b.size / 1024).toFixed(1)} KB` : b.stderr);
    if (!b.ok) process.exitCode = 1;
  } else if (cmd === 'compare') {
    if (args.length < 2) throw new Error('compare: need <before> and <after>');
    const { compare } = await import('../src/compare.js');
    const r = await compare(args[0], args[1], { pages: values.pages, widths: values.widths, out: values.out, channel: values.channel, wait: values.wait, log });
    console.log(`\nVisual diff report: ${path.join(r.outDir, 'index.html')}`);
  } else {
    throw new Error(`Unknown command "${cmd}". Run bs2tw --help.`);
  }
} catch (e) {
  console.error(`bs2tw: ${e.message}`);
  process.exitCode = 1;
}
