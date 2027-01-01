/**
 * The awards night: curtains, a roulette of silhouettes for every prize, then the podium. Self-contained: give it the
 * final order, the prizes and a clock in seconds since the finale started; it draws whatever belongs to that moment.
 */
import { useMemo, useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { INK } from '@/engine/tag';
import { ease } from '@/shared/math';
import { cues } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { BAR_COLORS, calm, mix, nameOf, PHOSPHOR, useLoop } from '../lib';
import { Confetti, glyph, label, slab, TEXT } from './draw';

export interface FinaleStageProps {
  night: Pick<NonNullable<ShellState['finale']>, 'awards' | 'places' | 'bye'>;
  order: RoomPlayer[];
  /** How many photos hang on the wall in the end. */
  photos?: number;
  clock: () => number;
  /** How far the theatre goes on beside and above the frame, see useSpill. */
  spill: Spill;
}
interface Spill { x: number; y: number }
type G = CanvasRenderingContext2D;

const W = 1920, H = 1080, FLOOR = 1000;
/** Where the curtain meets behind the album: between the photos and the final table. */
const ALBUM_SEAM = 1336;
const METAL = ['#ffd60a', '#dfe2f5', '#ff9d4d'];
/** Steps for places 1, 2, 3 and whoever stands on them: how high, and lower when there is a row of people in front. */
const FULL = { floor: FLOOR, step: [350, 256, 190], tall: [330, 268, 252] }, LOW = { floor: 804, step: [256, 200, 160], tall: [242, 214, 204] };
/** Where the row stands. The names under their feet stay inside the part every television shows. */
const ROW = 968;
/** How the winner is framed close up: feet here, head just under the top edge. The name comes in below. */
const CLOSE = { feet: 800, tall: 545, wide: 1500 };

interface Spot { p: RoomPlayer; i: number; x: number }
interface Step { place: number; spots: Spot[]; x: number; w: number; h: number; tall: number }
interface Cast { steps: Step[]; row: Spot[]; floor: number; /** middle of the top step */ cx: number; /** width per person */ w: number }

/** Who stands where. People with the same place share a step: the winners in the middle, the others beside them in turn. */
function arrange(order: RoomPlayer[], places: number[]): Cast {
  const up = order.filter((_, i) => places[i]! < 4).length, rest = order.length - up, look = rest ? LOW : FULL, w = Math.min(330, 1540 / up);
  const line = order.slice(0, up).map((_, i) => i).filter((i) => places[i] === 1);
  let left = places[line.length] === 2;
  for (let i = line.length; i < up; i++, left = !left) if (left) line.unshift(i); else line.push(i);
  const steps: Step[] = [];
  line.forEach((i, at) => {
    const spot = { p: order[i]!, i, x: 960 + (at - (up - 1) / 2) * w }, place = places[i]!, last = steps.at(-1);
    if (last?.place === place) { last.spots.push(spot); last.x += w / 2; last.w += w; }
    else steps.push({ place, spots: [spot], x: spot.x, w: w - 16, h: look.step[place - 1]!, tall: Math.min(look.tall[place - 1]!, w * 1.15) });
  });
  const each = Math.min(300, 1560 / Math.max(1, rest));
  return { steps, floor: look.floor, w, cx: steps.find((s) => s.place === 1)?.x ?? 960, row: order.slice(up).map((p, i) => ({ p, i: up + i, x: 960 + (i - (rest - 1) / 2) * each })) };
}

/** A name on a dark plate, with the shape that belongs to it. Never smaller than what can be read from the sofa. */
function plate(g: G, p: RoomPlayer, x: number, y: number, max: number, size = 42) {
  const name = nameOf(p);
  g.font = `800 ${size}px ${TEXT}`;
  const full = g.measureText(name).width, tag = size * 0.36, room = max - size * 0.6, bare = room / (full + tag * 2.6) < 30 / size;
  const k = Math.max(30 / size, Math.min(1, room / (full + (bare ? 0 : tag * 2.6)))), px = size * k, text = Math.min(room, full * k), r = bare ? 0 : tag * k, w = text + r * 2.6 + px * 0.6;
  g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, y - px * 0.6, w, px * 1.2, px * 0.34); g.fill();
  if (r) glyph(g, p.shape, x - w / 2 + px * 0.3 + r, y, r, p.color);
  label(g, name, x + r * 1.3, y + px * 0.04, { size: px, max: room, min: 30, font: 'text', color: PHOSPHOR });
}
/** A flat burst behind whoever won. */
function star(g: G, x: number, y: number, r: number, color: string) {
  const spikes = 18, path = (k: number) => { g.beginPath(); for (let i = 0; i < spikes * 2; i++) { const a = (i / spikes) * Math.PI, q = r * k * (i % 2 ? 0.8 : 1); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
  path(1); g.fillStyle = color; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
  path(0.76); g.fillStyle = mix(color, PHOSPHOR, 0.45); g.fill();
}
const CROWN = new Path2D('M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z');
function crown(g: G, x: number, y: number, w: number, tilt: number) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(w / 18, w / 18); g.translate(-12, -19);
  g.fillStyle = '#ffd60a'; g.strokeStyle = INK; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(CROWN); g.fill(CROWN);
  g.restore();
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Back wall, floor and arch: painted twice (house lights down, house lights up), copied every frame. */
function paintSet(lit: boolean, { x: sx, y: sy }: Spill): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W + 2 * sx; c.height = H + 2 * sy;
  const g = c.getContext('2d')!, dark = '#3a1030';
  g.fillStyle = dark; g.fillRect(0, 0, c.width, c.height);
  g.translate(sx, sy);
  const bw = 1540 / 6;
  BAR_COLORS.forEach((b, i) => { g.fillStyle = lit ? mix(b, dark, 0.28) : mix(b, dark, 0.8); g.fillRect(190 + i * bw, -sy, bw + 1, H + sy); });
  g.fillStyle = INK; g.fillRect(-sx, 846, W + 2 * sx, 8);
  g.fillStyle = '#7d1c46'; g.fillRect(-sx, 854, W + 2 * sx, H);
  g.fillStyle = '#93254f'; g.beginPath(); g.ellipse(960, 1000, 900, 108, 0, 0, 7); g.fill();
  // proscenium: the arch the bulbs sit on
  g.strokeStyle = INK; g.lineWidth = 60; g.beginPath(); g.moveTo(190, 850); g.lineTo(190, 560); g.arc(960, 560, 770, Math.PI, 0); g.lineTo(1730, 850); g.stroke();
  g.strokeStyle = '#c8283f'; g.lineWidth = 46; g.stroke();
  return c;
}
const BULBS: { x: number; y: number }[] = [];
for (let y = 820; y > 570; y -= 64) BULBS.push({ x: 190, y });
for (let i = 0; i <= 38; i++) { const a = Math.PI + (i / 38) * Math.PI, y = 560 + Math.sin(a) * 770; BULBS.push({ x: 960 + Math.cos(a) * 770, y }); }
for (let y = 628; y < 840; y += 64) BULBS.push({ x: 1730, y });

export function FinaleStage({ night, order, photos = 0, clock, spill }: FinaleStageProps) {
  const { x: sx, y: sy } = spill, set = useRef<{ dim: HTMLCanvasElement; lit: HTMLCanvasElement; sx: number; sy: number } | null>(null);
  const confetti = useRef(new Confetti()), fired = useRef(new Set<string>());
  const prizes = night.awards, q = cues(night), stage = useMemo(() => arrange(order, night.places), [order, night.places]);
  const once = (id: string, at: number, t: number, fn: () => void) => { if (t >= at && !fired.current.has(id)) { fired.current.add(id); if (t < at + 1) fn(); } };

  const ref = useLoop((g, time, dt) => {
    const t = clock();
    if (set.current?.sx !== sx || set.current.sy !== sy) set.current = { dim: paintSet(false, spill), lit: paintSet(true, spill), sx, sy };
    const won = t >= q.first;
    // The picture closes in on the top step while the drums roll. The back wall comes along less, so there is depth.
    const { cx, floor, steps } = stage, top = steps.find((s) => s.place === 1)!, near = Math.max(1, Math.min(CLOSE.tall / top.tall, CLOSE.wide / (top.spots.length * stage.w)));
    const close = calm.value ? 0 : t < q.first ? ease.inOutCubic(clamp((t - q.roll - 0.3) / (q.first - q.roll - 0.5))) : 1 - ease.inOutCubic(clamp((t - q.wide) / 1.3));
    const zoom = 1 + (near - 1) * close, back = 1 + (zoom - 1) * 0.3;
    g.save(); g.translate(sx + 960, sy + 700); g.scale(back, back); g.translate(-sx - 960, -sy - 700);
    g.drawImage(won ? set.current.lit : set.current.dim, 0, 0);
    g.translate(sx, sy);
    // No bulb goes on more than three times a second: five steps are one round, two once somebody has won.
    const chase = Math.floor(time * (t > q.roll && !won ? 14 : won ? 5.5 : 3));
    BULBS.forEach((b, i) => {
      if (b.y < 40 - sy) return; // behind the valance
      const on = calm.value || (won ? (i + chase) % 2 === 0 : (i + chase) % 5 < 2);
      g.fillStyle = INK; g.beginPath(); g.arc(b.x, b.y, 15, 0, 7); g.fill();
      g.fillStyle = on ? '#ffe96b' : '#a8505a'; g.beginPath(); g.arc(b.x, b.y, 10.5, 0, 7); g.fill();
    });

    g.restore();
    g.translate(sx, sy);

    const bye = night.bye === null ? -1 : t - night.bye;
    if (t < q.podium) prize(g, t, time);
    else if (bye < 1) {
      const feet = floor - top.h;
      g.save(); g.translate(cx + (960 - cx) * close, feet + (CLOSE.feet - feet) * close); g.scale(zoom, zoom); g.translate(-cx, -feet);
      podium(g, t, time);
      g.restore();
    }

    // the front curtain: opens at the start, dips between the prizes and the podium
    const shut = t < q.podium - 1 ? 1 - ease.inOutCubic(clamp((t - 0.7) / 1.3)) : t < q.podium ? ease.inOutCubic(clamp((t - q.podium + 0.62) / 0.6)) : 1 - ease.inOutCubic(clamp((t - q.podium - 0.25) / 0.9));
    // After the winner's moment it closes once more: the wall for the photos, and the cast steps in front of it.
    const slow = (from: number, sec: number) => (calm.value ? +(t >= from) : ease.inOutCubic(clamp((t - from) / sec)));
    // In calm mode there is no closing to see, so it is simply there when the first photo is.
    const wall = photos ? slow(calm.value ? q.album : q.album - 1, 0.9) : 0, end = night.bye === null ? 0 : slow(night.bye, 0.9), bow = q.album + photos * q.photo;
    curtain(g, wall || end || (calm.value ? 0 : shut), time, spill, wall ? ALBUM_SEAM : W / 2);
    // For the goodbye it hangs evenly again.
    if (wall && end) { g.save(); g.globalAlpha = end; curtain(g, 1, time, spill); g.restore(); }
    // Whoever says goodbye in the middle of the album does not wait for its end: the cast comes on then.
    if ((wall && t > bow) || end) cast(g, Math.max(wall ? t - bow : -1, bye), time, wall ? end : 1, bye);
    confetti.current.draw(g, dt, H + sy + 40);
  }, { w: W + 2 * sx, h: H + 2 * sy });

  /** One prize: silhouettes flick past, slow down and stop at whoever won it. */
  function prize(g: G, t: number, time: number) {
    const i = Math.floor((t - q.awards) / q.each), p = prizes[i];
    const x = 1300, y = 950;
    g.fillStyle = PHOSPHOR; g.globalAlpha = 0.16; g.beginPath(); g.moveTo(x - 60, -10 - sy); g.lineTo(x + 60, -10 - sy); g.lineTo(x + 330, y); g.lineTo(x - 330, y); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.fillStyle = INK; g.beginPath(); g.ellipse(x, y + 24, 262, 56, 0, 0, 7); g.fill();
    g.fillStyle = '#c79b00'; g.beginPath(); g.ellipse(x, y + 14, 254, 50, 0, 0, 7); g.fill();
    g.fillStyle = '#ffd60a'; g.beginPath(); g.ellipse(x, y, 254, 50, 0, 0, 7); g.fill();
    if (!p) return;
    const at = t - q.awards - i * q.each, winner = order.find((o) => o.id === p.pid)!;
    if (at < q.reveal) {
      // 14 steps with growing gaps; the last one is the winner. A calm picture changes four times instead of flickering.
      const last = calm.value ? 4 : 13, step = Math.min(last, Math.floor((last + 1) * (1 - (1 - clamp(at / (q.reveal - 0.35))) ** 1.9))), who = step === last ? winner : order[(step + i * 3) % order.length]!;
      paintChar(g, who.char, { x, y, h: 520, style: 'shadow', pose: 'think', t: 0.5 + step * 0.3, face: -1 });
      label(g, '?', x + 6, y - 230, { size: 210, color: '#ffd60a', outline: 26 });
      return;
    }
    const k = at - q.reveal;
    once(`prize${i}`, q.awards + i * q.each + q.reveal, t, () => { confetti.current.burst(x - 230, 800, [winner.color, '#ffd60a', PHOSPHOR], 45, 1.1); confetti.current.burst(x + 230, 800, [winner.color, '#ffd60a', PHOSPHOR], 45, 1.1); });
    const pop = calm.value ? 1 : 1 + 0.22 * Math.exp(-k * 7) * Math.cos(k * 22);
    paintChar(g, winner.char, { x, y, h: 540, color: winner.color, pose: p.id === 'wooden' ? 'shrug' : k < 1.5 ? 'cheer' : 'dance', mood: p.id === 'wooden' ? 'smug' : 'happy', t: time, squash: pop, face: -1 });
  }

  function podium(g: G, t: number, time: number) {
    const { steps, row, floor, w } = stage, at = [q.first, q.second, q.third], won = t >= q.first, tense = t > q.roll && !won;
    // The whole group steps aside when the final table comes in.
    const aside = ease.inOutCubic(clamp((t - q.table) / 0.9)), k = 1 - 0.27 * aside;
    g.save(); g.translate(-10 * aside, FLOOR * (1 - k)); g.scale(k, k);
    if (row.length) {
      // Raised by a head, so the row in front hides no number.
      const half = (steps.reduce((n, s) => n + s.spots.length, 0) * w) / 2 + 56;
      slab(g, 960 - half, floor + 2, half * 2, 66, [10, 10, 4, 4], '#b03a63', 8);
      g.fillStyle = '#7d1c46'; g.fillRect(960 - half + 4, floor + 30, half * 2 - 8, 34);
    }
    // The top step last, so nobody stands in front of a winner.
    for (const s of steps.slice().sort((a, b) => b.place - a.place)) {
      const shown = t - (at[s.place - 1] ?? 0), rise = ease.outBack(clamp((shown + 0.28) / 0.45)), h = 74 + (s.h - 74) * rise, top = floor - h, metal = METAL[s.place - 1]!, first = s.place === 1;
      if (shown < 0) {
        // Until it is their turn there are only as many blocks as people: nobody can count who shares what.
        for (const { x } of s.spots) {
          const bw = w - 16;
          g.fillStyle = INK; g.beginPath(); g.roundRect(x - bw / 2 - 8, top - 2, bw + 16, h + 26, 22); g.fill();
          slab(g, x - bw / 2, top, bw, h + 12, [18, 18, 6, 6], '#5a2150', 0);
          g.fillStyle = '#74306a'; g.beginPath(); g.roundRect(x - bw / 2, top, bw, 26, [18, 18, 0, 0]); g.fill();
          if (h < 120) label(g, '?', x, top + 52, { size: 46, color: '#c98bb8' });
        }
        continue;
      }
      const drop = clamp(shown / 0.34), l = shown - 0.34, x = s.x - s.w / 2;
      if (first) {
        g.save(); g.globalAlpha = 0.22; g.fillStyle = PHOSPHOR; g.beginPath(); g.moveTo(s.x - 60, -600 - sy); g.lineTo(s.x + 60, -600 - sy); g.lineTo(s.x + s.w / 2 + 70, top); g.lineTo(s.x - s.w / 2 - 70, top); g.closePath(); g.fill(); g.restore();
        const pop = calm.value ? 1 : ease.outBack(clamp(l / 0.4));
        if (pop > 0) for (const o of s.spots) star(g, o.x, top - s.tall * 0.47, s.tall * 0.8 * pop, o.p.color);
      }
      g.fillStyle = INK; g.beginPath(); g.roundRect(x - 8, top - 2, s.w + 16, h + 26, 22); g.fill();
      slab(g, x, top, s.w, h + 12, [18, 18, 6, 6], metal, 0);
      g.fillStyle = mix(metal, '#ffffff', 0.5); g.beginPath(); g.roundRect(x, top, s.w, 26, [18, 18, 0, 0]); g.fill();
      // One number for everybody who shares the step.
      const room = h - 96;
      if (room > 34) label(g, String(s.place), s.x, top + 92 + room / 2, { size: Math.min(200, room * 0.96), color: INK });
      for (const { p, i, x: px } of s.spots) {
        plate(g, p, px, top + 60, w - 28);
        const y = top + 4 - (calm.value ? 0 : (1 - drop * drop) * 760), squash = drop < 1 ? 1.1 : calm.value ? 1 : 1 - 0.3 * Math.exp(-l * 8) * Math.cos(l * 22);
        let pose: Pose = drop < 1 ? 'fall' : l < 0.14 ? 'land' : 'cheer', mood: Mood = 'happy';
        if (l > 2.4) { pose = first ? ((l + i) % 6 < 3.4 ? 'dance' : 'cheer') : won ? 'cheer' : 'idle'; mood = first ? 'love' : s.place === 2 && !won ? 'smug' : 'happy'; }
        paintChar(g, p.char, { x: px, y, h: s.tall, color: p.color, pose, mood, squash, t: time + i * 0.7, face: px > 960 ? -1 : 1 });
        // The crown comes a moment after its owner.
        const fall = clamp((l - 0.62) / 0.3);
        if (first && fall > 0) crown(g, px, y - s.tall - 2 - (calm.value ? 0 : (1 - fall * fall) * 260 + Math.exp(-(l - 0.92) * 9) * Math.abs(Math.sin((l - 0.92) * 13)) * (l > 0.92 ? 26 : 0)), s.tall * 0.36, 0.08);
      }
    }
    // Everybody else stands in front, in the light and with a name. Which place it was says the table.
    for (const { p, i, x } of row) {
      const arrive = calm.value ? 1 : ease.outBack(clamp((t - q.podium - 0.9 - (i - order.length + row.length) * 0.12) / 0.5));
      if (arrive <= 0) continue;
      g.fillStyle = 'rgb(23 18 43 / 0.35)'; g.beginPath(); g.ellipse(x, ROW, 58, 12, 0, 0, 7); g.fill();
      paintChar(g, p.char, { x, y: ROW + (1 - arrive) * 320, h: 150, color: p.color, pose: tense ? 'idle' : won ? (i % 2 ? 'dance' : 'cheer') : 'cheer', mood: tense ? 'shock' : 'happy', t: time + i * 0.6, face: x > 960 ? -1 : 1, look: { x: 0.5, y: tense ? -1 : 0 } });
      plate(g, p, x, ROW + 34 + (1 - arrive) * 320, Math.min(300, 1560 / row.length) - 12);
    }
    g.restore();
    const cheer = (id: string, when: number | null, place: number, n: number) => {
      const s = steps.find((o) => o.place === place);
      if (when !== null && s) once(id, when + 0.34, t, () => { for (const o of steps) if (o.place === place) confetti.current.burst(o.x, floor - o.h - 80, [...o.spots.map((v) => v.p.color), METAL[place - 1]!, PHOSPHOR], n, 0.85); });
    };
    cheer('p3', q.third, 3, 50); cheer('p2', q.second, 2, 60);
    const colors = steps.find((s) => s.place === 1)!.spots.map((o) => o.p.color);
    once('p1', q.first + 0.34, t, () => { for (const x of [180, 960, 1740]) confetti.current.burst(x, x === 960 ? 400 : 900, [...colors, ...BAR_COLORS], 90, 1.35); });
    // It snows while the winner is celebrated and then stops: photos and the table want to be looked at.
    if (won && t < q.table + 2 && night.bye === null) confetti.current.rain(1 / 60, [...colors, ...colors, '#ffd60a', PHOSPHOR], t < q.table ? 46 : 12, W, sx, sy);
  }

  /** Everybody in front of the curtain, the winners in the middle: left of the final table, or (`all` = 1) across the whole stage for the goodbye. */
  function cast(g: G, since: number, time: number, all: number, bye: number) {
    const n = order.length, shift = n % 2 ? 0 : 0.5, blend = (a: number, b: number) => a + (b - a) * all;
    const step = [Math.min(230, 1190 / n), Math.min(280, 1720 / n)] as const;
    order.map((p, i) => ({ p, i, slot: (i % 2 ? -1 : 1) * Math.ceil(i / 2) + shift })).reverse().forEach(({ p, i, slot }) => {
      const x = blend(690 + slot * step[0], 960 + slot * step[1]), arrive = calm.value ? 1 : ease.outBack(clamp((since - 0.5 - Math.abs(slot) * 0.09) / 0.5));
      if (arrive <= 0) return;
      // Between the photos and the note about them. Two lines of names need more room.
      const won = night.places[i] === 1, two = n > 6, h = blend(Math.min(180, step[0] * 1.15), two ? 208 : Math.min(228, step[1] * 1.15)) * (won ? 1.12 : 1), feet = blend(928, two ? 880 : 912), down = (1 - arrive) * 400;
      g.fillStyle = 'rgb(23 18 43 / 0.4)'; g.beginPath(); g.ellipse(x, feet, h * 0.32 * Math.min(1, arrive), 13 * Math.min(1, arrive), 0, 0, 7); g.fill();
      // Everybody waves for a while, then the evening comes to rest.
      const rest = bye > 7 + (i % 4) * 0.5;
      paintChar(g, p.char, { x, y: feet + down, h, color: p.color, pose: rest ? 'idle' : won && bye < 0 ? (since % 6 < 3.4 ? 'dance' : 'cheer') : 'cheer', mood: rest ? 'normal' : won ? 'love' : 'happy', t: time + i * 0.6, face: x > 960 ? -1 : 1 });
      // Close together the names take turns, one line up and one down.
      const turns = [n > 5, n > 6], low = Math.round(slot + 8) % 2 ? 42 : 0, max = (k: 0 | 1) => (turns[k] ? step[k] * 2 - 24 : step[k] - 12);
      plate(g, p, x, feet + 34 + blend(turns[0] ? low : 0, turns[1] ? low : 0) + down, blend(max(0), max(1)), 40);
    });
  }

  return <canvas ref={ref} class="tv-set" style={{ '--sx': sx, '--sy': sy }} aria-hidden="true" />;
}

/** Red velvet: two drapes that always frame the stage, and the front curtain closing by `shut`. */
function curtain(g: G, shut: number, time: number, { x: sx, y: sy }: Spill, seam = W / 2) {
  const bottom = H + sy, draw = (edge: number, dir: 1 | -1) => {
    const folds = 2 * Math.round((dir > 0 ? seam : W - seam) / 213) + 1, reach = edge, w = (reach + sx) / folds;
    for (let i = 0; i < folds; i++) {
      const x = dir > 0 ? i * w - sx : W + sx - (i + 1) * w;
      g.fillStyle = i % 2 ? '#b71f33' : '#d42a3c'; g.fillRect(x, -sy, w + 1, H + 2 * sy);
    }
    const x = dir > 0 ? reach : W - reach, sway = calm.value ? 0 : Math.sin(time * 1.3) * 3;
    g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(x, -sy); g.quadraticCurveTo(x + sway * dir, H / 2, x, bottom); g.stroke();
    g.strokeStyle = '#ffd60a'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - dir * 9, -sy); g.quadraticCurveTo(x + (sway - 9) * dir, H / 2, x - dir * 9, bottom); g.stroke();
  };
  draw(116 + shut * (seam - 110), 1); draw(116 + shut * (W - seam - 110), -1);
  // valance: scallops with a gold hem
  const w = 160, over = Math.ceil(sx / w), n = 12 + 2 * over;
  g.save(); g.translate(-over * w, -sy);
  g.lineWidth = 9;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.moveTo(i * w, -4); g.lineTo(i * w, 34); g.quadraticCurveTo(i * w + w / 2, 104, (i + 1) * w, 34); g.lineTo((i + 1) * w, -4); g.closePath();
    g.fillStyle = i % 2 ? '#d42a3c' : '#c02438'; g.fill();
    g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(i * w + 5, 24); g.quadraticCurveTo(i * w + w / 2, 88, (i + 1) * w - 5, 24); g.strokeStyle = '#ffd60a'; g.lineWidth = 6; g.stroke(); g.lineWidth = 9;
  }
  g.restore();
}
