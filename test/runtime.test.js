// Browser tests: convert the demo site, then drive the converted pages with the bs2tw runtime.
// Skipped when Chrome / playwright-core aren't available.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { convertProject } from '../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let browser, page, out;

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {}

const skip = !chromium && 'playwright-core not installed';

before(async () => {
  if (skip) return;
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'bs2tw-test-'));
  await convertProject(path.join(here, '..', 'examples', 'demo-site'), { out, build: true });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  page = await browser.newPage();
});
after(async () => {
  await browser?.close();
  if (out) fs.rmSync(out, { recursive: true, force: true });
});

const open = async (file, width = 1280) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pathToFileURL(path.join(out, file)).href);
};
const visible = (sel) => page.isVisible(sel);

test('tabs switch panes', { skip }, async () => {
  await open('components.html');
  assert.equal(await visible('#home-pane'), true);
  assert.equal(await visible('#profile-pane'), false);
  await page.click('#profile-tab');
  assert.equal(await visible('#profile-pane'), true);
  assert.equal(await visible('#home-pane'), false);
  assert.match(await page.getAttribute('#profile-tab', 'class'), /\bactive\b/);
});

test('dropdown opens, closes on outside click and Escape', { skip }, async () => {
  await open('components.html');
  const menu = '.dropdown-menu >> nth=0';
  const btn = 'button[data-bs-toggle="dropdown"]';
  assert.equal(await visible(menu), false);
  await page.click(btn);
  assert.equal(await visible(menu), true);
  await page.mouse.click(5, 5);
  assert.equal(await visible(menu), false);
  await page.click(btn);
  await page.keyboard.press('Escape');
  assert.equal(await visible(menu), false);
});

test('modal opens with backdrop, fires Bootstrap events, closes', { skip }, async () => {
  await open('components.html');
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  await page.click('[data-bs-target="#exampleModal"]');
  await page.waitForTimeout(400);
  assert.equal(await visible('#exampleModalLabel'), true);
  assert.ok(logs.includes('modal shown'), 'shown.bs.modal listener should run');
  assert.equal(await page.locator('body > div.fixed.inset-0').count(), 1);
  await page.click('#exampleModal [aria-label="Close"]');
  await page.waitForTimeout(400);
  assert.equal(await visible('#exampleModal'), false);
  assert.equal(await page.locator('body > div.fixed.inset-0').count(), 0);
});

test('accordion opens one item at a time', { skip }, async () => {
  await open('components.html');
  assert.equal(await visible('#collapseOne'), true);
  await page.click('[data-bs-target="#collapseTwo"]');
  assert.equal(await visible('#collapseTwo'), true);
  assert.equal(await visible('#collapseOne'), false);
  assert.match(await page.getAttribute('[data-bs-target="#collapseOne"]', 'class'), /\bcollapsed\b/);
});

test('navbar collapses on mobile and toggles', { skip }, async () => {
  await open('index.html', 375);
  assert.equal(await visible('#mainNav'), false);
  await page.click('button[data-bs-target="#mainNav"]');
  assert.equal(await visible('#mainNav'), true);
  await open('index.html', 1280);
  assert.equal(await visible('#mainNav'), true);
  assert.equal(await visible('button[data-bs-target="#mainNav"]'), false);
});

test('dismissible alert is removed', { skip }, async () => {
  await open('index.html');
  await page.click('.alert [data-bs-dismiss="alert"]');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.alert').count(), 0);
});

test('window.bootstrap API works', { skip }, async () => {
  await open('components.html');
  await page.evaluate(() => bootstrap.Collapse.getOrCreateInstance('#collapseExample').show());
  assert.equal(await visible('#collapseExample'), true);
  await page.evaluate(() => new bootstrap.Tooltip(document.body)); // stub must not throw
});
