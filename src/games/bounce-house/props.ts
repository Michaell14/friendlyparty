/** Everything carved into the block: the room, the table, cards, paddles, balloons. Four inks: amber, green, night blue, cream. */
import { bake, boltPath, displayText, hatch, heartPath, mix, pattern, rand, shade, starPath, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { Suit } from './cards';

export const KEY = '#1f2147', CREAM = '#f8ead0', AMBER = '#e2a03a', FELT = '#2f8059', RED = '#d9432f';

const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };
function shaded(g: G, p: Path2D, gap = 11, w = 3, color = KEY) { g.save(); g.clip(p, 'evenodd'); g.fillStyle = pattern(g, hatch(color, gap, w)); g.fillRect(-2000, -2000, 5000, 5000); g.restore(); }
function put(g: G, p: Path2D, fill: string, lw = 6) { g.fillStyle = fill; g.fill(p); if (lw) { g.lineWidth = lw; g.strokeStyle = KEY; g.lineJoin = 'round'; g.stroke(p); } }

/** Table edge (its far rim) at x. */
export const RIM = { cx: 960, cy: 1135, rx: 1150, ry: 420 };
export const edge = (x: number) => RIM.cy - RIM.ry * Math.sqrt(Math.max(0, 1 - ((x - RIM.cx) / RIM.rx) ** 2));

/** Lamplight cut out of the wall in long gouges, thicker and darker away from the lamp. */
export function room(wall: string): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    const dark = mix(wall, KEY, 0.34), light = mix(wall, CREAM, 0.42);
    g.fillStyle = wall; g.fillRect(0, 0, 1920, 1080);
    const ox = 960, oy = 40;
    const spike = (a: number, r0: number, r1: number, w: number, c: string) => { const nx = -Math.sin(a), ny = Math.cos(a); g.beginPath(); g.moveTo(ox + Math.cos(a) * r0, oy + Math.sin(a) * r0); g.lineTo(ox + Math.cos(a) * r1 + nx * w, oy + Math.sin(a) * r1 + ny * w); g.lineTo(ox + Math.cos(a) * r1 - nx * w, oy + Math.sin(a) * r1 - ny * w); g.closePath(); g.fillStyle = c; g.fill(); };
    // The pool of light in the middle
    g.beginPath(); g.moveTo(ox - 120, oy); g.lineTo(ox + 120, oy); g.lineTo(ox + 520, 1080); g.lineTo(ox - 520, 1080); g.closePath(); g.fillStyle = light; g.fill();
    for (let i = 0; i < 150; i++) { const a = -0.12 + (i / 149) * (Math.PI + 0.24), side = Math.abs(a - Math.PI / 2); if (side > 0.44) spike(a, 330 + rand(i, 1) * 420, 1500, 5 + rand(i, 2) * 9, dark); else spike(a, 420 + rand(i, 1) * 300, 1300, 3 + rand(i, 2) * 5, wall); }
    for (let i = 0; i < 80; i++) { const left = i % 2, a = left ? Math.PI + 0.12 - rand(i, 3) * 0.75 : -0.12 + rand(i, 4) * 0.75; spike(a, 720 + rand(i, 5) * 260, 1500, 6 + rand(i, 6) * 10, KEY); }
    // Velvet curtains, left and right
    for (const s of [-1, 1]) {
      const cx = s < 0 ? 0 : 1920, p = path((q) => { q.moveTo(cx, 0); q.lineTo(cx - s * 300, 0); q.bezierCurveTo(cx - s * 250, 220, cx - s * 90, 330, cx - s * 46, 470); q.lineTo(cx - s * 60, 1080); q.lineTo(cx, 1080); q.closePath(); });
      put(g, p, KEY, 0);
      g.strokeStyle = mix(wall, RED, 0.55); g.lineCap = 'round';
      for (let k = 0; k < 7; k++) { g.lineWidth = 9 - k * 0.6; g.beginPath(); g.moveTo(cx - s * (30 + k * 38), 0); g.bezierCurveTo(cx - s * (26 + k * 32), 200, cx - s * (12 + k * 13), 320, cx - s * (8 + k * 5), 450); g.stroke(); }
    }
    // Lamp
    const shadeP = path((q) => { q.moveTo(ox - 150, 128); q.quadraticCurveTo(ox - 120, 20, ox, 14); q.quadraticCurveTo(ox + 120, 20, ox + 150, 128); q.closePath(); });
    put(g, shadeP, FELT, 8); shaded(g, path((q) => { q.moveTo(ox + 20, 14); q.quadraticCurveTo(ox + 120, 20, ox + 150, 128); q.lineTo(ox + 50, 128); q.closePath(); }), 10, 4);
    put(g, path((q) => q.ellipse(ox, 128, 150, 15, 0, 0, TAU)), '#fff6d8', 7);
  });
}

