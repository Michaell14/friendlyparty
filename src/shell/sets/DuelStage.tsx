/**
 * Split or Steal: two armchairs, one pot, and a studio audience that has opinions. What you see depends only on the state and
 * the clock, so a television that is switched on in the middle joins in at the right moment.
 */
import { useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { ease } from '@/shared/math';
import { DUEL_CUES } from '@/shared/night';
import type { RoomPlayer } from '@/shared/protocol';
import type { Duel, DuelChoice } from '@/shared/surprises';
import { calm, during, INK, mix, PHOSPHOR, useLoop } from '../lib';
import { Confetti, label, slab } from './draw';

type G = CanvasRenderingContext2D;
const W = 1920, H = 1080;
export const SEATS = [330, 1590] as const;
const FLOOR = 856, CHAIR_H = 330, POT = { x: 960, top: 676 }, CARDS = [664, 1256] as const, CARD_Y = 604, CW = 214, CH = 290;
const GREEN = '#35d07f', RED = '#ff4438', GOLD = '#ffd60a';

export type Ending = 'split' | 'steal' | 'both';
export const endingOf = (d: Duel): Ending | null => {
  if (!d.outcome) return null;
  const n = d.pids.filter((id) => d.outcome!.choices[id] === 'steal').length;
  return n === 2 ? 'both' : n ? 'steal' : 'split';
};
/** The honest one shows first: it hurts more that way. */
export const firstCard = (d: Duel): 0 | 1 => (d.outcome && d.outcome.choices[d.pids[0]] === 'steal' && d.outcome.choices[d.pids[1]] === 'split' ? 1 : 0);

/* ------------------------------------------------------------------ furniture */

function chair(g: G, x: number, color: string, part: 'back' | 'front') {
  const main = mix(color, INK, 0.42), light = mix(color, INK, 0.24), y = FLOOR;
  g.lineJoin = 'round';
  if (part === 'back') {
    g.fillStyle = INK; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x, y + 8, 250, 30, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    for (const s of [-1, 1]) slab(g, x + s * 150 - 17, y - 34, 34, 42, 8, GOLD, 8);
    // a back like a clam shell, because this is television
    g.beginPath(); g.moveTo(x - 168, y - 90); g.lineTo(x - 188, y - 330); g.quadraticCurveTo(x - 196, y - 452, x - 78, y - 452); g.quadraticCurveTo(x, y - 496, x + 78, y - 452); g.quadraticCurveTo(x + 196, y - 452, x + 188, y - 330); g.lineTo(x + 168, y - 90); g.closePath();
    g.fillStyle = main; g.fill(); g.strokeStyle = INK; g.lineWidth = 10; g.stroke();
    g.strokeStyle = light; g.lineWidth = 9; g.lineCap = 'round';
    for (const [a, b] of [[0, 0], [-62, -96], [62, 96]] as const) { g.beginPath(); g.moveTo(x + a, y - 130); g.lineTo(x + b, y - (a ? 396 : 424)); g.stroke(); }
    slab(g, x - 146, y - 142, 292, 96, 34, light, 10);
  } else {
    slab(g, x - 158, y - 92, 316, 70, 20, main, 10);
    for (const s of [-1, 1]) {
      slab(g, x + s * 178 - 44, y - 214, 88, 206, [44, 44, 18, 18], main, 10);
      g.fillStyle = light; g.beginPath(); g.arc(x + s * 178, y - 168, 22, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke();
    }
  }
}

function coin(g: G, x: number, y: number, r = 40, turn = 1) {
  g.save(); g.translate(x, y); g.scale(Math.max(0.12, Math.abs(turn)), 1);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = GOLD; g.fill(); g.strokeStyle = INK; g.lineWidth = r * 0.2; g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.66, 0, 7); g.strokeStyle = '#e89a00'; g.lineWidth = r * 0.12; g.stroke();
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? 0.2 : 0.45); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = INK; g.fill();
  g.restore();
}
/** Where the six coins lie: three, two, one. */
const PILE = [[-74, 0], [0, 0], [74, 0], [-37, -62], [37, -62], [0, -124]].map(([x, y]) => [POT.x + x!, POT.top - 44 + y!] as const);

