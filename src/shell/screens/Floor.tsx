/** The cast on a podium, as the pirates show it: one row, or two sides with a "vs" between them. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { paintChar } from '@/characters/paint';
import { ease } from '@/shared/math';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { CharStyle2D, GameMeta } from '@/shared/types';
import { Shape } from '@/ui/bits';
import { byId, calm, INK, nameOf, useLoop } from '../lib';
import { Fit } from '../parts/Fit';
import './floor.css';

export interface Lineup { spots: Spot[]; slabs: Slab[]; step: number }
interface Spot { p: RoomPlayer; x: number; h: number; side: number }
interface Slab { x: number; w: number; label: string; side: number }

/** Line-up along the bottom: one row, or two sides with a gap for the "vs". */
export function lineup(s: ShellState, meta: GameMeta): Lineup {
  const g = s.game!, people = (ids: string[]) => ids.map((id) => byId(s, id)!).filter(Boolean);
  const versus = (meta.mode === 'teams' || meta.mode === '1vAll') && !meta.secretRoles && g.teams.length === 2;
  if (!versus) {
    const step = Math.min(224, 1800 / s.players.length);
    return { spots: s.players.map((p, i) => ({ p, x: 960 + (i - (s.players.length - 1) / 2) * step, h: 228, side: 0 })), slabs: [], step };
  }
  const solo = meta.mode === '1vAll', [a, b] = [people(g.teams[0]!), people(g.teams[1]!)];
  const gap = 140, total = s.players.length + (solo ? 0.5 : 0), step = Math.min(216, (1800 - gap) / total);
  const wa = (a.length + (solo ? 0.5 : 0)) * step, wb = b.length * step, left = 960 - (wa + gap + wb) / 2;
  return {
    spots: [
      ...a.map((p, i) => ({ p, x: solo ? left + wa / 2 : left + (i + 0.5) * step, h: solo ? 234 : 214, side: 0 })),
      ...b.map((p, i) => ({ p, x: left + wa + gap + (i + 0.5) * step, h: solo ? 198 : 214, side: 1 })),
    ],
    step,
    slabs: [
      { x: left, w: wa, label: solo ? meta.roles?.solo.name ?? 'On their own' : 'Team one', side: 0 },
      { x: left + wa + gap, w: wb, label: solo ? meta.roles?.crew.name ?? 'Everyone else' : 'Team two', side: 1 },
    ],
  };
}

/** Feet of the cast, and the height of their canvas: room for the tallest hat, and for a hop. */
const BASE = 330, TALL = 358;
/** Seconds the cast fidgets after coming on. */
const FIDGET = 2;
/** A picture of everybody with open eyes. From there the clock of a character runs backwards, slower and slower towards the end, so they settle and do not freeze. */
const still = (i: number) => 2.9 + (i % 8) * 0.1;
const settling = (left: number) => (left <= 0 ? 0 : left < 0.8 ? (left * left) / 1.6 : left - 0.4);

/** The cast along the bottom, each on their side. They come on, settle down and leave the attention to the rest of the picture. */
export function Floor({ line: { spots, slabs, step }, sides, style, wait = 0 }: { line: Lineup; sides: [string, string]; style: CharStyle2D; /** seconds before they come up */ wait?: number }) {
  const began = useRef(performance.now()).current, now = () => (performance.now() - began) / 1000;
  // The canvas sleeps as soon as they stand still, and wakes up for somebody new.
  const [awake, wake] = useState(true);
  useEffect(() => {
    wake(true);
    const id = setTimeout(() => wake(false), Math.max(0.5, FIDGET + wait + 0.4 - now()) * 1000);
    return () => clearTimeout(id);
  }, [spots.map((o) => o.p.id + o.p.char).join()]);

  const ref = useLoop((c) => {
    const t = now();
    for (const [i, { p, x, h }] of spots.entries()) {
      const age = calm.value ? 9 : t - wait - 0.1 - i * 0.03;
      if (age < 0) continue;
      const k = calm.value ? 1 : ease.outBack(Math.min(1, age / 0.34));
      c.fillStyle = INK; c.globalAlpha = 0.25; c.beginPath(); c.ellipse(x, BASE + 2, h * 0.34, 13, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      paintChar(c, p.char, { x, y: BASE + (1 - k) * 330, h, style, color: p.color, pose: 'idle', mood: 'normal', t: calm.value ? 0.4 : still(i) - settling(FIDGET + wait - t), face: x < 960 ? 1 : -1 });
    }
  }, { w: 1920, h: TALL, active: awake });
  const ms = `${wait * 1000}ms`;
  return (
    <div class="fl">
      {slabs.map((b) => <div key={b.side} class="fl-slab in" style={{ left: `calc(var(--u) * ${b.x})`, width: `calc(var(--u) * ${b.w})`, background: sides[b.side], '--wait': ms }}><span class="pill">{b.label}</span></div>)}
      {slabs.length > 0 && <b class="fl-vs display in-pop" style={{ left: `calc(var(--u) * ${(slabs[0]!.x + slabs[0]!.w + slabs[1]!.x) / 2})`, '--wait': ms }}>vs</b>}
      <canvas ref={ref} class="fl-cast" aria-hidden="true" />
      <ul>{spots.map(({ p, x }) => (
        <li key={p.id} class="in" data-plate={p.id} style={{ left: `calc(var(--u) * ${x})`, '--me': p.color, '--w': step, '--wait': ms }}><span class="fl-name"><i><Shape shape={p.shape} /></i><Fit text={nameOf(p)} min={30} /></span></li>
      ))}</ul>
    </div>
  );
}
