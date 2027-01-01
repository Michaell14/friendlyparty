/** The sticker sheet: everything in this game that is cut out once and stuck down many times. */
import { bake, dropShadow, font, halftone, heartPath, INK, pattern, shade, shapePath, starPath, stickerize, tape, texture, withAlpha, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';

/** Stickers are baked larger than they are shown so they stay crisp when the camera moves in. */
const Q = 1.5;
export interface Sticker { c: HTMLCanvasElement; w: number; h: number }

/** Bakes w×h units with the origin in the middle and cuts them out with a white border. */
function cut(w: number, h: number, draw: (g: G) => void, border = 8): Sticker {
  const s = stickerize(bake(w, h, (g) => { g.translate(w / 2, h / 2); draw(g); }, Q), { border: border * Q, shadow: 5 * Q });
  return { c: s.c, w: s.c.width / Q, h: s.c.height / Q };
}
export function put(g: G, s: Sticker, x: number, y: number, k = 1, rot = 0, kx = k) {
  if (!rot) { g.drawImage(s.c, x - (s.w * kx) / 2, y - (s.h * k) / 2, s.w * kx, s.h * k); return; }
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(kx, k); g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
}

const ink = (g: G, w = 5) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
const clipped = (g: G, draw: () => void) => { g.save(); g.clip(); draw(); g.restore(); };

/** One drop of a splash, tip pointing down (away from where it flies). */
export const drop = (): Sticker => cut(46, 68, (g) => { g.beginPath(); g.moveTo(0, 30); g.quadraticCurveTo(14, 8, 18, -9); g.arc(0, -9, 18, 0, Math.PI, true); g.quadraticCurveTo(-14, 8, 0, 30); g.closePath(); g.fillStyle = '#6fcdee'; g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-7, -14, 4, 7, 0.5, 0, TAU); g.fill(); }, 6);
export const foam = (): Sticker => cut(230, 90, (g) => { g.fillStyle = '#ffffff'; g.beginPath(); for (let n = -2; n <= 2; n++) { const r = 42 - Math.abs(n) * 8; g.moveTo(n * 40 + r, 0); g.arc(n * 40, 0, r, 0, TAU); } g.fill(); }, 2);

/** Balloon with the player's shape printed on it; the knot is at 0,46. */
export function balloon(p: PlayerInfo): Sticker {
  return cut(86, 108, (g) => {
    g.beginPath(); g.moveTo(-8, 51); g.lineTo(8, 51); g.lineTo(0, 38); g.closePath(); g.fillStyle = shade(p.color, -0.2); g.fill(); ink(g, 4);
    const skin = () => { g.beginPath(); g.moveTo(0, 42); g.bezierCurveTo(-24, 34, -37, 8, -37, -12); g.bezierCurveTo(-37, -34, -21, -48, 0, -48); g.bezierCurveTo(21, -48, 37, -34, 37, -12); g.bezierCurveTo(37, 8, 24, 34, 0, 42); g.closePath(); };
    skin(); g.fillStyle = p.color; g.fill();
    clipped(g, () => { g.fillStyle = shade(p.color, -0.22); g.beginPath(); g.rect(-60, -60, 120, 120); g.ellipse(-9, -14, 38, 50, 0, 0, TAU); g.fill('evenodd'); });
    g.beginPath(); shapePath(g, p.shape, 16, 3, -4); g.fillStyle = shade(p.color, -0.5); g.fill();
    g.beginPath(); g.ellipse(-18, -29, 6, 11, 0.6, 0, TAU); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
    skin(); ink(g);
  }, 6);
}

/** Emergency parachute; the lines meet at 0,92. */
export function parachute(p: PlayerInfo): Sticker {
  return cut(196, 200, (g) => {
    g.beginPath(); for (const x of [-84, -42, 0, 42, 84]) { g.moveTo(x, -8 + (x % 84 ? 6 : 0)); g.lineTo(0, 92); } ink(g, 4);
    const dome = () => { g.beginPath(); g.moveTo(-88, -8); g.bezierCurveTo(-88, -118, 88, -118, 88, -8); for (let i = 3; i >= 0; i--) g.quadraticCurveTo(-88 + i * 44 + 22, -28, -88 + i * 44, -8); g.closePath(); };
    dome(); g.fillStyle = '#ffffff'; g.fill();
    clipped(g, () => {
      g.fillStyle = p.color;
      for (const [a, b] of [[-88, -44], [0, 44]] as const) { g.beginPath(); g.moveTo(a, 0); g.quadraticCurveTo(a * 0.95, -82, 0, -92); g.quadraticCurveTo(b * 0.95, -82, b, 0); g.closePath(); g.fill(); }
      g.fillStyle = withAlpha(INK, 0.13); g.beginPath(); g.moveTo(100, 10); g.lineTo(100, -120); g.lineTo(10, -120); g.quadraticCurveTo(74, -80, 52, 10); g.fill();
    });
    dome(); ink(g);
  }, 6);
}

