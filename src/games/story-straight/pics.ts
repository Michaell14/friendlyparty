import type { AlibiPic } from '@/content/alibis';
import { bake, halftone, pattern } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

/**
 * Ninety small comic pictures, each a few shapes in a 100 x 100 box, in the seven inks the paper can afford.
 * Drawn once in a larger size; everything on the TV is scaled from that.
 */
export const INK = '#1f1b2d';
const RED = '#e4412e', YEL = '#ffcf33', BLU = '#3f78c4', SKY = '#9fd0ea', GRN = '#5fae57', BRN = '#a9683c', TAN = '#e8b77c', CRM = '#fff4dc', GRY = '#a7a3b5', ORG = '#f28a35', PNK = '#f7a3b5', DRK = '#4a4560', PUR = '#8d68b8', SKIN = '#f6c9a0';

type G = CanvasRenderingContext2D;
interface Pen {
  /** ellipse */ o(x: number, y: number, rx: number, ry?: number, c?: string, rot?: number): void;
  /** closed shape */ p(d: string, c?: string): void;
  /** line in one colour with an outline, or plain ink */ l(d: string, w?: number, c?: string): void;
  /** spot without outline */ d(x: number, y: number, r?: number, c?: string): void;
  /** rounded box */ r(x: number, y: number, w: number, h: number, c?: string, q?: number): void;
  /** two eyes */ e(x1: number, x2: number, y: number, r?: number): void;
}
function pen(g: G): Pen {
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK;
  const both = (c: string | undefined, path: Path2D) => { if (c) { g.fillStyle = c; g.fill(path); } g.lineWidth = 4.6; g.strokeStyle = INK; g.stroke(path); };
  const self: Pen = {
    o(x, y, rx, ry = rx, c = CRM, rot = 0) { const q = new Path2D(); q.ellipse(x, y, rx, ry, rot, 0, TAU); both(c, q); },
    p(d, c = CRM) { both(c, new Path2D(`${d}Z`)); },
    l(d, w = 4.6, c) { const q = new Path2D(d); if (c) { g.lineWidth = w + 8.6; g.strokeStyle = INK; g.stroke(q); } g.lineWidth = w; g.strokeStyle = c ?? INK; g.stroke(q); },
    d(x, y, r = 3.6, c = INK) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); },
    r(x, y, w, h, c = CRM, q = 5) { const b = new Path2D(); b.roundRect(x, y, w, h, q); both(c, b); },
    e(x1, x2, y, r = 3.8) { self.d(x1, y, r); self.d(x2, y, r); },
  };
  return self;
}

