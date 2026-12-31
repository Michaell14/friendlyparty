/**
 * Name tags: dark pill with the player's shape and name. Names come first, and give way when they would cover each other:
 *   first seconds and winner's moment  everybody's full name, stacked in rows where people stand close together
 *   in between                         a tag that would overlap another one gets shorter ("Barthol…"), then folds up to the shape alone,
 *                                      and opens again once there has been room for half a second
 * Whoever stands at the edge of the picture keeps a complete tag: it stays inside the sides and under the score strip.
 * The pictures are cached and the arithmetic reuses its records, so eight tags cost eight drawImage calls and next to no memory.
 */
import type { PlayerInfo } from '@/shared/types';
import { PLAYER_COLORS } from '@/shared/protocol';

export const INK = '#17122b';
/** Seconds after GO in which nobody is only a shape. */
export const NAMES_SEC = 3;
/** Smallest name and smallest lone shape on the TV, in stage units. */
const NAME = 30, SHAPE = 44;

/** Path of a player shape centred on 0,0 with radius r. Shared by tags, cursors and markers. */
export function shapePath(g: CanvasRenderingContext2D | Path2D, shape: PlayerInfo['shape'], r: number, cx = 0, cy = 0) {
  const poly = (n: number, rot: number, inner = 1) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2, rr = i % 2 ? r * inner : r;
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
  };
  switch (shape) {
    case 'circle': g.moveTo(cx + r * 0.9, cy); g.arc(cx, cy, r * 0.9, 0, Math.PI * 2); g.closePath(); break;
    case 'triangle': cy += r * 0.18; poly(3, -Math.PI / 2); break;
    case 'square': r *= 1.12; poly(4, Math.PI / 4); break;
    case 'star': r *= 1.08; poly(10, -Math.PI / 2, 0.48); break;
    case 'diamond': poly(4, 0); break;
    case 'hex': poly(6, Math.PI / 6); break;
    case 'cross': {
      const a = r * 0.92, b = r * 0.34, p = [-b, -a, b, -a, b, -b, a, -b, a, b, b, b, b, a, -b, a, -b, b, -a, b, -a, -b, -b, -b];
      for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(cx + p[i]!, cy + p[i + 1]!); else g.moveTo(cx + p[i]!, cy + p[i + 1]!);
      g.closePath(); break;
    }
    case 'heart':
      g.moveTo(cx, cy + r * 0.92);
      g.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.75, cy - r * 1.15, cx, cy - r * 0.38);
      g.bezierCurveTo(cx + r * 0.75, cy - r * 1.15, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.92);
      g.closePath(); break;
  }
}

export interface TagOpts {
  /** Letter height; under 30 it is raised to 30. */
  size?: number;
  /** Only the shape. While names come first the name is shown all the same, unless this player has another tag in the picture. */
  compact?: boolean;
  alpha?: number;
  /** Other words than the name. Such a label never folds up. */
  text?: string;
  /** Part of a layout: stays exactly as asked for, whatever happens around it. */
  fixed?: boolean;
}

interface Art { full: HTMLCanvasElement; short: HTMLCanvasElement; dot: HTMLCanvasElement }

/** What the layout knows about one tag. Widths by level: 0 full name, 1 shortened name, 2 shape. */
export interface TagSlot {
  x: number; y: number; h: number; w: [number, number, number];
  /** Never changes by itself, but others keep clear of it. */
  still: boolean;
  level: 0 | 1 | 2;
  /** Seconds in which a longer form would have fitted. */
  room: number;
  /** Place in the stack, counted from the front, and how far the tag is lifted. */
  rank: number; lift: number;
  /** The picture, in the coordinates the tags are drawn in: its sides, and the lower edge of the score strip. Infinite: no limit. */
  left: number; right: number; top: number;
}

/** Tags may touch by a hair before one gives way, and need clear air before they open again: no flicker on the edge. */
const TOUCH = -5, AIR = 18, WAIT = 0.5;
/** Highest stack of names; more people than that in one spot overlap at the top. */
const LIFTS = 5;

/** Room at the sides of the picture, and the lower edge of the score strip on a stage of 1920 wide. */
const SIDE = 10, STRIP = 94, W = 1920;
/** A tag at the edge stays put while its player is in the picture, and leaves in a hurry once the player is out of it. */
const middle = (a: TagSlot, w: number) => {
  const min = a.left + w / 2 + SIDE, max = a.right - w / 2 - SIDE;
  return a.x < min ? min + Math.min(0, a.x - a.left) * 3 : a.x > max ? max + Math.max(0, a.x - a.right) * 3 : a.x;
};