/** Paper cloud you can bounce on. The top of the flat part is at y = -42. */
export function cloud(face: 'calm' | 'ouch' | 'storm'): Sticker {
  const dark = face === 'storm', fill = dark ? '#6c6ea6' : '#ffffff', lo = dark ? '#4c4a80' : '#cfe6f7';
  return cut(330, 200, (g) => {
    const puff = () => { g.beginPath(); for (const [x, y, r] of [[-108, 12, 42], [-62, -26, 48], [2, -36, 50], [64, -24, 46], [110, 14, 40]] as const) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.roundRect(-146, 4, 292, 50, 25); };
    g.lineJoin = 'round'; puff(); g.strokeStyle = INK; g.lineWidth = 11; g.stroke(); g.fillStyle = fill; g.fill();
    clipped(g, () => { g.fillStyle = lo; g.beginPath(); g.moveTo(-170, 34); g.quadraticCurveTo(-90, 52, -30, 30); g.quadraticCurveTo(40, 52, 170, 18); g.lineTo(170, 90); g.lineTo(-170, 90); g.fill(); });
    g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
    const eye = (s: number) => {
      g.beginPath();
      if (face === 'calm') g.arc(s * 34, -4, 10, 0.15 * Math.PI, 0.85 * Math.PI);
      else if (face === 'ouch') { g.moveTo(s * 44, -14); g.lineTo(s * 26, -5); g.lineTo(s * 44, 4); } else { g.moveTo(s * 52, -20); g.lineTo(s * 22, -8); g.moveTo(s * 36, 2); g.arc(s * 34, 2, 3, 0, TAU); }
      g.stroke();
    };
    eye(-1); eye(1); g.beginPath();
    if (face === 'calm') g.arc(0, 6, 12, 0.1 * Math.PI, 0.9 * Math.PI); else if (face === 'ouch') g.ellipse(0, 18, 9, 11, 0, 0, TAU); else { g.moveTo(-16, 26); g.lineTo(-6, 18); g.lineTo(4, 26); g.lineTo(14, 18); }
    g.stroke();
    if (!dark) { g.fillStyle = '#ffb3c4'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 58, 12, 11, 7, 0, 0, TAU); g.fill(); } }
  });
}

/** The wind at the edge of the page, cheeks full, blowing to the right. */
export function blower(): Sticker {
  return cut(330, 270, (g) => {
    const puff = () => { g.beginPath(); for (const [x, y, r] of [[-98, 26, 52], [-84, -38, 50], [-26, -74, 50], [30, -44, 56], [-20, 46, 66], [44, 30, 64]] as const) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } };
    g.lineJoin = 'round'; puff(); g.strokeStyle = INK; g.lineWidth = 11; g.stroke(); g.fillStyle = '#ffffff'; g.fill();
    clipped(g, () => { g.fillStyle = '#cfe6f7'; g.beginPath(); g.moveTo(-170, 70); g.quadraticCurveTo(-90, 96, -30, 74); g.quadraticCurveTo(30, 104, 140, 62); g.lineTo(140, 140); g.lineTo(-170, 140); g.fill(); });
    // Lips, a cheek about to burst, and the eyes of somebody who means it.
    g.beginPath(); g.ellipse(112, 34, 17, 21, 0, 0, TAU); g.fillStyle = '#ff8fa8'; g.fill(); ink(g, 6); g.beginPath(); g.ellipse(119, 34, 6, 9, 0, 0, TAU); g.fillStyle = INK; g.fill();
    g.beginPath(); g.arc(44, 34, 30, 0, TAU); g.fillStyle = '#ffc4d1'; g.fill();
    g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
    for (const x of [22, 74]) { g.beginPath(); g.arc(x, -22, 11, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); }
    g.beginPath(); g.moveTo(4, -52); g.lineTo(32, -44); g.moveTo(62, -45); g.lineTo(88, -54); g.stroke();
    g.beginPath(); g.arc(-72, -22, 20, 0.2 * Math.PI, 1.5 * Math.PI); g.stroke();
  });
}

