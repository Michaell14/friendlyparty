/** The set, the props and how a runner moves through them. Everything is a function of game time, so simulation, bots, inspector and picture agree. */
import { approach, clamp } from '@/shared/math';
import type { Pid } from '@/shared/types';

export type Kind = 'spring' | 'saw' | 'fan' | 'glue' | 'plank' | 'cannon' | 'trap' | 'castle';
export interface Block { x: number; y: number; w: number; h: number; look: 'start' | 'exit' | 'sofa' | 'shelf' | 'telly' | 'fridge' | 'tins' | 'cake' | 'piano' | 'tower' | 'drum' }
/** x is the middle. y is the top of things to stand on, and the middle of everything else. `reach`: how far a cannon shoots. */
export interface Prop { id: number; k: Kind; x: number; y: number; by: Pid | null; reach: number }
interface Rect { x: number; y: number; w: number; h: number }

/** Feet never get higher than this: heads stay out of the lamps. */
const CEILING = 275;
export const GRID = 30, MAT = 985, START = 330, EXIT = 1590;
export const KINDS: Record<Kind, { name: string; icon: string; w: number; h: number; board: boolean; sub: string }> = {
  spring: { name: 'Spring', icon: 'up', w: 120, h: 30, board: true, sub: 'Up you go' },
  glue: { name: 'Glue', icon: 'drop', w: 210, h: 30, board: true, sub: 'Slow and short jumps' },
  plank: { name: 'Moving plank', icon: 'swap', w: 170, h: 28, board: true, sub: 'Slides to and fro' },
  trap: { name: 'Trapdoor', icon: 'door', w: 180, h: 28, board: true, sub: 'Opens now and then' },
  castle: { name: 'Bouncy castle', icon: 'home', w: 240, h: 76, board: true, sub: 'No standing still' },
  saw: { name: 'Saw', icon: 'fire', w: 100, h: 100, board: false, sub: 'Do not touch' },
  fan: { name: 'Fan', icon: 'dash', w: 96, h: 120, board: false, sub: 'Blows to the left' },
  cannon: { name: 'Cannon', icon: 'bomb', w: 120, h: 80, board: false, sub: 'Shoots to the left' },
};
export const KIND_LIST = Object.keys(KINDS) as Kind[];
/** Radius of the blade, length and height of the wind, travel of the plank, timing of trapdoor and cannon. */
export const SAW = 48, WIND = 430, WIND_H = 150, SWAY = 95, DOOR = { every: 2.7, shake: 0.52, open: 0.7 }, GUN = { every: 1.7, speed: 600, r: 27 };

const wall = (x: number, y: number, w: number, look: Block['look']): Block => ({ x, y, w, h: 1080 - y, look });
export const SETS: { name: string; blocks: Block[] }[] = [
  { name: 'The living room', blocks: [wall(0, 780, START, 'start'), wall(450, 780, 240, 'sofa'), wall(840, 690, 180, 'shelf'), wall(1170, 780, 210, 'telly'), wall(EXIT, 720, 330, 'exit')] },
  { name: 'The kitchen', blocks: [wall(0, 780, START, 'start'), wall(480, 690, 210, 'fridge'), wall(840, 570, 180, 'tins'), wall(1140, 690, 210, 'cake'), wall(EXIT, 600, 330, 'exit')] },
  { name: 'The grand finale', blocks: [wall(0, 780, START, 'start'), wall(450, 630, 240, 'piano'), wall(870, 480, 150, 'tower'), wall(1170, 600, 210, 'drum'), wall(EXIT, 510, 330, 'exit')] },
];

