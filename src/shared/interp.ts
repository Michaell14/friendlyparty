/**
 * Snapshot interpolation. The server sends ~30 states a second; screens draw 60+ frames a second and
 * blend between the two snapshots around the render time.
 *
 * Rules, by key name:
 *  - x, y, z, x2, y2, z2, alt, rad, scale, prog, lift   → linear
 *  - ang, yaw, rot, dir, heading, tilt                 → shortest-arc angle
 *  - everything else                                   → taken from the older snapshot (steps)
 * Arrays of objects are matched by `id` (falling back to index). An entity whose `tp` value changed, or that
 * moved further than snapDist, jumps instead of sliding.
 * Unchanged branches are returned by reference, so static data costs nothing.
 */
import { TAU } from './math';

const LINEAR = new Set(['x', 'y', 'z', 'x2', 'y2', 'z2', 'alt', 'rad', 'scale', 'prog', 'lift']);
const ANGLES = new Set(['ang', 'yaw', 'rot', 'dir', 'heading', 'tilt']);

export interface InterpOptions {
  snapDist: number;
  lerp?: Iterable<string>;
  lerpAngles?: Iterable<string>;
}

export function createInterpolator(opts: InterpOptions) {
  const linear = opts.lerp ? new Set([...LINEAR, ...opts.lerp]) : LINEAR;
  const angles = opts.lerpAngles ? new Set([...ANGLES, ...opts.lerpAngles]) : ANGLES;
  const snap2 = opts.snapDist * opts.snapDist;

  function mixObject(a: any, b: any, k: number): any {
    if (a === b || !a || !b || typeof b !== 'object') return a; // lists may have empty places
    let jump = a.tp !== b.tp;
    if (!jump && typeof a.x === 'number' && typeof b.x === 'number') {
      const dx = b.x - a.x, dy = (b.y ?? 0) - (a.y ?? 0), dz = (b.z ?? 0) - (a.z ?? 0);
      if (dx * dx + dy * dy + dz * dz > snap2) jump = true;
    }
    if (jump) return k < 0.5 ? a : b;
    const out: any = {};
    for (const key in a) {
      const va = a[key], vb = b[key];
      if (va === vb || vb === undefined || vb === null || va === null) { out[key] = va; continue; }
      if (typeof va === 'number') {
        if (typeof vb !== 'number') out[key] = va;
        else if (linear.has(key)) out[key] = va + (vb - va) * k;
        else if (angles.has(key)) {
          let d = (vb - va) % TAU;
          if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
          out[key] = va + d * k;
        } else out[key] = va;
      } else if (typeof va === 'object') out[key] = mix(va, vb, k);
      else out[key] = va;
    }
    // keys that only exist in the newer snapshot appear right away
    for (const key in b) if (!(key in a)) out[key] = b[key];
    return out;
  }

  function mixArray(a: any[], b: any[], k: number): any[] {
    const first = a.find((v) => v !== null);
    if (typeof first !== 'object') return a;
    if (Array.isArray(first)) return a.length === b.length ? a.map((v, i) => mix(v, b[i], k)) : a;
    if ('id' in first) {
      // The common case is "same entities, same order"; only fall back to a map when that breaks.
      const out = new Array(a.length);
      let map: Map<any, any> | null = null;
      for (let i = 0; i < a.length; i++) {
        const ea = a[i];
        let eb = b[i];
        if (!ea) { out[i] = ea; continue; }
        if (!eb || eb.id !== ea.id) {
          if (!map) { map = new Map(); for (const e of b) if (e) map.set(e.id, e); }
          eb = map.get(ea.id);
        }
        out[i] = eb ? mixObject(ea, eb, k) : ea;
      }
      return out;
    }
    if (a.length !== b.length) return a;
    return a.map((v, i) => mixObject(v, b[i], k));
  }

  function mix(a: any, b: any, k: number): any {
    if (a === b || b === null || b === undefined) return a;
    if (Array.isArray(a)) return Array.isArray(b) ? mixArray(a, b, k) : a;
    if (typeof a === 'object' && a !== null) return typeof b === 'object' ? mixObject(a, b, k) : a;
    return a;
  }

  return mix as <S>(older: S, newer: S, k: number) => S;
}