/** Shark facing right. With a rider it wears a saddle in the rider's colour. */
export function shark(open: boolean, saddle?: string): Sticker {
  const skin = saddle ? '#6f86a8' : '#5d74a0', lo = shade(skin, -0.25), belly = '#eef4fb';
  return cut(330, 250, (g) => {
    g.lineJoin = 'round';
    const part = (path: () => void, fill: string) => { g.beginPath(); path(); g.closePath(); g.fillStyle = fill; g.fill(); ink(g, 6); };
    part(() => { g.moveTo(-108, 14); g.quadraticCurveTo(-140, -20, -152, -62); g.quadraticCurveTo(-112, -44, -92, -4); g.quadraticCurveTo(-104, 36, -146, 66); g.quadraticCurveTo(-136, 34, -108, 14); }, lo);
    part(() => { g.moveTo(-36, -36); g.quadraticCurveTo(-34, -88, -66, -114); g.quadraticCurveTo(6, -100, 34, -40); }, lo);
    const body = () => { g.moveTo(-116, 8); g.bezierCurveTo(-76, -52, 20, -66, 92, -40); g.quadraticCurveTo(136, -26, 146, 0); if (open) { g.quadraticCurveTo(110, 2, 74, 8); g.quadraticCurveTo(96, 34, 118, 58); g.bezierCurveTo(70, 84, -40, 66, -116, 8); } else g.bezierCurveTo(140, 34, 60, 66, -10, 56); if (!open) g.quadraticCurveTo(-76, 46, -116, 8); };
    part(body, skin);
    g.beginPath(); body(); clipped(g, () => {
      g.fillStyle = belly; g.beginPath(); g.moveTo(-120, 16); g.bezierCurveTo(-30, 34, 40, 12, 150, 8); g.lineTo(150, 100); g.lineTo(-120, 100); g.fill();
      if (saddle) { g.fillStyle = saddle; g.beginPath(); g.moveTo(-64, -80); g.quadraticCurveTo(-44, 0, -52, 80); g.lineTo(4, 80); g.quadraticCurveTo(12, 0, -2, -80); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.setLineDash([9, 7]); g.beginPath(); g.moveTo(-54, -80); g.quadraticCurveTo(-34, 0, -42, 80); g.moveTo(-10, -80); g.quadraticCurveTo(2, 0, -6, 80); g.stroke(); g.setLineDash([]); }
    });
    if (open) {
      part(() => { g.moveTo(146, 0); g.quadraticCurveTo(110, 2, 74, 8); g.quadraticCurveTo(96, 34, 118, 58); g.quadraticCurveTo(150, 34, 146, 0); }, '#ff5b7f');
      g.fillStyle = '#ffffff'; g.beginPath();
      for (let i = 0; i < 4; i++) { const x = 86 + i * 15, y = 7 - i * 1.6; g.moveTo(x, y); g.lineTo(x + 7, y + 15); g.lineTo(x + 14, y - 1); g.moveTo(88 + i * 9, 24 + i * 11); g.lineTo(102 + i * 9, 25 + i * 9); g.lineTo(95 + i * 9, 34 + i * 11); }
      g.fill();
    } else { g.beginPath(); g.moveTo(140, 10); g.quadraticCurveTo(108, 32, 66, 20); ink(g, 5); g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(80 + i * 14, 25 - i * 2); g.lineTo(87 + i * 14, 13 - i * 3); g.lineTo(94 + i * 14, 24 - i * 3); } g.fill(); }
    g.beginPath(); body(); g.closePath(); ink(g, 6);
    g.beginPath(); g.ellipse(82, -20, 13, 14, 0, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); ink(g, 4);
    g.beginPath(); g.arc(87, -18, 6, 0, TAU); g.fillStyle = INK; g.fill();
    g.beginPath(); g.moveTo(62, -40); g.lineTo(98, -31); ink(g, 7);
    g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(40 - i * 12, -14); g.quadraticCurveTo(33 - i * 12, 2, 40 - i * 12, 18); } g.strokeStyle = lo; g.lineWidth = 5; g.stroke();
    part(() => { g.moveTo(18, 30); g.quadraticCurveTo(2, 74, -36, 88); g.quadraticCurveTo(-28, 52, -18, 28); }, lo);
  });
}

