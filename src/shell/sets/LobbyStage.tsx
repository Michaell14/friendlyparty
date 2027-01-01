/**
 * The studio before the show: a row of televisions, one per seat. A seat that is taken switches its set on in the player's
 * colour and somebody climbs out of it. Self-contained: give it players and the line-up, it handles arrivals, costume
 * changes, solos and exits. Names are laid over it by the lobby, using the same line-up.
 */
import { useEffect, useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { onStream } from '@/engine/net';
import { shapePath } from '@/engine/tag';
import { PLAYER_COLORS, type RoomPlayer } from '@/shared/protocol';
import { clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { calm, INK, mix, useLoop, useSpill } from '../lib';
import { setHeight, STAGE, type LineUp } from './lineup';

export interface LobbyStageProps { players: RoomPlayer[]; line: LineUp; class?: string }

const SWITCH = 0.24, CLIMB = 0.3, POOF = 0.45, SLIDE = 0.32, HOP = 0.7;
interface Actor { p: RoomPlayer; since: number; entered: number; swap: number; gone: number; landed: boolean; old: string; hop: number }
interface Tube { x: number; w: number; from: { x: number; w: number }; to: { x: number; w: number }; at: number; born: number }

export function LobbyStage({ players, line, class: cls = '' }: LobbyStageProps) {
  const actors = useRef(new Map<Pid, Actor>()), sets = useRef(new Map<number, Tube>());
  const first = useRef(true), clapped = useRef<Pid[]>([]);
  // Whoever sends a reaction jumps: waiting people find out that their phone does something.
  useEffect(() => onStream((m) => { if (m.t === 'react') clapped.current.push(m.pid); }), []);

  // A browser window is often wider than a television, and the floor goes on to its edges.
  const { ref: room, x: side } = useSpill<HTMLCanvasElement>();
  // The loop's own time starts again with every new size; people who climbed out of their sets stay out.
  const opened = useRef(performance.now());

  const ref = useLoop((g) => {
    const t = (performance.now() - opened.current) / 1000, list = actors.current, row = sets.current, still = calm.value, was = first.current;
    g.translate(side, -STAGE.top);
    for (const p of players) {
      const a = list.get(p.id);
      // People who are already here when the lobby opens (coming back from a party) are simply standing there.
      if (!a) list.set(p.id, { p, since: was ? t - 9 : t + 0.1, entered: p.entered ? (was ? t - 9 : t + 0.6) : 0, swap: -9, gone: 0, landed: was, old: p.char, hop: -9 });
      else {
        if (a.p.char !== p.char) { a.old = a.p.char; a.swap = t; }
        if (p.entered && !a.entered) a.entered = t;
        a.p = p; a.gone = 0;
      }
    }
    for (const [id, a] of list) if (!a.gone && !players.some((p) => p.id === id)) a.gone = t;
    for (const id of clapped.current.splice(0)) { const a = list.get(id); if (a && t - a.hop > HOP) a.hop = t; }
    first.current = false;

    // The sets move together when the row gets longer.
    for (const { slot, x, w } of line.spots) {
      const s = row.get(slot);
      if (!s) { row.set(slot, { x, w, from: { x, w }, to: { x, w }, at: -9, born: was ? -9 : t }); continue; }
      if (s.to.x !== x || s.to.w !== w) { s.from = { x: s.x, w: s.w }; s.to = { x, w }; s.at = t; }
      const k = still ? 1 : ease.inOutCubic(clamp01((t - s.at) / SLIDE));
      s.x = lerp(s.from.x, s.to.x, k); s.w = lerp(s.from.w, s.to.w, k);
    }
    for (const slot of row.keys()) if (!line.spots.some((s) => s.slot === slot)) row.delete(slot);

    floor(g);
    const seated = new Map([...list.values()].map((a) => [a.p.slot, a] as const));
    for (const [slot, s] of row) {
      const a = seated.get(slot), c = PLAYER_COLORS[slot]!;
      const lit = !a ? 0 : a.gone ? 1 - clamp01((t - a.gone - POOF * 0.4) / SWITCH) : clamp01((t - a.since) / SWITCH);
      g.save();
      const k = clamp01((t - s.born) / 0.25);
      if (k < 1) { g.globalAlpha = k; if (!still) { g.translate(s.x, STAGE.bottom); g.scale(1, 0.8 + 0.2 * ease.outBack(k)); g.translate(-s.x, -STAGE.bottom); } }
      television(g, s.x, s.w, c, still ? +(lit > 0) : lit, still ? lit : 1);
      g.restore();
    }

    // One solo at a time, everybody gets one; the others just stand and breathe.
    const stars = players.filter((p) => p.entered || p.bot), solo = stars[Math.floor(t / 4.6) % Math.max(1, stars.length)]?.id, dancing = t % 4.6 < 3.4;
    const tall = Math.min(336, line.gap * 1.16);
    for (const a of list.values()) {
      const s = row.get(a.p.slot), age = t - a.since;
      if (a.gone) {
        if (t - a.gone > POOF || !s) { list.delete(a.p.id); continue; }
        poof(g, s.x, STAGE.feet - tall * 0.45, (t - a.gone) / POOF, a.p.color, still);
        continue;
      }
      const up = clamp01((age - SWITCH * 0.7) / CLIMB);
      if (!s || up <= 0) continue;
      const beat = t + a.p.slot * 0.37, l = age - SWITCH * 0.7 - CLIMB, hop = still ? 1 : clamp01((t - a.hop) / HOP);
      let y = STAGE.feet, h = tall, squash = 1, pose: Pose = 'idle', mood: Mood = 'happy';
      if (l < 0 && !still) { h *= Math.ceil((0.35 + 0.65 * ease.outCubic(up)) * 8) / 8; y -= Math.sin(up * Math.PI) * 60 + (1 - up) * 40; pose = 'jump'; } else {
        if (!a.landed) { a.landed = true; audio.sfx('land', { pan: (s.x - 960) / 960 }); }
        if (!still && l < 0.6) squash = 1 - 0.28 * Math.exp(-l * 9) * Math.cos(l * 24);
        if (!still && l < 0.4) dust(g, s.x, y, l / 0.4);
        const since = a.entered ? t - a.entered : -1;
        if (!a.entered) { pose = 'think'; mood = 'focus'; } else if (since < 1.5) pose = 'cheer'; else if (a.p.id === solo && dancing) pose = 'dance';
        if (!a.p.connected && !a.p.bot) { pose = 'sleep'; mood = 'sleepy'; } else if (t - a.hop < HOP) { pose = 'cheer'; y -= Math.sin(hop * Math.PI) * 54; }
      }
      const sw = (t - a.swap) / POOF, char = sw < 0.35 ? a.old : a.p.char;
      if (!still && sw < 1 && sw > 0.35) squash = 1 + 0.25 * Math.sin((sw - 0.35) * 9) * (1 - sw);
      g.fillStyle = 'rgb(23 18 43 / 0.34)'; disc(g, s.x, STAGE.feet, tall * 0.34, 13); g.fill();
      g.globalAlpha = still ? up : 1;
      paintChar(g, char, { x: s.x, y, h, color: a.p.color, pose, mood, squash, t: still ? 0.4 : beat, face: s.x < (line.few ? 1310 : 960) ? 1 : -1 });
      g.globalAlpha = 1;
      if (sw < 1) poof(g, s.x, STAGE.feet - tall * 0.45, sw, a.p.color, still);
    }
  }, { w: 1920 + 2 * side, h: STAGE.h });

  return <canvas ref={(el) => { ref.current = room.current = el; }} class={cls} style={{ '--sx': side }} aria-hidden="true" />;
}

const disc = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };

/** The stage: a wide disc seen from the front row. Its lower half disappears behind the desk. */
function floor(g: CanvasRenderingContext2D) {
  g.fillStyle = '#2437b8'; disc(g, 960, 960, 1190, 170); g.fill();
  g.fillStyle = '#2f47dc'; disc(g, 960, 960, 1130, 148); g.fill();
  g.strokeStyle = '#2437b8'; g.lineWidth = 7;
  for (const r of [0.8, 0.58]) { disc(g, 960, 960, 1130 * r, 148 * r); g.stroke(); }
}

/** One set. `on` opens the picture from the middle line, like an old tube; `alpha` fades it in instead (calmer picture). */
function television(g: CanvasRenderingContext2D, x: number, w: number, c: (typeof PLAYER_COLORS)[number], on: number, alpha: number) {
  const H = setHeight(w), y = STAGE.bottom - H, l = x - w / 2, b = 11, iw = w - b * 2, ih = H - b * 2;
  g.strokeStyle = INK; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 10, y + 4); g.lineTo(x - 34, y - 27); g.moveTo(x + 10, y + 4); g.lineTo(x + 30, y - 31); g.stroke();
  g.fillStyle = INK; disc(g, x - 34, y - 27, 9, 9); g.fill(); disc(g, x + 30, y - 31, 9, 9); g.fill();
  g.beginPath(); g.roundRect(l, y, w, H + 6, 46); g.fill();
  g.save();
  g.beginPath(); g.roundRect(l + b, y + b, iw, ih, 36); g.clip();
  // Switched off: dark glass with a reflection.
  g.fillStyle = '#2a2347'; g.fillRect(l, y, w, H);
  g.fillStyle = '#352c5a'; g.beginPath(); g.moveTo(l + w * 0.52, y); g.lineTo(l + w * 0.86, y); g.lineTo(l + w * 0.34, y + H); g.lineTo(l, y + H); g.closePath(); g.fill();
  if (on > 0) {
    const open = ease.outCubic(on) * H * 0.5, mid = y + H / 2;
    g.beginPath(); g.rect(l, mid - Math.max(5, open), w, Math.max(5, open) * 2); g.clip();
    g.globalAlpha *= alpha;
    g.fillStyle = on < 0.5 ? '#f6f7ff' : c.color; g.fillRect(l, y, w, H);
    if (on >= 0.5) { g.fillStyle = mix(c.color, c.dark, 0.34); g.beginPath(); shapePath(g, c.shape, w * 0.62, x, y + H * 0.53); g.fill(); }
  }
  g.restore();
}

/** Costume-change cloud: a ring of puffs with a clean ink outline. In the calmer picture it stands still and fades. */
function poof(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string, still: boolean) {
  if (k >= 1) return;
  const e = still ? 0.6 : ease.outCubic(k), r = still ? 56 : 74 * (1 - k * k);
  g.globalAlpha = still ? 1 - k : 1;
  for (const pass of [0, 1]) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4, d = 30 + e * 104;
    g.fillStyle = pass ? (i % 3 ? '#f6f7ff' : color) : INK;
    disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 1.05, r * (0.72 + (i % 3) * 0.16) + (pass ? 0 : 5), r * (0.72 + (i % 3) * 0.16) + (pass ? 0 : 5)); g.fill();
  }
  g.globalAlpha = 1;
}
function dust(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  const e = ease.outCubic(k), r = 20 * (1 - k);
  g.fillStyle = '#f6f7ff';
  for (const d of [-1, -0.6, 0.6, 1]) { disc(g, x + d * (70 + e * 66), y - e * 16 * Math.abs(d), r * 1.2, r); g.fill(); }
}
