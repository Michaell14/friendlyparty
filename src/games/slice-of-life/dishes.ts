/** The menu: outlines the phone, the rules and the picture all share. Units are 0..1000. */
export type DishId = 'toast' | 'melon' | 'egg' | 'pear' | 'fish' | 'steak' | 'cheese' | 'pie' | 'ginger' | 'croissant' | 'shrimp' | 'twins' | 'octopus' | 'italy';
/** half = two equal pieces, third = one piece of a third, eyes = equal halves with one spot on each side. */
export type Rule = 'half' | 'third' | 'eyes';
export interface Dish { id: DishId; rule: Rule; /** how it lies on the board, radians */ turn: number }

type Knot = [number, number, 1?]; // 1 = a sharp corner
interface Entry { name: string; prompt: string; knots: Knot[]; spots?: [number, number][] }

const HALF = 'Cut it exactly in half';
export const MENU: Record<DishId, Entry> = {
  toast: { name: 'Toast', prompt: HALF, knots: [[190, 830], [240, 885], [500, 890], [760, 885], [810, 830], [800, 470], [870, 370], [850, 220], [700, 130], [500, 110], [300, 130], [150, 220], [130, 370], [200, 470]] },
  melon: { name: 'Melon', prompt: HALF, knots: [[80, 320, 1], [500, 312], [920, 320, 1], [885, 520], [745, 705], [500, 780], [255, 705], [115, 520]] },
  egg: { name: 'Fried egg', prompt: HALF, knots: [[180, 420], [230, 230], [420, 210], [570, 120], [760, 200], [800, 400], [910, 560], [820, 750], [620, 750], [480, 880], [270, 820], [230, 640], [110, 550]] },
  pear: { name: 'Pear', prompt: HALF, knots: [[440, 130], [540, 150], [600, 290], [650, 430], [790, 590], [790, 780], [640, 910], [430, 915], [260, 800], [240, 620], [350, 470], [390, 320], [385, 190]] },
  fish: { name: 'Fish of the day', prompt: HALF, knots: [[60, 510], [180, 380], [370, 300], [470, 190, 1], [610, 290], [760, 420], [920, 260, 1], [860, 500], [940, 750, 1], [760, 590], [620, 690], [560, 820, 1], [440, 730], [280, 700], [140, 620]] },
  steak: { name: 'T-bone', prompt: HALF, knots: [[130, 390], [250, 210], [480, 160], [710, 190], [880, 330], [860, 540], [730, 640], [660, 770], [510, 890], [330, 850], [260, 690], [160, 580]] },
  cheese: { name: 'Cheese', prompt: 'Cut off exactly one third', knots: [[60, 700, 1], [840, 210, 1], [940, 380], [950, 760, 1]] },
  pie: { name: 'Cherry pie', prompt: 'Cut off exactly one third', knots: [[500, 940, 1], [150, 230, 1], [320, 140], [500, 112], [680, 140], [850, 230, 1]] },
  ginger: { name: 'Gingerbread', prompt: 'Cut off exactly one third', knots: [[500, 80], [620, 115], [660, 220], [615, 325], [720, 370], [860, 330], [930, 410], [870, 505], [700, 530], [680, 640], [760, 800], [740, 905], [630, 915], [550, 800], [500, 750], [450, 800], [370, 915], [260, 905], [240, 800], [320, 640], [300, 530], [130, 505], [70, 410], [140, 330], [280, 370], [385, 325], [340, 220], [380, 115]] },
  croissant: { name: 'Croissant', prompt: HALF, knots: [[70, 730], [90, 500], [240, 290], [500, 200], [770, 260], [920, 440], [950, 640], [860, 700], [770, 580], [640, 505], [500, 490], [370, 540], [280, 660], [170, 790]] },
  shrimp: { name: 'Shrimp', prompt: HALF, knots: [[760, 180], [600, 100], [340, 150], [160, 350], [140, 620], [280, 830], [510, 890], [700, 850], [830, 950, 1], [830, 840], [930, 760, 1], [730, 730], [560, 725], [400, 650], [350, 520], [400, 400], [540, 350], [710, 380], [830, 290]] },
  twins: { name: 'Double yolk', prompt: 'In half, one yolk on each side', knots: [[100, 540], [150, 340], [320, 260], [480, 330], [620, 170], [820, 200], [920, 390], [860, 580], [700, 650], [560, 690], [450, 860], [250, 850], [130, 710]], spots: [[310, 560], [715, 390]] },
  octopus: { name: 'Octopus', prompt: 'In half, one eye on each side', knots: [[380, 80], [530, 120], [600, 250], [570, 380], [620, 480], [760, 500], [870, 410], [950, 470], [880, 600], [700, 620], [780, 720], [920, 730], [930, 830], [780, 840], [640, 750], [660, 870], [590, 960], [510, 890], [500, 760], [420, 760], [370, 900], [270, 920], [260, 820], [320, 720], [200, 720], [90, 660], [120, 570], [240, 590], [240, 500], [180, 380], [160, 250], [230, 130]], spots: [[320, 300], [465, 300]] },
  italy: { name: 'Pizza Italia', prompt: HALF, knots: [[130, 230], [190, 140], [300, 110], [420, 60], [540, 90], [540, 170], [480, 220], [500, 300], [590, 390], [690, 490], [800, 570], [900, 650], [880, 710], [780, 670], [750, 720], [800, 800], [750, 870], [690, 930], [650, 870], [680, 760], [620, 670], [520, 610], [420, 520], [350, 410], [310, 310], [240, 270], [160, 290]] },
};

