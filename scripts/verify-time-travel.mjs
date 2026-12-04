import { openDevToolsPanel } from '../tests/e2e/panel-helpers.mjs';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Starts the SvelteKit fixture and reads the devframe code from its log.
// The port follows SVELTE_E2E_KIT_PORT, and defaults to 5174.
const port = Number(process.env.SVELTE_E2E_KIT_PORT ?? 5174);
const KIT_URL = `http://localhost:${port}`;
const appDir = resolve('tests/apps/svelte-kit');
const server = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--strictPort', '--clearScreen', 'false'], {
  cwd: appDir, env: process.env, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', chunk => { serverLog += chunk.toString(); });
server.stderr.on('data', chunk => { serverLog += chunk.toString(); });
const readCode = () => [...serverLog.replace(/\x1b\[[0-9;]*m/g, '').matchAll(/devframe auth code\s*(\d{6})/g)].at(-1)?.[1] ?? '';
const deadline = Date.now() + 60_000;
for (;;) {
  if (server.exitCode !== null) throw new Error(`SvelteKit server exited: ${serverLog}`);
  try {
    if ((await fetch(`${KIT_URL}/`)).status === 200) break;
  } catch { /* The server is not ready yet. */ }
  if (Date.now() > deadline) throw new Error(`SvelteKit server did not start: ${serverLog}`);
  await new Promise(resolve => setTimeout(resolve, 250));
}
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
try {
  const frame = await openDevToolsPanel(page, `${KIT_URL}/`, readCode);
  await frame.locator('button', { hasText: 'Time Travel' }).click();
  await page.waitForTimeout(1000);
  await frame.locator('.record-btn').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.includes('Increase'))?.click());
  await page.waitForTimeout(5000);
  assert.equal((await frame.locator('.count').textContent())?.trim(), '2 / 2');
  await frame.locator('.tb-btn').first().click();
  await page.waitForTimeout(4000);
  assert.equal((await frame.locator('.count').textContent())?.trim(), '1 / 2');
  assert.equal((await page.locator('.counter-digits strong:not(.hidden)').textContent())?.trim(), '0');
  await frame.locator('.tb-btn').nth(1).click();
  await page.waitForTimeout(5000);
  assert.equal((await frame.locator('.count').textContent())?.trim(), '2 / 2');
  assert.equal((await page.locator('.counter-digits strong:not(.hidden)').textContent())?.trim(), '1');
  console.log('Time travel passed: record 2/2; undo 1/2 at 0; redo 2/2 at 1, no phantom snapshot.');
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