/** Care package: a pump with a bow on it. */
export function gift(): Sticker {
  return cut(120, 190, (g) => {
    g.beginPath(); for (const x of [-46, 0, 46]) { g.moveTo(x, -40); g.lineTo(0, 26); } ink(g, 4);
    g.beginPath(); g.moveTo(-50, -38); g.bezierCurveTo(-48, -102, 48, -102, 50, -38); for (let i = 2; i >= 0; i--) g.quadraticCurveTo(-50 + i * 33.3 + 16.6, -52, -50 + i * 33.3, -38); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); ink(g);
    g.beginPath(); g.roundRect(-38, 24, 76, 60, 8); g.fillStyle = '#ff6f91'; g.fill(); ink(g);
    g.fillStyle = '#ffffff'; g.fillRect(-8, 27, 16, 54);
    g.beginPath(); g.roundRect(-44, 16, 88, 20, 7); g.fillStyle = '#ff8fab'; g.fill(); ink(g);
    g.beginPath(); g.ellipse(-15, 8, 15, 9, 0.5, 0, TAU); g.moveTo(30, 8); g.ellipse(15, 8, 15, 9, -0.5, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); ink(g, 4);
  }, 7);
}

/** Paper crown for whoever is ahead at night. */
export function crown(): Sticker {
  return cut(120, 84, (g) => {
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(-44, 32); g.lineTo(-52, -18); g.lineTo(-24, 4); g.lineTo(0, -32); g.lineTo(24, 4); g.lineTo(52, -18); g.lineTo(44, 32); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); ink(g);
    g.fillStyle = '#ff6f91'; g.beginPath(); for (const [x, y] of [[-24, 18], [0, 16], [24, 18]] as const) { g.moveTo(x + 7, y); g.arc(x, y, 7, 0, TAU); } g.fill(); ink(g, 3);
  }, 7);
}

/** Jagged bolt from 0,0 down to 0,h. */
export function bolt(h: number): Sticker {
  return cut(190, h, (g) => {
    const n = 7, side = (s: number) => Array.from({ length: n + 1 }, (_, i) => [((i % 2 ? 34 : -30) + s * 24 * (1 - (i / n) * 0.75)) * (i ? 1 : 0.4), -h / 2 + 16 + (i / n) * (h - 32) + (i % 2 ? s * 14 : s * -8)] as const);
    g.lineJoin = 'round'; g.beginPath(); for (const [x, y] of side(-1)) g.lineTo(x, y); for (const [x, y] of side(1).reverse()) g.lineTo(x, y); g.closePath();
    g.fillStyle = '#ffd23f'; g.fill(); ink(g, 7);
  }, 12);
}

/** First-prize rosette for the winner. */
export function rosette(): Sticker {
  return cut(300, 380, (g) => {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, 10); g.lineTo(s * 84, 160); g.lineTo(s * 46, 148); g.lineTo(s * 26, 178); g.lineTo(-s * 22, 30); g.closePath(); g.fillStyle = s < 0 ? '#ff6f91' : '#ff8fab'; g.fill(); ink(g, 6); }
    g.beginPath(); starPath(g, 0, -44, 128, 16, 0.86); g.fillStyle = '#ffd23f'; g.fill(); ink(g, 7);
    g.beginPath(); g.arc(0, -44, 84, 0, TAU); g.fillStyle = '#fff6d6'; g.fill(); ink(g, 5);
    g.beginPath(); starPath(g, 0, -42, 58, 5, 0.52); g.fillStyle = '#ff6f91'; g.fill(); ink(g, 5);
  }, 11);
}

