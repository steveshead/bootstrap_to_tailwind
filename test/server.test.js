import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let srv, base, token, out;
const opened = [];

before(async () => {
  const s = await startServer({ port: 0, opener: (t) => opened.push(t) });
  srv = s.server;
  base = s.url;
  token = s.token;
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'bs2tw-srv-'));
});
after(() => {
  srv?.close();
  if (out) fs.rmSync(out, { recursive: true, force: true });
});

const api = (p, body, headers = { 'X-BS2TW-Token': token }) =>
  fetch(new URL(p, base), { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });

test('page embeds the session token', async () => {
  const html = await (await fetch(base)).text();
  assert.ok(html.includes(`const TOKEN = '${token}'`));
});

test('API rejects requests without the token', async () => {
  assert.equal((await api('/api/browse', undefined, {})).status, 401);
});

test('rejects foreign Host headers (DNS rebinding)', async () => {
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => {
    const u = new URL(base);
    request({ host: u.hostname, port: u.port, path: '/', headers: { Host: 'evil.example' } }, (r) => resolve(r.statusCode)).end();
  });
  assert.equal(status, 403);
});

test('snippet endpoint converts and compiles CSS', async () => {
  const r = await (await api('/api/snippet', { html: '<a class="btn btn-primary">x</a>' })).json();
  assert.match(r.output, /bg-primary/);
  assert.match(r.css, /--color-primary-hover/);
});

test('convert, diff, preview, and path traversal guard', async () => {
  const r = await (await api('/api/convert', { input: path.join(here, '..', 'examples', 'demo-site'), out, build: false })).json();
  assert.equal(r.summary.files, 3);
  const d = await (await api('/api/diff?file=index.html')).json();
  assert.ok(d.aligned && d.lines.some((l) => l.before !== l.after));
  assert.equal((await fetch(new URL('/preview/out/index.html', base))).status, 200);
  assert.equal((await fetch(new URL('/preview/src/..%2F..%2Fpackage.json', base))).status, 403);
  assert.equal((await api('/api/diff?file=../../package.json')).status, 403);
});

const demo = path.join(here, '..', 'examples', 'demo-site');
const readStream = async (res) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));

test('preview pages are sandboxed even when opened in their own tab', async () => {
  const r = await fetch(new URL('/preview/out/index.html', base));
  assert.match(r.headers.get('content-security-policy') ?? '', /^sandbox allow-scripts/);
  assert.doesNotMatch(r.headers.get('content-security-policy'), /allow-same-origin/);
});

test('refuses to write into a non-empty output folder without asking', async () => {
  // `out` now holds the conversion from the earlier test.
  const r = await api('/api/convert', { input: demo, out, build: false });
  assert.equal(r.status, 409);
  const { conflict } = await r.json();
  assert.equal(conflict.out, out);
  assert.ok(conflict.conversion?.date);
  assert.equal(conflict.suggestion, `${out}-2`);
});

test('replace starts fresh, removing files from the earlier conversion', async () => {
  fs.writeFileSync(path.join(out, 'stale.html'), 'old');
  const r = await api('/api/convert', { input: demo, out, build: false, overwrite: 'replace' });
  assert.equal(r.status, 200);
  assert.ok(!fs.existsSync(path.join(out, 'stale.html')));
  assert.ok(fs.existsSync(path.join(out, 'index.html')));
});

test('never replaces a folder bs2tw did not create', async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'bs2tw-other-'));
  fs.writeFileSync(path.join(other, 'precious.txt'), 'keep me');
  const ask = await api('/api/convert', { input: demo, out: other, build: false });
  assert.equal(ask.status, 409);
  assert.equal((await ask.json()).conflict.conversion, null);
  const forced = await readStream(await api('/api/convert', { input: demo, out: other, build: false, overwrite: 'replace', stream: true }));
  assert.equal(forced.at(-1).type, 'error');
  assert.match(forced.at(-1).error, /wasn't created by bs2tw/);
  assert.equal(fs.readFileSync(path.join(other, 'precious.txt'), 'utf8'), 'keep me');
  fs.rmSync(other, { recursive: true, force: true });
});

test('streams conversion progress, then the result', async () => {
  const fresh = path.join(os.tmpdir(), `bs2tw-stream-${process.pid}`);
  fs.rmSync(fresh, { recursive: true, force: true });
  const msgs = await readStream(await api('/api/convert', { input: demo, out: fresh, build: false, stream: true }));
  const stages = msgs.filter((m) => m.type === 'progress').map((m) => m.stage);
  assert.deepEqual([...new Set(stages)], ['scan', 'strip', 'convert', 'report']);
  assert.equal(msgs.filter((m) => m.stage === 'convert').length, 3);
  assert.equal(msgs.at(-1).type, 'done');
  assert.equal(msgs.at(-1).result.summary.files, 3);
  fs.rmSync(fresh, { recursive: true, force: true });
});

test('opens only the current conversion folder', async () => {
  const r = await (await api('/api/open', { what: '/etc' })).json();
  assert.equal(opened.length, 1);
  assert.equal(opened[0], r.opened);
  assert.ok(!opened[0].startsWith('/etc'));
});
