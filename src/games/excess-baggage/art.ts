/** Everything here is drawn in art pixels with exactly four colours; a square of the lining is 8 wide. Only the players bring a colour of their own. */
import { bake, pixelText, type G } from '@/engine/draw2d';
import type { PlayerInfo, PlayerShape } from '@/shared/types';
import { FORMS, SHAPES, THINGS, type Thing } from './items';

export const INKY = '#0f380f', DARK = '#306230', MID = '#8bac0f', PALE = '#cadc9f', Q = 8;
const TONES = ['', INKY, DARK, MID, PALE];
export const px = (g: G, color: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), w, h); };

/** A picture from a rule: fn says which tone a pixel has (0 = none), and everything gets a dark rim by itself. */
function plot(w: number, h: number, fn: (x: number, y: number) => number): HTMLCanvasElement {
  return bake(w, h, (g) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = fn(x, y); if (t) px(g, TONES[t]!, x, y); else if (fn(x - 1, y) || fn(x + 1, y) || fn(x, y - 1) || fn(x, y + 1)) px(g, INKY, x, y); } });
}
/** A picture typed out by hand: . = nothing, 1-4 = dark to light, * = the colour of whoever owns it. */
const typed = (rows: string[], own = PALE) => bake(Math.max(...rows.map((r) => r.length)), rows.length, (g) => rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = ch === '*' ? own : TONES[Number(ch) || 0]; if (c) px(g, c, x, y); })));
const disc = (x: number, y: number, cx: number, cy: number, rx: number, ry = rx) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const box = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

const SOCK = ['...1111.', '...1441.', '...1**1.', '...1441.', '.111**1.', '1*****1.', '14***41.', '.11111..'];
export const sockOf = (color: string) => typed(SOCK, color);

