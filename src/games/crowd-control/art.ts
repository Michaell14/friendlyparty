/** Everything at the disco that is drawn once and stamped many times: bananas, snacks, shadows, the room itself. */
import { bake, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import { BOOTH, TABLE, TABLES } from './room';

export const C = {
  night: '#170a3f', wall: '#25115c', wall2: '#32177a', pink: '#b0186b', blue: '#2c219f', hotPink: '#ff4d9f', hotBlue: '#5b63ff',
  yellow: '#ffd92e', amber: '#f0a01e', lemon: '#fff08a', stem: '#6b3b1c', limb: '#35124f', glove: '#fff6ea', cream: '#fff1c9', creamDark: '#efcf8a', light: '#fff4c4', white: '#fff6ea',
} as const;

/* ------------------------------------------------------------------ bananas */

export type Act = 'walk' | 'bop' | 'dance' | 'nibble' | 'held' | 'run';
/** Sprite box around the feet, in stage units. */
const BW = 132, BH = 164, FX = 66, FY = 152, SCALE = 1.3;
export const FRAMES: Record<Act, number> = { walk: 8, bop: 8, dance: 8, nibble: 4, held: 2, run: 8 };

const body = (g: G) => { g.moveTo(9, -121); g.bezierCurveTo(-10, -104, -31, -80, -29, -46); g.bezierCurveTo(-27, -22, -13, -11, 4, -11); g.bezierCurveTo(17, -11, 26, -22, 26, -40); g.bezierCurveTo(26, -64, 17, -92, 21, -121); g.closePath(); };
const bareBody = (g: G) => { g.moveTo(4, -112); g.bezierCurveTo(-14, -100, -25, -76, -23, -46); g.bezierCurveTo(-22, -24, -11, -13, 3, -13); g.bezierCurveTo(14, -13, 21, -24, 21, -40); g.bezierCurveTo(21, -62, 14, -88, 14, -108); g.bezierCurveTo(12, -114, 8, -115, 4, -112); g.closePath(); };

function limb(g: G, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.strokeStyle = C.limb; g.lineWidth = 6.5; g.stroke(); }
const dot = (g: G, x: number, y: number, r: number, c: string, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, TAU); g.fill(); };