export const plankX = (p: Prop, t: number) => p.x + Math.sin(t * 1.45 + p.id * 1.7) * SWAY;
export const doorAt = (p: Prop, t: number) => ((t / DOOR.every + p.id * 0.37) % 1 + 1) % 1;
const doorOpen = (p: Prop, t: number) => doorAt(p, t) > DOOR.open;
/** Where the balls of a cannon are right now; `n` numbers the shots. */
export function shots(p: Prop, t: number): { n: number; x: number; y: number }[] {
  const off = (p.id * 0.61) % GUN.every, last = Math.floor((t - off) / GUN.every), out = [];
  for (let n = last; n > last - 2 && n >= 0; n--) { const d = (t - off - n * GUN.every) * GUN.speed; if (d < p.reach) out.push({ n, x: p.x - 74 - d, y: p.y - 8 }); }
  return out;
}

/** Room a prop takes up, with the travel of a plank. */
export function room(k: Kind, x: number, y: number): Rect { const s = KINDS[k], w = s.w + (k === 'plank' ? SWAY * 2 : 0); return { x: x - w / 2, y: s.board ? y : y - s.h / 2, w, h: s.h }; }
const cross = (a: Rect, b: Rect, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w > b.x - gap && a.y < b.y + b.h + gap && a.y + a.h > b.y - gap;
/** Free space, away from door and exit. Glue and springs may also lie on top of the furniture. */
export function fits(blocks: readonly Block[], props: readonly Prop[], k: Kind, x: number, y: number) {
  const r = room(k, x, y);
  if (r.x < START + 20 || r.x + r.w > EXIT - 20 || r.y < 230 || r.y + r.h > 945) return false;
  if (blocks.some((b) => cross(r, b) && !((k === 'glue' || k === 'spring') && y === b.y && r.x >= b.x - 60 && r.x + r.w <= b.x + b.w + 60))) return false;
  return !props.some((p) => cross(r, room(p.k, p.x, p.y), 12));
}
/** Distance a ball flies before it meets furniture or the start. */
export function reachOf(blocks: readonly Block[], x: number, y: number) {
  let to = START + 40;
  for (const b of blocks) if (b.x + b.w < x && y - 8 + GUN.r > b.y) to = Math.max(to, b.x + b.w + GUN.r);
  return Math.max(0, x - 74 - to);
}

/* ------------------------------------------------------------ running and jumping */
export const TALL = 100;
const HALF = 25, RUN = 425, JUMP = 1010;
const GRAVITY = 2400, LAUNCH = 1500;
export interface Body {
  x: number; y: number; vx: number; vy: number;
  ground: boolean; /** what it stands on, if that is a prop */ on: Prop | null;
  /** side of a wall it touches */ wall: -1 | 0 | 1;
  coyote: number; buffer: number; lock: number; stun: number;
}
interface Input { x: number; jump: boolean; held: boolean }
export const body = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, ground: true, on: null, wall: 0, coyote: 0, buffer: 0, lock: 0, stun: 0 });
interface Happened { jump?: 'floor' | 'wall'; land?: number; launch?: Prop; saw?: Prop; ball?: Prop; wind?: Prop }

/** The inspector keeps this much more distance from a blade than a runner has to. */
const CARE = 16;