const ART: Record<Thing, () => HTMLCanvasElement> = {
  surf: () => plot(40, 8, (x, y) => { const half = 3.1 * Math.sqrt(Math.max(0, 1 - Math.abs((x - 18) / (x < 18 ? 18 : 21)) ** (x < 18 ? 4 : 2.6))); if (Math.abs(y - 3.5) > half || x < 1 || x > 38) return 0; return (x > 7 && x < 11) || x === 12 ? 2 : x > 29 ? 3 : y === 3 || y === 4 ? (y === 3 ? 3 : 4) : 4; }),
  guitar: () => plot(32, 16, (x, y) => {
    if (box(x, y, 27, 1, 30, 6)) return (x === 28 || x === 30) && (y === 1 || y === 6) ? 2 : 4;
    if (box(x, y, 15, 3, 26, 4)) return x % 3 === 0 ? 4 : 2;
    if (!disc(x, y, 5.4, 9.4, 4.8, 5.1) && !disc(x, y, 11.5, 5.6, 4, 4.2) && !disc(x, y, 9, 7.5, 3.4)) return 0;
    if (disc(x, y, 9.6, 6.6, 1.7)) return 1;
    if (box(x, y, 3, 9, 4, 12)) return 2;
    return x + y < 11 || (x > 9 && y < 4) ? 4 : 3;
  }),
  cactus: () => plot(16, 24, (x, y) => {
    if (y > 16) return box(x, y, 1, 17, 6, 18) ? 4 : box(x, y, 2, 19, 6, 22) && !(y > 20 && x === 6) ? 2 : 0;
    if (y < 3 && box(x, y, 3, 1, 4, 2)) return 4;
    if (box(x, y, 2, 3, 6, 16) && !(y === 3 && (x === 2 || x === 6))) return x === 2 || x === 6 ? 3 : (x + y * 2) % 5 === 0 ? 4 : x === 4 ? 2 : 3;
    if (box(x, y, 7, 11, 13, 13) || box(x, y, 11, 8, 13, 13)) return (x + y) % 4 === 0 ? 4 : 3;
    return 0;
  }),
  cheese: () => plot(16, 16, (x, y) => { if (x < 1 || y > 14 || x > y - 0.5 || x > 14 || y < 1) return 0; if (y > 12) return 3; if (disc(x, y, 3.6, 10, 1.9) || disc(x, y, 8.4, 11, 1.2) || disc(x, y, 2.8, 5.6, 0.9)) return 2; return x > y - 2 ? 3 : 4; }),
  balloon: () => plot(16, 24, (x, y) => { if (disc(x, y, 7.5, 7, 6.6, 6.2)) return disc(x, y, 5, 4.4, 1.9) ? 4 : disc(x, y, 6, 5.6, 5.8, 5.2) ? 3 : 2; if (box(x, y, 9, 14, 11, 15)) return 2; if (y > 15 && y < 23) return x === [11, 11, 12, 12, 11, 11, 12, 12][y - 15]! ? 4 : 0; return 0; }),
  boot: () => plot(16, 24, (x, y) => { if (y > 20 && y < 23 && box(x, y, 1, 21, 14, 22)) return y === 22 ? 2 : 4; if (box(x, y, 1, 1, 6, 20) || (disc(x, y, 8, 20, 6.4, 4.6) && y < 21)) return y < 4 ? (y === 3 ? 2 : 4) : x === 2 && y < 17 ? 4 : 3; return 0; }),
  brolly: () => plot(24, 24, (x, y) => {
    if (x > 10 && x < 13 && y < 2) return 2;
    if (y < 9 && disc(x, y, 11.5, 9, 10.9, 7.8)) { if (y === 8 && [3, 4, 11, 12, 19, 20].includes(x)) return 0; const u = (x - 11.5) / Math.sqrt(1.02 - ((y - 9) / 7.8) ** 2); return Math.floor((u + 11) / 5.6) % 2 ? 3 : 4; }
    if (box(x, y, 11, 9, 12, 20)) return x === 11 ? 4 : 2;
    if (box(x, y, 8, 21, 12, 22) && !(x === 12 && y === 22)) return 4;
    return x === 8 && y === 20 ? 4 : 0;
  }),
  duck: () => plot(24, 16, (x, y) => {
    if (box(x, y, 1, 5, 6, 7) && !(y === 7 && x < 3)) return y === 6 ? 1 : 2;
    if (disc(x, y, 10.5, 5.2, 4.3)) return box(x, y, 9, 3, 10, 4) ? 1 : disc(x, y, 9.4, 3.6, 3) ? 4 : 3;
    if (disc(x, y, 15, 11.2, 7, 3.9) || box(x, y, 20, 8, 22, 10)) return disc(x, y, 15.5, 10.8, 3.8, 1.9) ? 4 : y > 13 ? 2 : 3;
    return 0;
  }),
  flamingo: () => plot(16, 24, (x, y) => {
    if (box(x, y, 11, 3, 14, 4)) return 2; if (box(x, y, 12, 5, 14, 6)) return 1;
    if (disc(x, y, 9, 3.4, 2.3)) return x === 9 && y === 3 ? 1 : 4;
    if (box(x, y, 3, 1, 8, 2) || box(x, y, 1, 2, 3, 9)) return 4;
    if (disc(x, y, 3.8, 11.5, 3.2, 4)) return disc(x, y, 3.5, 12, 1.6, 2) ? 3 : 4;
    if (x === 4 && y > 14 && y < 22) return 3;
    return box(x, y, 2, 22, 6, 22) ? 3 : 0;
  }),
  squeeze: () => plot(24, 16, (x, y) => {
    if (box(x, y, 1, 1, 6, 14)) return x > 3 && x < 6 && y > 1 && y < 14 ? (y % 2 ? 4 : 1) : 3;
    if (box(x, y, 17, 1, 22, 14)) return (x === 19 || x === 21) && y > 2 && y < 13 && y % 3 === 0 ? 4 : 2;
    if (box(x, y, 7, 2, 16, 13)) { const fold = (x - 7) % 3; if (fold === 1 && (y === 2 || y === 13)) return 0; return fold === 0 ? 4 : fold === 1 ? 1 : 3; }
    return 0;
  }),
  aunt: () => typed(['1111111111111111', '1333333333333331', '1311111111111131', '1312222112222131', '1312221331222131', '1312213333122131', '1312244444422131', '1312414441442131', '1312444444442131', '1312444114442131', '1312244444422131', '1312221441222131', '1313333443333131', '1313333333333131', '1311111111111131', '1111111111111111']),
  phones: () => plot(24, 16, (x, y) => {
    if (box(x, y, 1, 8, 6, 14)) return x < 3 ? 4 : x === 6 ? 2 : 3; if (box(x, y, 17, 8, 22, 14)) return x > 20 ? 4 : x === 17 ? 2 : 3;
    return y < 9 && disc(x, y, 11.5, 11, 10.5, 10) && !disc(x, y, 11.5, 11.4, 8, 7.2) ? (y < 3 ? 4 : 3) : 0;
  }),
  bread: () => plot(24, 8, (x, y) => { const half = x < 4 || x > 19 ? 2.1 : 2.9; if (x < 1 || x > 22 || Math.abs(y - 3.5) > half) return 0; return (x + y) % 6 < 2 && y < 6 && x > 3 && x < 21 ? 4 : y > 5 ? 2 : 3; }),
  gnome: () => typed(['...11...', '..1441..', '..1441..', '.144441.', '.144441.', '14444441', '11111111', '.144441.', '.114411.', '13333331', '13333331', '.133331.', '12133121', '12211221', '12222221', '11111111']),
  clock: () => typed(['.11..11.', '11333311', '13444431', '13414431', '13411431', '13444431', '11333311', '.11..11.']),
  sock: () => sockOf(MID),
  cat: () => typed(CATS.calm),
};
const CATS = {
  calm: ['.1...1..........', '141.141.1111111.', '1441444134343441', '1444444144343441', '1411411144444441', '1443344144444341', '.14444113333331.', '..1111111111111.'],
  wake: ['.1...1.......11.', '141.141.11111431', '1441444134343441', '1414141144343441', '1414141144444441', '1443344144444341', '.14444113333331.', '..1111111111111.'],
};