function paintBanana(g: G, act: Act, u: number, back: boolean, bare: boolean) {
  const s = Math.sin(u * TAU), c = Math.cos(u * TAU), step = act === 'walk' || act === 'run', wide = act === 'run' ? 15 : 9;
  let rot = 0, up = 0, lx = -11, rx = 11, ly = 0, ry = 0, hl: [number, number] = [-33, -36], hr: [number, number] = [34, -40];
  if (step) { rot = s * (act === 'run' ? 0.1 : 0.075); up = Math.abs(c) * (act === 'run' ? 9 : 5); lx += s * wide; rx -= s * wide; ly = Math.max(0, c) * 9; ry = Math.max(0, -c) * 9; hl = [-34 - s * 4, -42 + s * 10]; hr = [34 - s * 4, -44 - s * 10]; }
  if (act === 'bop') { rot = s * 0.035; up = Math.abs(s) * 3.5; hl = [-35, -40 - s * 7]; hr = [35, -44 + s * 7]; ry = Math.max(0, s) * 5; }
  if (act === 'dance') { rot = s * 0.15; up = Math.abs(c) * 8; hl = [-38 - c * 4, -98 - s * 30]; hr = [38 - c * 4, -98 + s * 30]; ly = Math.max(0, s) * 10; ry = Math.max(0, -s) * 10; }
  if (act === 'nibble') { rot = 0.03; hr = u < 0.5 ? [16, -58] : [25, -48]; hl = [-34, -42]; }
  if (act === 'held') { up = 10; hl = [-37, -74 + s * 6]; hr = [38, -76 - s * 6]; lx = -13; rx = 13; ly = ry = -4; }
  if (bare) { hl = [9 + s * 2, -30]; hr = [-7 + s * 2, -25]; }
  // Legs stay under the body, shoes on the floor.
  for (const [x, y, side] of [[lx, ly, -1], [rx, ry, 1]] as const) { limb(g, side * 8, -20 - up, side * 11, -10 - y * 0.5, x, -5 - y); g.fillStyle = C.limb; g.beginPath(); g.ellipse(x + (back ? 0 : side * 2.5), -3.5 - y, 9.5, 5.5, 0, 0, TAU); g.fill(); }
  g.save(); g.translate(0, -up); g.rotate(rot);
  if (back || !bare) { limb(g, -22, -52, -38, -50, hl[0], hl[1]); dot(g, hl[0], hl[1], 7.5, C.glove); if (act !== 'nibble') { limb(g, 22, -50, 38, -52, hr[0], hr[1]); dot(g, hr[0], hr[1], 7.5, C.glove); } }
  const shape = bare ? bareBody : body, main = bare ? C.cream : C.yellow, dark = bare ? C.creamDark : C.amber;
  g.beginPath(); shape(g); g.strokeStyle = C.limb; g.lineWidth = 5; g.stroke(); g.fillStyle = main; g.fill();
  g.save(); g.beginPath(); shape(g); g.clip();
  g.fillStyle = dark; g.beginPath(); g.moveTo(24, -124); g.bezierCurveTo(6, -96, 16, -62, 13, -40); g.bezierCurveTo(10, -22, 0, -14, -14, -14); g.lineTo(8, 0); g.lineTo(44, -10); g.lineTo(44, -124); g.closePath(); g.fill();
  if (!bare) {
    g.fillStyle = C.lemon; g.beginPath(); g.moveTo(0, -112); g.bezierCurveTo(-18, -92, -30, -70, -25, -40); g.lineTo(-18, -34); g.bezierCurveTo(-22, -66, -12, -88, 4, -110); g.closePath(); g.fill();
    dot(g, 4, -9, 9, C.stem, 6);
    if (back) { g.strokeStyle = C.amber; g.lineWidth = 3; g.beginPath(); g.moveTo(8, -112); g.bezierCurveTo(-8, -88, -12, -50, 0, -18); g.stroke(); }
  }
  g.restore();
  if (!bare) { g.fillStyle = C.stem; g.beginPath(); g.roundRect(8, -134, 14, 17, 3.5); g.fill(); g.fillStyle = '#8d5327'; g.beginPath(); g.roundRect(8, -134, 6, 17, 3); g.fill(); }
  if (!back) {
    const wideEyes = act === 'held' || bare, ey = -80;
    for (const x of [-10, 8]) { dot(g, x, ey, 7, C.white, wideEyes ? 9.5 : 8); dot(g, x + (wideEyes ? 0 : 1.5), ey + 1, wideEyes ? 2.8 : 3.8, C.limb, wideEyes ? 2.8 : 4.4); }
    if (bare) { dot(g, -17, -66, 5, '#ff8f8f', 3.5); dot(g, 14, -66, 5, '#ff8f8f', 3.5); }
    g.strokeStyle = C.limb; g.lineWidth = 3;
    if (act === 'held' || bare) dot(g, -1, -60, 4.5, C.limb, 6); else if (act === 'nibble' && u < 0.5) dot(g, 0, -63, 5, C.limb, 4); else if (act === 'dance') { g.fillStyle = C.limb; g.beginPath(); g.moveTo(-9, -67); g.quadraticCurveTo(-1, -50, 7, -67); g.closePath(); g.fill(); } else { g.beginPath(); g.moveTo(-7, -65); g.quadraticCurveTo(0, -59, 7, -66); g.stroke(); }
    if (bare) { limb(g, -19, -50, -26, -30, hr[0], hr[1]); dot(g, hr[0], hr[1], 7.5, C.glove); limb(g, 18, -48, 27, -30, hl[0], hl[1]); dot(g, hl[0], hl[1], 7.5, C.glove); }
    if (act === 'nibble') { limb(g, 22, -50, 36, -44, hr[0], hr[1]); dot(g, hr[0], hr[1], 7.5, C.glove); dot(g, hr[0] - 5, hr[1] - 6, 5, C.lemon); }
  }
  g.restore();
}

