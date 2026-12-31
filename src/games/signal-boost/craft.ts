/** The satellite, part by part, as line work around its middle. Drafted by a committee. */
import { hatch, pattern, rand, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

export const LINE = '#f1f7ff', PAPER = '#1d4fa3', LAMP = '#ffd34d';
interface Piece { p: Path2D; /** lamp yellow, plain, coloured, or a mere line */ f?: 'lamp' | 'body' | 'none' | string; w?: number }
export interface Part { name: string; /** middle, for callouts and wires */ x: number; y: number; /** height range, for filling up */ y0: number; y1: number; list: Piece[] }

const P = (f: (p: Path2D) => void): Path2D => { const p = new Path2D(); f(p); return p; };
const circle = (x: number, y: number, r: number) => P((p) => p.arc(x, y, r, 0, TAU));

function waffle(s: 1 | -1): Piece[] {
  const x = (v: number) => s * v, out: Piece[] = [{ p: P((p) => { p.moveTo(x(150), 8); p.lineTo(x(212), 0); p.moveTo(x(150), 34); p.lineTo(x(212), 34); }), f: 'none', w: 7 }];
  out.push({ p: P((p) => { p.moveTo(x(212), -70); p.lineTo(x(452), -98); p.lineTo(x(452), 92); p.lineTo(x(212), 92); p.closePath(); }), f: 'body' });
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const x0 = 224 + c * 57, y0 = -62 - c * 6 + r * (50 + c * 2); out.push({ p: P((p) => p.roundRect(s > 0 ? x0 : -x0 - 46, y0, 46, 40 + c, 7)), f: (c + r) % 2 ? 'lamp' : 'body', w: 4 }); }
  return out;
}