/** A quarter turn at a time, without losing a pixel. */
function turned(c: HTMLCanvasElement, r: number): HTMLCanvasElement {
  const w = r % 2 ? c.height : c.width, h = r % 2 ? c.width : c.height;
  return bake(w, h, (g) => { g.translate(w / 2, h / 2); g.rotate((r * Math.PI) / 2); g.drawImage(c, -c.width / 2, -c.height / 2); });
}
const quarter = (c: HTMLCanvasElement) => [0, 1, 2, 3].map((r) => turned(c, r));
export const things = Object.fromEntries(THINGS.map((t) => [t, quarter(ART[t]())])) as unknown as Record<Thing, HTMLCanvasElement[]>;
export const awake = quarter(typed(CATS.wake));

/** The squares a thing takes up, as one dark patch with a rim, so that full and free never look alike. */
export const patches = Object.fromEntries(THINGS.map((t) => [t, FORMS[t].map((f) => bake(f.w * Q, f.h * Q, (g) => { for (const [x, y] of f.cells) px(g, DARK, x * Q, y * Q, Q, Q); rimOf(g, f.cells, INKY, 0); }))])) as unknown as Record<Thing, HTMLCanvasElement[]>;
/** Lines along the outside of a group of squares. `out` moves them outwards. */
export function rimOf(g: G, cells: readonly (readonly [number, number])[], color: string, out: number) {
  const has = (x: number, y: number) => cells.some((c) => c[0] === x && c[1] === y); g.fillStyle = color;
  for (const [x, y] of cells) {
    const X = x * Q, Y = y * Q;
    if (!has(x, y - 1)) g.fillRect(X - out, Y - out, Q + out * 2, 1); if (!has(x, y + 1)) g.fillRect(X - out, Y + Q - 1 + out, Q + out * 2, 1);
    if (!has(x - 1, y)) g.fillRect(X - out, Y - out, 1, Q + out * 2); if (!has(x + 1, y)) g.fillRect(X + Q - 1 + out, Y - out, 1, Q + out * 2);
  }
}
/** What comes next, small: squares of `s` pixels. */
export function mini(g: G, t: Thing, cx: number, cy: number, s: number) {
  const f = FORMS[t][SHAPES[t].length > SHAPES[t][0].length ? 1 : 0]!, x0 = Math.round(cx - (f.w * s) / 2), y0 = Math.round(cy - (f.h * s) / 2);
  for (const [x, y] of f.cells) px(g, INKY, x0 + x * s - 1, y0 + y * s - 1, s + 2, s + 2);
  for (const [x, y] of f.cells) { px(g, DARK, x0 + x * s, y0 + y * s, s, s); px(g, MID, x0 + x * s, y0 + y * s, s - 1, s - 1); }
}