function pedestal(g: G, digits: string, hot: boolean) {
  const { x, top } = POT;
  g.fillStyle = INK; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x, FLOOR + 8, 190, 24, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  g.beginPath(); g.moveTo(x - 104, top + 20); g.lineTo(x + 104, top + 20); g.lineTo(x + 126, FLOOR); g.lineTo(x - 126, FLOOR); g.closePath(); g.fillStyle = '#6d4bd8'; g.fill(); g.strokeStyle = INK; g.lineWidth = 10; g.lineJoin = 'round'; g.stroke();
  slab(g, x - 142, top - 6, 284, 34, 17, GOLD, 9);
  slab(g, x - 82, top + 52, 164, 104, 20, INK, 0);
  if (digits) label(g, digits, x, top + 108, { size: 88, color: hot ? '#ff7a6b' : '#8ff6ff', max: 140 });
}
function dome(g: G, dy = 0) {
  const { x, top } = POT;
  g.save(); g.translate(0, dy);
  g.beginPath(); g.moveTo(x - 128, top - 8); g.lineTo(x - 128, top - 120); g.bezierCurveTo(x - 128, top - 270, x + 128, top - 270, x + 128, top - 120); g.lineTo(x + 128, top - 8); g.closePath();
  g.fillStyle = 'rgba(246,247,255,.16)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 15; g.lineJoin = 'round'; g.stroke(); g.strokeStyle = '#c9f7ff'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = 'rgba(246,247,255,.8)'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 102, top - 60); g.lineTo(x - 102, top - 122); g.quadraticCurveTo(x - 98, top - 172, x - 66, top - 194); g.stroke();
  slab(g, x - 17, top - 262, 34, 34, 17, GOLD, 8);
  g.restore();
}

/* ------------------------------------------------------------------ cards */

function half(g: G, x: number, y: number, s: 1 | -1) {
  g.save(); g.translate(x, y); g.rotate(s * 0.14);
  g.beginPath(); g.arc(0, 0, 50, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5); g.lineTo(s * 12, 24); g.lineTo(s * -6, 4); g.lineTo(s * 12, -20); g.closePath();
  g.fillStyle = GOLD; g.fill(); g.strokeStyle = INK; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke();
  g.restore();
}
function mask(g: G, x: number, y: number) {
  g.fillStyle = INK; g.beginPath(); g.moveTo(x - 82, y - 24); g.quadraticCurveTo(x, y - 48, x + 82, y - 24); g.quadraticCurveTo(x + 92, y + 34, x + 44, y + 40); g.quadraticCurveTo(x + 18, y + 40, x, y + 12); g.quadraticCurveTo(x - 18, y + 40, x - 44, y + 40); g.quadraticCurveTo(x - 92, y + 34, x - 82, y - 24); g.fill();
  g.fillStyle = PHOSPHOR; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 40, y + 2, 22, 13, s * -0.2, 0, 7); g.fill(); }
  g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 40 + 7, y + 2, 7, 0, 7); g.fill(); }
}
/** `turn`: 0 shows the back, 1 the face. */
function card(g: G, x: number, y: number, rot: number, turn: number, choice: DuelChoice | null, k = 1) {
  const face = turn >= 0.5 && choice, w = CW, h = CH;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k * Math.max(0.03, Math.abs(Math.cos(turn * Math.PI))), k * (1 + Math.sin(turn * Math.PI) * 0.1));
  slab(g, -w / 2, -h / 2, w, h, 26, PHOSPHOR, 10);
  g.beginPath(); g.roundRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 16); g.fillStyle = face ? (choice === 'split' ? GREEN : RED) : '#3d5bff'; g.fill();
  if (!face) {
    g.save(); g.clip(); g.strokeStyle = '#2f47dc'; g.lineWidth = 16; g.beginPath(); for (let i = -6; i < 7; i++) { g.moveTo(i * 44 - 160, -160); g.lineTo(i * 44 + 160, 160); } g.stroke(); g.restore();
    label(g, '?', 0, 6, { size: 170, color: GOLD, outline: 18 });
  } else {
    if (choice === 'split') { half(g, -14, -42, -1); half(g, 14, -42, 1); } else mask(g, 0, -40);
    label(g, choice === 'split' ? 'Split' : 'Steal', 0, 74, { size: 74, color: INK, max: w - 40 });
  }
  g.restore();
}

/* ------------------------------------------------------------------ weather and management */