/** One row of paper waves, wide enough to slide by one wave length. The crest is at y = 20. */
export function waves(color: string, len: number, height: number): HTMLCanvasElement {
  const w = 1920 + len * 2, h = 330;
  return bake(w, h, (g) => {
    const crest = (dy: number) => { g.beginPath(); g.moveTo(-len, h + 40); g.lineTo(-len, 20 + dy); for (let x = -len; x < w + len; x += len) { g.bezierCurveTo(x + len * 0.3, 20 + dy, x + len * 0.34, 20 + height + dy, x + len * 0.6, 20 + height + dy); g.bezierCurveTo(x + len * 0.86, 20 + height + dy, x + len * 0.9, 20 + dy, x + len, 20 + dy); } g.lineTo(w + len, h + 40); g.closePath(); };
    dropShadow(g, () => { crest(0); g.fillStyle = '#ffffff'; g.fill(); }, { y: -5, blur: 14, alpha: 0.3, x: 0 });
    crest(0); g.strokeStyle = '#ffffff'; g.lineWidth = 16; g.stroke();
    crest(0); g.fillStyle = color; g.fill(); g.save(); g.clip();
    g.globalAlpha = 0.5; g.strokeStyle = shade(color, 0.35); g.lineWidth = 5; for (let i = 1; i < 5; i++) { crest(i * 34); g.setLineDash(i % 2 ? [] : [26, 18]); g.stroke(); } g.setLineDash([]);
    g.globalAlpha = 0.4; g.fillStyle = pattern(g, texture('grain')); g.fillRect(0, 0, w, h); g.restore();
  });
}