/* ------------------------------------------------------------------ suitcases */

export const CW = 54, CH = 62, RIM = 3;
/** The open case: lining with squares, a rim in the owner's colour. The inside starts at RIM. */
export const openCase = (color: string) => bake(CW, CH, (g) => {
  px(g, INKY, 1, 0, CW - 2, CH); px(g, INKY, 0, 1, CW, CH - 2); px(g, color, 1, 1, CW - 2, CH - 2); px(g, INKY, RIM - 1, RIM - 1, CW - 4, CH - 4); px(g, PALE, RIM, RIM, 48, 56);
  // Marks only where squares meet: a free one stays plain, so that a gap is the calmest thing in the whole case.
  for (let y = 1; y < 7; y++) for (let x = 1; x < 6; x++) px(g, MID, RIM + x * Q - 1, RIM + y * Q - 1, 2, 2);
});
/** The lid: leather, two belts in the owner's colour, corners, and a sticker for the number. */
export const lidOf = (color: string) => bake(CW, CH, (g) => {
  px(g, INKY, 1, 0, CW - 2, CH); px(g, INKY, 0, 1, CW, CH - 2); px(g, DARK, 1, 1, CW - 2, CH - 2); px(g, MID, 2, 1, CW - 4, 1); px(g, MID, 1, 2, 1, CH - 4);
  for (let y = 4; y < CH - 3; y += 3) for (let x = 3 + (y % 2) * 2; x < CW - 3; x += 4) px(g, INKY, x, y);
  for (const x of [7, CW - 13]) { px(g, INKY, x - 1, 1, 8, CH - 2); px(g, color, x, 1, 6, CH - 2); for (let y = 4; y < CH - 2; y += 4) { px(g, INKY, x + 1, y); px(g, INKY, x + 4, y); } }
  for (const [x, y] of [[1, 1], [CW - 7, 1], [1, CH - 7], [CW - 7, CH - 7]] as const) { px(g, INKY, x, y, 6, 6); px(g, PALE, x + 1, y + 1, 4, 4); px(g, MID, x + 2, y + 2, 2, 2); }
});

/* ------------------------------------------------------------------ the hall */

const FLAPS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+=:!.,-', FW = 9, FH = 10;
/** The departure board: letters that clatter past each other until the right one is on top. */
export function departures(cols: number) {
  const tiles = new Map<string, HTMLCanvasElement>(), cells = [0, 1].map(() => Array.from({ length: cols }, () => ({ now: ' ', want: ' ', i: 0, wait: 0, half: 0 })));
  const tile = (ch: string) => { let t = tiles.get(ch); if (!t) { t = bake(FW - 1, FH, (g) => { px(g, INKY, 0, 0, FW - 1, FH); px(g, DARK, 0, 5, FW - 1, 1); if (ch !== ' ') pixelText(g, ch, 1, 1, { color: PALE, outline: INKY }); px(g, DARK, 0, 5); px(g, DARK, FW - 2, 5); }); tiles.set(ch, t); } return t; };
  return {
    width: cols * FW + 5, height: FH * 2 + 5,
    /** Two lines of text. Nothing happens while they stay the same. */
    show(a: string, b: string) { [a, b].forEach((s, r) => { const text = s.slice(0, cols), pad = (cols - [...text].length) >> 1, row = [...`${' '.repeat(pad)}${text}`.padEnd(cols)]; cells[r]!.forEach((c, i) => { if (c.want !== row[i]) { c.want = row[i]!; c.wait = i * 0.014 + r * 0.1; } }); }); },
    /** How many flaps are moving right now. */
    step(dt: number) { let busy = 0; for (const row of cells) for (const c of row) { if (c.now === c.want) continue; busy++; if ((c.wait -= dt) > 0) continue; c.half += dt; if (c.half < 0.035) continue; c.half = 0; c.i++; if (c.i > 7 || !FLAPS.includes(c.want)) { c.now = c.want; c.i = 0; } else c.now = FLAPS[(FLAPS.indexOf(c.want) - 8 + c.i + FLAPS.length * 2) % FLAPS.length]!; } return busy; },
    draw(g: G, x: number, y: number) { px(g, INKY, x - 1, y - 1, cols * FW + 6, FH * 2 + 7); px(g, MID, x, y, cols * FW + 4, FH * 2 + 5); px(g, DARK, x + 1, y + 1, cols * FW + 2, FH * 2 + 3); cells.forEach((row, r) => row.forEach((c, i) => g.drawImage(tile(c.now), x + 2 + i * FW, y + 2 + r * (FH + 1)))); },
  };
}

