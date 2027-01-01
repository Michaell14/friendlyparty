#!/usr/bin/env node
/**
 * Does a screen that is switched on (or reloaded) in the middle of a game show the same as one that was there from the start?
 *   npm run late -- <game,game|all> [--players 8] [--seed 1] [--part 1/3] [--out dir]
 * Each game is played twice with the same seed. Left the screen that saw everything, right the late one, from top to bottom:
 * 1.5 s after it came on at a third of the game, 1.5 s after it came on at two thirds, and the same late screen at the end.
 * Particles and the odd animation may differ. Signs, colours, places, cameras, counters and the winner must not.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
if (!args[0] || args[0].startsWith('--')) { console.error('usage: npm run late -- <game,game|all> [--players n] [--seed n] [--part 1/3] [--out dir]'); process.exit(1); }
const players = opt('players', '8'), seed = opt('seed', '1'), out = opt('out', '.shots/late'), base = opt('url', process.env.FP_URL ?? 'http://localhost:5199'), [part, parts] = opt('part', '1/1').split('/').map(Number);
const vite = await createServer({ cacheDir: `node_modules/.vite/late${part}`, server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const all = (await vite.ssrLoadModule('/src/games/registry.ts')).GAMES.map((g) => g.id);
await vite.close();
const list = (args[0] === 'all' ? all : args[0].split(',')).filter((_, i) => i % parts === part - 1), tmp = join(out, `_${part}`);
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;

async function open(game, from, noise) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(180_000);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') noise.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => noise.push(String(e.stack ?? e).slice(0, 600)));
  await page.goto(`${base}/dev/harness.html?game=${game}&players=${players}&seed=${seed}&manual&from=${from}`);
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120_000 });
  await page.addStyleTag({ content: 'vite-error-overlay{display:none!important}' });
  return page;
}
const go = (page, sec) => page.evaluate((d) => { if (d > 1.2) window.harness.advance(d - 1, 1 / 10); window.harness.advance(Math.min(d, 1), 1 / 30); }, sec);
const snap = async (page, file) => { await page.evaluate(() => { for (const a of document.getElementById('hud').getAnimations({ subtree: true })) try { a.finish(); } catch { /* endless */ } }); await page.screenshot({ path: join(tmp, file) }); };
const round = (t) => Math.round(t * 2) / 2;

for (const game of list) {
  const noise = [], began = Date.now();
  try {
    const first = await open(game, 0, noise), length = await first.evaluate(() => window.harness.length());
    const a = Math.max(2, round(length / 3)), b = Math.max(a + 2, round((length * 2) / 3)), end = length + 2.5;
    await go(first, a); await snap(first, '0.png'); await go(first, b - a); await snap(first, '2.png'); await go(first, end - b); await snap(first, '4.png'); await first.close();
    const noise2 = [], early = await open(game, a - 1.5, noise2);
    await go(early, 1.5); await snap(early, '1.png'); await early.close();
    const late = await open(game, b - 1.5, noise2);
    await go(late, 1.5); await snap(late, '3.png'); await go(late, end - b); await snap(late, '5.png'); await late.close();
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(tmp, '%d.png'), '-vf', 'tile=2x3:padding=6', '-frames:v', '1', '-q:v', '3', join(out, `${game}.jpg`)]);
    const own = [...new Set(noise2)].filter((t) => !noise.includes(t));
    if (own.length) bad++;
    console.log(`${game.padEnd(22)} at ${a} s, ${b} s, end ${length.toFixed(1)} s  (${Math.round((Date.now() - began) / 1000)} s)${own.length ? `  ERRORS ON THE LATE SCREEN:\n   ${own.slice(0, 3).join('\n   ')}` : ''}`);
  } catch (e) { bad++; console.log(`${game.padEnd(22)} FAILED ${String(e).slice(0, 300)}`); }
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
