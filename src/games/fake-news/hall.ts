/** The printing hall: a rotary press left and right, one long desk with typewriters in front. Drawn like a two-colour poster; at midnight the colours swap. */
import { bake, font, fitSize, gearPath, halftoneFade, hatch, INK, mix, pattern, rand, shapePath } from '@/engine/draw2d';
import type { View2D } from '@/engine/view';
import { TAU } from '@/shared/math';
import { INKY, NEWS, SHEET, SPOT } from './page';

interface Tint { wall: string; tone: string; deep: string; line: string; /** sky in the windows */ pane: string }
const DAY: Tint = { wall: '#dcc99c', tone: '#c9b283', deep: '#a98f5f', line: INKY, pane: '#f1e5c4' }, NIGHT: Tint = { wall: '#1d2b42', tone: '#2a3d5c', deep: '#141e30', line: '#c9b98f', pane: '#35507a' };
export const DESK = 990, SIDE = 238;
/** Size of a typewriter, and how far it rises above the desk. */
export const TYPER = 0.74, TOP = 68;
/** Rollers and cog wheels of one side, mirrored for the other. */
const DRUMS = [[118, 196, 74], [118, 452, 98], [118, 716, 82]] as const, COGS = [[34, 322, 52, 11], [206, 586, 46, 10]] as const;

const wall = (c: Tint) => bake(1920, 1080, (g) => {
  g.fillStyle = c.wall; g.fillRect(0, 0, 1920, 1080);
  halftoneFade(g, 0, 90, 1920, 900, c.tone, { gap: 22, dir: Math.PI / 2, from: 0.02, to: 0.66 });
  // Tall arched windows over the roofs of the town.
  for (let i = 0; i < 4; i++) {
    const x = 384 + i * 384, r = 150; g.save(); g.beginPath(); g.moveTo(x - r, 940); g.lineTo(x - r, 290); g.arc(x, 290, r, Math.PI, 0); g.lineTo(x + r, 940); g.closePath(); g.fillStyle = c.pane; g.fill(); g.clip();
    halftoneFade(g, x - r, 560, r * 2, 400, c.tone, { gap: 18, dir: Math.PI / 2, from: 0, to: 0.7 });
    g.fillStyle = c.tone; for (let k = 0; k < 5; k++) { const h = 120 + rand(k + i * 5, 8) * 150, w = 74, at = x - r + k * 64; g.fillRect(at, 940 - h - 60, w, h + 60); if (rand(k + i * 5, 9) > 0.45) { g.beginPath(); g.moveTo(at - 6, 941 - h - 60); g.lineTo(at + w / 2, 890 - h - 60); g.lineTo(at + w + 6, 941 - h - 60); g.fill(); } else g.fillRect(at + 14, 910 - h - 60, 16, 40); }
    g.restore(); g.strokeStyle = c.deep; g.lineWidth = 12; g.beginPath(); g.moveTo(x - r, 940); g.lineTo(x - r, 290); g.arc(x, 290, r, Math.PI, 0); g.lineTo(x + r, 940); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(x, 140); g.lineTo(x, 940); g.moveTo(x - r, 700); g.lineTo(x + r, 700); g.stroke();
  }
  for (const s of [0, 1]) {
    g.save(); if (s) { g.translate(1920, 0); g.scale(-1, 1); }
    g.fillStyle = c.deep; g.fillRect(-10, 90, SIDE + 10, 900); g.fillStyle = pattern(g, hatch(c.line, 13, 2)); g.globalAlpha = 0.22; g.fillRect(-10, 90, SIDE + 10, 900); g.globalAlpha = 1;
    g.strokeStyle = c.line; g.lineWidth = 8; g.beginPath(); g.moveTo(SIDE, 90); g.lineTo(SIDE, 990); g.stroke(); g.fillStyle = c.tone; g.fillRect(SIDE - 22, 94, 18, 890); for (let y = 130; y < 960; y += 62) { g.fillStyle = c.line; g.beginPath(); g.arc(SIDE - 13, y, 5, 0, TAU); g.fill(); }
    g.restore();
  }
});
/** Endless paper between the drums. */
const web = () => bake(140, 240, (g) => {
  g.fillStyle = SHEET; g.fillRect(0, 0, 140, 240); g.fillStyle = INKY; g.fillRect(16, 14, 108, 22); g.fillStyle = SPOT; g.fillRect(16, 46, 50, 60); g.globalAlpha = 0.45; g.fillStyle = INKY;
  for (let i = 0; i < 4; i++) g.fillRect(74, 48 + i * 15, 50 - rand(i, 2) * 14, 6); for (let i = 0; i < 7; i++) g.fillRect(16, 120 + i * 15, 108 - rand(i, 5) * 34, 6); g.globalAlpha = 1; g.fillRect(0, 236, 140, 4);
});

export interface Seat { id: string; x: number; h: number }
/** A name too long for its plate loses its end, never its size. */
function short(c: CanvasRenderingContext2D, name: string, max: number) {
  let k = name.length; const cut = () => (k < name.length ? `${name.slice(0, k).trimEnd()}…` : name);
  while (k > 2 && c.measureText(cut()).width > max) k--;
  return cut();
}