/** A small aeroplane that looks pleased to be one. */
export const jet = typed([
  '.11.........................', '.1441.......................', '.14441......................', '.144441.....................', '.1444441111111111111111.....', '1144444444444444444444411...', '133444441441441441441444411.', '.1333444444444444444444144441', '..113333333333333333333333331', '....1113333441111113333311111', '.......113334411...1111......', '........1133344411..........', '.........11333441...........', '...........111111...........',
]);
export const cloud = typed(['.......11111........', '....1114444411......', '..1144444444441111..', '.144444444444444441.', '14444444444444444441', '13333333333333333331', '.111111111111111111.']);

const SHAPE: Record<PlayerShape, string[]> = {
  circle: ['.111.', '11111', '11111', '11111', '.111.'], triangle: ['..1..', '..1..', '.111.', '.111.', '11111'], square: ['11111', '11111', '11111', '11111', '11111'], star: ['..1..', '11111', '.111.', '11.11', '1...1'],
  diamond: ['..1..', '.111.', '11111', '.111.', '..1..'], cross: ['..1..', '..1..', '11111', '..1..', '..1..'], heart: ['11.11', '11111', '11111', '.111.', '..1..'], hex: ['.111.', '11111', '1...1', '11111', '.111.'],
};
/** The player's shape on the player's colour, with a point downwards: "this one". */
export const pointer = (p: PlayerInfo) => bake(11, 14, (g) => { px(g, INKY, 1, 0, 9, 11); px(g, INKY, 0, 1, 11, 9); px(g, INKY, 3, 11, 5, 1); px(g, INKY, 4, 12, 3, 1); px(g, INKY, 5, 13); px(g, p.color, 1, 1, 9, 9); px(g, p.color, 4, 10, 3, 1); px(g, p.color, 5, 11); SHAPE[p.shape].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '1') px(g, INKY, 3 + x, 3 + y); })); });

