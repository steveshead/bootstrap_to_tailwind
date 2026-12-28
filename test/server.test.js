import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let srv, base, token, out;

before(async () => {
  const s = await startServer({ port: 0 });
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