export type Sheet = Record<Act, HTMLCanvasElement[][]>;
/** All frames of a dressed or a bare banana: sheet[act][front 0, back 1][frame]. */
export function bananaSheet(bare = false): Sheet {
  const out = {} as Sheet;
  for (const act of Object.keys(FRAMES) as Act[]) out[act] = [false, true].map((back) => Array.from({ length: FRAMES[act] }, (_, i) => bake(BW, BH, (g) => { g.translate(FX, FY); paintBanana(g, act, i / FRAMES[act], back, bare); }, SCALE)));
  return out;
}
/** Weak, so the outlines go when the bananas of a finished game go. */
const HALOS = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** The fat outline behind the banana the glove would take. Made when first needed, one colour per game. */
function haloOf(img: HTMLCanvasElement, color: string): HTMLCanvasElement {
  let out = HALOS.get(img);
  if (!out) HALOS.set(img, out = bake(BW, BH, (g) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.drawImage(img, Math.cos(a) * 7, Math.sin(a) * 7, BW, BH); } g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, BW, BH); }, SCALE));
  return out;
}
/** Stamp a banana with its feet at x,y. `u` is the place in the loop, any number. */
export function stampBanana(g: G, sheet: Sheet, act: Act, u: number, x: number, y: number, face: 1 | -1, back = false, k = 1, rot = 0, sy = 1, halo: string | null = null) {
  const list = sheet[act][back ? 1 : 0]!, frame = list[Math.floor((((u % 1) + 1) % 1) * list.length)]!, img = halo ? haloOf(frame, halo) : frame;
  if (face === 1 && !rot && sy === 1) { g.drawImage(img, x - FX * k, y - FY * k, BW * k, BH * k); return; }
  g.save(); g.translate(x, y); if (rot) { g.translate(0, -58 * k); g.rotate(rot); g.translate(0, 58 * k); } g.scale(face / sy, sy); g.drawImage(img, -FX * k, -FY * k, BW * k, BH * k); g.restore();
}

/** Two lamps, two shadows: one leaning left in blue, one right in pink. */
export function shadowSprites(): { img: HTMLCanvasElement; ox: number; oy: number }[] {
  return [['#160957', 0.62], ['#5e0a49', -0.62]].map(([color, lean]) => ({
    img: bake(180, 74, (g) => { g.translate(90, 24); g.transform(1, 0, -(lean as number), -0.3, 0, 0); g.fillStyle = color as string; g.beginPath(); body(g); g.rect(8, -134, 14, 18); g.ellipse(-10, -4, 11, 9, 0, 0, TAU); g.ellipse(12, -4, 11, 9, 0, 0, TAU); g.fill('nonzero'); }), ox: 90, oy: 24,
  }));
}

/** One flap of skin hanging from 0,0. */
const flap = (g: G, len: number, w: number) => { g.moveTo(-w, 0); g.bezierCurveTo(-w * 1.5, len * 0.4, -w * 0.9, len * 0.8, 0, len); g.bezierCurveTo(w * 0.9, len * 0.8, w * 1.5, len * 0.4, w, 0); g.closePath(); };
/** Where the suit hangs on people whose mouth is not far above the ground, as a share of their height. */
const WAIST = 0.36, LOW_WAIST: Record<string, number> = { snackula: 0.19, crabonara: 0.3, morel: 0.31, toastmaster: 0.32, nori: 0.33 };
/** The suit around the waist, half taken off: `open` 0 = still up around the body, 1 = hanging down. Feet at x,y, wearer h tall. */
export function skirt(g: G, char: string, x: number, y: number, h: number, open: number, sway = 0) {
  const waist = LOW_WAIST[char] ?? WAIST, k = (h / 120) * Math.max(0.68, waist / WAIST), wy = y - h * waist;
  g.save(); g.translate(x, wy); g.scale(k, k);
  for (const [a, dx, inner] of [[0.95, -20, 1], [-0.95, 20, 1], [0.42, -12, 0], [-0.42, 12, 0], [0, 0, 0]] as const) {
    g.save(); g.translate(dx, 0); g.rotate(a * open + Math.PI * (1 - open) * (a >= 0 ? 1 : -1) + sway * (0.6 + Math.abs(a)));
    g.beginPath(); flap(g, 40, 11); g.strokeStyle = C.limb; g.lineWidth = 4.5; g.stroke(); g.fillStyle = inner ? C.amber : C.yellow; g.fill();
    g.fillStyle = C.stem; g.beginPath(); g.ellipse(0, 37.5, 3.4, 3.2, 0, 0, TAU); g.fill(); g.restore();
  }
  g.restore();
}
/** A peel on the floor, seen from above. */
export const peelSprite = () => bake(110, 64, (g) => {
  g.translate(55, 30); g.scale(1, 0.56);
  for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * TAU + 0.35 + rand(i, 5) * 0.4); g.beginPath(); flap(g, 44, 10); g.strokeStyle = C.limb; g.lineWidth = 5; g.stroke(); g.fillStyle = i % 2 ? C.cream : C.yellow; g.fill(); g.fillStyle = C.stem; g.beginPath(); g.arc(0, 40, 4, 0, TAU); g.fill(); g.restore(); }
  dot(g, 0, 0, 11, C.amber); dot(g, 0, -2, 5, C.stem);
}, SCALE);