/** Four per stage, in the order in which they light up. */
export function parts(): Part[] {
  const bulbs: Piece[] = [{ p: P((p) => { p.moveTo(-452, -96); p.quadraticCurveTo(-250, -10, -92, -112); p.moveTo(92, -112); p.quadraticCurveTo(250, -10, 452, -96); }), f: 'none', w: 4 }];
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const u = (i + 0.7) / 6.4, x = 452 + (92 - 452) * u, y = (1 - u) ** 2 * -96 + 2 * u * (1 - u) * -10 + u * u * -112; bulbs.push({ p: P((p) => p.ellipse(s * x, y + 17, 11, 15, 0, 0, TAU)), f: ['#ff6b5e', LAMP, '#4fd18b', '#ff8fcb'][i % 4]!, w: 4 }); }
  return [
    { name: 'HULL, ONE PREVIOUS OWNER', x: 0, y: 20, y0: -98, y1: 146, list: [
      { p: P((p) => p.roundRect(-150, -92, 300, 226, 34)), f: 'body', w: 7 }, { p: P((p) => p.roundRect(-126, -68, 200, 164, 30)), f: 'lamp' },
      { p: circle(112, -36, 20), f: 'body' }, { p: circle(112, 18, 20), f: 'body' }, { p: P((p) => { p.moveTo(112, -36); p.lineTo(124, -48); p.moveTo(112, 18); p.lineTo(98, 10); for (let i = 0; i < 4; i++) { p.moveTo(94, 58 + i * 13); p.lineTo(130, 58 + i * 13); } }), f: 'none', w: 5 } ] },
    { name: 'SOLAR WAFFLE', x: -332, y: 0, y0: -100, y1: 96, list: waffle(-1) },
    { name: 'SPARE WAFFLE', x: 332, y: 0, y0: -100, y1: 96, list: waffle(1) },
    { name: 'KETTLE DRIVE', x: 0, y: 200, y0: 134, y1: 276, list: [
      { p: P((p) => { p.moveTo(-62, 134); p.lineTo(62, 134); p.quadraticCurveTo(96, 190, 66, 236); p.lineTo(-66, 236); p.quadraticCurveTo(-96, 190, -62, 134); p.closePath(); }), f: 'body' },
      { p: P((p) => { p.moveTo(76, 172); p.quadraticCurveTo(112, 176, 128, 236); p.lineTo(104, 240); p.quadraticCurveTo(98, 208, 74, 210); p.closePath(); }), f: 'body' }, { p: P((p) => { p.moveTo(-80, 160); p.bezierCurveTo(-140, 150, -140, 236, -76, 222); }), f: 'none', w: 9 },
      { p: P((p) => { p.moveTo(-44, 236); p.lineTo(-58, 270); p.lineTo(58, 270); p.lineTo(44, 236); p.closePath(); }), f: 'lamp' } ] },
    { name: 'DISH, MOSTLY DRY', x: 190, y: -210, y0: -290, y1: -92, list: [
      { p: P((p) => { p.moveTo(108, -92); p.lineTo(196, -218); }), f: 'none', w: 9 },
      { p: P((p) => { p.moveTo(96, -274); p.bezierCurveTo(170, -330, 312, -232, 292, -138); p.quadraticCurveTo(262, -166, 243, -172); p.quadraticCurveTo(236, -190, 194, -206); p.quadraticCurveTo(172, -228, 145, -240); p.quadraticCurveTo(128, -258, 96, -274); p.closePath(); }), f: 'body' },
      { p: P((p) => { p.moveTo(216, -272); p.quadraticCurveTo(170, -262, 145, -240); p.moveTo(216, -272); p.quadraticCurveTo(204, -240, 194, -206); p.moveTo(216, -272); p.quadraticCurveTo(250, -220, 243, -172); }), f: 'none', w: 4 }, { p: circle(219, -279, 10), f: 'lamp' } ] },
    { name: 'REALLY GOOD AERIAL', x: -150, y: -210, y0: -300, y1: -92, list: [
      { p: P((p) => { p.moveTo(-84, -92); p.lineTo(-150, -212); }), f: 'none', w: 9 },
      { p: P((p) => { p.moveTo(-150, -212); p.lineTo(-262, -190); p.quadraticCurveTo(-282, -204, -268, -218); p.lineTo(-172, -262); p.lineTo(-66, -286); p.quadraticCurveTo(-48, -276, -58, -262); p.closePath(); p.moveTo(-172, -262); p.bezierCurveTo(-196, -290, -160, -312, -152, -288); }), f: 'none', w: 6 }, { p: circle(-272, -206, 11), f: 'lamp' }, { p: circle(-56, -276, 11), f: 'lamp' } ] },
    { name: 'NAVIGATOR', x: -214, y: 186, y0: 92, y1: 250, list: [
      { p: P((p) => { p.moveTo(-214, 92); p.lineTo(-214, 132); }), f: 'none', w: 6 }, { p: P((p) => { p.arc(-214, 190, 60, -1.05, Math.PI + 1.05); p.closePath(); }), f: 'body' },
      { p: P((p) => { p.moveTo(-268, 176); for (let i = 0; i < 6; i++) p.quadraticCurveTo(-263 + i * 18, i % 2 ? 184 : 168, -254 + i * 18, 176); }), f: 'none', w: 4 },
      { p: P((p) => { p.ellipse(-218, 206, 24, 15, 0, 0, TAU); p.moveTo(-196, 206); p.lineTo(-176, 192); p.lineTo(-176, 220); p.closePath(); }), f: '#ff9a4d', w: 4 }, { p: circle(-228, 202, 3), f: LINE, w: 3 } ] },
    { name: 'MOOD LIGHT', x: 214, y: 186, y0: 92, y1: 246, list: [
      { p: P((p) => { p.moveTo(214, 92); p.lineTo(214, 134); }), f: 'none', w: 6 }, { p: circle(214, 188, 54), f: 'body' },
      ...Array.from({ length: 9 }, (_, i) => ({ p: P((p) => p.rect(214 - 40 + (i % 3) * 28, 188 - 40 + Math.floor(i / 3) * 28, 22, 22)), f: i % 2 ? '#ff8fcb' : 'lamp', w: 3 })) ] },
    { name: 'DUCK', x: 4, y: -140, y0: -204, y1: -90, list: [
      { p: P((p) => { p.moveTo(-58, -132); p.quadraticCurveTo(-30, -126, -16, -138); p.arc(10, -166, 34, 2.4, 0.95); p.quadraticCurveTo(66, -112, 34, -94); p.lineTo(-34, -94); p.quadraticCurveTo(-60, -104, -58, -132); p.closePath(); }), f: 'lamp' },
      { p: P((p) => { p.moveTo(42, -176); p.quadraticCurveTo(70, -172, 70, -160); p.quadraticCurveTo(54, -154, 40, -158); p.closePath(); }), f: '#ff9a4d', w: 4 }, { p: circle(20, -176, 5), f: LINE, w: 4 }, { p: P((p) => { p.moveTo(-24, -116); p.quadraticCurveTo(-4, -96, 18, -114); }), f: 'none', w: 5 } ] },
    { name: 'VOICE OF REASON', x: -500, y: -90, y0: -190, y1: 10, list: [
      { p: P((p) => { p.moveTo(-452, 10); p.bezierCurveTo(-500, 14, -470, -60, -492, -86); }), f: 'none', w: 12 }, { p: P((p) => { p.moveTo(-484, -82); p.quadraticCurveTo(-500, -120, -472, -186); p.lineTo(-596, -140); p.quadraticCurveTo(-540, -110, -506, -76); p.closePath(); }), f: 'body' }, { p: P((p) => p.ellipse(-534, -163, 66, 20, -0.355, 0, TAU)), f: 'lamp' } ] },
    { name: 'WIND SOCK, NO WIND', x: 508, y: -90, y0: -190, y1: 20, list: [
      { p: P((p) => { p.moveTo(452, 20); p.lineTo(500, -176); }), f: 'none', w: 9 },
      { p: P((p) => { p.moveTo(498, -184); p.lineTo(558, -170); p.lineTo(546, -92); p.quadraticCurveTo(552, -70, 588, -66); p.quadraticCurveTo(604, -40, 570, -34); p.quadraticCurveTo(508, -34, 496, -72); p.quadraticCurveTo(486, -120, 498, -184); p.closePath(); }), f: 'body' },
      { p: P((p) => { p.moveTo(494, -160); p.lineTo(555, -146); p.lineTo(551, -124); p.lineTo(491, -138); p.closePath(); }), f: '#ff6b5e', w: 4 } ] },
    { name: 'TWELVE COLOURFUL FUSES', x: 0, y: -60, y0: -120, y1: 10, list: bulbs },
  ];
}

