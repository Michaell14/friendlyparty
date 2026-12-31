/** What screens do with snapshots: the text format, the changes-only encoding, and blending between two of them. */
import { describe, expect, it } from 'vitest';
import { createInterpolator } from '@/shared/interp';
import { DeltaEncoder, packValue } from '@/shared/pack';
import { createRng } from '@/shared/rng';

const mix = createInterpolator({ snapDist: 100 });

describe('interpolation', () => {
  it('blends known keys and leaves the rest at the older value', () => {
    const a = { x: 0, y: 10, z: 1, score: 3, pose: 'run', on: true }, b = { x: 10, y: 20, z: 2, score: 4, pose: 'jump', on: false };
    expect(mix(a, b, 0.25)).toEqual({ x: 2.5, y: 12.5, z: 1.25, score: 3, pose: 'run', on: true });
    expect(mix(a, b, 1)).toMatchObject({ x: 10, y: 20, z: 2 });
  });

  it('matches entities by id, wherever they stand in the list', () => {
    const a = [{ id: 1, x: 0 }, { id: 2, x: 50 }, { id: 3, x: 90 }];
    const b = [{ id: 3, x: 100 }, { id: 1, x: 10 }, { id: 4, x: 7 }];
    expect(mix(a, b, 0.5)).toEqual([{ id: 1, x: 5 }, { id: 2, x: 50 }, { id: 3, x: 95 }]); // 2 is gone next time, 4 not here yet
    expect(mix(a, [], 0.5)).toEqual(a);
    expect(mix([], b, 0.5)).toEqual([]);
  });

  it('turns the short way round', () => {
    const turn = (from: number, to: number, k = 0.5) => (mix({ ang: from }, { ang: to }, k) as { ang: number }).ang;
    expect(turn(3, -3)).toBeCloseTo(3 + (2 * Math.PI - 6) / 2);
    expect(turn(-3, 3)).toBeCloseTo(-3 - (2 * Math.PI - 6) / 2);
    expect(turn(0, 1)).toBeCloseTo(0.5);
    expect(turn(0.1, 0.1 + 6 * Math.PI)).toBeCloseTo(0.1); // whole turns are no movement
  });

  it('jumps on a new tp and over long distances instead of sliding', () => {
    const a = { id: 1, x: 0, y: 0, tp: 0 };
    expect(mix(a, { id: 1, x: 50, y: 0, tp: 1 }, 0.4)).toBe(a);
    expect(mix(a, { id: 1, x: 50, y: 0, tp: 1 }, 0.6)).toEqual({ id: 1, x: 50, y: 0, tp: 1 });
    expect(mix(a, { id: 1, x: 99, y: 0, tp: 0 }, 0.5)).toMatchObject({ x: 49.5 });
    expect(mix(a, { id: 1, x: 80, y: 80, tp: 0 }, 0.4)).toBe(a);
  });

  it('takes extra keys from the game', () => {
    const own = createInterpolator({ snapDist: 100, lerp: ['fuel'], lerpAngles: ['aim'] });
    expect(own({ fuel: 0, aim: 3, x: 0 }, { fuel: 1, aim: -3, x: 2 }, 0.5)).toEqual({ fuel: 0.5, aim: Math.PI, x: 1 });
  });

  it('returns untouched branches by reference and never changes its input', () => {
    const level = [[1, 2], [3, 4]], a = { level, ps: [{ id: 1, x: 0 }] }, b = { level, ps: [{ id: 1, x: 10 }] };
    const text = JSON.stringify([a, b]);
    expect(mix(a, b, 0.5).level).toBe(level);
    expect(mix(a, b, 0.5).ps).toEqual([{ id: 1, x: 5 }]);
    expect(JSON.stringify([a, b])).toBe(text);
  });

  it('copes with empty places, missing keys and things that change their kind', () => {
    expect(mix([{ id: 1, x: 0 }, null], [null, { id: 1, x: 10 }], 0.5)).toEqual([{ id: 1, x: 5 }, null]);
    expect(mix([null, { x: 0 }], [{ x: 4 }, { x: 10 }], 0.5)).toEqual([null, { x: 5 }]);
    expect(mix([null, null], [null, null], 0.5)).toEqual([null, null]);
    expect(mix({ x: 1, held: { x: 0 } }, { x: 1, held: null }, 0.5)).toEqual({ x: 1, held: { x: 0 } });
    expect(mix({ held: null }, { held: { x: 1 }, fresh: 2 }, 0.5)).toEqual({ held: null, fresh: 2 });
    expect(mix({ x: 5 }, { x: 'gone' } as any, 0.5)).toEqual({ x: 5 });
    expect(mix({ v: [1, 2] }, { v: { x: 1 } } as any, 0.5)).toEqual({ v: [1, 2] });
    expect(mix([[0, 1]], [[1, 2]], 0.5)).toEqual([[0, 1]]); // plain numbers in lists have no name to blend by
  });
});