/* ------------------------------------------------------------------ snacks */

const poly = (g: G, p: number[], fill: string) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
/** The four snacks, about 100 wide and 110 tall, standing on 0,0. */
const SNACKS: ((g: G) => void)[] = [
  (g) => { // popcorn
    for (let i = 0; i < 17; i++) { const a = rand(i, 3), x = -46 + ((i * 23) % 92), y = -78 - (1 - Math.abs(x) / 58) * 42 * a - 6; dot(g, x, y, 14, i % 3 ? '#fff3c4' : '#ffe07a'); dot(g, x - 4, y - 4, 6, '#fffaf0'); }
    poly(g, [-50, -80, 50, -80, 38, 0, -38, 0], C.white);
    for (let i = 0; i < 3; i++) poly(g, [-50 + i * 40, -80, -30 + i * 40, -80, -22.8 + i * 30.4, 0, -38 + i * 30.4, 0], C.hotPink);
    g.save(); g.globalAlpha = 0.22; poly(g, [18, -80, 50, -80, 38, 0, 10, 0], C.limb); g.restore();
  },
  (g) => { // cake
    g.fillStyle = '#7a3b8f'; g.beginPath(); g.roundRect(-52, -46, 104, 46, 8); g.fill(); g.fillStyle = '#5c2a73'; g.fillRect(22, -44, 30, 44);
    g.fillStyle = '#ffb3d6'; g.beginPath(); g.roundRect(-54, -58, 108, 26, 12); g.fill(); for (let i = 0; i < 6; i++) dot(g, -45 + i * 18, -34, 9, '#ffb3d6', i % 2 ? 15 : 10);
    g.fillStyle = '#7a3b8f'; g.beginPath(); g.roundRect(-32, -86, 64, 32, 6); g.fill(); g.fillStyle = '#5c2a73'; g.fillRect(12, -84, 20, 28);
    g.fillStyle = C.white; g.beginPath(); g.roundRect(-34, -96, 68, 18, 9); g.fill(); for (let i = 0; i < 4; i++) dot(g, -26 + i * 17, -80, 8, C.white, i % 2 ? 12 : 8);
    for (const x of [-20, 0, 20]) { dot(g, x, -102, 8, '#e8244f'); dot(g, x - 2.5, -105, 2.5, '#ff9fb0'); }
  },
  (g) => { // punch
    g.fillStyle = '#ff5f7f'; g.beginPath(); g.ellipse(0, -66, 54, 15, 0, 0, TAU); g.fill();
    g.fillStyle = '#9fe6ff'; g.beginPath(); g.moveTo(-58, -68); g.bezierCurveTo(-56, -10, -26, -6, 0, -6); g.bezierCurveTo(26, -6, 56, -10, 58, -68); g.ellipse(0, -66, 58, 17, 0, 0, Math.PI); g.closePath(); g.fill();
    g.fillStyle = '#ff5f7f'; g.beginPath(); g.moveTo(-48, -50); g.bezierCurveTo(-44, -18, -20, -14, 0, -14); g.bezierCurveTo(20, -14, 44, -18, 48, -50); g.ellipse(0, -52, 48, 13, 0, 0, Math.PI); g.closePath(); g.fill();
    g.fillStyle = '#c62f63'; g.beginPath(); g.moveTo(14, -40); g.bezierCurveTo(16, -24, 12, -16, 4, -14); g.bezierCurveTo(24, -14, 44, -20, 48, -50); g.closePath(); g.fill();
    dot(g, -18, -68, 13, '#ffb84d', 7); dot(g, -18, -68, 9, '#ffe08a', 4.5); dot(g, 20, -64, 12, '#b9e86a', 6);
    g.strokeStyle = C.white; g.lineWidth = 6; g.beginPath(); g.moveTo(6, -62); g.lineTo(34, -112); g.stroke(); g.fillStyle = '#cfe9ff'; g.fillRect(-32, -6, 64, 6);
  },
  (g) => { // cheese
    poly(g, [-56, 0, -56, -40, 54, -72, 54, 0], '#ffc93c'); poly(g, [-56, -40, 10, -84, 54, -72], '#ffe27a'); poly(g, [54, -72, 54, 0, 20, 0, 20, -62], '#eea62a');
    dot(g, -30, -20, 9, '#d98a1c', 8); dot(g, 2, -36, 11, '#d98a1c', 10); dot(g, 6, -10, 7, '#d98a1c', 6); dot(g, 36, -28, 8, '#c4761a', 10);
    for (const [x, y, c] of [[-24, -66, '#e8244f'], [8, -84, '#5fd07a'], [32, -78, '#e8244f']] as const) { g.strokeStyle = C.white; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + 3, y - 20); g.stroke(); dot(g, x + 3, y - 22, 7.5, c); }
  },
];
const CLOTH = [['#ff4d9f', '#c21d74'], ['#5b63ff', '#3527b4'], ['#5b63ff', '#3527b4'], ['#ff4d9f', '#c21d74']];
const TW = 340, TH = 330, TX = 170, TY = 232;
/** Table with cloth, heap of snacks, small plates; without the bell, which moves. */
export function tableSprites() {
  return SNACKS.map((draw, i) => bake(TW, TH, (g) => {
    g.translate(TX, TY);
    const { rx, ry } = TABLE, top = -52, [light, dark] = CLOTH[i] as [string, string];
    g.fillStyle = 'rgba(16,6,52,.5)'; g.beginPath(); g.ellipse(0, 14, rx * 1.12, ry * 1.08, 0, 0, TAU); g.fill();
    // Cloth: falls in scallops all round.
    g.fillStyle = dark; g.beginPath(); g.moveTo(-rx, top); for (let k = 0; k <= 10; k++) { const a = Math.PI - (k / 10) * Math.PI, x = Math.cos(a) * rx * 1.04, y = Math.sin(a) * ry * 0.95 + 14 + (k % 2 ? 12 : 0); g.lineTo(x, y); } g.lineTo(rx, top); g.closePath(); g.fill();
    g.fillStyle = light; for (let k = 0; k < 5; k++) { const a = Math.PI - ((k * 2 + 0.5) / 10) * Math.PI, b = Math.PI - ((k * 2 + 1.4) / 10) * Math.PI; g.beginPath(); g.moveTo(Math.cos(a) * rx, top + Math.sin(a) * ry * 0.9); g.lineTo(Math.cos(a) * rx * 1.03, Math.sin(a) * ry * 0.95 + 12); g.lineTo(Math.cos(b) * rx * 1.03, Math.sin(b) * ry * 0.95 + 20); g.lineTo(Math.cos(b) * rx, top + Math.sin(b) * ry * 0.9); g.closePath(); g.fill(); }
    g.fillStyle = C.white; g.beginPath(); g.ellipse(0, top, rx, ry * 0.92, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffd3e6'; g.beginPath(); g.ellipse(0, top, rx, ry * 0.92, 0, 0, TAU); g.ellipse(-8, top - 5, rx * 0.93, ry * 0.8, 0, 0, TAU, true); g.fill('evenodd');
    for (const [x, y] of [[-92, top + 6], [90, top + 10], [58, top + 30]] as const) { dot(g, x, y, 21, '#c9b8ff', 10); dot(g, x, y - 2, 17, '#ffffff', 7.5); }
    g.save(); g.translate(0, top + 16); g.scale(1.18, 1.18); draw(g); g.restore();
  }, SCALE));
}
export const stampTable = (g: G, img: HTMLCanvasElement, i: number) => g.drawImage(img, TABLES[i]!.x - TX, TABLES[i]!.y - TY, TW, TH);

/* ------------------------------------------------------------------ the room */

/** Back wall, balcony and booth. Drawn over the floor's far edge. */
export function room(): HTMLCanvasElement {
  return bake(1920, 356, (g) => {
    g.fillStyle = C.wall; g.fillRect(0, 0, 1920, 340);
    // Wallpaper: big seventies arches.
    for (let i = 0; i < 13; i++) for (let k = 0; k < 3; k++) { g.fillStyle = [C.wall2, C.wall, '#43209a'][k]!; g.beginPath(); g.arc(i * 160, 236, 76 - k * 22, Math.PI, 0); g.fill(); }
    // Balcony front.
    g.fillStyle = 'rgba(12,4,40,.45)'; g.fillRect(0, 296, 1920, 60);
    g.fillStyle = '#1c0c4b'; g.fillRect(0, 232, 1920, 72);
    g.fillStyle = C.hotPink; g.fillRect(0, 226, 1920, 9); g.fillStyle = C.pink; g.fillRect(0, 235, 1920, 5);
    g.fillStyle = C.hotBlue; g.fillRect(0, 298, 1920, 7);
    for (let i = 0; i < 49; i++) { g.fillStyle = i % 2 ? C.pink : C.blue; g.beginPath(); g.arc(i * 40, 305, 14, 0, Math.PI); g.fill(); }
  });
}
/** The booth's front, in front of the doorman's legs. */
export function boothFront(): HTMLCanvasElement {
  return bake(420, 130, (g) => {
    g.translate(210, 0);
    g.fillStyle = 'rgba(12,4,40,.45)'; g.beginPath(); g.ellipse(0, 112, 190, 16, 0, 0, TAU); g.fill();
    g.fillStyle = C.amber; g.beginPath(); g.moveTo(-178, 22); g.lineTo(178, 22); g.lineTo(150, 112); g.lineTo(-150, 112); g.closePath(); g.fill();
    g.fillStyle = C.yellow; g.beginPath(); g.moveTo(-178, 22); g.lineTo(80, 22); g.lineTo(40, 112); g.lineTo(-150, 112); g.closePath(); g.fill();
    g.fillStyle = C.white; g.beginPath(); g.roundRect(-196, 8, 392, 20, 10); g.fill(); g.fillStyle = '#ffc7de'; g.beginPath(); g.roundRect(-196, 20, 392, 8, 4); g.fill();
  });
}
/** The mirror ball, r units in radius, on its string. */
export const mirrorBall = (r: number) => bake(r * 2 + 8, r * 2 + 8, (g) => {
  g.translate(r + 4, r + 4); dot(g, 0, 0, r + 3, C.limb); g.beginPath(); g.arc(0, 0, r - 1, 0, TAU); g.clip();
  const rows = 9;
  for (let j = 0; j < rows; j++) {
    const a0 = (j / rows - 0.5) * Math.PI, a1 = ((j + 1) / rows - 0.5) * Math.PI, y0 = Math.sin(a0) * r, y1 = Math.sin(a1) * r, w = Math.cos((a0 + a1) / 2) * r;
    for (let i = 0; i < 10; i++) {
      const x0 = Math.sin((i / 10 - 0.5) * Math.PI) * w, x1 = Math.sin(((i + 1) / 10 - 0.5) * Math.PI) * w, q = rand(i * 7 + j, 11);
      g.fillStyle = q > 0.86 ? C.white : q > 0.66 ? '#ffb3d6' : q > 0.45 ? C.hotPink : q > 0.25 ? C.hotBlue : '#8f7bd6'; g.fillRect(x0 + 1.5, y0 + 1.5, Math.max(1, x1 - x0 - 3), y1 - y0 - 3);
    }
  }
  g.fillStyle = 'rgba(23,10,63,.34)'; g.beginPath(); g.rect(-r, -r, r * 2, r * 2); g.arc(-r * 0.2, -r * 0.24, r * 1.02, 0, TAU, true); g.fill('evenodd');
}, SCALE);
/** Where the lamp hangs on the booth. */
export const LAMP = { x: BOOTH.x, y: BOOTH.y + 34 };
