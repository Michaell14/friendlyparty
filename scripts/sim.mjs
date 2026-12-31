#!/usr/bin/env node
/** npm run sim -- <game|all> [--n 20] [--players 4,6,8]   Balance report: length, winners, sizes, CPU. */
import { createServer } from 'vite';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const runs = Number(opt('n', '20')), sizes = String(opt('players', '4,6,8')).split(',').map(Number);
// A folder of its own: the prepared libraries of a running dev server must stay as they are.
const vite = await createServer({ cacheDir: 'node_modules/.vite/sim', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { simulate } = await vite.ssrLoadModule('/src/dev/simulate.ts');
const { GAMES } = await vite.ssrLoadModule('/src/games/registry.ts');
const list = !args[0] || args[0] === 'all' ? GAMES : GAMES.filter((g) => args[0].split(',').includes(g.id));
if (!list.length) console.log('no such game');
for (const g of list) for (const n of sizes) {
  const len = [], spread = [], wins = {}; let errs = new Set(), bytes = 0, tick = 0, ties = 0, ctl = 0, sfx = new Set(), timeouts = 0;
  for (let i = 0; i < runs; i++) {
    const r = await simulate(g.id, n, 1000 + i * 7919);
    len.push(r.finishedAt); r.errors.forEach((e) => errs.add(e.slice(0, 300))); bytes = Math.max(bytes, r.bytesAvg); tick += r.tickMs / runs; ctl = Math.max(ctl, r.controlRate); Object.keys(r.sfx).forEach((s) => sfx.add(s)); if (r.timedOut) timeouts++;
    const v = Object.values(r.result.scores).sort((a, b) => b - a); spread.push(new Set(v).size);
    if (g.mode === 'teams' || g.mode === '1vAll') { const w = g.mode === '1vAll' ? ['solo', 'crew'][r.result.winner] ?? 'draw' : ['team A', 'team B'][r.result.winner] ?? 'draw'; wins[w] = (wins[w] ?? 0) + 1; } else if (v[0] === v[1]) ties++;
  }
  len.sort((a, b) => a - b);
  const pct = Object.entries(wins).map(([k, v]) => `${k} ${Math.round((v / runs) * 100)}%`).join(', ');
  console.log(`${g.id.padEnd(20)} ${n}p  length ${len[0].toFixed(0)}/${len[len.length >> 1].toFixed(0)}/${len.at(-1).toFixed(0)}s (nominal ${g.duration})  ${pct || `ties for first ${Math.round((ties / runs) * 100)}%, distinct scores ~${(spread.reduce((a, b) => a + b, 0) / runs).toFixed(1)}`}  snap ${Math.round(bytes)}B  tick ${tick.toFixed(3)}ms  ctl ${ctl.toFixed(1)}/s  sfx ${sfx.size}${timeouts ? `  TIMEOUTS ${timeouts}` : ''}`);
  for (const e of errs) console.log('   ERROR', e);
}
await vite.close();
process.exit(0);