export function table(): HTMLCanvasElement {
  return bake(1920, 1080, (g) => {
    const rim = path((p) => p.ellipse(RIM.cx, RIM.cy, RIM.rx, RIM.ry, 0, 0, TAU)), top = path((p) => p.ellipse(RIM.cx, RIM.cy + 12, RIM.rx - 40, RIM.ry - 30, 0, 0, TAU));
    put(g, rim, AMBER, 10); shaded(g, rim, 14, 4, mix(AMBER, KEY, 0.6)); put(g, top, FELT, 8);
    g.save(); g.clip(top);
    // Nap of the felt: short gouges following the rim
    for (let i = 0; i < 520; i++) { const a = Math.PI + rand(i, 1) * Math.PI, r = 0.25 + rand(i, 2) * 0.75, x = RIM.cx + Math.cos(a) * (RIM.rx - 60) * r, y = RIM.cy + Math.sin(a) * (RIM.ry - 50) * r, l = 14 + rand(i, 3) * 30, d = Math.abs(x - 960) / 960; g.strokeStyle = rand(i, 4) < 0.35 + d * 0.5 ? shade(FELT, -0.32) : shade(FELT, 0.16); g.lineWidth = 3 + rand(i, 5) * 2; g.beginPath(); g.moveTo(x - l, y + (x - 960) * 0.0002 * l); g.lineTo(x + l, y - (x - 960) * 0.0002 * l); g.stroke(); }
    g.restore();
    g.lineWidth = 5; g.strokeStyle = mix(FELT, CREAM, 0.55); g.beginPath(); g.ellipse(RIM.cx, RIM.cy + 20, RIM.rx - 100, RIM.ry - 74, 0, Math.PI, TAU); g.stroke();
  });
}

function skull(g: G, s: number) {
  const p = path((q) => { q.moveTo(-0.62 * s, 0.1 * s); q.bezierCurveTo(-0.8 * s, -1.0 * s, 0.8 * s, -1.0 * s, 0.62 * s, 0.1 * s); q.quadraticCurveTo(0.6 * s, 0.36 * s, 0.34 * s, 0.38 * s); q.lineTo(0.32 * s, 0.7 * s); q.lineTo(-0.32 * s, 0.7 * s); q.lineTo(-0.34 * s, 0.38 * s); q.quadraticCurveTo(-0.6 * s, 0.36 * s, -0.62 * s, 0.1 * s); q.closePath(); });
  put(g, p, '#ffffff', s * 0.09); g.fillStyle = KEY;
  for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 0.27 * s, -0.08 * s, 0.17 * s, 0.2 * s, d * 0.2, 0, TAU); g.fill(); }
  g.beginPath(); g.moveTo(0, 0.12 * s); g.lineTo(-0.08 * s, 0.28 * s); g.lineTo(0.08 * s, 0.28 * s); g.closePath(); g.fill();
  g.lineWidth = s * 0.06; g.beginPath(); for (const x of [-0.12, 0.05]) { g.moveTo(x * s, 0.44 * s); g.lineTo(x * s, 0.68 * s); } g.stroke();
}
function jester(g: G, s: number) {
  const horn = (d: number, c: string) => put(g, path((q) => { q.moveTo(0, 0.42 * s); q.quadraticCurveTo(d * 0.05 * s, -0.5 * s, d * 0.72 * s, -0.42 * s); q.quadraticCurveTo(d * 0.5 * s, -0.05 * s, d * 0.6 * s, 0.42 * s); q.closePath(); }), c, s * 0.08);
  horn(-1, RED); horn(1, FELT);
  put(g, path((q) => { q.moveTo(-0.32 * s, 0.42 * s); q.quadraticCurveTo(-0.24 * s, -0.4 * s, 0, -0.86 * s); q.quadraticCurveTo(0.24 * s, -0.4 * s, 0.32 * s, 0.42 * s); q.closePath(); }), AMBER, s * 0.08);
  put(g, path((q) => q.roundRect(-0.64 * s, 0.36 * s, 1.28 * s, 0.26 * s, 0.1 * s)), CREAM, s * 0.08);
  for (const [x, y] of [[-0.76, -0.42], [0.76, -0.42], [0, -0.92]] as const) put(g, path((q) => q.arc(x * s, y * s, 0.12 * s, 0, TAU)), CREAM, s * 0.07);
}
export const CARD = { w: 172, h: 240 };
export function card(suit: Suit | null): HTMLCanvasElement {
  return bake(CARD.w + 24, CARD.h + 24, (g) => {
    const { w, h } = CARD, p = path((q) => q.roundRect(12, 12, w, h, 18));
    put(g, p, suit ? CREAM : RED, 7);
    if (!suit) {
      g.save(); g.clip(p); g.strokeStyle = CREAM; g.lineWidth = 4; for (let i = -8; i < 14; i++) { g.beginPath(); g.moveTo(i * 26, 0); g.lineTo(i * 26 + 270, 270); g.moveTo(i * 26 + 270, 0); g.lineTo(i * 26, 270); g.stroke(); } g.restore();
      g.lineWidth = 7; g.strokeStyle = KEY; g.stroke(p); g.lineWidth = 6; g.strokeStyle = CREAM; g.beginPath(); g.roundRect(23, 23, w - 22, h - 22, 10); g.stroke();
      put(g, path((q) => q.arc(12 + w / 2, 12 + h / 2, 38, 0, TAU)), CREAM, 6); g.beginPath(); heartPath(g, 12 + w / 2, 12 + h / 2 + 2, 24); g.fillStyle = RED; g.fill(); return;
    }
    shaded(g, path((q) => { q.roundRect(12, 12, w, h, 18); q.roundRect(8, 6, w - 8, h - 8, 16); }), 9, 3);
    g.save(); g.translate(12 + w / 2, 112);
    if (suit === 'star') { g.beginPath(); starPath(g, 0, 0, 66); g.fillStyle = AMBER; g.fill(); g.lineWidth = 7; g.strokeStyle = KEY; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU) / 5; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 56, Math.sin(a) * 56); } g.stroke(); } else if (suit === 'skull') skull(g, 76); else jester(g, 74);
    g.restore();
    displayText(g, suit.toUpperCase(), 12 + w / 2, 216, { size: 38, family: 'Rye', fill: KEY, outline: null, depth: 0, maxW: w - 24 });
  });
}