const hits = (a: TagSlot, b: TagSlot, level: number, m: number) =>
  Math.abs(middle(a, a.w[level]!) - middle(b, b.w[level]!)) < (a.w[level]! + b.w[level]!) / 2 + m && Math.min(a.y, b.y) + m > Math.max(a.y - a.h, b.y - b.h);

/** One step for the tags of the last frame. Both sides of a conflict decide by the same rule, so they never argue back and forth. */
export function arrangeTags(tags: readonly TagSlot[], n: number, dt: number, names: boolean) {
  for (let i = 0; i < n; i++) {
    const a = tags[i]!;
    if (a.still) continue;
    // The longest form without a conflict. In conflict everywhere: names stay readable while they come first, later the shape has to do.
    let fit: 0 | 1 | 2 = names ? 1 : 2;
    for (let l = 0; l < 2; l++) {
      let free = true;
      for (let j = 0; free && j < n; j++) if (j !== i && hits(a, tags[j]!, l, l < a.level ? AIR : TOUCH)) free = false;
      if (free) { fit = l as 0 | 1; break; }
    }
    if (fit >= a.level) { a.level = fit; a.room = 0; } else if ((a.room += dt) > WAIT || (names && a.level === 2)) { a.level = fit; a.room = 0; }
  }
  if (names) stack(tags, n);
  for (let i = 0; i < n; i++) {
    const a = tags[i]!, to = names ? goal[i]! : 0, d = to - a.lift;
    a.lift = Math.abs(d) < 0.5 ? to : a.lift + d * (1 - Math.exp(-dt * 20));
  }
}

const order: number[] = [], goal: number[] = [];
/** Names on top of each other like a hand of cards: whoever stands further back is lifted just far enough to clear the ones in front. */
function stack(tags: readonly TagSlot[], n: number) {
  // Last frame's order first; two neighbours only change places once it is clear who is in front.
  for (let i = 0; i < n; i++) { let k = i; while (k > 0 && tags[order[k - 1]!]!.rank > tags[i]!.rank) { order[k] = order[k - 1]!; k--; } order[k] = i; }
  for (let i = 1; i < n; i++) { const me = order[i]!; let k = i; while (k > 0 && tags[me]!.y > tags[order[k - 1]!]!.y + 14) { order[k] = order[k - 1]!; k--; } order[k] = me; }
  for (let i = 0; i < n; i++) {
    const me = order[i]!, a = tags[me]!;
    let lift = a.still ? 0 : clear(tags, i, 1);
    // No room under the score strip: then below the others.
    if (lift && a.y - lift - a.h < a.top) lift = clear(tags, i, -1);
    a.rank = i; goal[me] = lift;
  }
}

/** How far the tag at place `i` has to go up (1) or down (-1) to be clear of everybody in front of it. */
function clear(tags: readonly TagSlot[], i: number, way: 1 | -1): number {
  const a = tags[order[i]!]!, ax = middle(a, a.w[a.level]), most = LIFTS * (a.h + 3);
  let lift = 0;
  for (let again = true; again && Math.abs(lift) < most;) {
    again = false;
    for (let k = 0; k < i; k++) {
      const b = tags[order[k]!]!, ya = a.y - lift, yb = b.y - goal[order[k]!]!;
      if (Math.abs(ax - middle(b, b.w[b.level])) >= (a.w[a.level] + b.w[b.level]) / 2 + TOUCH || Math.min(ya, yb) + TOUCH <= Math.max(ya - a.h, yb - b.h)) continue;
      lift = way > 0 ? Math.min(most, a.y - yb + b.h + 3) : Math.max(-most, a.y - yb - a.h - 3); again = true;
    }
  }
  return lift;
}

const cache = new Map<string, HTMLCanvasElement>();
/** Pixels per stage unit. */
const K = 1.5, PAD = 4;

function pill(p: PlayerInfo, text: string, size: number, dot = false): HTMLCanvasElement {
  const key = `${p.color}|${p.shape}|${text}|${size}|${dot}`;
  let c = cache.get(key);
  if (c) return c;
  if (cache.size > 300) cache.clear();
  c = document.createElement('canvas');
  const m = c.getContext('2d')!, font = `800 ${size}px Gabarito, system-ui, sans-serif`;
  m.font = font;
  const h = dot ? Math.max(SHAPE, size * 1.5) : size * 1.5, w = dot ? h : h + m.measureText(text).width + size * 0.7;
  c.width = Math.ceil((w + PAD * 2) * K); c.height = Math.ceil((h + PAD * 2) * K);
  m.scale(K, K); m.translate(PAD, PAD);
  m.beginPath(); m.roundRect(0, 0, w, h, h / 2); m.fillStyle = INK; m.fill();
  m.beginPath(); m.arc(h / 2, h / 2, h / 2 - 3, 0, Math.PI * 2); m.fillStyle = p.color; m.fill();
  m.beginPath(); shapePath(m, p.shape, h * (dot ? 0.27 : 0.23), h / 2, h / 2); m.fillStyle = INK; m.fill();
  if (!dot) { m.font = font; m.textBaseline = 'middle'; m.fillStyle = '#fff'; m.fillText(text, h + size * 0.1, h / 2 + size * 0.06); }
  cache.set(key, c);
  return c;
}
const widthOf = (c: HTMLCanvasElement) => c.width / K - PAD * 2;

