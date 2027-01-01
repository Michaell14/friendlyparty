#!/usr/bin/env node
/**
 * The winner scene when more than one person wins. Level scores are rare with bots and common with people.
 *   npm run ties -- <game,game|all> [--players 8] [--tie 2,3,8] [--seed 1] [--part 1/3] [--out dir]
 * One picture per number of winners, side by side, 2.5 s after the end. Only games where everybody plays alone: teams win together anyway.
 * The scores are made level at the very end, so a game that says "by two points" on its own is not wrong here.
 * Everybody who won has to be seen, whole and with a name, and nobody may stand in front of them.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
if (!args[0] || args[0].startsWith('--')) { console.error('usage: npm run ties -- <game,game|all> [--players n] [--tie 2,3,8] [--seed n] [--part 1/3] [--out dir]'); process.exit(1); }
const players = opt('players', '8'), ties = opt('tie', `2,3,${players}`).split(','), seed = opt('seed', '1'), out = opt('out', '.shots/ties'), base = opt('url', process.env.FP_URL ?? 'http://localhost:5199'), [part, parts] = opt('part', '1/1').split('/').map(Number);
const vite = await createServer({ cacheDir: `node_modules/.vite/ties${part}`, server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const all = (await vite.ssrLoadModule('/src/games/registry.ts')).GAMES.filter((g) => g.mode === 'ffa').map((g) => g.id);
await vite.close();
const list = (args[0] === 'all' ? all : args[0].split(',')).filter((_, i) => i % parts === part - 1), tmp = join(out, `_${part}`);
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;

async function open(game, tie, from, noise) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(180_000);
  page.on('pageerror', (e) => noise.push(String(e.stack ?? e).slice(0, 600)));
  await page.goto(`${base}/dev/harness.html?game=${game}&players=${players}&seed=${seed}&manual&tie=${tie}&from=${from}`);
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120_000 });
  await page.addStyleTag({ content: 'vite-error-overlay{display:none!important}' });
  return page;
}

for (const game of list) {
  const noise = [], began = Date.now();
  try {
    let length = 0;
    for (const [i, tie] of ties.entries()) {
      if (!length) { const page = await open(game, tie, 0, noise); length = await page.evaluate(() => window.harness.length()); await page.close(); }
      const page = await open(game, tie, Math.max(0, length - 3), noise);
      await page.evaluate(() => { window.harness.advance(4, 1 / 20); window.harness.advance(1.5, 1 / 30); });
      await page.evaluate(() => { for (const a of document.getElementById('hud').getAnimations({ subtree: true })) try { a.finish(); } catch { /* endless */ } });
      await page.screenshot({ path: join(tmp, `${i}.png`) }); await page.close();
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(tmp, '%d.png'), '-frames:v', '1', '-vf', `tile=${ties.length}x1:padding=6`, '-q:v', '3', join(out, `${game}.jpg`)]);
    if (noise.length) bad++;
    console.log(`${game.padEnd(22)} ${Math.round((Date.now() - began) / 1000)} s${noise.length ? `  ERRORS:\n   ${[...new Set(noise)].slice(0, 3).join('\n   ')}` : ''}`);
  } catch (e) { bad++; console.log(`${game.padEnd(22)} FAILED ${String(e).slice(0, 300)}`); }
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
