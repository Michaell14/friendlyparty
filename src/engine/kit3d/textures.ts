/** Small generated textures: the four-channel detail map every surface kind samples, and the repeating patterns. */
import * as THREE from 'three';
import { createRng } from '@/shared/rng';

export const mixHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** Shifts lightness while keeping colours rich: darker tones drift toward blue-violet, lighter ones toward warm yellow. */
export function tone(hex: string, by: number): string {
  const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 };
  c.getHSL(h, THREE.SRGBColorSpace);
  if (h.s > 0.04) {
    const target = by < 0 ? 0.7 : 0.14;
    let d = target - h.h;
    if (d > 0.5) d -= 1; else if (d < -0.5) d += 1;
    h.h = (h.h + Math.sign(d) * Math.min(Math.abs(d), Math.abs(by) * 0.16) + 1) % 1;
    h.s = Math.min(1, h.s * (by < 0 ? 1.06 : 1));
  }
  h.l = Math.max(0, Math.min(1, by < 0 ? h.l * (1 + by) : h.l + (1 - h.l) * by));
  return `#${c.setHSL(h.h, h.s, h.l, THREE.SRGBColorSpace).getHexString()}`;
}

const SIZE = 256;
let detailData: Uint8Array | null = null;

/**
 * r: soft blotches, g: fine fibre/grain, b: tufts and flecks, a: cracks (distance to the nearest cell border).
 * All tile. Computed once per page because it takes a few milliseconds.
 */
function buildDetail(): Uint8Array {
  const rng = createRng(77);
  const n = SIZE, out = new Uint8Array(n * n * 4);
  const lattice = (cells: number) => { const v = new Float32Array(cells * cells); for (let i = 0; i < v.length; i++) v[i] = rng.next(); return v; };
  const layer = (dst: Float32Array, cells: number, amp: number) => {
    const v = lattice(cells);
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % cells) * cells, yb = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % cells, xb = (x0 + 1) % cells;
        const a = v[ya + xa]!, b = v[ya + xb]!, c = v[yb + xa]!, d = v[yb + xb]!;
        dst[y * n + x]! += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amp;
      }
    }
  };
  const put = (src: Float32Array, ch: number) => {
    let lo = Infinity, hi = -Infinity;
    for (const v of src) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < src.length; i++) out[i * 4 + ch] = ((src[i]! - lo) / (hi - lo)) * 255;
  };
  const blot = new Float32Array(n * n);
  layer(blot, 4, 1); layer(blot, 9, 0.55); layer(blot, 19, 0.28);
  put(blot, 0);
  const grain = new Float32Array(n * n);
  layer(grain, 32, 0.5); layer(grain, 64, 0.8); layer(grain, 128, 1);
  put(grain, 1);

  const tuft = new Float32Array(n * n);
  for (let k = 0; k < 170; k++) {
    // Little tapering brush strokes, mostly upright, light at the tip.
    const cx = rng.next() * n, cy = rng.next() * n, len = rng.range(9, 19), lean = rng.range(-0.45, 0.45), v = rng.range(0.55, 1);
    for (let i = 0; i < len; i++) {
      const t = i / len, w = 2.6 * (1 - t) + 0.5, px = cx + lean * i + lean * t * 5, py = cy + i;
      for (let q = Math.floor(px - w); q <= Math.ceil(px + w); q++) {
        const a = Math.max(0, Math.min(1, w - Math.abs(q - px) + 0.5)) * v;
        const at = ((Math.floor(py) + n) % n) * n + ((q % n) + n) % n;
        if (a > tuft[at]!) tuft[at] = a;
      }
    }
  }
  put(tuft, 2);

  const G = 6, pts: number[] = [];
  for (let i = 0; i < G * G; i++) pts.push((i % G + rng.range(0.12, 0.88)) * (n / G), (Math.floor(i / G) + rng.range(0.12, 0.88)) * (n / G));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let d1 = 1e9, d2 = 1e9;
    const gx = Math.floor((x / n) * G), gy = Math.floor((y / n) * G);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const k = (((gy + j + G) % G) * G + ((gx + i + G) % G)) * 2;
      const px = pts[k]! + (gx + i < 0 ? -n : gx + i >= G ? n : 0), py = pts[k + 1]! + (gy + j < 0 ? -n : gy + j >= G ? n : 0);
      const d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    out[(y * n + x) * 4 + 3] = Math.min(255, ((d2 - d1) / (n / G)) * 255 * 1.35);
  }
  return out;
}