let pen: CanvasRenderingContext2D | null = null;
/** "Barthol…": for names longer than about eight letters. */
function shorten(text: string, size: number): string {
  const m = pen ??= document.createElement('canvas').getContext('2d')!;
  m.font = `800 ${size}px Gabarito, system-ui, sans-serif`;
  const room = size * 4.6;
  if (m.measureText(text).width <= room) return text;
  let n = text.length - 1;
  while (n > 2 && m.measureText(`${text.slice(0, n)}…`).width > room) n--;
  return `${text.slice(0, n).trimEnd()}…`;
}

interface Slot extends TagSlot {
  p: PlayerInfo; text: string; size: number; art: Art | null;
  /** Frame it was last asked for. */
  seen: number;
  /** Asked for as a shape only. */
  lone: boolean;
  /** Width on screen while it folds or opens; in a calm picture `mix` fades from the old look to the new one instead. */
  wide: number; shown: 0 | 1 | 2; before: 0 | 1 | 2; mix: number;
}

/** All tags of a running minigame. */
export class Tags {
  private slots: Slot[] = [];
  /** The ones drawn in the last frame; kept to avoid making a list every frame. */
  private last: Slot[] = [];
  private frames = 1;
  private dt = 0;
  private names = true;
  private over = false;
  /** Frame in which the edges of the picture were last looked up, and what they are. */
  private looked = 0;
  private left = -Infinity; private right = Infinity; private roof = -Infinity; private top = -Infinity;
  /** The camera of the first tag of a frame. A tag that was only moved by g.translate() is counted in the same coordinates; one under another zoom stays as asked for. */
  private zoom = 1; private ex = 0; private ey = 0;

  constructor(private calm = false) {}

  /** Before the view draws: `time` is game time, 0 during the countdown. */
  frame(dt: number, time: number) {
    this.dt = dt;
    this.names = this.over || time < NAMES_SEC;
    const list = this.last;
    let n = 0;
    for (const s of this.slots) if (s.seen === this.frames) list[n++] = s;
    for (let i = 0; i < n; i++) {
      const s = list[i]!;
      let only = true;
      for (let j = 0; j < n; j++) if (j !== i && list[j]!.p === s.p) only = false;
      const w = s.w, dot = widthOf(s.art!.dot), shape = s.lone && !(this.names && only && !s.still);
      w[0] = shape ? dot : widthOf(s.art!.full); w[1] = shape ? dot : widthOf(s.art!.short); w[2] = dot;
    }
    arrangeTags(list, n, dt, this.names);
    this.frames++;
  }

  /** The game is decided: names again, whoever is still in the picture. */
  encore() { this.over = true; }

