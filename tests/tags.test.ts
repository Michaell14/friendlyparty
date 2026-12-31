/** Name tags keep out of each other's way: src/engine/tag.ts. */
import { describe, expect, it } from 'vitest';
import { arrangeTags, type TagSlot } from '@/engine/tag';

const FULL = 160, SHORT = 120, DOT = 45, H = 45, DT = 1 / 60;
const tag = (x: number, y = 500, more: Partial<TagSlot> = {}): TagSlot => ({ x, y, h: H, w: [FULL, SHORT, DOT], still: false, level: 0, room: 0, rank: 0, lift: 0, left: -Infinity, right: Infinity, top: -Infinity, ...more });
const run = (t: TagSlot[], sec: number, names = false) => { for (let s = 0; s < sec; s += DT) arrangeTags(t, t.length, DT, names); };

describe('name tags', () => {
  it('leaves tags with room alone', () => {
    const t = [tag(100), tag(300), tag(300, 400)];
    run(t, 1);
    expect(t.map((q) => q.level)).toEqual([0, 0, 0]);
  });

  it('shortens the names first and folds up to the shape when that is not enough', () => {
    const near = [tag(100), tag(240)], close = [tag(100), tag(180)];
    run(near, DT); run(close, DT);
    expect(near.map((q) => q.level)).toEqual([1, 1]);
    expect(close.map((q) => q.level)).toEqual([2, 2]);
  });

  it('opens again after half a second of room, and not before', () => {
    const t = [tag(100), tag(180)];
    run(t, DT);
    t[1]!.x = 400;
    run(t, 0.4);
    expect(t.map((q) => q.level)).toEqual([2, 2]);
    run(t, 0.2);
    expect(t.map((q) => q.level)).toEqual([0, 0]);
  });

  it('does not flicker for two people who hover around the edge', () => {
    const t = [tag(100), tag(400)];
    let changes = 0, was = 0;
    for (let f = 0; f < 60 * 20; f++) {
      t[1]!.x = 100 + SHORT + Math.sin(f * 0.13) * 8; // 1.2 times a second around the point where even short names touch
      arrangeTags(t, 2, DT, false);
      if (t[1]!.level !== was) { was = t[1]!.level; changes++; }
    }
    expect(t[1]!.level).toBe(2);
    expect(changes).toBeLessThan(3); // shorter, then the shape, then calm
  });

  it('never shows only a shape while names come first, and stacks them in rows instead', () => {
    const t = Array.from({ length: 8 }, (_, i) => tag(500 + i * 50));
    run(t, 1, true);
    for (const q of t) expect(q.level).toBeLessThan(2);
    for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) {
      const a = t[i]!, b = t[j]!, apart = Math.abs(a.x - b.x) >= SHORT - 6 || Math.abs(a.lift - b.lift) >= H - 6;
      expect(apart, `${i} covers ${j}`).toBe(true);
    }
    // After that the rows come down again.
    run(t, 1);
    expect(t.map((q) => q.lift)).toEqual(t.map(() => 0));
    expect(t.map((q) => q.level)).toEqual(t.map(() => 2));
  });

  it('lifts the one further back, and does not swap two people who stand side by side', () => {
    const t = [tag(500, 480), tag(520, 500)];
    run(t, 1, true);
    expect(t[1]!.lift).toBe(0);
    expect(t[0]!.lift).toBeGreaterThan(20);
    for (let f = 0; f < 300; f++) {
      t[0]!.y = 495 + Math.sin(f * 0.2) * 9;
      arrangeTags(t, 2, DT, true);
      expect(t[1]!.lift).toBe(0);
    }
  });

  it('keeps clear of labels that do not move aside', () => {
    const t = [tag(100, 500, { still: true }), tag(150)];
    run(t, 1);
    expect(t[0]!.level).toBe(0);
    expect(t[1]!.level).toBe(2);
  });

  it('counts with the place a tag really has at the edge of the picture', () => {
    // Pushed inwards, the long name on the right would lie on its neighbour; the shape alone does not have to move.
    const free = [tag(1725), tag(1915)], kept = [tag(1725, 500, { left: 0, right: 1920 }), tag(1915, 500, { left: 0, right: 1920 })];
    run(free, 0.7); run(kept, 5);
    expect(free.map((q) => q.level)).toEqual([0, 0]);
    expect(kept.map((q) => q.level)).toEqual([1, 1]);
  });

  it('stacks downwards when there is no room under the score strip', () => {
    const t = [tag(500, 140, { top: 94 }), tag(520, 139, { top: 94 })];
    run(t, 1, true);
    expect(t[0]!.lift).toBe(0);
    expect(t[1]!.lift).toBeLessThan(-40);
  });
});