export function createHall(v: View2D, seats: readonly Seat[]) {
  const g = v.g, day = wall(DAY), dark = wall(NIGHT), strip = pattern(g, web()), w = Math.min(280, 1700 / seats.length), big = seats.length > 6 ? 32 : 40;
  const machine = v.players.map((p) => bake(190, 132, (c) => {
    // Typewriter seen from behind the keys: carriage, ribbon in the player's colour, round keys.
    const box = (x: number, y: number, ww: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, ww, h, r); c.fill(); c.stroke(); };
    c.strokeStyle = INKY; c.lineWidth = 6; box(12, 18, 166, 26, 13, '#5c6675'); box(24, 34, 142, 92, [22, 22, 12, 12] as never, '#33415a'); box(40, 46, 110, 24, 8, p.color);
    c.fillStyle = SHEET; for (let r = 0; r < 3; r++) for (let k = 0; k < 7 - (r % 2); k++) { c.beginPath(); c.arc(47 + (r % 2) * 8 + k * 16, 84 + r * 14, 5.4, 0, TAU); c.fill(); }
  }));
  const desk = bake(1920, 130, (c) => {
    c.fillStyle = INKY; c.fillRect(0, 18, 1920, 112); c.fillStyle = '#6f3b28'; c.fillRect(0, 6, 1920, 26); c.strokeStyle = INKY; c.lineWidth = 6; c.strokeRect(-10, 6, 1940, 26); c.fillStyle = '#93533a'; c.fillRect(0, 10, 1920, 7);
    v.players.forEach((p, i) => {
      const x = seats[i]!.x, size = Math.max(28, fitSize(p.name, w - 62, big, 'Gabarito', 800)); c.fillStyle = NEWS; c.beginPath(); c.roundRect(x - w / 2, 44, w, 54, 8); c.fill();
      c.font = font(size, 'Gabarito', 800); const name = short(c, p.name, w - 58), tw = c.measureText(name).width, at = x - (tw + 38) / 2; c.save(); c.translate(at + 13, 70); c.beginPath(); shapePath(c, p.shape, 13); c.fillStyle = p.color; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.restore();
      c.fillStyle = INKY; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(name, at + 38, 71);
    });
  });
  let run = 0;
  const side = (flip: boolean, c: Tint) => {
    g.save(); if (flip) { g.translate(1920, 0); g.scale(-1, 1); }
    g.save(); g.beginPath(); g.rect(48, 90, 140, 900); g.clip(); g.translate(48, flip ? -run : run); g.fillStyle = strip; g.fillRect(0, (flip ? run : -run) + 90, 140, 900); g.restore(); g.strokeStyle = c.line; g.lineWidth = 5; g.strokeRect(48, 80, 140, 920);
    for (const [x, y, r, teeth] of COGS) { g.fillStyle = c.tone; g.lineWidth = 6; g.beginPath(); gearPath(g, x, y, r, teeth, run / 60 * (x < 100 ? 1 : -1)); g.fill(); g.stroke(); g.fillStyle = c.line; g.beginPath(); g.arc(x, y, r * 0.24, 0, TAU); g.fill(); }
    for (const [x, y, r] of DRUMS) {
      const wide = r * 1.22; g.fillStyle = mix(c.tone, '#ffffff', 0.12); g.strokeStyle = c.line; g.lineWidth = 7; g.beginPath(); g.roundRect(x - wide, y - r / 2, wide * 2, r, 16); g.fill(); g.stroke();
      g.save(); g.clip(); g.fillStyle = c.line; g.globalAlpha = 0.28; for (let k = 0; k < 6; k++) { const a = ((run / 90 + k / 6) % 1) * Math.PI, yy = y - Math.cos(a) * r * 0.5; g.fillRect(x - wide, yy, wide * 2, 3 + Math.sin(a) * 7); } g.restore();
    }
    g.restore();
  };
  return {
    /** speed: paper per second; night 0..1 fades to the midnight colours. */
    back(dt: number, speed: number, night: number) {
      run += speed * dt; g.drawImage(night > 0.5 ? dark : day, 0, 0, 1920, 1080); const c = night > 0.5 ? NIGHT : DAY; side(false, c); side(true, c);
      if (night > 0 && night < 1) { g.fillStyle = INKY; g.globalAlpha = 1 - Math.abs(night - 0.5) * 2; g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 1; }
    },
    desk() { g.drawImage(desk, 0, DESK - 18, 1920, 130); },
    typewriter(i: number, jig: number) { g.drawImage(machine[i]!, seats[i]!.x - 95 * TYPER + jig, DESK - TOP, 190 * TYPER, 132 * TYPER); },
    /** The big roller that comes down over the page. y is its middle. */
    roller(y: number, spin: number) {
      g.save(); g.fillStyle = INKY; g.globalAlpha = 0.28; g.fillRect(SIDE + 6, y + 66, 1920 - SIDE * 2 - 12, 26); g.globalAlpha = 1; g.strokeStyle = INKY; g.lineWidth = 8;
      g.fillStyle = '#5c6675'; for (const x of [SIDE - 14, 1920 - SIDE - 46]) { g.beginPath(); g.roundRect(x, y - 34, 60, 68, 10); g.fill(); g.stroke(); }
      g.fillStyle = '#a7afb8'; g.beginPath(); g.roundRect(SIDE + 26, y - 70, 1920 - SIDE * 2 - 52, 140, 26); g.fill(); g.save(); g.clip();
      g.fillStyle = '#d8dde1'; g.fillRect(SIDE, y - 46, 1500, 22); g.fillStyle = '#7d8793'; g.fillRect(SIDE, y + 30, 1500, 50);
      for (let k = 0; k < 7; k++) { const a = ((spin + k / 7) % 1) * Math.PI, yy = y - Math.cos(a) * 70; g.fillStyle = k % 3 ? INKY : SPOT; g.globalAlpha = 0.25 + Math.sin(a) * 0.45; for (let i = 0; i < 9; i++) g.fillRect(SIDE + 60 + i * 160 + (k % 2) * 60, yy, 96 - (k * 13) % 40, 2 + Math.sin(a) * 12); }
      g.restore(); g.globalAlpha = 1; g.beginPath(); g.roundRect(SIDE + 26, y - 70, 1920 - SIDE * 2 - 52, 140, 26); g.stroke(); g.restore();
    },
  };
}