const D: Record<AlibiPic, (k: Pen, g: G) => void> = {
  bear: (k) => { k.o(24, 26, 12, 12, BRN); k.o(76, 26, 12, 12, BRN); k.o(50, 54, 37, 34, BRN); k.o(50, 68, 17, 13, TAN); k.o(50, 61, 6, 4.5, INK); k.e(35, 65, 47, 4.4); k.l('M50 66V73M43 75Q50 80 57 75'); },
  camel: (k) => { k.l('M30 64V92M42 64V92M62 64V92M72 64V92', 7, TAN); k.p('M12 66Q10 46 22 46Q28 22 40 44Q48 52 54 44Q66 20 74 46Q78 44 79 32Q78 14 92 16Q99 20 95 28L88 32Q90 70 68 72H22Q12 74 12 66', TAN); k.d(88, 23, 2.8); k.l('M12 60Q5 64 7 74'); },
  chicken: (k) => { k.l('M42 78V94H36M56 78V94H50', 4, ORG); k.p('M58 18Q56 6 64 10Q67 2 73 9Q82 6 79 22', RED); k.p('M14 34Q16 54 32 48Q50 46 54 26Q60 14 74 19Q86 26 80 48Q80 82 48 84Q16 84 14 34', '#ffffff'); k.p('M81 30L96 36L81 42', YEL); k.d(70, 30, 4); k.p('M34 58Q46 74 60 58Q48 52 34 58', CRM); k.p('M78 44Q88 48 80 56Q74 52 78 44', RED); },
  cow: (k) => { k.p('M26 26Q12 26 14 8Q22 18 34 18', CRM); k.p('M74 26Q88 26 86 8Q78 18 66 18', CRM); k.o(14, 38, 13, 7, PNK, 0.3); k.o(86, 38, 13, 7, PNK, -0.3); k.p('M24 24Q50 10 76 24Q82 50 70 74H30Q18 50 24 24', '#ffffff'); k.p('M26 24Q44 14 46 34Q40 52 24 46', DRK); k.o(50, 76, 28, 17, PNK); k.d(40, 74, 4); k.d(60, 74, 4); k.d(38, 44, 5.4, '#ffffff'); k.e(38, 64, 44, 4); k.l('M42 85Q50 90 58 85'); },
  crab: (k) => { k.l('M24 70L8 80M26 78L14 92M76 70L92 80M74 78L86 92', 5, RED); k.l('M26 56Q12 50 16 36M74 56Q88 50 84 36', 6, RED); k.p('M16 38Q0 30 8 10L18 22L28 10Q34 32 16 38', RED); k.p('M84 38Q100 30 92 10L82 22L72 10Q66 32 84 38', RED); k.l('M42 48V32M58 48V32', 4, RED); k.o(50, 64, 32, 21, RED); k.o(42, 28, 7, 7, '#ffffff'); k.o(58, 28, 7, 7, '#ffffff'); k.e(43, 57, 28, 3.2); k.l('M38 70Q50 80 62 70'); },
  dog: (k) => { k.o(50, 52, 31, 33, TAN); k.p('M26 24Q6 22 8 52Q10 68 20 64Q28 50 32 32', BRN); k.p('M74 24Q94 22 92 52Q90 68 80 64Q72 50 68 32', BRN); k.p('M44 76Q44 94 52 94Q60 92 58 76', PNK); k.o(50, 66, 18, 14, CRM); k.o(50, 57, 7, 5, INK); k.l('M50 62V70M40 74Q50 80 60 74'); k.e(38, 62, 44, 4.4); },
  duck: (k) => { k.p('M10 56Q12 90 52 90Q92 88 92 48Q80 60 62 54Q60 48 62 40H30Q30 54 10 56', YEL); k.o(44, 30, 22, 21, YEL); k.p('M24 28Q6 26 6 34Q8 42 26 39', ORG); k.d(38, 25, 4.4); k.p('M46 64Q60 82 78 64Q62 56 46 64', '#ffe58a'); },
  elephant: (k) => { k.o(18, 42, 17, 24, GRY); k.o(82, 42, 17, 24, GRY); k.o(18, 42, 9, 15, PNK); k.o(82, 42, 9, 15, PNK); k.p('M26 36Q28 12 50 12Q72 12 74 36Q74 56 62 62Q60 78 66 84Q74 86 76 78L86 80Q84 98 64 96Q46 92 42 62Q26 56 26 36', GRY); k.e(38, 62, 38, 4); k.l('M46 70H58M48 79H60', 3); },
  fish: (k) => { k.p('M66 50L94 26Q88 50 94 74', ORG); k.p('M6 52Q20 22 48 24Q66 28 76 50Q64 76 44 78Q18 78 6 52', ORG); k.p('M36 25Q48 8 62 31', YEL); k.p('M38 78Q50 92 58 70', YEL); k.o(26, 46, 7, 7, '#ffffff'); k.d(25, 46, 3.4); k.l('M44 36Q54 50 44 66', 3.6); k.l('M12 60Q18 62 22 58'); },
  flamingo: (k) => { k.l('M52 66V94H62M44 64L38 80L52 82', 4, PNK); k.l('M36 54Q10 40 24 22Q34 8 48 18', 9, PNK); k.o(54, 54, 28, 18, PNK, 0.12); k.p('M76 50L98 42L88 62', RED); k.o(50, 19, 11, 9, PNK); k.p('M58 13Q78 14 72 34Q66 30 58 25', CRM); k.p('M72 34Q78 20 68 16L67 28', INK); k.d(51, 17, 2.8); k.l('M44 54Q58 66 72 54', 3.4); },
  frog: (k) => { k.o(28, 26, 14, 14, GRN); k.o(72, 26, 14, 14, GRN); k.p('M8 58Q8 28 50 28Q92 28 92 58Q90 86 50 86Q10 86 8 58', GRN); k.o(28, 25, 8, 8, '#ffffff'); k.o(72, 25, 8, 8, '#ffffff'); k.e(30, 70, 26, 4); k.l('M20 58Q50 80 80 58'); k.e(45, 55, 46, 2); k.d(22, 66, 5, PNK); k.d(78, 66, 5, PNK); },
  goose: (k) => { k.l('M46 82V94H54M60 82V94H68', 4, ORG); k.p('M30 20Q30 6 44 7Q56 8 54 28Q50 46 60 50Q82 46 94 40Q94 84 54 86Q28 84 32 58Q38 42 30 20', '#ffffff'); k.p('M31 13L10 24L33 27', ORG); k.d(40, 16, 3.8); k.p('M50 62Q66 76 82 58Q64 54 50 62', GRY); },
  hedgehog: (k) => { k.p('M22 66L14 50L26 48L20 32L34 34L34 18L46 27L54 12L62 27L76 18L76 34L90 34L84 48L97 56L88 66L95 78H30', BRN); k.p('M38 82Q4 84 4 68Q14 48 34 48Q50 60 38 82', TAN); k.o(7, 66, 5, 5, INK); k.d(25, 60, 3.8); k.l('M14 75Q20 78 25 74'); k.o(40, 84, 8, 5, TAN); k.o(74, 82, 8, 5, TAN); },
  octopus: (k) => { k.l('M28 60Q8 60 12 80M38 64Q26 80 14 92M50 66V94M62 64Q74 80 86 92M72 60Q92 60 88 80', 8, PUR); k.p('M20 42Q20 8 50 8Q80 8 80 42Q80 68 50 70Q20 68 20 42', PUR); k.o(40, 42, 8, 9, '#ffffff'); k.o(60, 42, 8, 9, '#ffffff'); k.e(41, 59, 43, 4); k.l('M44 58Q50 62 56 58'); },
  owl: (k) => { k.p('M18 12L34 20Q50 14 66 20L82 12Q90 88 50 92Q10 88 18 12', BRN); k.p('M34 56Q50 48 66 56Q66 84 50 86Q34 84 34 56', TAN); k.o(34, 38, 15, 15, '#ffffff'); k.o(66, 38, 15, 15, '#ffffff'); k.d(36, 39, 6.4); k.d(64, 39, 6.4); k.p('M44 46H56L50 58', ORG); k.l('M44 66L50 70L56 66M44 76L50 80L56 76', 3); },
  penguin: (k) => { k.o(34, 90, 13, 6, ORG); k.o(66, 90, 13, 6, ORG); k.p('M22 40L6 66L22 66M78 40L94 66L78 66', DRK); k.p('M20 46Q20 8 50 8Q80 8 80 46Q88 90 50 90Q12 90 20 46', DRK); k.p('M50 30Q36 20 32 36Q22 82 50 84Q78 82 68 36Q64 20 50 30', '#ffffff'); k.e(41, 59, 36, 4); k.p('M42 44H58L50 54', ORG); },
  pig: (k) => { k.p('M18 36Q10 12 24 12Q36 16 40 24', PNK); k.p('M82 36Q90 12 76 12Q64 16 60 24', PNK); k.o(50, 54, 38, 35, PNK); k.o(50, 62, 18, 13, '#ee7f98'); k.o(43, 62, 3, 5, INK); k.o(57, 62, 3, 5, INK); k.e(32, 68, 44, 4.4); k.l('M40 80Q50 86 60 80'); },
  sheep: (k) => { k.l('M34 78V94M46 80V94M62 80V94M72 78V94', 5, DRK); k.p('M28 36Q30 18 46 24Q58 10 68 24Q86 22 86 40Q98 50 88 62Q86 80 68 78Q56 90 44 80Q26 84 26 68Q18 50 28 36', '#ffffff'); k.p('M12 42Q8 30 20 30H34Q44 30 42 44Q40 66 27 66Q14 66 12 42', DRK); k.d(21, 44, 4.6, '#ffffff'); k.d(34, 44, 4.6, '#ffffff'); k.d(21, 45, 2.2); k.d(34, 45, 2.2); k.l('M58 44Q64 40 68 46M62 62Q68 58 74 64', 3); },
  snail: (k) => { k.l('M18 58L12 34M28 58L30 34', 4, TAN); k.p('M4 84Q6 52 22 52Q36 54 36 72Q70 66 96 88Q50 94 4 84', TAN); k.o(62, 50, 29, 29, ORG); k.l('M62 50Q70 44 72 54Q70 66 58 64Q44 58 50 42Q62 28 78 40', 4.4); k.d(12, 32, 4.4); k.d(30, 32, 4.4); k.l('M12 70Q18 74 24 70', 3.4); },
  tortoise: (k) => { k.o(28, 80, 10, 9, GRN); k.o(66, 80, 10, 9, GRN); k.p('M78 68Q76 44 90 42Q100 46 96 60Q92 72 78 76', GRN); k.p('M8 72Q10 24 46 24Q82 24 84 72', BRN); k.r(5, 68, 82, 10, TAN); k.p('M46 34L60 44L55 60H37L32 44', TAN); k.l('M46 24V34M60 44L74 42M55 60L60 68M37 60L32 68M32 44L18 42', 3.6); k.d(90, 52, 3.2); },
  whale: (k) => { k.l('M36 28Q36 12 22 14M36 28Q36 12 50 14', 5, SKY); k.p('M6 58Q8 30 40 30Q66 32 74 54Q82 52 80 40Q70 38 70 26Q82 24 86 34Q92 26 99 32Q98 42 90 44Q92 84 48 88Q8 88 6 58', BLU); k.p('M8 66Q32 74 54 68Q48 86 34 87Q12 84 8 66', CRM); k.d(26, 54, 4.2); k.l('M20 73V80M30 74V84M40 74V84', 3); },

  clown: (k) => { k.o(16, 40, 15, 17, ORG); k.o(84, 40, 15, 17, ORG); k.o(50, 54, 32, 34, '#ffffff'); k.p('M36 24L50 2L64 24', BLU); k.d(50, 14, 4, YEL); k.o(50, 54, 9, 9, RED); k.e(38, 62, 42, 4.4); k.l('M38 30V34M62 30V34'); k.p('M28 66Q50 80 72 66Q66 86 50 86Q34 86 28 66', RED); },
  ghost: (k) => { k.p('M16 90Q14 8 50 8Q86 8 84 90L72 80L61 92L50 80L39 92L28 80', '#ffffff'); k.o(38, 40, 6, 9, INK); k.o(62, 40, 6, 9, INK); k.o(50, 60, 6, 8, INK); k.d(28, 52, 5, PNK); k.d(72, 52, 5, PNK); },
  granny: (k) => { k.o(50, 14, 13, 12, GRY); k.o(50, 44, 37, 34, GRY); k.o(50, 54, 28, 31, SKIN); k.p('M24 40Q34 24 50 32Q66 24 76 40Q62 34 50 38Q38 34 24 40', GRY); k.o(37, 52, 10, 9, SKY); k.o(63, 52, 10, 9, SKY); k.l('M47 52H53', 4); k.e(37, 63, 53, 3.4); k.l('M40 70Q50 77 60 70'); k.d(28, 66, 4, PNK); k.d(72, 66, 4, PNK); k.r(22, 88, 56, 10, PUR, 5); },
  knight: (k) => { k.p('M50 14Q54 -2 74 4Q92 10 88 34Q78 16 50 22', RED); k.p('M18 90V46Q18 14 50 14Q82 14 82 46V90Q50 98 18 90', GRY); k.p('M14 42H86V56H56L50 74L44 56H14', '#cfcddb'); k.l('M26 49H42M58 49H74', 6); k.l('M34 72V84M42 76V86M58 76V86M66 72V84', 4); },
  mermaid: (k) => { k.p('M26 34Q26 4 52 6Q78 8 76 40Q82 58 72 64H34Q20 54 26 34', RED); k.p('M38 52Q34 78 58 80Q70 78 72 70L60 62L86 62Q98 66 92 82Q88 74 82 76Q78 94 54 94Q24 92 28 56', GRN); k.l('M30 54L18 68M66 54L78 48', 7, SKIN); k.p('M32 46H66Q68 62 50 64Q32 62 32 46', SKIN); k.o(42, 52, 7, 6, YEL); k.o(57, 52, 7, 6, YEL); k.o(50, 28, 17, 17, SKIN); k.p('M32 28Q34 8 52 10Q68 12 68 28Q54 14 32 28', RED); k.e(44, 57, 30, 3); k.l('M46 37Q50 40 54 37', 3); },
  pirate: (k) => { k.o(50, 58, 31, 32, SKIN); k.p('M24 70Q36 78 50 74Q64 78 76 70Q74 96 50 97Q26 96 24 70', DRK); k.p('M4 40Q14 10 50 8Q86 10 96 40Q50 26 4 40', DRK); k.d(50, 20, 6, '#ffffff'); k.l('M42 27L58 32M58 27L42 32', 3.4, undefined); k.p('M26 46H46V54Q36 64 28 54', INK); k.l('M22 42L78 50', 3.6); k.d(64, 54, 4.2); k.l('M42 84Q50 88 58 84', 3.6, '#ffffff'); },
  robot: (k) => { k.l('M50 22V8', 4); k.o(50, 8, 6, 6, RED); k.r(4, 44, 12, 22, GRY); k.r(84, 44, 12, 22, GRY); k.r(14, 22, 72, 64, SKY, 10); k.o(35, 46, 11, 11, YEL); k.o(65, 46, 11, 11, YEL); k.e(35, 65, 46, 4); k.r(30, 66, 40, 12, '#ffffff', 3); k.l('M40 66V78M50 66V78M60 66V78', 3.4); },
  snowman: (k) => { k.l('M20 56L4 42M80 56L96 42', 4); k.o(50, 70, 32, 26, '#ffffff'); k.o(50, 36, 21, 20, '#ffffff'); k.r(28, 14, 44, 7, DRK, 3); k.r(35, 0, 30, 16, DRK, 3); k.e(43, 57, 33, 3.2); k.p('M50 38L74 43L50 46', ORG); k.p('M30 50Q50 62 70 50L72 58Q50 70 28 58', RED); k.d(50, 72, 3.6); k.d(50, 84, 3.6); },
  wizard: (k) => { k.p('M26 52Q28 98 50 98Q72 98 74 52', '#ffffff'); k.o(50, 52, 20, 16, SKIN); k.p('M32 60Q50 68 68 60Q66 92 50 96Q34 92 32 60', '#ffffff'); k.p('M8 44Q28 34 34 30Q44 6 66 2Q60 12 68 30Q74 36 92 44Q50 56 8 44', PUR); k.d(50, 22, 4.4, YEL); k.d(58, 34, 3.4, YEL); k.d(38, 36, 3, YEL); k.e(42, 58, 54, 3.2); k.l('M50 58Q46 64 50 65', 3.4); },

  banana: (k) => { k.p('M20 10L30 8Q30 60 88 72Q94 74 90 82Q62 96 34 74Q14 54 20 10', YEL); k.l('M27 30Q36 66 78 78', 3.6); k.p('M18 12L20 2L30 2L31 10', BRN); k.p('M84 72L94 70L95 82L88 83', BRN); },
  cake: (k) => { k.p('M10 50H90V90Q50 98 10 90', PNK); k.p('M8 48Q8 34 50 34Q92 34 92 48Q92 58 84 58Q80 68 74 58Q66 58 62 66Q56 72 52 60Q46 56 42 64Q34 72 32 58Q24 56 20 64Q12 66 8 48', CRM); k.l('M12 78Q50 86 88 78', 5, YEL); k.r(46, 16, 8, 22, SKY, 2); k.p('M50 2Q60 12 50 17Q40 12 50 2', YEL); },
  carrot: (k) => { k.p('M40 32Q18 34 24 14Q36 16 42 26Q38 6 52 4Q58 14 54 26Q66 8 76 18Q74 32 58 34', GRN); k.p('M28 36Q50 24 72 36Q72 64 52 96Q48 98 46 94Q28 62 28 36', ORG); k.l('M30 48H42M70 56H56M40 70H50', 3.8); },
  cheese: (k) => { k.p('M6 54L70 18Q92 28 94 54V86H6', YEL); k.l('M6 54H94'); k.o(28, 70, 8, 8, ORG); k.o(62, 66, 6, 6, ORG); k.o(78, 78, 7, 6, ORG); k.o(66, 38, 9, 5, ORG); },
  egg: (k) => { k.p('M50 6Q82 26 82 60Q80 94 50 94Q20 94 18 60Q18 26 50 6', CRM); k.d(38, 40, 5, TAN); k.d(58, 30, 3.6, TAN); k.d(64, 56, 5.6, TAN); k.d(40, 70, 4, TAN); k.d(56, 80, 3.4, TAN); k.l('M30 50Q30 38 38 28', 4, undefined); },
  lemon: (k) => { k.p('M10 56Q4 50 12 46Q24 18 56 20Q74 22 82 34L95 36Q96 46 88 50Q86 82 50 84Q22 82 18 60', YEL); k.p('M58 20Q62 2 84 6Q82 22 58 20', GRN); k.l('M30 42Q36 32 46 30', 4); },
  melon: (k) => { k.p('M4 34H96Q92 88 50 90Q8 88 4 34', GRN); k.p('M14 34H86Q82 76 50 78Q18 76 14 34', RED); for (const [x, y] of [[32, 46], [50, 50], [68, 46], [41, 62], [59, 62]] as const) k.o(x, y, 1.6, 3.4, INK); },
  mushroom: (k) => { k.p('M36 52H64Q62 74 70 92H30Q38 74 36 52', CRM); k.p('M6 54Q8 10 50 10Q92 10 94 54Q50 64 6 54', RED); k.d(34, 28, 8, '#ffffff'); k.d(62, 24, 6, '#ffffff'); k.d(76, 42, 7, '#ffffff'); k.d(50, 45, 7, '#ffffff'); k.d(20, 44, 5, '#ffffff'); },
  onion: (k) => { k.p('M42 24Q40 10 34 4Q46 6 50 14Q54 4 66 4Q58 12 58 24', GRN); k.p('M50 16Q56 32 76 38Q98 58 82 78Q70 92 50 92Q30 92 18 78Q2 58 24 38Q44 32 50 16', PUR); k.l('M44 36Q24 60 40 88M56 36Q76 60 60 88M50 30V90', 3.4); },
  pancakes: (k) => { k.o(50, 84, 44, 12, '#ffffff'); k.r(14, 66, 72, 14, TAN, 7); k.r(12, 52, 76, 14, TAN, 7); k.o(50, 44, 38, 14, TAN); k.p('M26 40Q50 30 74 40Q84 48 72 50L70 66Q64 72 62 62V52L40 52V60Q34 66 32 54Q18 48 26 40', ORG); k.p('M42 32L58 30L62 38L46 41', YEL); },
  pizza: (k) => { k.p('M8 26Q50 4 92 26L88 38Q50 20 12 38', BRN); k.p('M12 38Q50 20 88 38L52 96Q49 98 46 94', YEL); k.o(36, 46, 8, 8, RED); k.o(62, 42, 8, 8, RED); k.o(50, 66, 8, 8, RED); k.d(50, 38, 2.6, GRN); k.d(62, 58, 2.6, GRN); k.d(40, 60, 2.6, GRN); },
  popcorn: (k) => { k.p('M18 40Q8 28 22 22Q22 8 38 12Q50 0 62 12Q78 8 78 22Q92 28 82 40', CRM); k.l('M30 28Q36 22 40 30M52 20Q60 18 60 28M66 30Q72 26 74 34', 3.4); k.p('M14 38H86L76 94H24', RED); k.p('M32 38H44L46 94H37', '#ffffff'); k.p('M58 38H70L64 94H55', '#ffffff'); },
  pretzel: (k) => { k.l('M30 82Q48 70 60 46Q68 18 82 28Q96 46 72 66Q50 80 28 66Q4 46 18 28Q32 18 40 46Q52 70 70 82', 11, BRN); for (const [x, y] of [[20, 34], [80, 34], [38, 68], [62, 68], [50, 56], [30, 78]] as const) k.d(x, y, 2.2, '#ffffff'); },
  sausage: (k) => { k.l('M8 40L16 46M92 60L84 54', 5); k.p('M18 32Q34 24 50 40Q66 56 82 48Q96 54 88 70Q66 86 42 66Q28 54 14 54Q6 42 18 32', RED); k.l('M30 42L26 52M48 50L42 60M66 60L62 72', 3.8); k.l('M34 20Q30 14 34 8M50 26Q46 20 50 14', 3.4); },
  soup: (k) => { k.l('M38 28Q32 20 38 12Q42 6 38 0M58 28Q52 20 58 12Q62 6 58 0', 4); k.p('M6 46H94Q92 84 62 90V95H38V90Q8 84 6 46', BLU); k.o(50, 45, 44, 11, ORG); k.d(36, 45, 4, GRN); k.d(56, 48, 4, RED); k.d(68, 42, 3.4, YEL); k.d(47, 41, 3, YEL); },

  bicycle: (k) => { k.o(22, 68, 19, 19, 'transparent'); k.o(78, 68, 19, 19, 'transparent'); k.l('M22 68L38 40H68L78 68M38 40L52 68H22M52 68L68 40L64 26H76M38 40L35 30', 4.6, RED); k.l('M26 29H44', 6); k.d(22, 68, 3.6); k.d(78, 68, 3.6); k.d(52, 68, 5); },
  boat: (k) => { k.l('M70 14L36 82', 5, TAN); k.p('M30 78Q24 90 32 96Q42 94 41 80', TAN); k.p('M4 48Q50 68 96 48Q92 82 50 84Q8 82 4 48', RED); k.l('M10 62Q50 80 90 62', 3.6); k.p('M66 18Q62 6 72 2Q80 4 77 16', TAN); k.l('M2 92Q12 86 22 92M62 92Q72 86 82 92T98 90', 4); },
  bus: (k) => { k.r(4, 22, 92, 56, RED, 9); k.r(12, 32, 20, 18, SKY, 3); k.r(38, 32, 20, 18, SKY, 3); k.r(64, 32, 24, 26, SKY, 3); k.l('M4 62H60', 4); k.d(90, 68, 4, YEL); k.o(26, 80, 11, 11, DRK); k.o(74, 80, 11, 11, DRK); k.d(26, 80, 4, '#ffffff'); k.d(74, 80, 4, '#ffffff'); },
  helicopter: (k) => { k.l('M44 28V14M8 14H84', 5); k.p('M62 44L92 38L97 24L88 26L84 36L58 36', YEL); k.p('M12 56Q14 28 44 28Q70 28 70 50Q70 74 44 76Q14 76 12 56', YEL); k.p('M12 56Q14 32 38 30V56', SKY); k.l('M28 76V86M54 76V86M14 88H70Q76 88 76 82', 5); },
  rocket: (k) => { k.p('M40 76Q34 98 50 98Q66 98 60 76', ORG); k.p('M32 52L16 74V86L36 78M68 52L84 74V86L64 78', RED); k.p('M50 2Q72 22 68 56L62 80H38L32 56Q28 22 50 2', '#ffffff'); k.p('M50 2Q62 14 66 28H34Q38 14 50 2', RED); k.o(50, 46, 10, 10, SKY); k.p('M50 88Q56 94 50 97Q44 94 50 88', YEL); },
  scooter: (k) => { k.l('M70 14L82 78M22 80H60Q72 78 74 60', 6, BLU); k.l('M56 14H80', 8); k.o(20, 82, 12, 12, DRK); k.o(84, 82, 12, 12, DRK); k.d(20, 82, 4, '#ffffff'); k.d(84, 82, 4, '#ffffff'); },
  sledge: (k) => { k.l('M6 86H78Q96 84 92 62Q86 54 80 62', 6, RED); k.l('M24 60V84M58 60V84', 5, TAN); k.r(8, 46, 72, 14, TAN, 5); k.l('M10 53H78', 3); k.l('M78 48Q92 34 88 14', 3.6); },
  tractor: (k) => { k.r(30, 10, 34, 34, SKY, 4); k.l('M26 10H70', 7, RED); k.p('M28 40H92V68H28', RED); k.l('M84 40V20', 6, DRK); k.l('M70 50H84M70 58H84', 3.4); k.o(32, 68, 25, 25, DRK); k.o(32, 68, 11, 11, YEL); k.o(80, 78, 14, 14, DRK); k.o(80, 78, 5, 5, YEL); },
  train: (k) => { k.o(74, 10, 11, 8, '#ffffff'); k.o(88, 5, 6, 5, '#ffffff'); k.r(66, 18, 12, 24, DRK, 3); k.r(8, 20, 32, 50, RED, 4); k.r(16, 28, 16, 18, YEL, 3); k.r(38, 40, 52, 30, GRN, 8); k.p('M84 70L99 86H80', DRK); k.o(24, 80, 13, 13, DRK); k.o(52, 82, 10, 10, DRK); k.o(74, 82, 10, 10, DRK); k.d(24, 80, 4, YEL); k.l('M24 80H74', 4, GRY); k.d(88, 48, 3.6, YEL); },

  cloud: (k) => { k.p('M22 78Q4 76 6 58Q8 44 22 44Q24 20 46 22Q62 22 66 38Q92 34 94 58Q94 78 76 78', '#ffffff'); k.l('M34 56Q40 48 48 54M58 62Q64 56 72 62', 3.6); },
  lightning: (k) => { k.p('M22 44Q6 42 8 28Q12 14 28 18Q36 2 54 10Q68 4 74 18Q94 18 92 34Q90 46 76 46', GRY); k.p('M56 38L32 68H48L40 97L70 58H54L62 38', YEL); },
  moon: (k) => { k.p('M62 6Q24 8 18 48Q20 90 64 94Q86 92 92 78Q56 80 52 50Q50 20 78 12Q70 6 62 6', YEL); k.d(34, 40, 4, TAN); k.d(38, 66, 5, TAN); k.d(80, 34, 4, YEL); k.d(90, 52, 2.8, YEL); },
  rainbow: (k) => { for (const [r, c] of [[45, RED], [36, YEL], [27, GRN], [18, BLU]] as const) k.p(`M${50 - r} 72A${r} ${r} 0 0 1 ${50 + r} 72`, c); k.p('M41 72A9 9 0 0 1 59 72', CRM); k.p('M2 78Q0 64 14 66Q22 56 32 66Q42 66 38 80Q20 90 2 78', '#ffffff'); k.p('M62 80Q58 66 70 66Q80 56 88 66Q100 66 98 80Q80 90 62 80', '#ffffff'); },
  snowflake: (k) => { let d = ''; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, p = (r: number, o: number) => `${50 + Math.cos(a + o) * r} ${50 + Math.sin(a + o) * r}`; d += `M50 50L${p(42, 0)}M${p(24, 0)}L${p(36, 0.42)}M${p(24, 0)}L${p(36, -0.42)}`; } k.l(d, 5.4, SKY); },
  sun: (k) => { let d = ''; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, r = i % 2 ? 33 : 47; d += `${i ? 'L' : 'M'}${50 + Math.cos(a) * r} ${50 + Math.sin(a) * r}`; } k.p(d, ORG); k.o(50, 50, 27, 27, YEL); k.e(41, 59, 46, 3.6); k.l('M40 56Q50 66 60 56'); },

  button: (k) => { k.o(50, 50, 42, 42, RED); k.o(50, 50, 31, 31, '#f2705c'); for (const [x, y] of [[40, 40], [60, 40], [40, 60], [60, 60]] as const) k.d(x, y, 5.4); k.l('M40 40L60 60M60 40L40 60', 3.4, YEL); },
  glove: (k) => { k.p('M28 70Q8 56 6 42Q14 32 24 44L28 48Q26 14 34 12Q43 12 43 40Q42 6 52 6Q61 6 59 40Q62 12 71 16Q78 18 72 46Q76 30 84 34Q90 38 82 56Q80 66 72 74', BLU); k.r(26, 72, 48, 20, CRM, 6); k.l('M38 74V90M50 74V90M62 74V90', 3.4); },
  hat: (k) => { k.p('M24 16Q50 8 76 16L72 70H28', DRK); k.p('M27 54H73L72 68H28', RED); k.p('M4 68Q50 82 96 68Q98 82 50 90Q2 82 4 68', DRK); },
  moustache: (k) => { k.p('M50 40Q34 20 20 44Q12 56 2 46Q4 74 28 72Q44 70 50 56Q56 70 72 72Q96 74 98 46Q88 56 80 44Q66 20 50 40', BRN); k.l('M38 44Q28 52 20 58M62 44Q72 52 80 58', 3.4); },
  scarf: (k) => { k.p('M52 44L78 88Q70 98 56 94L38 54', GRN); k.p('M36 52L30 92Q18 96 10 88L20 44', YEL); k.p('M10 30Q50 52 90 26Q98 40 88 50Q50 72 12 52Q4 42 10 30', GRN); k.l('M28 40L24 58M46 44V62M64 42L68 58M16 72L33 74M56 66L68 62M64 82L76 76', 3.6); },
  shoe: (k) => { k.p('M14 26Q28 32 42 22Q48 44 72 52Q94 56 94 74H10Q6 48 14 26', BRN); k.r(6, 72, 90, 12, DRK, 4); k.l('M44 38L54 32M52 46L62 39M60 52L70 45', 4.4); k.l('M12 40Q24 44 38 40', 3.4); },
  sock: (k) => { k.p('M34 6H68V50Q66 60 52 70L36 86Q18 98 8 82Q4 70 18 62L34 46', RED); k.p('M34 6H68V20H34', CRM); k.l('M36 30H66M35 42H66', 5, YEL); k.p('M8 82Q4 70 18 62L36 84Q18 98 8 82', CRM); },

  accordion: (k) => { k.p('M30 24L70 24L70 82L30 82', CRM); k.l('M38 22V84M46 26V80M54 22V84M62 26V80', 4.4, undefined); k.r(6, 18, 24, 70, RED, 5); k.r(70, 18, 24, 70, RED, 5); k.r(76, 26, 9, 54, '#ffffff', 2); k.l('M76 38H85M76 50H85M76 62H85', 3); k.d(18, 34, 3.6, YEL); k.d(18, 50, 3.6, YEL); k.d(18, 66, 3.6, YEL); },
  bell: (k) => { k.o(50, 88, 9, 8, ORG); k.o(50, 12, 7, 7, 'transparent'); k.p('M50 16Q76 18 78 50Q78 70 92 82H8Q22 70 22 50Q24 18 50 16', YEL); k.l('M10 80H90', 5); k.l('M34 46Q34 32 44 26', 4, '#ffffff'); },
  drum: (k) => { k.p('M10 40H90V78Q50 98 10 78', RED); k.l('M12 42L28 86L50 52L72 86L88 42', 4, CRM); k.o(50, 38, 40, 14, CRM); k.l('M40 34L12 6M60 34L88 6', 5, TAN); k.d(40, 34, 4.6, BRN); k.d(60, 34, 4.6, BRN); },
  guitar: (k) => { k.l('M54 46L86 12', 8, BRN); k.p('M78 10L88 2L98 12L90 22', DRK); k.p('M40 40Q52 28 62 38Q72 48 62 58Q58 62 60 72Q56 92 34 90Q8 86 10 64Q14 46 30 46Q36 46 40 40', ORG); k.o(42, 60, 8, 8, DRK); k.l('M26 66L36 76', 5); k.l('M31 71L82 18', 2.6); },
  piano: (k) => { k.r(14, 76, 9, 20, DRK, 2); k.r(78, 76, 9, 20, DRK, 2); k.r(10, 8, 80, 46, DRK, 5); k.r(4, 52, 92, 26, DRK, 4); k.r(10, 56, 80, 16, '#ffffff', 2); k.l('M21 56V72M33 56V72M45 56V72M56 56V72M67 56V72M79 56V72', 3); k.r(32, 18, 36, 24, CRM, 2); k.l('M40 34V26H54V34', 3.6); },
  trumpet: (k) => { k.p('M68 34Q82 34 96 12V86Q82 62 68 62', YEL); k.l('M8 46H72M22 46Q10 72 30 74H52Q66 72 60 48', 7, YEL); k.l('M34 46V32M44 46V32M54 46V32', 5, CRM); k.r(2, 39, 8, 15, CRM, 3); },

  bathtub: (k) => { k.p('M16 82L10 96H20L26 84M84 82L90 96H80L74 84', YEL); k.o(34, 40, 10, 10, SKY); k.o(50, 34, 12, 12, SKY); k.o(66, 41, 9, 9, SKY); k.p('M8 50H92Q90 88 66 88H34Q10 88 8 50', '#ffffff'); k.r(2, 44, 96, 10, '#ffffff', 5); k.l('M88 44V20Q84 10 74 16V24', 5, GRY); },
  broom: (k) => { k.l('M86 6L44 54', 6, TAN); k.p('M32 44L56 64Q52 90 24 96L4 78Q12 54 32 44', YEL); k.p('M34 42L58 62L52 70L27 50', RED); k.l('M28 64L16 80M36 70L26 88M20 60L10 74', 3.6); },
  cactus: (k) => { k.p('M30 80H70L64 98H36', ORG); k.l('M36 54H22V38M64 46H80V28', 13, GRN); k.r(36, 8, 28, 74, GRN, 14); k.l('M45 24V30M55 38V44M45 50V56M55 64V70', 3.4); k.o(50, 9, 8, 7, PNK); },
  clock: (k) => { k.p('M20 86L10 98M80 86L90 98', INK); k.o(26, 12, 13, 9, RED, -0.6); k.o(74, 12, 13, 9, RED, 0.6); k.o(50, 54, 40, 40, RED); k.o(50, 54, 30, 30, '#ffffff'); k.l('M50 54V34M50 54L64 62', 5); k.d(50, 30, 2); k.d(50, 78, 2); k.d(26, 54, 2); k.d(74, 54, 2); },
  door: (k) => { k.r(16, 4, 68, 92, CRM, 3); k.r(24, 11, 52, 85, GRN, 2); k.r(32, 20, 36, 26, SKY, 3); k.r(32, 56, 36, 28, GRN, 3); k.o(67, 52, 4.6, 4.6, YEL); },
  feather: (k) => { k.p('M10 92Q16 40 60 14Q82 2 94 8Q96 40 74 60Q50 82 22 84', PNK); k.l('M8 96Q34 56 84 18', 4); k.l('M40 60L38 44M54 46L54 30M46 54L64 58M60 40L78 42', 3.4); },
  ladder: (k) => { k.l('M30 96L38 4M70 96L62 4M35 24H65M33 42H67M32 60H68M30 78H70', 7, TAN); },
  lamp: (k) => { k.l('M50 46V84', 7, BRN); k.p('M30 8H70L88 50H12', YEL); k.p('M26 84H74L80 96H20', BRN); k.l('M66 50V66', 3); k.d(66, 68, 3.4); k.l('M36 16L28 42', 4, '#ffffff'); },
  letter: (k) => { k.r(4, 20, 92, 62, '#ffffff', 4); k.l('M6 24L50 56L94 24M6 80L36 48M94 80L64 48', 4.4); k.o(50, 58, 10, 10, RED); },
  map: (k) => { k.p('M4 22L34 10L66 22L96 10V78L66 92L34 78L4 90', TAN); k.l('M34 10V78M66 22V92', 3.6); k.p('M12 40Q24 32 28 46Q22 62 12 58', GRN); k.l('M42 66Q50 50 58 56T80 40', 3.6, undefined); k.l('M76 30L88 42M88 30L76 42', 5, RED); },
  pillow: (k) => { k.p('M6 18Q50 28 94 18Q86 50 94 82Q50 74 6 82Q14 50 6 18', SKY); k.l('M26 30V70M42 32V68M58 32V68M74 30V70', 4.4, '#ffffff'); },
  sofa: (k) => { k.r(16, 88, 8, 10, BRN, 2); k.r(76, 88, 8, 10, BRN, 2); k.r(12, 20, 76, 48, RED, 12); k.r(18, 54, 32, 20, '#f2705c', 6); k.r(50, 54, 32, 20, '#f2705c', 6); k.r(2, 42, 18, 48, RED, 8); k.r(80, 42, 18, 48, RED, 8); k.r(16, 72, 68, 18, RED, 4); },
  spoon: (k) => { k.l('M46 48L84 92', 8, GRY); k.o(30, 28, 19, 25, GRY, -0.7); k.o(28, 27, 11, 16, '#d8d6e2', -0.7); },
  teapot: (k) => { k.l('M74 40Q96 34 94 54Q92 72 72 72', 6, BLU); k.p('M26 70Q12 68 10 44L4 34L18 32Q20 50 32 50', BLU); k.p('M22 60Q22 34 50 34Q78 34 78 60Q78 88 50 88Q22 88 22 60', BLU); k.p('M32 36Q50 20 68 36Q50 42 32 36', CRM); k.o(50, 22, 5.6, 5.6, RED); k.o(50, 62, 11, 9, CRM); k.d(50, 62, 4, RED); },
  trophy: (k) => { k.l('M26 22H10Q8 46 32 50M74 22H90Q92 46 68 50', 6, YEL); k.p('M24 10H76Q78 58 50 64Q22 58 24 10', YEL); k.p('M44 62H56V78H44', YEL); k.r(26, 78, 48, 16, BRN, 3); k.l('M50 20L54 31H64L56 38L59 48L50 42L41 48L44 38L36 31H46L50 20', 3.4); },
  umbrella: (k) => { k.l('M50 20V84Q50 96 62 94Q70 92 69 84', 5, BRN); k.p('M4 54Q6 10 50 10Q94 10 96 54Q88 44 78 54Q68 42 50 54Q32 42 22 54Q12 44 4 54', RED); k.p('M50 10Q68 24 78 54Q68 42 50 54Q32 42 22 54Q32 24 50 10', YEL); k.l('M50 10V4'); },
  vase: (k) => { k.l('M50 30Q46 14 34 8M52 30Q58 14 70 12', 4, GRN); k.o(32, 10, 9, 9, PNK); k.o(72, 12, 9, 9, YEL); k.p('M36 28H64L62 42Q88 56 74 82L66 96H34L26 82Q12 56 38 42', BLU); k.l('M22 64Q36 56 50 64T78 64', 5, CRM); },
};

const SIZE = 260, BOX = 100, PAD = 6;
const cache = new Map<string, HTMLCanvasElement>();
export const forgetPics = () => cache.clear();
/** A finished picture. Shade in the lower right is printed as dots, like everything else in this paper. */
export function pic(name: AlibiPic): HTMLCanvasElement {
  let c = cache.get(name);
  if (!c) {
    c = bake(SIZE, SIZE, (g) => {
      const s = SIZE / (BOX + PAD * 2);
      g.save(); g.scale(s, s); g.translate(PAD, PAD); D[name](pen(g), g); g.restore();
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.2;
      g.beginPath(); g.moveTo(SIZE, SIZE * 0.28); g.quadraticCurveTo(SIZE * 0.72, SIZE * 0.78, SIZE * 0.2, SIZE); g.lineTo(SIZE, SIZE); g.closePath(); g.fillStyle = pattern(g, halftone(INK, 9, 0.5)); g.fill();
    });
    cache.set(name, c);
  }
  return c;
}
export function drawPic(g: G, name: AlibiPic, x: number, y: number, size: number) { const c = pic(name), w = (size * (BOX + PAD * 2)) / BOX; g.drawImage(c, x - w / 2, y - w / 2, w, w); }
