/** Holes in extruded shapes: src/engine/kit3d/geo.ts. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferGeometry } from 'three';
import { extrudeGeo } from '@/engine/kit3d/geo';

const square = (x: number, y: number, r: number): [number, number][] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
/** Area of the front face, bevels left out. */
function front(g: BufferGeometry) {
  const p = g.attributes.position!, n = g.index?.count ?? p.count, at = (i: number) => g.index?.getX(i) ?? i;
  let top = -Infinity, area = 0;
  for (let i = 0; i < p.count; i++) top = Math.max(top, p.getZ(i));
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)] as const;
    if ([a, b, c].every((k) => p.getZ(k) > top - 1e-4)) area += Math.abs((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))) / 2;
  }
  return area;
}

describe('extruded holes', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  afterEach(() => warn.mockClear());

  it('cuts holes with room around them, also two in one line', () => {
    expect(front(extrudeGeo(square(0, 0, 1), 0.5, 0.05, 0.02, [square(0, 0, 0.5)]))).toBeLessThan(2.7);
    expect(front(extrudeGeo(square(0, 0, 1), 0.5, 0.02, 0.02, [square(-0.45, 0, 0.3), square(0.45, 0, 0.3)]))).toBeLessThan(3.2);
    expect(warn).not.toHaveBeenCalled();
  });

  it('takes a smaller bevel and says so when a hole would touch the outline', () => {
    expect(front(extrudeGeo(square(0, 0, 1), 0.5, 0.12, 0.02, [square(0, 0, 0.9)]))).toBeLessThan(0.8);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('closer than its bevel'));
  });

  it('warns about a hole that cannot be cut', () => {
    extrudeGeo(square(0, 0, 1), 0.5, 0.05, 0.02, [square(0.8, 0, 0.5)]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('crosses'));
  });
});