/** A scrapbook page. The day page opens the game, the night page is what the last quarter turns to. */
export function page(night: boolean): HTMLCanvasElement {
  const sky = night ? '#7d7fd6' : '#a9ddf7', dot = night ? '#9a9be6' : '#c6ebfc', line = night ? '#c9c8ff' : '#ffffff';
  return bake(1920, 1080, (g) => {
    g.fillStyle = pattern(g, texture('paper', { color: sky })); g.fillRect(0, 0, 1920, 1080);
    g.fillStyle = dot; g.beginPath(); for (let y = 24; y < 1080; y += 48) for (let x = 24; x < 1920; x += 48) { g.moveTo(x + 3, y); g.arc(x, y, 3, 0, TAU); } g.fill();
    const cutout = (path: () => void, fill: string | CanvasPattern, w = 10) => { dropShadow(g, () => { g.beginPath(); path(); g.fillStyle = '#ffffff'; g.fill(); }, { y: 8, blur: 16, alpha: 0.25 }); g.beginPath(); path(); g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = w; g.stroke(); g.fillStyle = fill; g.fill(); };

    // Sun or moon, big and low behind the hills.
    const sx = 1420, sy = 560;
    if (night) { cutout(() => { g.arc(sx, sy - 90, 168, 0, TAU); }, '#fff0b3'); g.fillStyle = '#f3dc8c'; g.beginPath(); for (const [x, y, r] of [[-70, -60, 30], [60, -96, 20], [84, 20, 34], [-20, 54, 24], [-100, 30, 15]] as const) { g.moveTo(sx + x + r, sy - 90 + y); g.arc(sx + x, sy - 90 + y, r, 0, TAU); } g.fill(); } else {
      cutout(() => starPath(g, sx, sy, 270, 18, 0.8), '#fff0bd'); cutout(() => { g.arc(sx, sy, 186, 0, TAU); }, '#ffe291');
      g.strokeStyle = '#eeb35a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(sx - 62, sy - 26, 21, Math.PI * 1.1, Math.PI * 1.9); g.moveTo(sx + 82, sy - 32); g.arc(sx + 62, sy - 26, 21, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(sx, sy + 2, 38, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.fillStyle = '#ffcf9a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(sx + s * 104, sy + 14, 24, 16, 0, 0, TAU); g.fill(); }
    }

    // White gel pen: a loop the loop, a few birds, and advice.
    g.strokeStyle = line; g.lineWidth = 6; g.lineCap = 'round'; g.globalAlpha = night ? 0.75 : 0.95; g.setLineDash([2, 18]);
    g.beginPath(); g.moveTo(-20, 480); g.bezierCurveTo(230, 560, 420, 470, 430, 340); g.bezierCurveTo(436, 236, 290, 236, 300, 340); g.bezierCurveTo(316, 480, 590, 470, 760, 300); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(786, 274); g.rotate(-0.72); g.beginPath(); g.moveTo(42, 0); g.lineTo(-26, -26); g.lineTo(-12, 0); g.lineTo(-26, 26); g.closePath(); g.moveTo(-12, 0); g.lineTo(42, 0); g.lineWidth = 5; g.stroke(); g.restore();
    const bird = (x: number, y: number, s: number) => { g.beginPath(); g.moveTo(x - s, y - s * 0.3); g.quadraticCurveTo(x - s * 0.5, y - s * 0.8, x, y); g.quadraticCurveTo(x + s * 0.5, y - s * 0.8, x + s, y - s * 0.3); g.lineWidth = 6; g.stroke(); };
    if (night) { g.fillStyle = line; g.beginPath(); for (let i = 0; i < 26; i++) starPath(g, (i * 397 + 90) % 1900, 130 + ((i * 211) % 520), 7 + (i % 4) * 4, i % 3 ? 4 : 5, 0.42); g.fill(); } else { bird(1080, 220, 30); bird(1150, 262, 20); bird(1020, 280, 17); }
    g.font = font(58, 'Gochi Hand'); g.fillStyle = line; g.textAlign = 'center'; g.save(); g.translate(1130, night ? 260 : 400); g.rotate(-0.08); g.fillText(night ? 'way past bedtime' : 'weeeee!', 0, 0); g.restore();
    g.globalAlpha = 1;

    // Air-mail stamp, taped in.
    g.save(); g.translate(205, 700); g.rotate(-0.1);
    dropShadow(g, () => { g.fillStyle = '#ffffff'; g.fillRect(-92, -112, 184, 224); }, { y: 6, blur: 12, alpha: 0.25 });
    g.fillStyle = sky; g.beginPath(); for (let i = 0; i <= 11; i++) for (const s of [-1, 1]) { g.moveTo(s * 92 + 7, -112 + i * 20.4); g.arc(s * 92, -112 + i * 20.4, 7, 0, TAU); if (i < 10) { g.moveTo(-92 + i * 20.4 + 7, s * 112); g.arc(-92 + i * 20.4, s * 112, 7, 0, TAU); } } g.fill();
    g.fillStyle = night ? '#5a58ad' : '#7cc9ec'; g.fillRect(-72, -92, 144, 184); g.fillStyle = '#ffffff'; g.beginPath(); heartPath(g, 0, -26, 40); g.fill(); g.fillStyle = '#ff8fab'; g.beginPath(); heartPath(g, 0, -26, 28); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = font(30); g.fillText('AIR MAIL', 0, 54); g.font = font(24); g.fillText('no refunds', 0, 80); g.restore();

    // Patterned paper hills.
    const hill = (y: number, amp: number, len: number, ph: number, fill: string, tile: HTMLCanvasElement, a: number) => {
      const path = () => { g.moveTo(-60, 1200); for (let x = -60; x <= 1980; x += 20) g.lineTo(x, y + Math.sin(x / len + ph) * amp + Math.sin(x / (len * 0.37) + ph * 2) * amp * 0.22); g.lineTo(1980, 1200); g.closePath(); };
      cutout(path, fill, 14); g.save(); g.beginPath(); path(); g.clip(); g.globalAlpha = a; g.fillStyle = pattern(g, tile, { scale: 1 }); g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 0.4; g.fillStyle = pattern(g, texture('grain')); g.fillRect(0, 0, 1920, 1080); g.restore();
    };
    const [a, b, c] = night ? ['#8f6fc9', '#5e8fc4', '#4d62b0'] : ['#ffc3cf', '#b9e3a6', '#8fd3b0'];
    hill(760, 66, 260, 0.6, a!, halftone('#ffffff', 26, 0.22), night ? 0.28 : 0.75);
    hill(850, 52, 210, 2.6, b!, texture('gingham', { color: '#ffffff', color2: shade(b!, -0.12) }), night ? 0.2 : 0.42);
    hill(925, 30, 170, 4.4, c!, halftone(shade(c!, -0.16), 34, 0.16), 0.6);

    // Strips of washi tape hold the page together.
    tape(g, 40, 300, 190, 46, -1.25, night ? '#ff8fab' : '#ffd257'); tape(g, 1884, 640, 200, 46, 1.35, night ? '#ffd257' : '#ff8fab'); tape(g, 700, 116, 230, 44, 0.05, night ? '#8fe0c0' : '#ff8fab'); tape(g, 1850, 210, 180, 44, -0.7, '#8fe0c0');
  });
}
