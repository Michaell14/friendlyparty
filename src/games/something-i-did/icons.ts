/** Small pixel pictures of the six things to do, for boards and speech bubbles. */
import { bake } from '@/engine/draw2d';
import type { Act } from './garden';

const INKS: Record<string, string> = { k: '#3a2748', w: '#fffaf0', r: '#f2505d', y: '#ffc93c', o: '#ff8f3d', b: '#3d86e8', t: '#36c2c9', g: '#a79bb5', d: '#6f5f86', p: '#ff8fb8' };
const PIXELS: Record<Act, string[]> = {
  lamp: ['.....kk.....', '....kkkk....', '...kyyyyk...', '..krryyrrk..', '.krrryyrrrk.', '.krrryyrrrk.', '.krrryyrrrk.', '.krrryyrrrk.', '..krryyrrk..', '...kyyyyk...', '....kkkk....', '.....yy.....'],
  pond: ['............', '...kkkk.....', '..kyyyyk....', '..kykyyk....', 'kkoyyyyk....', 'kooyyyyk..kk', '.kkyyyyykkyk', '..kyyyyyyyyk', '..kyyooyyyyk', 'tttkyyyyyykt', 'twttkkkkkktt', '.ttttwwtttt.'],
  hat: ['............', '...kkkkkk...', '...kddddk...', '...kddddk...', '...kddddk...', '...kddddk...', '...krrrrk...', '...krrrrk...', 'kkkkddddkkkk', 'kddddddddddk', '.kkkkkkkkkk.', '............'],
  photo: ['............', '...kkkk..yy.', '..kggggk.yy.', 'kkkkkkkkkkkk', 'kddkwwwkdddk', 'kdkwbbbwkddk', 'kdkbbtbbkddk', 'kdkbtwbbkddk', 'kdkwbbbwkddk', 'kddkwwwkdddk', 'kkkkkkkkkkkk', '............'],
  bump: ['.....y......', '.y...yy...y.', '..yyyoyyyyy.', '..yoooooooy.', '.yyoowwoooy.', 'yyoowwwwooyy', '..yowwwwooyy', '.yooowwooyy.', '.yoooooooyy.', '.yyyyyoyyyy.', '.y...yy...y.', '......y.....'],
  honk: ['..........kk', '.........kyk', '.......kkyyk', '....kkkyyyyk', 'kkkkyyyyyyok', 'rryyyyyyyyok', 'kkkkyyyyyyok', '..kykkkoyyok', '..kyk..kkoyk', '..kyyk...kyk', '...kk.....kk', '............'],
};
const made = new Map<Act, HTMLCanvasElement>();
export function picture(a: Act): HTMLCanvasElement {
  let c = made.get(a);
  if (!c) made.set(a, (c = bake(120, 120, (g) => PIXELS[a].forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') { g.fillStyle = INKS[k]!; g.fillRect(x * 10, y * 10, 10.5, 10.5); } })))));
  return c;
}
