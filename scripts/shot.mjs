#!/usr/bin/env node
/**
 * Screenshots of a minigame with bots, without waiting for real time.
 *   npm run shot -- <game> [--players 6] [--at 1,8,20] [--seed 1] [--burst 6 --every 0.12] [--out dir] [--w 1280]
 * --names long (or Ann,Bo,...) and --calm test long names and the calmer picture
 * --at    game times in seconds (0 = during the countdown)
 * --burst takes N consecutive frames from each time, tiled into one sheet: use it to check animation.
 * Prints state sizes, errors, the controllers players see and the final result if reached.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const game = args[0];
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
if (!game) { console.error('usage: npm run shot -- <game> [--players n] [--at 1,8,20] [--seed n] [--burst n --every s]'); process.exit(1); }
const players = opt('players', '6'), seed = opt('seed', '1'), w = Number(opt('w', '1280'));
const times = String(opt('at', '0,3,10,20')).split(',').map(Number).sort((a, b) => a - b);
const burst = Number(opt('burst', '0')), gap = Number(opt('every', '0.12'));
const base = opt('url', process.env.FP_URL ?? 'http://localhost:5199');
const out = opt('out', `.shots/${game}`);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: Math.round((w * 9) / 16) } });
page.setDefaultTimeout(180_000);
const noise = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') noise.push(`${m.type()}: ${m.text()}`.slice(0, 600)); });
page.on('pageerror', (e) => noise.push(`pageerror: ${e.stack ?? e}`.slice(0, 900)));
await page.goto(`${base}/dev/harness.html?game=${game}&players=${players}&seed=${seed}&manual${args.includes('--calm') ? '&calm' : ''}${opt('names') ? `&names=${encodeURIComponent(opt('names'))}` : ''}`);
await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120_000 });
// Somebody else's half-saved file must not cover the picture.
await page.addStyleTag({ content: 'vite-error-overlay{display:none!important}' });
if ((await page.evaluate(() => document.body.dataset.ready)) === 'error') { console.error(await page.evaluate(() => document.body.dataset.error)); console.error(noise.join('\n')); await browser.close(); process.exit(1); }

const files = [];
/** Small jumps of the score strip run on the wall clock: shown settled, as they are nearly all the time. */
const settle = () => page.evaluate(() => { for (const a of document.getElementById('hud').getAnimations({ subtree: true })) try { a.finish(); } catch { /* endless */ } });
let at = 0;
for (const t of times) {
  if (t <= 0) await page.evaluate(() => window.harness.idle(0.6));
  // Coarse frames far from the shot, smooth ones for the last second so particles and springs look right.
  else await page.evaluate(([d]) => { if (d > 1.2) window.harness.advance(d - 1, 1 / 10); window.harness.advance(Math.min(d, 1), 1 / 30); }, [t - at]);
  at = Math.max(0, t);
  if (burst > 1) {
    const frames = [];
    for (let i = 0; i < burst; i++) { const f = join(out, `_f${i}.png`); await settle(); await page.screenshot({ path: f }); frames.push(f); if (i < burst - 1) { await page.evaluate((g) => window.harness.advance(g, 1 / 60), gap); at += gap; } }
    const cols = Math.min(3, burst), file = join(out, `burst-${t}s-p${players}.png`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(out, '_f%d.png'), '-vf', `scale=${Math.round(1920 / cols)}:-1,tile=${cols}x${Math.ceil(burst / cols)}`, '-frames:v', '1', file]);
    for (const f of frames) execFileSync('rm', ['-f', f]);
    files.push(file);
  } else { const file = join(out, `${t}s-p${players}.png`); await settle(); await page.screenshot({ path: file }); files.push(file); }
}
const info = await page.evaluate(() => window.harness.info());
await browser.close();
console.log('shots:', files.join('  '));
console.log(`phase ${info.phase} at ${info.time.toFixed(1)}s | snapshot avg ${info.bytesAvg}B max ${info.bytesMax}B full ${info.bytesFull}B | view.frame ${info.stats.frameMs.toFixed(1)}ms (software GL) | draw calls ${info.stats.drawCalls} | triangles ${info.stats.triangles}`);
if (info.result) console.log('result:', JSON.stringify(info.result));
console.log('controllers now:'); for (const [pid, s] of Object.entries(info.specs)) console.log(' ', pid, JSON.stringify(s).slice(0, 260));
if (info.errors.length) console.log('GAME ERRORS:\n' + info.errors.slice(0, 5).join('\n'));
if (noise.length) console.log('CONSOLE:\n' + [...new Set(noise)].slice(0, 12).join('\n'));
process.exit(info.errors.length ? 1 : 0);