/** The wall behind the board, with windows onto the runway. */
export const wall = (w: number, h: number, board: number) => bake(w, h, (g) => {
  px(g, DARK, 0, 0, w, h); px(g, INKY, 0, h - 1, w, 1);
  const side = (w - board) / 2 - 6; if (side < 20) return;
  for (const x of [3, w - side - 3]) { px(g, INKY, x - 1, 15, side + 2, h - 18); px(g, PALE, x, 16, side, h - 20); px(g, MID, x, h - 10, side, 6); px(g, INKY, x, h - 11, side, 1); for (let i = 4; i < side; i += 9) px(g, PALE, x + i, h - 7, 5, 1); px(g, INKY, x + Math.round(side / 2), 15, 1, h - 18); }
});
/** The view from a seat. The worse the seat, the further down the blind: 0 = open, 1 = shut. */
export function porthole(g: G, cx: number, cy: number, w: number, h: number, blind: number, drift: number) {
  const x = Math.round(cx - w / 2), y = Math.round(cy - h / 2); px(g, INKY, x + 2, y, w - 4, h); px(g, INKY, x + 1, y + 1, w - 2, h - 2); px(g, INKY, x, y + 2, w, h - 4); px(g, MID, x + 2, y + 1, w - 4, h - 2); px(g, MID, x + 1, y + 2, w - 2, h - 4);
  g.save(); g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip(); for (const [k, oy] of [[0, h * 0.6], [1, h * 0.25]] as const) g.drawImage(cloud, Math.round(x + w - ((drift * (k ? 4 : 7) + k * 21) % (w + 24))), Math.round(y + oy)); px(g, DARK, x + 2, y + 2, w - 4, Math.round((h - 4) * blind)); for (let i = 3; i < (h - 4) * blind; i += 3) px(g, INKY, x + 2, y + 1 + i, w - 4, 1); g.restore();
}
/** The plane of the last picture, nose to the right, flown by somebody's cat. */
export const plane = bake(372, 124, (c) => {
  const body = (x: number, y: number) => { const t = x > 286 ? Math.sqrt(Math.max(0, 1 - ((x - 286) / 74) ** 2)) : 1, mid = 42 + Math.max(0, x - 286) * 0.1; return Math.abs(y - mid) <= 39 * t; };
  for (let y = 0; y < 90; y++) for (let x = 0; x < 366; x++) { if (!body(x, y)) { if (body(x - 1, y) || body(x, y - 1) || body(x, y + 1)) px(c, INKY, x, y); continue; } px(c, y > 72 || (y > 66 && (x + y) % 2) ? MID : PALE, x, y); }
  for (let x = 0; x < 366; x++) for (const y of [62, 63, 64]) if (body(x, y)) px(c, y === 62 ? INKY : DARK, x, y);
  for (let x = 24; x < 290; x += 46) { px(c, MID, x, 6, 1, 54); px(c, MID, x - 2, 8); px(c, MID, x + 2, 8); }
  // The cockpit, and who is in it.
  px(c, INKY, 312, 26, 34, 20); px(c, MID, 313, 27, 32, 18); px(c, INKY, 333, 26, 1, 20);
  const pilot = ['..11111111..', '..12222221..', '.1111441111.', '.1.111111.1.', '141......141', '144111111441', '144444444441', '141144441141', '141144441141', '144441144441', '144414414441', '.1444444441.', '..14444441..'];
  pilot.forEach((r, y) => [...r].forEach((ch, x) => { const col = TONES[Number(ch) || 0]; if (col && y + 28 < 45) px(c, col, 317 + x, 30 + y); }));
  // A wing towards us, with an engine.
  for (let i = 0; i < 46; i++) { const x0 = 150 - Math.round(i * 1.9), w = 92 - Math.round(i * 0.9); px(c, INKY, x0 - 1, 72 + i, w + 2, 1); px(c, i < 3 ? PALE : i % 9 === 8 ? INKY : DARK, x0, 72 + i, w, 1); px(c, MID, x0 + w - 7, 72 + i, 6, 1); } px(c, INKY, 62, 118, 54, 1);
  c.translate(-22, -4); px(c, INKY, 168, 90, 44, 26); px(c, INKY, 166, 93, 48, 20); px(c, MID, 168, 92, 40, 22); px(c, PALE, 170, 94, 36, 3); px(c, DARK, 168, 108, 40, 6); px(c, INKY, 206, 92, 1, 22); px(c, PALE, 207, 93, 5, 20); px(c, INKY, 212, 95, 2, 16);
});
/** A stretch of conveyor belt, 12 pixels long, as high as asked for. */
export const belt = (h: number) => bake(12, h, (g) => { px(g, INKY, 0, 0, 12, h); px(g, DARK, 0, 3, 11, h - 6); px(g, MID, 0, 1, 12, 1); px(g, MID, 0, h - 2, 12, 1); for (let y = 5; y < h - 4; y += 4) px(g, INKY, 5 + ((y >> 2) % 2) * 2, y, 2, 1); });
/** Where the owner stands: a light panel, so that everybody can be found at once. */
export const booth = (w: number, h: number, color: string) => bake(w, h, (g) => { px(g, INKY, 0, 0, w, h); px(g, PALE, 1, 1, w - 2, h - 2); px(g, color, 1, h - 11, w - 2, 1); px(g, INKY, 1, h - 10, w - 2, 9); });