export function detailTexture(): THREE.DataTexture {
  detailData ??= buildDetail();
  const t = new THREE.DataTexture(detailData, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export type PatternName = 'checker' | 'stripes' | 'dots' | 'planks' | 'bricks' | 'tiles' | 'arrows' | 'noise';

/** How many world units one tile covers when the caller does not say. */
export const patternSize: Record<PatternName, number> = { checker: 2, stripes: 1.2, dots: 1, planks: 2.4, bricks: 1.6, tiles: 1.2, arrows: 1.6, noise: 4 };

/** One seamless tile, two colours. */
export function patternCanvas(name: PatternName, a: string, b: string): HTMLCanvasElement {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const rng = createRng(name.length * 911 + 5);
  g.fillStyle = a; g.fillRect(0, 0, S, S);
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  switch (name) {
    case 'checker':
      g.fillStyle = b; g.fillRect(0, 0, S / 2, S / 2); g.fillRect(S / 2, S / 2, S / 2, S / 2);
      break;
    case 'stripes':
      g.fillStyle = b; g.fillRect(0, 0, S / 2, S);
      break;
    case 'dots':
      g.fillStyle = b;
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]] as const) { g.beginPath(); g.arc(x * S, y * S, S * 0.13, 0, 7); g.fill(); }
      break;
    case 'planks': {
      const rows = 4, h = S / rows;
      for (let r = 0; r < rows; r++) {
        const off = [0.1, 0.62, 0.33, 0.85][r]! * S, base = mixHex(a, b, [0, 0.3, 0.12, 0.42][r]!);
        g.fillStyle = base; g.fillRect(0, r * h, S, h);
        g.strokeStyle = mixHex(base, b, 0.4); g.lineWidth = 2.5; g.lineCap = 'round';
        for (let k = 0; k < 4; k++) { const y = r * h + h * (0.22 + k * 0.2), x = rng.next() * S, w = rng.range(30, 100); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + rng.range(-5, 5), x + w, y); g.stroke(); g.beginPath(); g.moveTo(x - S, y); g.lineTo(x - S + w, y); g.stroke(); }
        g.fillStyle = tone(b, -0.35);
        g.fillRect(0, r * h, S, 4); g.fillRect(off, r * h, 4, h);
        g.beginPath(); g.arc(off - 11, r * h + h * 0.5, 3.4, 0, 7); g.arc(off + 15, r * h + h * 0.5, 3.4, 0, 7); g.fill();
      }
      break;
    }
    case 'bricks': {
      const rows = 4, h = S / rows, w = S / 2;
      g.fillStyle = b; g.fillRect(0, 0, S, S);
      for (let r = 0; r < rows; r++) for (let k = -1; k < 3; k++) {
        const id = (((k + (r % 2)) % 2) + 2) % 2 + r * 2;
        g.fillStyle = tone(a, [0, -0.1, 0.1, 0, -0.06, 0.06, 0.02, -0.12][id % 8]!);
        rr(k * w + (r % 2 ? w / 2 : 0) + 5, r * h + 5, w - 10, h - 10, 9);
      }
      break;
    }
    case 'tiles':
      g.fillStyle = b; g.fillRect(0, 0, S, S);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? tone(a, -0.05) : a;
        rr(x * S / 2 + 5, y * S / 2 + 5, S / 2 - 10, S / 2 - 10, 14);
        g.fillStyle = tone(a, 0.16);
        rr(x * S / 2 + 14, y * S / 2 + 13, S / 2 - 58, 7, 3.5);
      }
      break;
    case 'arrows':
      g.fillStyle = b;
      for (const y of [0, S / 2]) { g.beginPath(); g.moveTo(S / 2, y + 18); g.lineTo(S - 34, y + 74); g.lineTo(S - 34, y + 112); g.lineTo(S / 2, y + 56); g.lineTo(34, y + 112); g.lineTo(34, y + 74); g.closePath(); g.fill(); }
      break;
    case 'noise': {
      detailData ??= buildDetail();
      const img = g.createImageData(S, S), ca = new THREE.Color(a), cb = new THREE.Color(b), px = [ca, cb].map((q) => { const h = q.getHex(); return [h >> 16, (h >> 8) & 255, h & 255] as const; });
      for (let i = 0; i < S * S; i++) {
        // Three flat tones rather than a blur, so it stays graphic.
        const v = detailData[i * 4]! / 255, k = v < 0.42 ? 0 : v < 0.6 ? 0.5 : 1;
        for (let q = 0; q < 3; q++) img.data[i * 4 + q] = px[0]![q]! + (px[1]![q]! - px[0]![q]!) * k;
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      break;
    }
  }
  return c;
}
