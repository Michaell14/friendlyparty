/**
 * The course, in hand-made pieces. Everything is measured in art pixels of the 320×180 screen; a column is 8 of them.
 *
 * Ceiling and floor are drawn as text, one character per column:
 *   -  plain   (space) hole   ^ spikes   1-8 block that many tiles high   > booster
 * Coins are [column, row, count, rows down per step]; rows run from 0 under the ceiling to 14 above the floor.
 * Every piece starts with 5 plain columns and ends with 7 or more, so any order can be survived.
 * Movers are blocks that slide between ceiling and floor; gates flip whoever runs through them.
 */
export const TILE = 8, SCREEN = 320;
export const CEIL = 32, FLOOR = 152;

export interface Mover { x: number; w: number; h: number; /** seconds up and down */ sec: number; /** start, 0..1 of the loop */ at: number }
export interface Chunk { tier: number; c: string; f: string; coins?: [col: number, row: number, count: number, step?: number][]; movers?: Mover[]; gates?: number[] }

export const CHUNKS: Chunk[] = [
  // 0: the run-up everybody starts on, and the straight behind the finishing post
  { tier: -1, c: '----------------------------------------', f: '----------------------------------------', coins: [[30, 13, 5]] },
  { tier: -1, c: '----------------------------------------', f: '----------------------------------------' },

  // Tier 0: one question at a time
  { tier: 0, c: '--------------------------', f: '----------^^^^------------', coins: [[10, 1, 5], [20, 13, 4]] },
  { tier: 0, c: '----------^^^^------------', f: '--------------------------', coins: [[10, 13, 5], [20, 1, 4]] },
  { tier: 0, c: '--------------------------', f: '----------     -----------', coins: [[10, 1, 6], [19, 13, 4]] },
  { tier: 0, c: '--------------------------', f: '----------4444------------', coins: [[10, 8, 4], [18, 1, 3]] },
  { tier: 0, c: '-------3333-----------------', f: '------------------3333------', coins: [[7, 13, 4], [18, 1, 4]] },
  { tier: 0, c: '----------     -----------', f: '------>>------------------', coins: [[14, 13, 5]] },

  // Tier 1: there and back
  { tier: 1, c: '-----------------^^^^-----------', f: '-----^^^^-----------------------', coins: [[5, 1, 5], [17, 13, 5]] },
  { tier: 1, c: '-----^^^^-----------------------', f: '-----------------^^^^-----------', coins: [[5, 13, 4], [17, 1, 5]] },
  { tier: 1, c: '------------------      --------', f: '-----      ---------------------', coins: [[5, 1, 6], [18, 13, 6]] },
  { tier: 1, c: '--------------------5555--------', f: '------5555----------------------', coins: [[6, 7, 4], [20, 7, 4]] },
  { tier: 1, c: '-------->>----------------------', f: '------^^^^^^-------4444---------', coins: [[11, 1, 4], [19, 1, 4]] },
  { tier: 1, c: '-------2222---------------------', f: '------------------2222>>--------', coins: [[7, 12, 4], [18, 1, 4], [24, 12, 3]] },
  { tier: 1, c: '------------------------------', f: '------------------------------', movers: [{ x: 14, w: 3, h: 4, sec: 4.4, at: 0 }], coins: [[12, 1, 6], [12, 13, 6]] },

  // Tier 2: things move, and so does up
  { tier: 2, c: '-----------------^^^^---------------------', f: '-----^^^^---------------------^^^^--------', coins: [[5, 1, 4], [17, 13, 5], [30, 1, 5]] },
  { tier: 2, c: '-------------------       ----------', f: '-----       ---------------->>------', coins: [[5, 1, 6], [20, 13, 7]] },
  { tier: 2, c: '------------------------------------', f: '-------------------^^^^-------------', gates: [8], coins: [[13, 1, 5], [24, 13, 4]] },
  { tier: 2, c: '-------------------^^^^^------------', f: '------------------------------------', gates: [8], coins: [[13, 13, 5], [26, 1, 4]] },
  { tier: 2, c: '----------------------------------------', f: '----------------------------------------', movers: [{ x: 9, w: 3, h: 4, sec: 4.2, at: 0 }, { x: 27, w: 3, h: 4, sec: 4.2, at: 0.5 }], coins: [[16, 1, 4], [16, 13, 4]] },
  { tier: 2, c: '------66666---------------------------', f: '----------------------66666-----------', coins: [[6, 13, 5], [22, 1, 5]] },
  { tier: 2, c: '-----------------^^^^^^-------------------', f: '-----3333--------------------^^^^---------', coins: [[5, 8, 4], [17, 13, 4], [29, 1, 4]] },

  // Tier 3: no more small talk
  { tier: 3, c: '------------------^^^---------------------------', f: '-----^^^-------------------------^^^^-----------', coins: [[5, 1, 4], [18, 13, 4], [33, 1, 4]] },
  { tier: 3, c: '-----       ----------------------------', f: '--------------------       ----->>------', coins: [[5, 13, 6], [20, 1, 6]] },
  { tier: 3, c: '--------------------------------^^^^--------', f: '------------------^^^^----------------------', gates: [6], coins: [[12, 1, 7], [32, 13, 5]] },
  { tier: 3, c: '-----55555------------------------55555---------', f: '-------------------55555------------------------', coins: [[5, 13, 5], [19, 1, 4], [34, 13, 5]] },
  { tier: 3, c: '---------------------------------^^^--------', f: '-----^^^------------------------------------', movers: [{ x: 20, w: 3, h: 4, sec: 3.8, at: 0.25 }], coins: [[5, 1, 4], [33, 13, 4]] },
  { tier: 3, c: '------------------^^^^^^^-----------------------', f: '-----^^^^-----------1111----------^^^^----------', coins: [[5, 1, 4], [20, 11, 4], [34, 1, 4]] },
];
export const START = 0, HOME = 1;

export interface Piece { /** index into CHUNKS */ c: number; /** first column */ at: number; id: number }
export const lengthOf = (c: number) => CHUNKS[c]!.f.length;

/** Top edge of a mover at game time t. */
export function moverY(m: Mover, t: number): number {
  const room = FLOOR - CEIL - m.h * TILE, u = 0.5 - 0.5 * Math.cos((t / m.sec + m.at) * Math.PI * 2);
  // It rests at both ends, so there is always a moment to read it.
  return CEIL + room * Math.min(1, Math.max(0, (u - 0.18) / 0.64));
}

/** Surface heights; a hole has none. */
export const floorOf = (ch: string) => (ch === ' ' ? 1e6 : ch >= '1' && ch <= '8' ? FLOOR - Number(ch) * TILE : FLOOR);
export const ceilOf = (ch: string) => (ch === ' ' ? -1e6 : ch >= '1' && ch <= '8' ? CEIL + Number(ch) * TILE : CEIL);