describe('snapshot text', () => {
  it('is valid JSON with three decimals', () => {
    for (const [v, text] of [[0, '0'], [-0, '0'], [1, '1'], [-1.5, '-1.5'], [1.2345, '1.235'], [-0.0004, '0'], [0.05, '0.05'], [1920, '1920'], [12.3999, '12.4'], [99.9999, '100'], [NaN, 'null'], [Infinity, 'null'], [1767200000123, '1767200000123']] as const) expect(packValue(v), String(v)).toBe(text);
    expect(JSON.parse(packValue(Number.MAX_VALUE))).toBe(Number.MAX_VALUE);
    expect(JSON.parse(packValue({ a: undefined, b: () => 1, c: [undefined, null, true], 'say "hi"\\\n': 'x"y' }))).toEqual({ c: [null, null, true], 'say "hi"\\\n': 'x"y' });
  });

  it('formats exactly like rounding does', () => {
    const rng = createRng(4);
    for (let i = 0; i < 20_000; i++) {
      const v = rng.range(-1, 1) * 10 ** rng.int(-4, 7);
      expect(Number(packValue(v))).toBe(Math.round(v * 1000) / 1000 || 0);
      const c = Number(packValue(v, true));
      expect(Math.abs(c - v)).toBeLessThanOrEqual((Math.abs(v) < 19.99 ? 0.0005 : Math.abs(v) < 199.9 ? 0.005 : 0.05) + 1e-6);
      expect(packValue(v, true).length).toBeLessThanOrEqual(packValue(v).length);
    }
  });

  it('sends only what changed, and rebuilds the state exactly', () => {
    const rng = createRng(9), enc = new DeltaEncoder();
    const state: Record<string, any> = { level: [[1, 2], [3, 4]], ps: [{ id: 'a', x: 1 }], n: 0, 'odd "key"': 1 };
    let screen: Record<string, any> = {}, late: Record<string, any> | undefined;
    for (let i = 0; i < 300; i++) {
      if (rng.chance(0.5)) state.ps[0].x = rng.range(0, 1900);
      if (rng.chance(0.2)) state.n = rng.int(0, 3);
      if (rng.chance(0.1)) state.words = { [rng.pick(['a"b', 'c\\d', '__x'])]: rng.int(0, 9) };
      const delta = JSON.parse(enc.encode(state));
      if (i) expect(delta).not.toHaveProperty('level');
      screen = { ...screen, ...delta };
      if (late) late = { ...late, ...delta };
      if (i === 100) late = JSON.parse(enc.full());
      expect(JSON.stringify(screen)).toBe(JSON.stringify(JSON.parse(packValue(state))));
    }
    expect(late).toEqual(screen);
    expect(enc.encode(state)).toBe('{}');
  });

  it('clears keys the game removed', () => {
    const enc = new DeltaEncoder();
    enc.encode({ a: 1, b: 2, c: 3 });
    expect(JSON.parse(enc.encode({ a: 1, b: undefined }))).toEqual({ b: null, c: null });
    expect(enc.encode({ a: 1 })).toBe('{}');
    expect(JSON.parse(enc.encode({ a: 1, c: 4 }))).toEqual({ c: 4 });
  });
});