/** Dashed and faint: planned. */
export function ghost(g: G, part: Part, alpha = 0.42) {
  g.save(); g.globalAlpha *= alpha; g.strokeStyle = LINE; g.lineWidth = 3; g.setLineDash([11, 9]); g.lineJoin = 'round';
  for (const q of part.list) g.stroke(q.p);
  g.restore();
}
/** Solid, shaded and switched on. */
export function lit(g: G, part: Part) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = LINE;
  for (const q of part.list) {
    if (q.f !== 'none') {
      g.fillStyle = PAPER; g.fill(q.p); g.fillStyle = q.f === 'lamp' ? LAMP : q.f === 'body' || !q.f ? 'rgba(241,247,255,.2)' : q.f; g.fill(q.p);
      if (q.f === 'body') { g.save(); g.clip(q.p); g.globalAlpha *= 0.3; g.fillStyle = pattern(g, hatch(LINE, 12, 3)); const h = (part.y1 - part.y0) * 0.45; g.fillRect(-700, part.y1 - h, 1400, h + 20); g.restore(); }
    }
    g.lineWidth = q.w ?? 6; g.stroke(q.p);
  }
}

/** Earth, or something close to it. */
export function globe(g: G, r: number, spin: number) {
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = PAPER; g.fill(); g.fillStyle = 'rgba(241,247,255,.12)'; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 9; i++) {
    const a = ((i / 9) * TAU + spin) % TAU, x = Math.sin(a) * r, w = Math.cos(a); if (w <= 0.02) continue;
    const size = r * (0.2 + rand(i, 1) * 0.16), y = ((i % 3) - 1 + (rand(i, 2) - 0.5) * 0.5) * r * 0.55;
    g.beginPath(); for (let k = 0; k < 28; k++) { const q = (k / 28) * TAU, rr = size * (1 + 0.24 * Math.sin(q * 2 + i) + 0.17 * Math.sin(q * 3 + i * 2.3) + 0.07 * Math.sin(q * 7 + i)); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(q) * rr * w * 1.2, y + Math.sin(q) * rr * 0.8); } g.closePath();
    g.fillStyle = '#4fb98a'; g.fill(); g.lineWidth = 4; g.strokeStyle = LINE; g.stroke();
  }
  g.fillStyle = pattern(g, hatch('rgba(241,247,255,.35)', 12, 3)); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.arc(-r * 0.25, -r * 0.2, r, 0, TAU, true); g.fill('evenodd');
  g.restore(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = 7; g.strokeStyle = LINE; g.stroke();
}