function cloud(g: G, x: number, y: number, t: number) {
  g.strokeStyle = '#7cc4ff'; g.lineWidth = 8; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const f = calm.value ? (i * 0.37) % 1 : (t * 1.5 + i * 0.37) % 1, dx = ((i * 53) % 210) - 105; g.globalAlpha = 1 - f * 0.8; g.beginPath(); g.moveTo(x + dx, y + 30 + f * 170); g.lineTo(x + dx - 5, y + 54 + f * 170); g.stroke(); }
  g.globalAlpha = 1;
  const blobs = [[-84, 6, 48], [-34, -26, 58], [34, -30, 62], [88, 4, 46], [0, 16, 60]] as const;
  g.fillStyle = INK; for (const [a, b, r] of blobs) { g.beginPath(); g.arc(x + a, y + b, r + 9, 0, 7); g.fill(); }
  g.fillStyle = '#8a86b0'; for (const [a, b, r] of blobs) { g.beginPath(); g.arc(x + a, y + b, r, 0, 7); g.fill(); }
}
/** A sleeve everybody knows by now. `k`: 0 out of sight, 1 on the pot. */
function sleeve(g: G, k: number, y: number) {
  const hx = POT.x + (1 - k) * 1150, hy = y - (1 - k) * 420, sx = hx + 1010, sy = hy - 390, a = Math.atan2(hy - sy, hx - sx);
  g.lineCap = 'butt'; g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 142; g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx + 92, hy - 36); g.stroke();
  g.strokeStyle = '#f01c86'; g.lineWidth = 122; g.stroke();
  g.save(); g.translate(hx + 92, hy - 36); g.rotate(a + Math.PI);
  for (let i = 0; i < 26; i++) { const px = 40 + ((i * 97) % 940), py = ((i * 41) % 96) - 48; g.fillStyle = i % 3 ? '#ff7cc0' : '#ffd1ea'; g.beginPath(); g.moveTo(px, py - 11); g.lineTo(px + 7, py); g.lineTo(px, py + 11); g.lineTo(px - 7, py); g.fill(); }
  slab(g, -22, -76, 48, 152, 14, PHOSPHOR, 10);
  g.restore();
  // the glove, closed around the knob on top of the glass
  g.fillStyle = '#ffc42b'; g.strokeStyle = INK; g.lineWidth = 10;
  g.beginPath(); g.moveTo(hx + 88, hy - 92); g.quadraticCurveTo(hx + 10, hy - 98, hx - 34, hy - 56); g.quadraticCurveTo(hx - 66, hy - 16, hx - 44, hy + 20); g.quadraticCurveTo(hx - 26, hy + 30, hx - 14, hy + 8); g.quadraticCurveTo(hx - 10, hy + 40, hx + 14, hy + 34); g.quadraticCurveTo(hx + 28, hy + 30, hx + 28, hy + 8); g.quadraticCurveTo(hx + 44, hy + 34, hx + 64, hy + 20); g.quadraticCurveTo(hx + 76, hy + 6, hx + 68, hy - 6); g.lineTo(hx + 104, hy + 18); g.closePath(); g.fill(); g.stroke();
}

/* ------------------------------------------------------------------ the scene */

export interface DuelStageProps {
  d: Duel; pair: [RoomPlayer, RoomPlayer]; crowd: RoomPlayer[];
  /** Seconds since the scene began. */ clock: () => number;
  /** Seconds since the outcome; negative or NaN before there is one. */ told: () => number;
  /** Seconds left to talk. */ left: () => number;
  /** How far the studio goes on beside and above the frame, see useSpill. */ spill: { x: number; y: number };
}
/** Where the others sit, seen from behind along the lower edge. */
export const rows = (n: number) => { const gap = Math.min(178, 1000 / Math.max(1, n)); return Array.from({ length: n }, (_, i) => 960 + (i - (n - 1) / 2) * gap); };

