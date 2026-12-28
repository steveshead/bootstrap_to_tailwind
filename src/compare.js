// Screenshot the original and converted pages at several widths and diff them pixel by pixel.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const isUrl = (s) => /^https?:\/\//i.test(s);

function listHtml(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.html?$/i.test(e.name)) out.push(path.relative(dir, f));
    }
  };
  walk(dir);
  return out.sort();
}

function locate(base, page) {
  if (isUrl(base)) return page ? new URL(page, base.endsWith('/') ? base : base + '/').href : base;
  const p = page ? path.join(base, page) : base;
  return pathToFileURL(path.resolve(p)).href;
}

/** Pad two PNGs to the same size (white) so they can be diffed. */
function pad(png, w, h) {
  if (png.width === w && png.height === h) return png;
  const out = new PNG({ width: w, height: h });
  out.data.fill(255);
  PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0);
  return out;
}

export async function compare(before, after, o = {}) {
  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch {
    throw new Error('compare needs playwright-core: npm i -D playwright-core pixelmatch pngjs');
  }
  const widths = (o.widths ?? '375,768,1280').split(',').map(Number);
  const outDir = path.resolve(o.out ?? '.compare');
  fs.mkdirSync(outDir, { recursive: true });

  let pages = o.pages ? o.pages.split(',') : null;
  if (!pages) {
    if (!isUrl(before) && fs.statSync(before).isDirectory()) pages = listHtml(before);
    else pages = [null];
  }

  const browser = await chromium.launch({ channel: o.channel ?? 'chrome', headless: true });
  const rows = [];
  try {
    const context = await browser.newContext({ deviceScaleFactor: 1 });
    const page = await context.newPage();
    const shot = async (url, w) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(url, { waitUntil: 'networkidle' });
      if (o.wait) await page.waitForTimeout(+o.wait); // let preloaders/intro animations finish
      await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}' });
      await page.waitForTimeout(o.wait ? +o.wait : 150);
      return PNG.sync.read(await page.screenshot({ fullPage: true }));
    };
    for (const pg of pages) {
      for (const w of widths) {
        const a = await shot(locate(before, pg), w);
        const b = await shot(locate(after, pg), w);
        const W = Math.max(a.width, b.width);
        const H = Math.max(a.height, b.height);
        const A = pad(a, W, H);
        const B = pad(b, W, H);
        const diff = new PNG({ width: W, height: H });
        const changed = pixelmatch(A.data, B.data, diff.data, W, H, { threshold: 0.1 });
        const pct = (changed / (W * H)) * 100;
        const slug = `${(pg ?? 'page').replace(/[^\w.-]+/g, '_')}-${w}`;
        fs.writeFileSync(path.join(outDir, `${slug}-before.png`), PNG.sync.write(A));
        fs.writeFileSync(path.join(outDir, `${slug}-after.png`), PNG.sync.write(B));
        fs.writeFileSync(path.join(outDir, `${slug}-diff.png`), PNG.sync.write(diff));
        rows.push({ page: pg ?? before, width: w, pct, heightBefore: a.height, heightAfter: b.height, slug });
        o.log?.(`  ${(pg ?? 'page').padEnd(30)} ${String(w).padStart(5)}px  ${pct.toFixed(2).padStart(6)}% different  (height ${a.height} → ${b.height})`);
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(outDir, 'index.html'), compareHtml(rows));
  return { outDir, rows };
}

function compareHtml(rows) {
  const r = rows
    .map((x) => `<section><h2>${x.page} @ ${x.width}px — ${x.pct.toFixed(2)}% different <small>(height ${x.heightBefore} → ${x.heightAfter})</small></h2>
<div class="g"><figure><figcaption>Bootstrap</figcaption><img src="${x.slug}-before.png"></figure><figure><figcaption>Tailwind</figcaption><img src="${x.slug}-after.png"></figure><figure><figcaption>Diff</figcaption><img src="${x.slug}-diff.png"></figure></div></section>`)
    .join('\n');
  return `<!doctype html><meta charset="utf-8"><title>bs2tw compare</title>
<style>body{font:14px system-ui;margin:20px;background:#f4f4f5}h2{font-size:15px}small{color:#666;font-weight:400}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start}figure{margin:0;background:#fff;padding:6px;border:1px solid #ddd}img{width:100%;display:block}figcaption{font-weight:600;margin-bottom:4px}</style>
<h1>Before / after</h1>${r}`;
}