/** One step. With `still` nothing moves by itself: that is how the inspector looks at a set. */
export function step(b: Body, i: Input, blocks: readonly Block[], props: readonly Prop[], t: number, dt: number, still = false): Happened {
  const did: Happened = {}, y0 = b.y, was = b.ground, sticky = b.ground && b.on?.k === 'glue';
  b.stun -= dt; b.lock -= dt; b.coyote -= dt; b.buffer = i.jump ? 0.12 : b.buffer - dt;
  let wind = 0;
  for (const p of props) if (p.k === 'fan' && b.x < p.x && b.x > p.x - 40 - WIND && Math.abs(b.y - TALL / 2 - p.y) < WIND_H / 2 + 20) { wind = -235; did.wind = p; }
  const dir = b.stun > 0 ? 0 : i.x;
  if (b.lock <= 0) b.vx = approach(b.vx, dir * RUN * (sticky ? 0.4 : 1) + wind, (b.ground ? 4200 : b.stun > 0 ? 500 : 2700) * dt);
  if (b.stun <= 0 && b.buffer > 0) {
    if (b.coyote > 0) { b.vy = -JUMP * (sticky ? 0.74 : 1); b.buffer = b.coyote = 0; b.ground = false; b.on = null; did.jump = 'floor'; }
    else if (b.wall) { b.vy = -JUMP * 0.94; b.vx = -b.wall * 440; b.lock = 0.17; b.buffer = 0; did.jump = 'wall'; }
  }
  b.vy += GRAVITY * (b.vy < -200 && !i.held && b.stun <= 0 && b.vy > -JUMP * 1.05 ? 2.1 : 1) * dt;
  if (b.wall && dir === b.wall && b.vy > 180) b.vy = 180;
  if (b.ground && b.on?.k === 'plank' && !still) b.x += plankX(b.on, t) - plankX(b.on, t - dt);

  b.x = clamp(b.x + b.vx * dt, HALF, 1920 - HALF); b.wall = 0;
  for (const q of blocks) if (b.y > q.y + 1 && b.x + HALF > q.x && b.x - HALF < q.x + q.w) {
    const left = b.x < q.x + q.w / 2; b.x = left ? q.x - HALF : q.x + q.w + HALF; b.wall = left ? 1 : -1; if (Math.sign(b.vx) === b.wall) b.vx = 0;
  }
  b.y += Math.min(b.vy, 1300) * dt; b.ground = false; b.on = null;
  if (b.y < CEILING) { b.y = CEILING; b.vy = Math.max(b.vy, 0); }
  if (b.vy >= 0) {
    let top = b.y, on: Prop | null = null, hit = false;
    for (const q of blocks) if (b.x + HALF - 4 > q.x && b.x - HALF + 4 < q.x + q.w && y0 <= q.y + 1 && b.y >= q.y && q.y <= top) { top = q.y; on = null; hit = true; }
    for (const p of props) {
      const s = KINDS[p.k];
      if (!s.board || (p.k === 'plank' && still) || (p.k === 'trap' && !still && doorOpen(p, t))) continue;
      const x = p.k === 'plank' ? plankX(p, t) : p.x;
      if (Math.abs(b.x - x) < s.w / 2 + HALF - 8 && y0 <= p.y + 1 && b.y >= p.y && p.y <= top) { top = p.y; on = p; hit = true; }
    }
    if (hit) {
      if (!was) did.land = b.vy;
      b.y = top;
      if (on && (on.k === 'spring' || on.k === 'castle')) { b.vy = on.k === 'spring' ? -LAUNCH : i.held ? -1260 : -1000; did.launch = on; } else { b.vy = 0; b.ground = true; b.on = on; b.coyote = 0.11; }
    }
  }
  const cy = b.y - TALL / 2;
  for (const p of props) {
    if (p.k === 'saw') { const dy = Math.max(0, Math.abs(cy - p.y) - 24); if (Math.hypot(b.x - p.x, dy) < SAW + HALF + (still ? CARE : -15)) did.saw = p; }
    else if (p.k === 'cannon' && !still && b.stun <= -0.5) for (const s of shots(p, t)) if (Math.hypot(b.x - s.x, Math.max(0, Math.abs(cy - s.y) - 24)) < GUN.r + HALF) did.ball = p;
  }
  return did;
}

/* ------------------------------------------------------------ the inspector's way through */
/** Ways to leave a spot: run on, jump far, hop, jump short, or go straight up first. */
const MOVES = 5;
export interface Way { move: number; dir: -1 | 1 }
/** What a move does with the keys `t` seconds after it began. */
export function keys(move: number, dir: number, t: number, first: boolean): Input {
  if (move === 0) return { x: dir, jump: false, held: false };
  if (move === 2) return { x: dir, jump: first, held: t < 0.1 };
  if (move === 3) return { x: t < 0.3 ? dir : 0, jump: first, held: true };
  if (move === 4) return { x: t > 0.26 ? dir : 0, jump: first, held: true };
  return { x: dir, jump: first, held: true };
}
/** What a runner standing at x, y with speed vx had better do next; null if there is no way from here. */
export type Plan = (x: number, y: number, vx: number) => Way | null;
const EVERY = 30, DT = 1 / 60, HESITATE = 0.12;
const spotKey = (x: number, y: number) => Math.round(y) * 100 + Math.floor(x / EVERY);

