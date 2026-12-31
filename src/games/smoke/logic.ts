import { defineLogic } from '@/shared/types';
export default defineLogic({ create(ctx) {
  const state = { ps: ctx.ids.map((id, i) => ({ id, x: 300 + i * 200, y: 600 })) };
  ctx.control('all', { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'GO' }] });
  return { state, tick(dt) { for (const p of state.ps) { const pad = ctx.pad(p.id); p.x += pad.x * 400 * dt; p.y += pad.y * 400 * dt; if (pad.aDown) ctx.emit('pop', { x: p.x, y: p.y }); } ctx.hud({ timer: 10 - ctx.time }); if (ctx.time > 10 && !ctx.finished) ctx.finish({ scores: Object.fromEntries(state.ps.map((p) => [p.id, Math.round(p.x)])) }); },
    bot(pid, pad) { if (ctx.rng.chance(0.02)) { pad.x = ctx.rng.range(-1, 1); pad.y = ctx.rng.range(-1, 1); } if (ctx.rng.chance(0.01)) pad.tapA(); } };
} });
