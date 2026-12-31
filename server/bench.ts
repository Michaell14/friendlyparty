/**
 * Party server for scripts/load.mjs: same code as production, plus a report over the IPC channel.
 * With FP_BENCH_GAME=1 every channel is a made-up game of typical size, so measurements stay comparable over time.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { attachParty, type PartyOptions } from './app';
import { defineLogic, defineMeta, type GameMeta } from '../src/shared/types';

const typical = (n: number): GameMeta => defineMeta({
  id: `bench-${n}`, channel: 900 + n, title: 'Bench', tagline: 'Eight runners, forty things', mode: 'ffa', category: (['action', 'sport', 'trivia'] as const)[n % 3]!, view: '2d', look: 'none', charStyle: 'toon',
  color: '#12d6df', color2: '#ffd60a', music: 'action_a', duration: 50, does: 'Play along', howTo: ['Run'], controls: [{ icon: 'stick', label: 'Run' }],
});

/** Eight players with physics, 24 moving objects, a score table, static level data, sounds and controller updates: a busy action game. */
const benchLogic = defineLogic({
  create(ctx) {
    const things = Array.from({ length: 24 }, (_, i) => ({ id: i, x: ctx.rng.range(100, 1800), y: ctx.rng.range(200, 1000), vx: ctx.rng.range(-200, 200), vy: ctx.rng.range(-200, 200), k: i % 3 }));
    const ps = ctx.ids.map((id, i) => ({ id, x: 200 + i * 200, y: 600, dir: 0, pose: 'idle', hp: 3, score: 0 }));
    const state = { level: Array.from({ length: 120 }, (_, i) => [i * 16, (i * 7919) % 1080, 40, 40]), ps, things };
    ctx.control('all', { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP' }, { id: 'b', label: 'DASH' }] });
    return {
      state,
      tick(dt: number) {
        for (const p of ps) {
          const pad = ctx.pad(p.id);
          p.x += pad.x * 420 * dt; p.y += pad.y * 420 * dt;
          if (pad.x || pad.y) p.dir = Math.atan2(pad.y, pad.x);
          p.pose = pad.a ? 'jump' : pad.x || pad.y ? 'run' : 'idle';
          if (pad.aDown) { p.score++; ctx.sfx('jump' as any); ctx.buzz(p.id); }
        }
        for (const t of things) {
          // A third of the objects rest at any time, as in most games.
          if (t.k !== Math.floor(ctx.time / 3) % 3) { t.x += t.vx * dt; t.y += t.vy * dt; }
          if (t.x < 0 || t.x > 1920) t.vx = -t.vx;
          if (t.y < 100 || t.y > 1080) t.vy = -t.vy;
          for (const p of ps) if (Math.hypot(p.x - t.x, p.y - t.y) < 50) { t.vx = -t.vx; ctx.emit('hit', { x: Math.round(t.x), y: Math.round(t.y) }); }
        }
        ctx.hud({ timer: Math.ceil(50 - ctx.time), scores: Object.fromEntries(ps.map((p) => [p.id, p.score])) });
        if (ctx.time > 50) ctx.finish({ scores: Object.fromEntries(ps.map((p) => [p.id, p.score])) });
      },
      bot(_pid, pad) { if (ctx.rng.chance(0.05)) { pad.x = ctx.rng.range(-1, 1); pad.y = ctx.rng.range(-1, 1); } if (ctx.rng.chance(0.02)) pad.tapA(); },
    };
  },
});

const games = Array.from({ length: 9 }, (_, i) => typical(i));
const options: Partial<PartyOptions> = { maxPerIp: 0, maxRooms: 5000 };
if (process.env.FP_BENCH_GAME) Object.assign(options, { games, loadLogic: async () => benchLogic });

const server = createServer((_req, res) => res.end());
const party = attachParty(server, options);
server.listen(0, '127.0.0.1', () => process.send?.({ port: (server.address() as AddressInfo).port }));

let cpu = process.cpuUsage(), at = performance.now();
process.on('message', () => {
  const used = process.cpuUsage(cpu), now = performance.now(), m = process.memoryUsage();
  process.send?.({ cpuPct: (used.user + used.system) / 10 / (now - at), sysPct: used.system / 10 / (now - at), rssMb: m.rss / 1048576, heapMb: m.heapUsed / 1048576, externalMb: m.external / 1048576, ...party.stats() });
  cpu = process.cpuUsage(); at = now;
});
process.on('disconnect', () => process.exit(0));
