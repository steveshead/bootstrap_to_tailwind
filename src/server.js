// Local web UI for bs2tw. Binds to 127.0.0.1 only; every API call needs the per-session token
// embedded in the page, and the Host header must be localhost (blocks DNS-rebinding).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { convertDocument } from './convert.js';
import { convertProject, buildCss, TEMPLATE_EXT, outputFolder, inspectOutput, nextFreeFolder } from './index.js';
import { openExternal } from './open.js';
import { cssFor } from './tw-compile.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const bootstrapDist = path.join(path.dirname(require.resolve('bootstrap/package.json')), 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

export function startServer({ port = 4321, host = '127.0.0.1', opener = openExternal } = {}) {
  const token = crypto.randomBytes(16).toString('hex');
  // Read the page once, so the page always matches this server's code (editing files on disk while
  // the server runs can't produce a new page talking to an old server).
  const demo = path.join(here, '..', 'examples', 'demo-site');
  const jsStr = (v) => JSON.stringify(v).slice(1, -1);
  const page = fs.readFileSync(path.join(here, 'ui', 'index.html'), 'utf8')
    .replace('__BS2TW_TOKEN__', token)
    .replace('__BS2TW_CWD__', jsStr(process.cwd()))
    .replace('__BS2TW_DEMO__', fs.existsSync(demo) ? jsStr(demo) : '');
  // The last project conversion; previews and diffs are served from its folders only.
  let job = null;
  let compareDir = null;

  const send = (res, status, body, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const fail = (res, status, message) => send(res, status, { error: message });

  /**
   * Run `work(progress)` and answer as JSON, or, when the client asked for `stream`, as
   * newline-delimited JSON: {type:'progress',…} lines, then {type:'done',result} or {type:'error'}.
   */
  const respond = async (res, stream, work) => {
    if (!stream) return send(res, 200, await work(() => {}));
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    const line = (o) => res.write(JSON.stringify(o) + '\n');
    try {
      line({ type: 'done', result: await work((p) => line({ type: 'progress', ...p })) });
    } catch (e) {
      line({ type: 'error', error: e.message });
    }
    res.end();
  };

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > 5e6) reject(new Error('Request too large'));
        else chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          reject(new Error('Invalid JSON'));
        }
      });
      req.on('error', reject);
    });

  /**
   * Serve a file from inside `root`, refusing anything that resolves outside it. Site content is
   * sent with a CSP sandbox, so even when opened in its own tab it runs in an opaque origin and
   * its scripts can't read the UI page (and its token) or call the API.
   */
  const SITE_SANDBOX = 'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads';
  const serveFrom = (res, root, rel, { sandbox = false } = {}) => {
    const file = path.resolve(root, '.' + path.sep + decodeURIComponent(rel));
    if (file !== root && !file.startsWith(root + path.sep)) return fail(res, 403, 'Outside the project');
    let target = file;
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) return send(res, 404, 'Not found', 'text/plain');
    const ext = path.extname(target).toLowerCase();
    if (/\.(php|phtml|twig|blade\.php|erb|ejs|njk|liquid|hbs)$/i.test(target))
      return send(res, 200, `<!doctype html><body style="font:14px system-ui;padding:2rem;color:#555">Server-side templates (${ext}) can't be previewed here. Run both versions on a local server and use the Visual diff with URLs.</body>`, MIME['.html']);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(sandbox ? { 'Content-Security-Policy': SITE_SANDBOX } : {}) });
    fs.createReadStream(target).pipe(res);
  };

  const routes = {
    'POST /api/snippet': async (req, res) => {
      const { html = '', keepClasses = false } = await readBody(req);
      const r = convertDocument(String(html), { keepClasses, cssHref: '#', jsHref: '/static/bs2tw.js' });
      const css = await cssFor(r.output);
      send(res, 200, { output: r.output, css, stats: r.stats, issues: r.issues });
    },

    'GET /api/browse': async (req, res, url) => {
      const p = path.resolve(url.searchParams.get('path') || os.homedir());
      if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) return fail(res, 404, `Not a folder: ${p}`);
      let entries = [];
      try {
        entries = fs.readdirSync(p, { withFileTypes: true });
      } catch (e) {
        return fail(res, 403, `Can't read ${p}: ${e.code}`);
      }
      const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules').map((e) => e.name).sort((a, b) => a.localeCompare(b));
      const templates = entries.filter((e) => e.isFile() && TEMPLATE_EXT.test(e.name)).length;
      send(res, 200, { path: p, parent: path.dirname(p) !== p ? path.dirname(p) : null, dirs, templates, sep: path.sep });
    },

    'POST /api/convert': async (req, res) => {
      const b = await readBody(req);
      if (!b.input) return fail(res, 400, 'Choose a site folder first.');
      const input = path.resolve(b.input);
      if (!fs.existsSync(input)) return fail(res, 400, `Can't find that folder: ${input}`);
      const out = outputFolder(input, b.out ? path.resolve(b.out) : undefined);
      // Never write into a folder that already has files without the user saying so.
      const existing = inspectOutput(out);
      if (existing.notFolder) return fail(res, 400, `The output path is a file, not a folder: ${out}`);
      if (!existing.empty && b.overwrite !== 'replace') {
        return send(res, 409, {
          error: `The output folder already has files: ${out}`,
          conflict: { out, conversion: existing.conversion, suggestion: nextFreeFolder(out) },
        });
      }
      await respond(res, b.stream, async (progress) => {
        const r = await convertProject(input, {
          out, replace: b.overwrite === 'replace', build: b.build !== false, keepClasses: !!b.keepClasses,
          assetUrl: b.assetUrl || undefined, reboot: b.reboot !== false,
          exclude: String(b.exclude || '').split(',').map((x) => x.trim()).filter(Boolean),
          progress,
        });
        const root = fs.statSync(input).isFile() ? path.dirname(input) : input;
        job = { root, outRoot: r.outRoot };
        compareDir = null;
        return {
          input, outRoot: r.outRoot, summary: r.report, overrides: r.overrides, references: r.references, build: r.build,
          vendors: r.vendors, stripped: r.stripped, collisions: r.collisions,
          files: r.results.map((x) => ({ file: x.file, stats: x.stats, issues: x.issues })),
        };
      });
    },

    'POST /api/open': async (req, res) => {
      if (!job) return fail(res, 400, 'Convert a project first.');
      const b = await readBody(req);
      // Only the current conversion's folders can be opened; nothing else is reachable.
      const target = b.what === 'source' ? job.root : job.outRoot;
      opener(target);
      send(res, 200, { ok: true, opened: target });
    },

    'POST /api/build': async (req, res) => {
      if (!job) return fail(res, 400, 'Convert a project first.');
      send(res, 200, buildCss(path.join(job.outRoot, 'bs2tw')));
    },

    'GET /api/diff': async (req, res, url) => {
      if (!job) return fail(res, 400, 'Convert a project first.');
      const rel = url.searchParams.get('file') || '';
      const a = path.resolve(job.root, rel);
      const b = path.resolve(job.outRoot, rel);
      if (!a.startsWith(job.root + path.sep) || !b.startsWith(job.outRoot + path.sep)) return fail(res, 403, 'Outside the project');
      const before = fs.readFileSync(a, 'utf8').split('\n');
      const after = fs.readFileSync(b, 'utf8').split('\n');
      // Conversion never adds or removes lines, so the files align line by line.
      const lines = before.map((t, i) => ({ n: i + 1, before: t, after: after[i] ?? '' }));
      send(res, 200, { file: rel, lines, aligned: before.length === after.length });
    },

    'POST /api/compare': async (req, res) => {
      if (!job) return fail(res, 400, 'Convert a project first.');
      const b = await readBody(req);
      const { compare } = await import('./compare.js');
      const usingUrls = b.beforeUrl && b.afterUrl;
      await respond(res, b.stream, async (progress) => {
        compareDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs2tw-compare-'));
        const r = await compare(usingUrls ? b.beforeUrl : job.root, usingUrls ? b.afterUrl : job.outRoot, {
          pages: b.pages || undefined, widths: b.widths || '375,768,1280', out: compareDir, wait: +b.wait || 0,
          maxPages: usingUrls || b.pages ? undefined : +b.maxPages || undefined, progress,
        });
        return { rows: r.rows, pages: r.pages, totalPages: r.totalPages, waitedFor: r.waitedFor };
      });
    },
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const hostOk = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');
    if (!hostOk) return fail(res, 403, 'Bad host');
    try {
      if (url.pathname === '/' && req.method === 'GET') {
        return send(res, 200, page, MIME['.html']);
      }
      if (url.pathname === '/static/bs2tw.js') return serveFrom(res, path.join(here, 'runtime'), 'bs2tw.js');
      if (url.pathname === '/vendor/bootstrap.min.css') return serveFrom(res, path.join(bootstrapDist, 'css'), 'bootstrap.min.css');
      if (url.pathname === '/vendor/bootstrap.bundle.min.js') return serveFrom(res, path.join(bootstrapDist, 'js'), 'bootstrap.bundle.min.js');
      if (url.pathname.startsWith('/preview/src/')) return job ? serveFrom(res, job.root, url.pathname.slice(13), { sandbox: true }) : fail(res, 404, 'No project');
      if (url.pathname.startsWith('/preview/out/')) return job ? serveFrom(res, job.outRoot, url.pathname.slice(13), { sandbox: true }) : fail(res, 404, 'No project');
      if (url.pathname.startsWith('/compare/')) return compareDir ? serveFrom(res, compareDir, url.pathname.slice(9), { sandbox: true }) : fail(res, 404, 'No comparison');

      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) return fail(res, 404, 'Not found');
      if (req.headers['x-bs2tw-token'] !== token) return fail(res, 401, 'Missing or wrong token — reload the page.');
      await route(req, res, url);
    } catch (e) {
      if (!res.headersSent) fail(res, 500, e.message);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({ server, url: `http://localhost:${server.address().port}/`, token }));
  });
}