/** Voting paddles: 0 = back, 1 = true, 2 = lie, 3 = kept quiet. */
export function paddle(kind: 0 | 1 | 2 | 3, color: string): HTMLCanvasElement {
  return bake(170, 200, (g) => {
    put(g, path((q) => q.roundRect(71, 130, 28, 62, 10)), AMBER, 6);
    const p = path((q) => q.roundRect(10, 10, 150, 134, 40));
    put(g, p, [color, '#3fae78', RED, '#b9b4a6'][kind]!, 7);
    if (!kind) { shaded(g, p, 16, 5, shade(color, -0.3)); put(g, p, 'rgba(0,0,0,0)', 7); g.fillStyle = CREAM; g.beginPath(); for (let i = 0; i < 3; i++) g.arc(50 + i * 35, 77, 10, 0, TAU); g.fill(); return; }
    displayText(g, ['', 'TRUE', 'LIE', '...'][kind]!, 85, 78, { size: kind === 1 ? 50 : 62, family: 'Rye', fill: '#ffffff', outline: KEY, outlineW: 4, depth: 3 });
  });
}

export function balloon(color: string): HTMLCanvasElement {
  return bake(84, 104, (g) => {
    const p = path((q) => { q.moveTo(42, 88); q.bezierCurveTo(8, 72, 2, 8, 42, 8); q.bezierCurveTo(82, 8, 76, 72, 42, 88); q.closePath(); });
    put(g, path((q) => { q.moveTo(42, 84); q.lineTo(32, 98); q.lineTo(52, 98); q.closePath(); }), color, 5);
    put(g, p, color, 6);
    shaded(g, path((q) => { q.moveTo(42, 88); q.bezierCurveTo(60, 60, 70, 30, 56, 12); q.bezierCurveTo(84, 22, 74, 72, 42, 88); q.closePath(); }), 9, 3);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(40, 42, 23, 3.4, 4.3); g.stroke();
  });
}

/** The house balloon. It always wins. */
export function house(): HTMLCanvasElement {
  return bake(460, 400, (g) => {
    const p = path((q) => q.ellipse(230, 190, 212, 178, 0, 0, TAU));
    put(g, path((q) => { q.moveTo(230, 350); q.lineTo(200, 392); q.lineTo(260, 392); q.closePath(); }), RED, 8);
    put(g, p, RED, 10);
    g.save(); g.clip(p); g.fillStyle = CREAM; for (const x of [-1, 1]) { g.beginPath(); g.ellipse(230 + x * 118, 190, 34, 190, 0, 0, TAU); g.fill(); } g.restore();
    g.save(); g.clip(p); shaded(g, path((q) => { q.rect(0, 0, 460, 400); q.ellipse(196, 160, 206, 172, 0, 0, TAU); }), 11, 4); g.restore();
    // Its smile, all teeth
    for (const d of [-1, 1]) { put(g, path((q) => q.ellipse(230 + d * 60, 140, 34, 40, 0, 0, TAU)), '#ffffff', 7); g.fillStyle = KEY; g.beginPath(); g.arc(230 + d * 52, 150, 15, 0, TAU); g.fill(); g.lineWidth = 12; g.strokeStyle = KEY; g.lineCap = 'round'; g.beginPath(); g.moveTo(230 + d * 24, 104); g.lineTo(230 + d * 92, 78); g.stroke(); }
    const mouth = path((q) => { q.moveTo(110, 214); q.quadraticCurveTo(230, 262, 350, 214); q.quadraticCurveTo(330, 318, 230, 318); q.quadraticCurveTo(130, 318, 110, 214); q.closePath(); });
    put(g, mouth, '#ffffff', 8); g.lineWidth = 6; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(152 + i * 39, 225 + (2 - Math.abs(i - 2)) * 8); g.lineTo(158 + i * 36, 306 - Math.abs(i - 2) * 10); } g.moveTo(126, 262); g.quadraticCurveTo(230, 296, 334, 262); g.stroke();
    g.beginPath(); boltPath(g, 230, 40, 26); g.fillStyle = AMBER; g.fill(); g.lineWidth = 5; g.stroke();
  });
}
