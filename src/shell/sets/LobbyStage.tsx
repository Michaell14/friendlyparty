/**
 * The studio stage where the cast gathers before the show. Self-contained: give it players, it handles arrivals,
 * costume changes, dancing and exits. Name plates are laid over it by the lobby, using SPOTS.
 */
import { useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { INK } from '@/engine/tag';
import { PLAYER_COLORS, type RoomPlayer } from '@/shared/protocol';
import { ease } from '@/shared/math';
import { calm, mix, useLoop } from '../lib';

export interface LobbyStageProps { players: RoomPlayer[]; class?: string }

export const STAGE_W = 1920, STAGE_H = 620;
/** Where slot 0..7 stands: the middle fills first, so a small party still looks like a line-up. */
const ORDER = [3, 4, 2, 5, 1, 6, 0, 7];
export const SPOTS = ORDER.map((pos) => { const k = (pos - 3.5) / 3.5; return { x: 960 + (pos - 3.5) * 228, y: 482 - 40 * k * k, pos }; });
const HEIGHT = 264;
const DROP = 0.42, POOF = 0.45;

interface Actor { p: RoomPlayer; since: number; entered: number; swap: number; gone: number; landed: boolean; old: string }

/** Backdrop, truss, lamps and stage floor: painted once per size, copied every frame. */
function paintSet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = STAGE_W; c.height = STAGE_H;
  const g = c.getContext('2d')!;
  g.lineJoin = 'round'; g.strokeStyle = INK;
  // stage: a wide disc seen from the front row
  g.fillStyle = INK; g.beginPath(); g.ellipse(960, 529, 1150, 165, 0, 0, 7); g.fill();
  g.fillStyle = '#2437b8'; g.beginPath(); g.ellipse(960, 494, 1150, 150, 0, 0, 7); g.fill();
  g.fillStyle = '#2f47dc'; g.beginPath(); g.ellipse(960, 482, 1080, 128, 0, 0, 7); g.fill();
  g.strokeStyle = '#2437b8'; g.lineWidth = 7;
  for (const r of [0.78, 0.52, 0.26]) { g.beginPath(); g.ellipse(960, 482, 1080 * r, 128 * r, 0, 0, 7); g.stroke(); }
  // truss with lamps
  g.strokeStyle = INK; g.lineWidth = 9;
  g.beginPath(); g.moveTo(-10, 22); g.lineTo(1930, 22); g.moveTo(-10, 56); g.lineTo(1930, 56); g.stroke();
  g.lineWidth = 6; g.beginPath();
  for (let x = -30; x < 1930; x += 68) { g.moveTo(x, 56); g.lineTo(x + 34, 22); g.lineTo(x + 68, 56); }
  g.stroke();
  for (const s of SPOTS) {
    g.fillStyle = INK; g.beginPath(); g.roundRect(s.x - 9, 54, 18, 22, 3); g.fill();
    g.beginPath(); g.moveTo(s.x - 24, 74); g.lineTo(s.x + 24, 74); g.lineTo(s.x + 36, 116); g.lineTo(s.x - 36, 116); g.closePath(); g.fill();
  }
  return c;
}

const disc = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };

export function LobbyStage({ players, class: cls = '' }: LobbyStageProps) {
  const actors = useRef(new Map<string, Actor>());
  const set = useRef<HTMLCanvasElement | null>(null);
  const first = useRef(true);

  const ref = useLoop((g, t) => {
    const list = actors.current;
    for (const p of players) {
      const a = list.get(p.id);
      // People who are already here when the lobby opens (coming back from a party) are simply standing there.
      if (!a) list.set(p.id, { p, since: first.current ? t - 9 : t + 0.12, entered: p.entered ? (first.current ? t - 9 : t + 0.6) : 0, swap: -9, gone: 0, landed: first.current, old: p.char });
      else {
        if (a.p.char !== p.char) { a.old = a.p.char; a.swap = t; }
        if (p.entered && !a.entered) { a.entered = t; }
        a.p = p; a.gone = 0;
      }
    }
    for (const [id, a] of list) if (!a.gone && !players.some((p) => p.id === id)) a.gone = t;
    first.current = false;

    set.current ??= paintSet();
    g.drawImage(set.current, 0, 0);

    const taken = new Map([...list.values()].map((a) => [a.p.slot, a] as const));
    SPOTS.forEach((s, slot) => {
      const a = taken.get(slot), on = a && !a.gone && t > a.since, c = PLAYER_COLORS[slot]!;
      if (on) {
        // lamp lens and its cone: flat shapes, like a poster
        const k = calm.value ? 1 : Math.min(1, (t - a.since) * 5);
        g.fillStyle = mix(c.color, '#f6f7ff', 0.55); disc(g, s.x, 117, 34, 8); g.fill();
        g.globalAlpha = 0.2 * k; g.fillStyle = mix(c.color, '#f6f7ff', 0.75);
        g.beginPath(); g.moveTo(s.x - 32, 118); g.lineTo(s.x + 32, 118); g.lineTo(s.x + 104, s.y + 4); g.lineTo(s.x - 104, s.y + 4); g.closePath(); g.fill();
        g.globalAlpha = 1;
      }
      // pedestal
      g.fillStyle = INK; disc(g, s.x, s.y + 17, 108, 31); g.fill();
      g.fillStyle = on ? c.dark : '#2437b8'; disc(g, s.x, s.y + 11, 102, 27); g.fill();
      g.fillStyle = INK; disc(g, s.x, s.y + 1, 106, 29); g.fill();
      g.fillStyle = on ? c.color : '#3d5bff'; disc(g, s.x, s.y, 100, 25); g.fill();
      if (!on) { g.strokeStyle = '#8fa0ff'; g.lineWidth = 5; g.setLineDash([16, 13]); g.lineDashOffset = calm.value ? 0 : -t * 14; disc(g, s.x, s.y, 74, 17); g.stroke(); g.setLineDash([]); }
    });

    const order = [...list.values()].sort((a, b) => SPOTS[a.p.slot]!.y - SPOTS[b.p.slot]!.y);
    for (const a of order) {
      const s = SPOTS[a.p.slot]!, age = t - a.since;
      if (a.gone) {
        if (t - a.gone > POOF) { list.delete(a.p.id); continue; }
        poof(g, s.x, s.y - HEIGHT * 0.45, (t - a.gone) / POOF, a.p.color);
        continue;
      }
      if (age < 0) continue;
      let y = s.y + 3, squash = 1, pose: Pose = 'idle', mood: Mood = 'normal';
      const beat = t + a.p.slot * 0.37;
      if (age < DROP && !calm.value) {
        const k = age / DROP;
        y -= (1 - k * k) * 720; pose = 'fall'; mood = 'shock'; squash = 1.12;
      } else {
        if (!a.landed) { a.landed = true; audio.sfx('land', { pan: (s.x - 960) / 960 }); }
        const l = age - DROP;
        if (l < 0.16) pose = 'land';
        if (l < 0.6 && !calm.value) squash = 1 - 0.34 * Math.exp(-l * 9) * Math.cos(l * 24);
        if (l < 0.4) dust(g, s.x, s.y + 6, l / 0.4);
        const since = a.entered ? t - a.entered : -1;
        if (!a.entered) { if (l > 0.5) { pose = 'think'; mood = 'focus'; } } else if (since < 1.5) { pose = 'cheer'; mood = 'happy'; } else if (l > 0.5) {
          // A few bars of dancing, a breather, more dancing; never everybody in step.
          const cycle = (beat * 0.9 + a.p.slot * 2.3) % 11;
          pose = cycle < 8 ? 'dance' : cycle < 9.6 ? 'idle' : 'point'; mood = cycle < 8 ? 'happy' : 'smug';
        }
        if (!a.p.connected && !a.p.bot) { pose = 'sleep'; mood = 'sleepy'; }
      }
      const sw = (t - a.swap) / POOF, char = sw < 0.35 ? a.old : a.p.char;
      if (sw < 1 && sw > 0.35) squash = 1 + 0.25 * Math.sin((sw - 0.35) * 9) * (1 - sw);
      paintChar(g, char, { x: s.x, y, h: HEIGHT, color: a.p.color, pose, mood, squash, t: calm.value ? 0.4 : beat, face: s.pos < 4 ? 1 : -1 });
      if (sw < 1) poof(g, s.x, s.y - HEIGHT * 0.45, sw, a.p.color);
    }
  }, { w: STAGE_W, h: STAGE_H });

  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}

/** Costume-change cloud: a ring of puffs with a clean ink outline. */
function poof(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string) {
  if (k >= 1) return;
  const e = ease.outCubic(k), r = 74 * (1 - k * k);
  for (const pass of [0, 1]) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4, d = 30 + e * 104;
    g.fillStyle = pass ? (i % 3 ? '#f6f7ff' : color) : INK;
    disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 1.05, r * (0.72 + (i % 3) * 0.16) + (pass ? 0 : 5), r * (0.72 + (i % 3) * 0.16) + (pass ? 0 : 5)); g.fill();
  }
}
function dust(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  const e = ease.outCubic(k), r = 20 * (1 - k);
  g.fillStyle = '#f6f7ff';
  for (const d of [-1, -0.6, 0.6, 1]) { disc(g, x + d * (70 + e * 66), y - e * 16 * Math.abs(d), r * 1.2, r); g.fill(); }
}
