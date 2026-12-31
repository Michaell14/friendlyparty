/**
 * The awards night: curtains, a roulette of silhouettes for every prize, then the podium. Self-contained: give it the
 * final order, the prizes and a clock in seconds since the finale started; it draws whatever belongs to that moment.
 */
import { useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { INK } from '@/engine/tag';
import { ease } from '@/shared/math';
import { type FinaleAward, type RoomPlayer } from '@/shared/protocol';
import { BAR_COLORS, calm, mix, nameOf, PHOSPHOR, useLoop } from '../lib';
import { Confetti, glyph, label, slab } from './draw';

/** When everything happens, in seconds since the start. Shared with the captions and the sounds. */
export interface Cues { awards: number; each: number; reveal: number; podium: number; third: number; second: number; roll: number; first: number; table: number }
export function cues(prizes: number): Cues {
  const awards = 3.4, each = 5.4, podium = awards + prizes * each;
  return { awards, each, reveal: 2.5, podium, third: podium + 2.6, second: podium + 6, roll: podium + 7.6, first: podium + 10.8, table: podium + 16.5 };
}

export interface FinaleStageProps { order: RoomPlayer[]; prizes: FinaleAward[]; clock: () => number; class?: string }

const W = 1920, H = 1080, FLOOR = 1000;
/** Pedestals for places 1, 2, 3: centre, width, height, character height. */
const PODIUM = [{ x: 960, w: 350, h: 372, tall: 330 }, { x: 606, w: 330, h: 262, tall: 268 }, { x: 1314, w: 330, h: 178, tall: 252 }];
const METAL = ['#ffd60a', '#dfe2f5', '#ff9d4d'];
/** Everyone else applauds from the wings, nearest first. */
const WINGS = [{ x: 340, y: 1034 }, { x: 1594, y: 1034 }, { x: 202, y: 1046 }, { x: 1730, y: 1046 }, { x: 270, y: 986 }];

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Back wall, floor and arch: painted twice (house lights down, house lights up), copied every frame. */
function paintSet(lit: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, dark = '#3a1030';
  g.fillStyle = dark; g.fillRect(0, 0, W, H);
  const bw = 1540 / 6;
  BAR_COLORS.forEach((b, i) => { g.fillStyle = lit ? mix(b, dark, 0.28) : mix(b, dark, 0.8); g.fillRect(190 + i * bw, 0, bw + 1, H); });
  g.fillStyle = INK; g.fillRect(0, 846, W, 8);
  g.fillStyle = '#7d1c46'; g.fillRect(0, 854, W, H);
  g.fillStyle = '#93254f'; g.beginPath(); g.ellipse(960, 1000, 900, 108, 0, 0, 7); g.fill();
  // proscenium: the arch the bulbs sit on
  g.strokeStyle = INK; g.lineWidth = 60; g.beginPath(); g.moveTo(190, 850); g.lineTo(190, 560); g.arc(960, 560, 770, Math.PI, 0); g.lineTo(1730, 850); g.stroke();
  g.strokeStyle = '#c8283f'; g.lineWidth = 46; g.stroke();
  return c;
}
const BULBS: { x: number; y: number }[] = [];
for (let y = 820; y > 570; y -= 64) BULBS.push({ x: 190, y });
for (let i = 0; i <= 38; i++) { const a = Math.PI + (i / 38) * Math.PI, y = 560 + Math.sin(a) * 770; if (y > 40) BULBS.push({ x: 960 + Math.cos(a) * 770, y }); }
for (let y = 628; y < 840; y += 64) BULBS.push({ x: 1730, y });

export function FinaleStage({ order, prizes, clock, class: cls = '' }: FinaleStageProps) {
  const set = useRef<{ dim: HTMLCanvasElement; lit: HTMLCanvasElement } | null>(null);
  const confetti = useRef(new Confetti()), fired = useRef(new Set<string>());
  const q = cues(prizes.length);
  const once = (id: string, at: number, t: number, fn: () => void) => { if (t >= at && !fired.current.has(id)) { fired.current.add(id); if (t < at + 1) fn(); } };

  const ref = useLoop((g, time, dt) => {
    const t = clock();
    set.current ??= { dim: paintSet(false), lit: paintSet(true) };
    const won = t >= q.first;
    g.drawImage(won ? set.current.lit : set.current.dim, 0, 0);
    const chase = Math.floor(time * (t > q.roll && !won ? 16 : won ? 7 : 3));
    BULBS.forEach((b, i) => {
      const on = calm.value || (won ? (i + chase) % 2 === 0 : (i + chase) % 5 < 2);
      g.fillStyle = INK; g.beginPath(); g.arc(b.x, b.y, 15, 0, 7); g.fill();
      g.fillStyle = on ? '#ffe96b' : '#a8505a'; g.beginPath(); g.arc(b.x, b.y, 10.5, 0, 7); g.fill();
    });

    if (t < q.podium) prize(g, t, time);
    else podium(g, t, time);

    // the front curtain: opens at the start, dips between the prizes and the podium
    const shut = t < q.podium - 1 ? 1 - ease.inOutCubic(clamp((t - 0.7) / 1.3)) : t < q.podium ? ease.inOutCubic(clamp((t - q.podium + 0.62) / 0.6)) : 1 - ease.inOutCubic(clamp((t - q.podium - 0.25) / 0.9));
    curtain(g, calm.value ? 0 : shut, time);
    confetti.current.draw(g, dt, H + 40);
  }, { w: W, h: H });

  /** One prize: silhouettes flick past, slow down and stop at whoever won it. */
  function prize(g: CanvasRenderingContext2D, t: number, time: number) {
    const i = Math.floor((t - q.awards) / q.each), p = prizes[i];
    const x = 1300, y = 950;
    g.fillStyle = PHOSPHOR; g.globalAlpha = 0.16; g.beginPath(); g.moveTo(x - 60, -10); g.lineTo(x + 60, -10); g.lineTo(x + 330, y); g.lineTo(x - 330, y); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.fillStyle = INK; g.beginPath(); g.ellipse(x, y + 24, 262, 56, 0, 0, 7); g.fill();
    g.fillStyle = '#c79b00'; g.beginPath(); g.ellipse(x, y + 14, 254, 50, 0, 0, 7); g.fill();
    g.fillStyle = '#ffd60a'; g.beginPath(); g.ellipse(x, y, 254, 50, 0, 0, 7); g.fill();
    if (!p) return;
    const at = t - q.awards - i * q.each, winner = order.find((o) => o.id === p.pid)!;
    if (at < q.reveal) {
      // 14 steps with growing gaps; the last one is the winner
      const step = Math.min(13, Math.floor(14 * (1 - (1 - clamp(at / (q.reveal - 0.35))) ** 1.9))), who = step === 13 ? winner : order[(step + i * 3) % order.length]!;
      paintChar(g, who.char, { x, y, h: 520, style: 'shadow', pose: 'think', t: 0.5 + step * 0.3, face: -1 });
      label(g, '?', x + 6, y - 230, { size: 210, color: '#ffd60a', outline: 26 });
      return;
    }
    const k = at - q.reveal;
    once(`prize${i}`, q.awards + i * q.each + q.reveal, t, () => { confetti.current.burst(x - 230, 800, [winner.color, '#ffd60a', PHOSPHOR], 45, 1.1); confetti.current.burst(x + 230, 800, [winner.color, '#ffd60a', PHOSPHOR], 45, 1.1); });
    const pop = calm.value ? 1 : 1 + 0.22 * Math.exp(-k * 7) * Math.cos(k * 22);
    paintChar(g, winner.char, { x, y, h: 540, color: winner.color, pose: p.id === 'wooden' ? 'shrug' : k < 1.5 ? 'cheer' : 'dance', mood: p.id === 'wooden' ? 'smug' : 'happy', t: time, squash: pop, face: -1 });
  }

  function podium(g: CanvasRenderingContext2D, t: number, time: number) {
    // The whole group steps aside when the final table comes in.
    const aside = ease.inOutCubic(clamp((t - q.table) / 0.9)), k = 1 - 0.27 * aside;
    g.save(); g.translate(-10 * aside, FLOOR * (1 - k)); g.scale(k, k);
    const at = [q.first, q.second, q.third];
    for (const i of [2, 1, 0]) {
      const p = order[i], s = PODIUM[i]!;
      if (!p) continue;
      const shown = t - at[i]!, rise = ease.outBack(clamp((t - at[i]! + 0.28) / 0.45)), h = 74 + (s.h - 74) * rise, top = FLOOR - h, x = s.x - s.w / 2;
      g.fillStyle = INK; g.beginPath(); g.roundRect(x - 8, top - 2, s.w + 16, h + 26, 22); g.fill();
      slab(g, x, top, s.w, h + 12, [18, 18, 6, 6], shown >= 0 ? METAL[i]! : '#5a2150', 0);
      g.fillStyle = shown >= 0 ? mix(METAL[i]!, '#ffffff', 0.5) : '#74306a'; g.beginPath(); g.roundRect(x, top, s.w, 26, [18, 18, 0, 0]); g.fill();
      if (h > 120) label(g, String(i + 1), s.x, top + 26 + (h - 100) / 2 + (i ? 0 : 4), { size: Math.min(210, h * 0.62), color: INK });
      if (shown < 0) { if (h < 120) label(g, '?', s.x, top + 52, { size: 46, color: '#c98bb8' }); continue; }
      // the name sits on the pedestal's foot
      g.fillStyle = INK; g.beginPath(); g.roundRect(x, FLOOR - 50, s.w, 62, [0, 0, 6, 6]); g.fill();
      label(g, nameOf(p), s.x + 20, FLOOR - 18, { size: 40, max: s.w - 100, font: 'text', color: PHOSPHOR });
      const nw = Math.min(s.w - 100, g.measureText(nameOf(p)).width);
      glyph(g, p.shape, s.x - nw / 2 - 8, FLOOR - 19, 16, p.color);
      if (i === 0) {
        g.save(); g.globalAlpha = 0.22; g.fillStyle = PHOSPHOR; g.beginPath(); g.moveTo(s.x - 60, -300); g.lineTo(s.x + 60, -300); g.lineTo(s.x + 240, top); g.lineTo(s.x - 240, top); g.closePath(); g.fill(); g.restore();
      }
      const drop = clamp(shown / 0.34), y = top + 4 - (calm.value ? 0 : (1 - drop * drop) * 760), l = shown - 0.34;
      const squash = drop < 1 ? 1.1 : calm.value ? 1 : 1 - 0.3 * Math.exp(-l * 8) * Math.cos(l * 22);
      let pose: Pose = drop < 1 ? 'fall' : l < 0.14 ? 'land' : 'cheer', mood: Mood = 'happy';
      if (l > 2.4) { pose = i === 0 ? (l % 6 < 3.4 ? 'dance' : 'cheer') : won(t) ? 'cheer' : 'idle'; mood = i === 0 ? 'love' : i === 1 && !won(t) ? 'smug' : 'happy'; }
      paintChar(g, p.char, { x: s.x, y, h: s.tall, color: p.color, pose, mood, squash, t: time + i * 0.7, face: i === 2 ? -1 : 1 });
    }
    // furthest back first
    for (const { p, s, i } of order.slice(3).map((p, i) => ({ p, s: WINGS[i]!, i })).sort((a, b) => a.s.y - b.s.y)) {
      const side = s.x < 960 ? 1 : -1, arrive = ease.outBack(clamp((t - q.podium - 0.9 - i * 0.12) / 0.5));
      if (arrive <= 0) continue;
      g.fillStyle = 'rgb(23 18 43 / 0.35)'; g.beginPath(); g.ellipse(s.x, s.y, 62, 13, 0, 0, 7); g.fill();
      const x = s.x - side * (1 - arrive) * 420, tense = t > q.roll && t < q.first;
      paintChar(g, p.char, { x, y: s.y, h: 196, color: p.color, pose: tense ? 'idle' : won(t) ? 'dance' : 'cheer', mood: tense ? 'shock' : 'happy', t: time + i * 0.6, face: side, look: { x: 1, y: -0.4 } });
    }
    g.restore();
    once('p3', q.third + 0.34, t, () => confetti.current.burst(PODIUM[2]!.x, 620, [order[2]!.color, METAL[2]!, PHOSPHOR], 50, 0.8));
    once('p2', q.second + 0.34, t, () => confetti.current.burst(PODIUM[1]!.x, 560, [order[1]!.color, METAL[1]!, PHOSPHOR], 60, 0.9));
    once('p1', q.first + 0.34, t, () => { for (const x of [180, 960, 1740]) confetti.current.burst(x, x === 960 ? 400 : 900, [order[0]!.color, ...BAR_COLORS], 90, 1.35); });
    if (won(t)) confetti.current.rain(1 / 60, [order[0]!.color, order[0]!.color, '#ffd60a', PHOSPHOR], t < q.table ? 46 : 12, W);
  }
  const won = (t: number) => t >= q.first;

  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}

/** Red velvet: two drapes that always frame the stage, and the front curtain closing by `shut`. */
function curtain(g: CanvasRenderingContext2D, shut: number, time: number) {
  const draw = (edge: number, dir: 1 | -1) => {
    const folds = 9, reach = edge, w = reach / folds;
    for (let i = 0; i < folds; i++) {
      const x = dir > 0 ? i * w : W - (i + 1) * w;
      g.fillStyle = i % 2 ? '#b71f33' : '#d42a3c'; g.fillRect(x, 0, w + 1, H);
    }
    const x = dir > 0 ? reach : W - reach, sway = calm.value ? 0 : Math.sin(time * 1.3) * 3;
    g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + sway * dir, H / 2, x, H); g.stroke();
    g.strokeStyle = '#ffd60a'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - dir * 9, 0); g.quadraticCurveTo(x + (sway - 9) * dir, H / 2, x - dir * 9, H); g.stroke();
  };
  const edge = 116 + shut * 850;
  draw(edge, 1); draw(edge, -1);
  // valance: scallops with a gold hem
  const n = 12, w = W / n;
  g.lineWidth = 9;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.moveTo(i * w, -4); g.lineTo(i * w, 34); g.quadraticCurveTo(i * w + w / 2, 104, (i + 1) * w, 34); g.lineTo((i + 1) * w, -4); g.closePath();
    g.fillStyle = i % 2 ? '#d42a3c' : '#c02438'; g.fill();
    g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(i * w + 5, 24); g.quadraticCurveTo(i * w + w / 2, 88, (i + 1) * w - 5, 24); g.strokeStyle = '#ffd60a'; g.lineWidth = 6; g.stroke(); g.lineWidth = 9;
  }
}