export function DuelStage({ d, pair, crowd, clock, told, left, spill: { x: sx, y: sy } }: DuelStageProps) {
  const party = useRef(new Confetti()), dark = useRef(d.outcome || d.decided.length > 1 ? 1 : 0), laid = useRef<[number, number]>([NaN, NaN]), burst = useRef(false);
  const end = endingOf(d), first = firstCard(d), xs = rows(crowd.length);
  const ref = useLoop((g, _t, dt) => {
    g.translate(sx, sy);
    const t = clock(), o = d.outcome ? told() : -1, still = calm.value, { first: c1, second: c2, money } = DUEL_CUES, m = d.outcome ? o - money : -1;
    const hush = d.outcome ? o < c2 + 0.25 : d.decided.length > 1;
    dark.current = still ? Number(hush) : Math.max(0, Math.min(1, dark.current + (hush ? dt : -dt) * 3.2));

    // Floor and two pools of light.
    g.fillStyle = '#5c2773'; g.fillRect(-sx, FLOOR - 62, W + 2 * sx, H);
    g.fillStyle = '#34104a'; g.fillRect(-sx, FLOOR - 62, W + 2 * sx, 10);
    const top = Math.max(18, 91 - sy * 0.267);
    for (const [i, x] of SEATS.entries()) {
      const k = still ? 1 : ease.outCubic(during(t, 0.1 + i * 0.14, 0.5));
      g.globalAlpha = 0.2 * k; g.fillStyle = '#ffe9a8'; g.beginPath(); g.moveTo(x - top, -sy); g.lineTo(x + top, -sy); g.lineTo(x + 320, FLOOR); g.lineTo(x - 320, FLOOR); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(x, FLOOR, 320, 46, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    }

    // The two of them.
    const front: (() => void)[] = [];
    pair.forEach((p, i) => {
      const side = i ? -1 : 1, slide = still ? 0 : 1 - ease.outBack(during(t, 0.3 + i * 0.14, 0.5)), x = SEATS[i]! - side * slide * 620, chose = d.decided.includes(p.id), mine = d.outcome?.choices[p.id];
      chair(g, x, p.color, 'back');
      let pose: Pose = 'sit', mood: Mood = chose ? 'smug' : Math.floor(t / 3.2 + i * 0.5) % 2 ? 'normal' : 'focus', cx = x, cy = FLOOR - 112, up = false;
      if (d.outcome) {
        // Between the two cards the honest one still believes in people, and the other face must not give anything away.
        mood = o < c1 ? 'focus' : o < c2 ? (i !== first ? 'focus' : mine === 'split' ? 'happy' : 'smug') : end === 'split' ? 'happy' : end === 'both' ? 'shock' : mine === 'steal' ? 'smug' : 'shock';
        if (m > 0 && end === 'split') {
          up = true; const k = ease.inOutCubic(during(m, 0.1 + i * 0.1, 0.7)), run = k > 0 && k < 1;
          cx = x + (960 - side * 214 - x) * k; cy = FLOOR - 112 * (1 - k) + 44 * k - Math.abs(Math.sin(k * Math.PI * 3)) * 60; pose = run ? 'run' : 'cheer'; mood = 'happy';
          if (!run && !still) cy -= Math.abs(Math.sin((t + i * 0.18) * 5.4)) * 26;
        } else if (m > 0 && end === 'both') {
          up = true; const k = ease.outCubic(during(m, 0, 0.3)); cx = x + side * 92 * k; cy = FLOOR - 112 * (1 - k) + 34 * k; pose = m < 1.5 ? 'point' : 'shrug'; mood = m < 1.5 ? 'angry' : 'sad';
        } else if (m > 0 && mine === 'steal') {
          up = true; const k = ease.inOutCubic(during(m, 0.1, 0.8)), run = k > 0 && k < 1;
          cx = x + (960 - x) * k + (k === 1 && !still ? Math.sin(t * 4.2) * 46 : 0); cy = FLOOR - 112 * (1 - k) + 54 * k - Math.abs(Math.sin(k * Math.PI * 3)) * 60; pose = run ? 'run' : 'carry'; mood = 'smug';
        } else if (m > 0) { mood = 'sad'; }
      }
      const paint = () => paintChar(g, p.char, { x: cx, y: cy, h: CHAIR_H, color: p.color, pose, mood, t: still ? 0.4 : t + i * 0.9, face: side });
      if (up) { chair(g, x, p.color, 'front'); front.push(paint); } else { paint(); chair(g, x, p.color, 'front'); }
      if (m > 0 && end === 'steal' && mine === 'split') { const k = ease.outBack(during(m, 0.5, 0.5)); if (k > 0) front.push(() => cloud(g, x - side * (28 + (1 - k) * 700), 326, t)); }
    });

    // The pot, and where it goes.
    const secs = Math.ceil(left()), dy = still ? 0 : -(1 - ease.outBounce(during(t, 0.55, 0.6))) * 900;
    const grab = end === 'both' ? during(m, 0.25, 0.55) : 0, gone = end === 'both' ? during(m, 1.05, 0.6) : 0;
    pedestal(g, d.outcome || d.decided.length > 1 ? '' : String(Math.max(0, secs)), secs < 6);
    const lift = -ease.inCubic(gone) * 700, away = ease.inCubic(gone);
    PILE.forEach(([px, py], i) => {
      const go = m > 0 && end !== 'both' ? ease.inOutCubic(during(m, 0.35 + i * 0.07, 0.6)) : 0;
      let x = px + away * 1300, y = py + dy + lift * 0.5;
      if (go > 0) {
        // To the one who stole them, or three each: a pile over the owner's head, who is moving about underneath.
        const who = end === 'split' ? i % 2 : 0, n = end === 'split' ? Math.floor(i / 2) : i, [lx, ly] = end === 'split' ? [[-40, 0], [40, 0], [0, -64]][n]! : [(PILE[n]![0] - POT.x) * 1.06, PILE[n]![1] - POT.top + 44];
        const tx = lx! + (end === 'split' ? 960 + (who ? 1 : -1) * 214 : 960 + (still ? 0 : Math.sin(t * 4.2) * 46)), ty = ly! + (end === 'split' ? 494 : 540) + (still ? 0 : Math.sin(t * 6 + n * 0.5) * 7);
        x += (tx - x) * go; y += (ty - y) * go - Math.sin(go * Math.PI) * 120;
      }
      const draw = () => coin(g, x, y, 40, go > 0 && go < 1 ? Math.cos(go * 9) : 1);
      if (go > 0) front.push(draw); else draw();
    });
    const glass = m > 0 && end !== 'both' ? during(m, 0, 0.35) : 0;
    if (glass < 1) { g.globalAlpha = 1 - glass; g.save(); g.translate(away * 1300, lift * 0.5); dome(g, dy - glass * 260); g.restore(); g.globalAlpha = 1; }

    // The audience never sits still.
    crowd.forEach((p, i) => {
      const loud = m > 0 || (!hush && Math.sin(t * 1.3 + i * 2.1) > 0.35), hop = still || !loud ? 0 : Math.abs(Math.sin(t * 6 + i)) * 14;
      paintChar(g, p.char, { x: xs[i]!, y: 1196 - hop, h: 236, view: 'back', style: 'shadow', color: p.color, pose: loud ? 'cheer' : 'idle', t: still ? 0.3 : t + i * 0.63 });
    });

    // Only the cards stay lit while they turn.
    if (dark.current > 0.01) { g.fillStyle = `rgba(23,18,43,${0.66 * dark.current})`; g.fillRect(-sx, -sy, W + 2 * sx, H + 2 * sy); }
    pair.forEach((p, i) => {
      const at = i === first ? c1 : c2, x = CARDS[i]!, tilt = i ? 0.07 : -0.07;
      if (!d.decided.includes(p.id) && !d.outcome) {
        if (t < 1.2 && !still) return;
        g.globalAlpha = 0.5; g.setLineDash([22, 18]); g.strokeStyle = PHOSPHOR; g.lineWidth = 6; g.save(); g.translate(x, CARD_Y); g.rotate(tilt); g.beginPath(); g.roundRect(-CW / 2, -CH / 2, CW, CH, 26); g.stroke(); g.restore(); g.setLineDash([]); g.globalAlpha = 1;
        return;
      }
      if (Number.isNaN(laid.current[i])) laid.current[i] = t < 1 || d.outcome ? -9 : t;
      const land = still ? 1 : ease.outBack(Math.min(1, (t - laid.current[i]!) / 0.35)), turn = d.outcome ? (still ? Number(o >= at) : ease.inOutCubic(during(o, at - 0.12, 0.42))) : 0;
      // Right before it turns, a card gets nervous.
      const nerves = d.outcome && !still && o > at - 0.8 && o < at ? Math.sin(o * 46) * 0.035 : 0;
      // Afterwards they make room: the money is the picture now.
      const out = m > 0 ? ease.inOutCubic(during(m, 0, 0.45)) : 0, home = SEATS[i]! + (i ? -1 : 1) * 222;
      card(g, x + (SEATS[i]! - x) * (1 - land) + (home - x) * out, CARD_Y + (1 - land) * 120 - out * 238, tilt + nerves, turn, d.outcome?.choices[p.id] ?? null, (0.5 + 0.5 * land) * (1 + (d.outcome && o > at - 0.5 && o < at + 0.7 ? 0.14 : 0)) * (1 - out * 0.3));
    });
    for (const f of front) f();
    if (end === 'both' && grab > 0 && gone < 1) { g.save(); g.translate(away * 1300, lift * 0.5); sleeve(g, ease.outCubic(grab), POT.top - 236); g.restore(); }
    if (!burst.current && m > 0.6) { burst.current = true; if (m < 1.4 && end === 'split') for (const x of [560, 960, 1360]) party.current.burst(x, 700, [pair[0].color, pair[1].color, GOLD, PHOSPHOR], 54, 1.25); }
    party.current.draw(g, dt, H + sy);
  }, { w: W + 2 * sx, h: H + 2 * sy });
  return <canvas ref={ref} class="tv-set" style={{ '--sx': sx, '--sy': sy }} aria-hidden="true" />;
}