  /** Tag with its lower edge centred on x,y. */
  draw(g: CanvasRenderingContext2D, p: PlayerInfo, x: number, y: number, o: TagOpts = {}) {
    const alpha = o.alpha ?? 1;
    if (alpha < 0.02) return;
    const size = o.fixed ? o.size ?? NAME : Math.max(NAME, o.size ?? NAME), text = o.text ?? p.name, frame = this.frames;
    let s: Slot | undefined;
    for (const q of this.slots) if (q.p === p && q.seen !== frame) { s = q; break; }
    if (!s) this.slots.push(s = { p, text: '', size: 0, art: null, seen: -9, lone: false, x, y, h: 0, w: [0, 0, 0], still: false, level: 0, room: 0, rank: this.slots.length, lift: 0, left: -Infinity, right: Infinity, top: -Infinity, wide: 0, shown: 0, before: 0, mix: 1 });
    if (!s.art || s.text !== text || s.size !== size) {
      const short = o.text === undefined ? shorten(text, size) : text;
      s.art = { full: pill(p, text, size), short: pill(p, short, size), dot: pill(p, '', size, true) };
      s.text = text; s.size = size; s.h = size * 1.5;
    }
    // Back after a pause: no folding or sliding from where it was a while ago.
    const fresh = s.seen < frame - 1;
    // The first tag of a frame tells where the picture is in the coordinates of this game's camera.
    let other = false, dx = 0, dy = 0;
    if (this.looked !== frame) { this.looked = frame; this.look(g); }
    else {
      const m = g.getTransform();
      other = Math.abs(m.a - this.zoom) > this.zoom * 0.01 || Math.abs(m.b) > this.zoom * 0.1;
      if (!other) { dx = (m.e - this.ex) / m.a; dy = (m.f - this.ey) / m.a; x += dx; y += dy; }
    }
    s.seen = frame; s.lone = !!o.compact; s.still = !!o.fixed || o.text !== undefined || other;
    if (fresh) { s.level = o.compact ? 2 : 0; s.w[0] = 0; s.lift = 0; }
    s.left = s.still ? -Infinity : this.left; s.right = s.still ? Infinity : this.right; s.top = s.still ? -Infinity : this.top;
    if (y - s.h < s.top) y = s.top + s.h + Math.min(0, y - this.roof) * 3;
    s.x = x; s.y = y;
    // A lone shape has the same width on every level, see frame().
    const level = s.still ? (o.compact ? 2 : 0) : o.compact && s.w[0] <= s.w[2] ? 2 : s.level;
    const a = g.globalAlpha;
    g.globalAlpha = a * alpha;
    if (dx || dy) { g.translate(-dx, -dy); this.paint(g, s, level, y - s.lift, fresh); g.translate(dx, dy); } else this.paint(g, s, level, y - s.lift, fresh);
    g.globalAlpha = a;
  }

  private look(g: CanvasRenderingContext2D) {
    const m = g.getTransform(), w = g.canvas.width, ok = m.a > 0 && m.d > 0 && Math.abs(m.b) < m.a * 0.1;
    this.zoom = m.a; this.ex = m.e; this.ey = m.f;
    this.left = ok ? -m.e / m.a : -Infinity; this.right = ok ? (w - m.e) / m.a : Infinity;
    this.roof = ok ? -m.f / m.d : -Infinity; this.top = ok ? ((STRIP * w) / W - m.f) / m.d : -Infinity;
  }

  private paint(g: CanvasRenderingContext2D, s: Slot, level: 0 | 1 | 2, y: number, fresh: boolean) {
    const art = s.art!, pic = level === 0 ? art.full : level === 1 ? art.short : art.dot, to = widthOf(pic);
    if (level !== s.shown) { s.before = s.shown; s.shown = level; s.mix = 0; }
    if (fresh || this.calm) s.wide = to;
    if (fresh) s.mix = 1;
    let x = middle(s, s.wide);
    if (this.calm) {
      s.mix = Math.min(1, s.mix + this.dt / 0.2);
      if (s.mix < 1) {
        const a = g.globalAlpha;
        g.globalAlpha = a * (1 - s.mix); stamp(g, s.before === 0 ? art.full : s.before === 1 ? art.short : art.dot, x, y);
        g.globalAlpha = a * s.mix; stamp(g, pic, x, y);
        g.globalAlpha = a;
        return;
      }
    } else {
      s.wide += (to - s.wide) * (1 - Math.exp(-this.dt * 20));
      x = middle(s, s.wide);
      if (Math.abs(s.wide - to) > 1.5) {
        // On the way: a pill of the width in between, with as much of the name as fits.
        const h = s.h, w = Math.max(h, s.wide), l = x - w / 2, cut = Math.max(h, w - h * 0.35);
        g.fillStyle = INK; g.beginPath(); g.roundRect(l, y - h - PAD, w, h, h / 2); g.fill();
        g.drawImage(art.full, 0, 0, (cut + PAD) * K, art.full.height, l - PAD, y - h - PAD * 2, cut + PAD, h + PAD * 2);
        return;
      }
      s.wide = to;
    }
    stamp(g, pic, x, y);
  }
}

function stamp(g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number) {
  const w = c.width / K, h = c.height / K;
  g.drawImage(c, x - w / 2, y - h, w, h);
}
/** One tag exactly as asked for, for pictures without a running stage. In a game use v.tag: it keeps names apart. */
export function drawTag(g: CanvasRenderingContext2D, p: PlayerInfo, x: number, y: number, o: TagOpts = {}) {
  const a = g.globalAlpha;
  g.globalAlpha = a * (o.alpha ?? 1);
  stamp(g, pill(p, o.compact ? '' : o.text ?? p.name, o.size ?? NAME, o.compact), x, y);
  g.globalAlpha = a;
}
export const glyphOf = (slot: number) => PLAYER_COLORS[slot]!.glyph;