/** Walks or jumps off from a spot until the feet are down again: where, and after how long. Null if it ends badly. */
function leave(x: number, y: number, move: number, dir: number, blocks: readonly Block[], props: readonly Prop[], vx = 0): { x: number; y: number; t: number } | null {
  const b = body(x, y); b.coyote = 0.1; b.vx = vx;
  for (let t = 0, air = move > 0; t < 2.6; t += DT) {
    const did = step(b, keys(move, dir, t, t === 0), blocks, props, 0, DT, true);
    if (did.saw || b.y > MAT) return null;
    if (!b.ground) air = true; else if (air || Math.abs(b.x - x) >= EVERY * 0.9) return { x: b.x, y: b.y, t: t + DT };
  }
  return null;
}
const there = (x: number, y: number, blocks: readonly Block[]) => x > EXIT + 45 && y === blocks[blocks.length - 1]!.y;

/** Every spot that can be reached from the start door, best guess first; ends at the first way out unless `all` are wanted. */
function explore(blocks: readonly Block[], props: readonly Prop[], all: boolean) {
  const spots = [{ x: 165, y: blocks[0]!.y }], index = new Map([[spotKey(165, blocks[0]!.y), 0]]), open = [0], back: { from: number; t: number }[][] = [[]], exits = new Map<number, number>();
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (spots[open[i]!]!.x > spots[open[k]!]!.x) k = i;
    const from = open.splice(k, 1)[0]!, s = spots[from]!;
    for (const dir of [1, -1]) for (let move = 0; move < MOVES; move++) {
      const end = leave(s.x, s.y, move, dir, blocks, props);
      if (!end) continue;
      const t = end.t + (move ? HESITATE : 0);
      if (there(end.x, end.y, blocks)) { exits.set(from, Math.min(t, exits.get(from) ?? Infinity)); if (!all) return { spots, index, back, exits }; continue; }
      const key = spotKey(end.x, end.y); let to = index.get(key);
      if (to === undefined) { to = spots.length; index.set(key, to); spots.push(end); back.push([]); open.push(to); }
      if (to !== from) back[to]!.push({ from, t });
    }
  }
  return { spots, index, back, exits };
}
/** Can the set be crossed at all? */
export const crossable = (blocks: readonly Block[], props: readonly Prop[]) => explore(blocks, props, false).exits.size > 0;

/** Learns the quickest way to the exit from every spot. `taste` makes two runners prefer different ways. */
export function survey(blocks: readonly Block[], props: readonly Prop[], taste: number, rnd: () => number): Plan {
  const { spots, index, back, exits } = explore(blocks, props, true), dist = spots.map((_, i) => exits.get(i) ?? Infinity), open = [...exits.keys()];
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (dist[open[i]!]! < dist[open[k]!]!) k = i;
    const to = open.splice(k, 1)[0]!;
    for (const { from, t } of back[to]!) { const d = dist[to]! + t * (1 + taste * rnd()); if (d < dist[from]! - 1e-6) { if (!open.includes(from)) open.push(from); dist[from] = d; } }
  }
  const from = (x: number, y: number) => { for (const d of [0, -1, 1]) { const i = index.get(spotKey(x + d * EVERY, y)); if (i !== undefined) return dist[i]!; } return Infinity; };
  return (x, y, vx) => {
    let way: Way | null = null, least = Infinity;
    for (const dir of [1, -1] as const) for (let move = 0; move < MOVES; move++) {
      const end = leave(x, y, move, dir, blocks, props, vx);
      if (!end) continue;
      const d = (there(end.x, end.y, blocks) ? 0 : from(end.x, end.y)) + end.t + (move ? HESITATE : 0);
      if (d < least) { least = d; way = { move, dir }; }
    }
    return way;
  };
}