/** Smooth outline through the knots: `n` points per stretch, flat x,y list. */
function trace(knots: Knot[], n = 4): number[] {
  const out: number[] = [], k = knots.length;
  for (let i = 0; i < k; i++) {
    const a = knots[(i + k - 1) % k]!, b = knots[i]!, c = knots[(i + 1) % k]!, d = knots[(i + 2) % k]!;
    const m1x = b[2] ? c[0] - b[0] : (c[0] - a[0]) / 2, m1y = b[2] ? c[1] - b[1] : (c[1] - a[1]) / 2, m2x = c[2] ? c[0] - b[0] : (d[0] - b[0]) / 2, m2y = c[2] ? c[1] - b[1] : (d[1] - b[1]) / 2;
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2;
      out.push(h0 * b[0] + h1 * m1x + h2 * c[0] + h3 * m2x, h0 * b[1] + h1 * m1y + h2 * c[1] + h3 * m2y);
    }
  }
  return out;
}

/** The untouched outline in art space. */
export const outline = (id: DishId) => trace(MENU[id].knots);

export interface Placed { shape: number[]; spots: [number, number][]; /** art space to board space */ cx: number; cy: number; k: number; turn: number }
/** The dish as it lies on the board: turned, then scaled and centred to fill it. */
export function place(d: Dish): Placed {
  const raw = trace(MENU[d.id].knots), cos = Math.cos(d.turn), sin = Math.sin(d.turn), t = (x: number, y: number): [number, number] => [(x - 500) * cos - (y - 500) * sin, (x - 500) * sin + (y - 500) * cos];
  const pts: number[] = [];
  for (let i = 0; i < raw.length; i += 2) pts.push(...t(raw[i]!, raw[i + 1]!));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]!); x1 = Math.max(x1, pts[i]!); y0 = Math.min(y0, pts[i + 1]!); y1 = Math.max(y1, pts[i + 1]!); }
  const k = 900 / Math.max(x1 - x0, y1 - y0), cx = 500 - ((x0 + x1) / 2) * k, cy = 500 - ((y0 + y1) / 2) * k;
  return { shape: pts.map((v, i) => Math.round(v * k + (i % 2 ? cy : cx))), spots: (MENU[d.id].spots ?? []).map(([x, y]) => { const [a, b] = t(x, y); return [a * k + cx, b * k + cy]; }), cx, cy, k, turn: d.turn };
}

export interface Line { x1: number; y1: number; x2: number; y2: number }
const at = (l: Line, x: number, y: number) => (l.x2 - l.x1) * (y - l.y1) - (l.y2 - l.y1) * (x - l.x1);
/** Share of the area on the positive side of the line, 0..1. */
export function share(shape: number[], l: Line): number {
  let all = 0, part = 0, px = 0, py = 0, first = true, fx = 0, fy = 0;
  const n = shape.length / 2, add = (x: number, y: number) => { if (first) { fx = px = x; fy = py = y; first = false; return; } part += px * y - x * py; px = x; py = y; };
  for (let i = 0; i < n; i++) {
    const ax = shape[i * 2]!, ay = shape[i * 2 + 1]!, j = (i + 1) % n, bx = shape[j * 2]!, by = shape[j * 2 + 1]!, a = at(l, ax, ay), b = at(l, bx, by);
    all += ax * by - bx * ay;
    if (a >= 0) add(ax, ay);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); add(ax + (bx - ax) * t, ay + (by - ay) * t); }
  }
  if (!first) part += px * fy - fx * py;
  return all ? Math.min(1, Math.max(0, part / all)) : 0;
}

export const SPLIT_PENALTY = 15;
export interface Verdict { /** percent on the positive side */ a: number; /** percent away from what was asked */ err: number; /** both eyes ended up on one side */ squint: boolean }
export function judge(p: Placed, rule: Rule, l: Line): Verdict {
  const a = share(p.shape, l) * 100, off = rule === 'third' ? Math.min(Math.abs(a - 100 / 3), Math.abs(a - 200 / 3)) : Math.abs(a - 50);
  const squint = rule === 'eyes' && at(l, ...p.spots[0]!) * at(l, ...p.spots[1]!) > 0;
  return { a, err: off + (squint ? SPLIT_PENALTY : 0), squint };
}
/** The line at angle `ang` that leaves `want` (0..1) of the dish on its positive side. */
export function ideal(shape: number[], ang: number, want: number): Line {
  const dx = Math.cos(ang), dy = Math.sin(ang), line = (o: number): Line => ({ x1: 500 - dy * o - dx * 700, y1: 500 + dx * o - dy * 700, x2: 500 - dy * o + dx * 700, y2: 500 + dx * o + dy * 700 });
  let lo = -800, hi = 800;
  for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (share(shape, line(mid)) > want) lo = mid; else hi = mid; }
  return line((lo + hi) / 2);
}
