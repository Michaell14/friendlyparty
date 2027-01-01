/** Sky dome, distant scenery, lights and fog. The whole backdrop is one draw call: silhouettes, sun, stars and the world below are painted in the dome's shader. */
import * as THREE from 'three';
import type { EnvOpts, EnvPreset } from '../kit3d';
import type { Quality } from '../view';
import { ballGeo, fuse } from './geo';
import type { SharedUniforms } from './materials';

type Horizon = 'none' | 'hills' | 'mountains' | 'mesas' | 'city' | 'pines' | 'cumulus' | 'scoops' | 'rocks' | 'cave' | 'lights';
type Below = 'none' | 'clouds' | 'grid' | 'rings' | 'caustics';

interface Look {
  top: string; mid: string; low: string;
  /** Distant layers, far to near. */
  layers: [string, string, string];
  horizon: Horizon; below: Below; belowTint: string;
  fog: [string, number, number];
  key: [string, number, [number, number, number]];
  hemi: [string, string, number];
  rim: [string, number];
  /** Tint of surfaces close to the ground. */
  ao: string;
  ref: [string, string];
  sun?: { color: string; size: number; at?: [number, number, number]; moon?: boolean };
  stars?: boolean; clouds?: [string, string]; nebula?: [string, string]; rays?: number;
}

const LOOKS: Record<EnvPreset, Look> = {
  day: {
    top: '#1f86ee', mid: '#c4f0ff', low: '#6cc4ee', layers: ['#a5dcec', '#7fcfb4', '#57b98a'], horizon: 'cumulus', below: 'clouds', belowTint: '#f4fcff',
    fog: ['#bfeaff', 34, 150], key: ['#fff0c8', 0.95, [-0.6, 0.86, 0.46]], hemi: ['#98bdff', '#dcc7a8', 0.56], rim: ['#e8f8ff', 0.75], ao: '#b7b9e6', ref: ['#f4fbff', '#8fb4d8'], sun: { color: '#fffbe0', size: 0.05 }, clouds: ['#ffffff', '#b8dcf8'],
  },
  sunset: {
    top: '#4a3f9c', mid: '#ffc06a', low: '#d9567c', layers: ['#f59a6c', '#c75f7c', '#7f3f80'], horizon: 'mountains', below: 'clouds', belowTint: '#ffb48a',
    fog: ['#ffb87c', 30, 140], key: ['#ffb566', 1.12, [-0.8, 0.5, 0.3]], hemi: ['#8c7be8', '#e88a8a', 0.46], rim: ['#ffe0a0', 1.0], ao: '#b49ad8', ref: ['#ffe9c0', '#a0608c'], sun: { color: '#fff3b8', size: 0.13, at: [0.22, 0.24, -1] }, clouds: ['#ffd9a8', '#d9708c'],
  },
  night: {
    top: '#080d30', mid: '#3a63b8', low: '#111c52', layers: ['#2c4f9c', '#1c3676', '#0f1f50'], horizon: 'pines', below: 'clouds', belowTint: '#2d4a96',
    fog: ['#2f529f', 26, 125], key: ['#c3d6ff', 0.62, [-0.5, 0.8, 0.5]], hemi: ['#4c6be0', '#3a3a86', 0.58], rim: ['#a8dcff', 1.0], ao: '#8d90dd', ref: ['#cfe0ff', '#2a3f86'], sun: { color: '#fdf6d8', size: 0.07, at: [-0.5, 0.42, -1], moon: true }, stars: true, clouds: ['#5b82d8', '#2b478f'],
  },
  studio: {
    top: '#0b1638', mid: '#1d7fa6', low: '#0f3560', layers: ['#17628c', '#1a7299', '#1f86ab'], horizon: 'lights', below: 'rings', belowTint: '#1a6b96',
    fog: ['#1a6e96', 40, 130], key: ['#fff3dc', 0.98, [-0.45, 0.95, 0.55]], hemi: ['#86b6ff', '#b490c8', 0.48], rim: ['#bff4ff', 1.0], ao: '#a9a6e0', ref: ['#ffffff', '#4a7fa8'],
  },
  space: {
    top: '#060716', mid: '#1a2060', low: '#090a22', layers: ['#1a2060', '#141848', '#0d1034'], horizon: 'none', below: 'none', belowTint: '#1a2060',
    fog: ['#12164a', 60, 220], key: ['#fff2e0', 0.98, [-0.7, 0.7, 0.5]], hemi: ['#5a6cf0', '#6a2f8c', 0.46], rim: ['#8fd8ff', 1.2], ao: '#a6a0e0', ref: ['#e8f0ff', '#3a3f90'], sun: { color: '#ff9d5c', size: 0.15, at: [0.62, 0.3, -1], moon: true }, stars: true, nebula: ['#3d49c9', '#c43d8c'],
  },
  underwater: {
    top: '#9ff7ee', mid: '#1fa9c9', low: '#0a4c8a', layers: ['#1b95b8', '#13789f', '#0c5a88'], horizon: 'rocks', below: 'caustics', belowTint: '#4fe0e0',
    fog: ['#1d9fc2', 12, 72], key: ['#dcfff0', 0.8, [-0.3, 0.95, 0.35]], hemi: ['#5fd2ee', '#2c6fb4', 0.6], rim: ['#c8fff4', 1.0], ao: '#8fb4e4', ref: ['#d8fff8', '#1c7fa8'], rays: 14,
  },
  cave: {
    top: '#0d0a1c', mid: '#4a3358', low: '#1a1028', layers: ['#3c2a4c', '#2a1d3a', '#1a1228'], horizon: 'cave', below: 'none', belowTint: '#4a3358',
    fog: ['#35244a', 14, 66], key: ['#ffd29c', 0.95, [-0.5, 0.85, 0.5]], hemi: ['#6b62c8', '#8a4a50', 0.42], rim: ['#ffb870', 0.9], ao: '#8f7fc0', ref: ['#ffe0b8', '#5a4080'],
  },
  candy: {
    top: '#ff79b8', mid: '#ffe9f2', low: '#7fe0d8', layers: ['#ffc4de', '#ffe89a', '#8ee6d6'], horizon: 'scoops', below: 'clouds', belowTint: '#ffffff',
    fog: ['#ffdcec', 34, 150], key: ['#fff4d8', 0.92, [-0.6, 0.86, 0.46]], hemi: ['#d7a8ff', '#ffc4b0', 0.58], rim: ['#ffffff', 0.9], ao: '#dbb0e4', ref: ['#ffffff', '#e090c8'], rays: 18, clouds: ['#ffffff', '#ffb8dc'],
  },
  storm: {
    top: '#1f2b46', mid: '#8fa8bc', low: '#34465e', layers: ['#7088a0', '#54697f', '#3a4c62'], horizon: 'cumulus', below: 'clouds', belowTint: '#5d7488',
    fog: ['#7f97ac', 20, 105], key: ['#e4eeff', 0.72, [-0.4, 0.85, 0.5]], hemi: ['#7f9ccc', '#5c6478', 0.6], rim: ['#d8f0ff', 0.9], ao: '#9098c4', ref: ['#dce8f4', '#4a5c74'], clouds: ['#8ea2b6', '#4c5f76'],
  },
  snow: {
    top: '#4f9ff0', mid: '#ffeedd', low: '#b8d4f4', layers: ['#c9dcf4', '#a3c1ea', '#7ea3da'], horizon: 'mountains', below: 'clouds', belowTint: '#ffffff',
    fog: ['#eef0f8', 32, 140], key: ['#ffe9c4', 0.98, [-0.72, 0.6, 0.42]], hemi: ['#8fb2ff', '#c4cff4', 0.56], rim: ['#fff6e0', 0.8], ao: '#b8c0f4', ref: ['#ffffff', '#9ab8e4'], sun: { color: '#fff9e4', size: 0.06, at: [0.4, 0.3, -1] }, clouds: ['#ffffff', '#cddcf6'],
  },
  desert: {
    top: '#1f98dc', mid: '#ffe7b4', low: '#e59a52', layers: ['#f3bb84', '#e08c5c', '#bd5f4c'], horizon: 'mesas', below: 'none', belowTint: '#f0b070',
    fog: ['#ffdca4', 34, 150], key: ['#fff0c0', 1.0, [-0.65, 0.76, 0.42]], hemi: ['#8fb0ff', '#ffac70', 0.45], rim: ['#fff0c8', 0.8], ao: '#c4a0cc', ref: ['#fff4d8', '#d89060'], sun: { color: '#fffbe0', size: 0.07, at: [0.3, 0.42, -1] }, clouds: ['#fffaf0', '#f8cfa0'],
  },
  arcade: {
    top: '#07041a', mid: '#5a1a8c', low: '#140a38', layers: ['#4a1580', '#331068', '#1d0a48'], horizon: 'city', below: 'grid', belowTint: '#19e0f0',
    fog: ['#35126c', 30, 125], key: ['#f2e6ff', 0.74, [-0.45, 0.88, 0.5]], hemi: ['#6a5cff', '#ff4aa8', 0.5], rim: ['#5af4ff', 1.3], ao: '#9a7ae0', ref: ['#c8f8ff', '#6a2aa8'], sun: { color: '#ff5aa8', size: 0.2, at: [0, 0.12, -1] }, stars: true,
  },
};

const HORIZONS: Horizon[] = ['none', 'hills', 'mountains', 'mesas', 'city', 'pines', 'cumulus', 'scoops', 'rocks', 'cave', 'lights'];
const BELOWS: Below[] = ['none', 'clouds', 'grid', 'rings', 'caustics'];

const DOME_FRAG = /* glsl */ `
#include <common>
varying vec3 vDir;
uniform vec3 uTop, uMid, uLow, uL1, uL2, uL3, uSunDir, uSunCol, uBelow, uNebA, uNebB, uTint;
uniform float uTime, uDim, uSunSize;
uniform sampler2D uDetail;

float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract((p + p) * p); }
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
float aa(float e, float edge) { float w = fwidth(e) * 0.8 + 1e-5; return 1.0 - smoothstep(-w, w, e - edge); }

// Outline made of overlapping circles: cumulus banks and ice-cream scoops.
float bumps(float x, float n, float size, float seed) {
  float c = floor(x), top = -1.0;
  for (float i = -1.0; i <= 1.0; i += 1.0) {
    float id = mod(c + i, n), r = size * (0.55 + 0.6 * h11(id + seed)), dx = x - (c + i + 0.5 + (h11(id * 1.7 + seed) - 0.5) * 0.5);
    top = max(top, sqrt(max(0.0, r * r - dx * dx)) + (h11(id * 2.3 + seed) - 0.5) * 0.5 * size);
  }
  return top;
}

// Rounded blades that sway at the tip.
float kelp(float x, float k, float n) {
  float id = h11(mod(floor(x), n) + k * 7.0), f = abs(fract(x) - 0.5 + 0.1 * sin(uTime * 0.7 + id * 40.0)) / 0.24;
  return step(0.5, id) * (0.05 + 0.16 * (id - 0.5) * (2.0 - k * 0.5)) * sqrt(max(0.0, 1.0 - f * f));
}

// Height of layer k (0 far .. 2 near) at bearing a (0..1), as tangent of elevation.
float ridge(float a, float k) {
  float t = a * 6.2831853;
  #if HORIZON == 1
    return 0.13 - k * 0.045 + 0.030 * sin(t * (3.0 + k) + k * 2.0) + 0.018 * sin(t * (7.0 + k * 2.0) + k * 4.1);
  #elif HORIZON == 2
    float n = 9.0 + k * 4.0;
    return 0.055 - k * 0.012 + (0.2 - k * 0.055) * pow(1.0 - tri(a * n + k * 0.37), 1.15) * (0.55 + 0.45 * sin(t * 2.0 + k * 1.9)) + 0.028 * (1.0 - tri(a * n * 3.0 + 0.2)) + 0.008 * tri(a * n * 11.0);
  #elif HORIZON == 3
    float n = 9.0 + k * 3.0, c = floor(a * n + k * 0.4), f = fract(a * n + k * 0.4), id = h11(mod(c, n) + k * 17.0);
    float m = smoothstep(0.10, 0.17, f) * (1.0 - smoothstep(0.55 + id * 0.25, 0.62 + id * 0.25, f)), m2 = smoothstep(0.22, 0.27, f) * (1.0 - smoothstep(0.42, 0.47, f));
    return 0.035 - k * 0.008 + step(0.3, id) * (m * (0.05 + id * 0.09) + m2 * 0.035) * (1.0 - k * 0.22) + 0.006 * sin(t * 5.0);
  #elif HORIZON == 4
    float n = 70.0 + k * 26.0, c = floor(a * n), id = h11(c + k * 31.0);
    return 0.03 + (0.19 - k * 0.055) * id * id + step(0.86, h11(c * 1.3 + k)) * 0.03 * step(0.42, fract(a * n)) * step(fract(a * n), 0.58);
  #elif HORIZON == 5
    float n = 64.0 + k * 22.0, id = h11(floor(a * n) + k * 13.0);
    return 0.09 - k * 0.033 + 0.03 * sin(t * (2.0 + k) + k) + (0.028 + 0.03 * id) * (1.0 - tri(a * n) * (0.9 + 0.1 * tri(a * n * 7.0)));
  #elif HORIZON == 6
    if (k > 1.5) return 0.03 + 0.016 * sin(t * 4.0) + 0.009 * sin(t * 9.0 + 1.0);
    float n = 40.0 - k * 4.0;
    return 0.045 - k * 0.025 + 0.1 * bumps(a * n, n, 0.85, k * 7.0) * (0.75 + 0.35 * sin(t * 5.0 + k * 2.4) * sin(t * 3.0 + 1.0));
  #elif HORIZON == 7
    float n = 13.0 + k * 6.0;
    return 0.03 - k * 0.01 + (0.21 - k * 0.055) * bumps(a * n, n, 0.85, k * 5.0 + 2.0);
  #elif HORIZON == 8
    float n = 15.0 + k * 7.0;
    return 0.02 + (0.2 - k * 0.05) * bumps(a * n, n, 0.75, k * 3.0) * (0.6 + 0.4 * sin(t * 2.0 + k * 3.0)) + kelp(a * 120.0, k, 120.0);
  #elif HORIZON == 10
    return 0.52 - k * 0.19 + 0.035 * abs(sin(t * (9.0 + k * 3.0)));
  #elif HORIZON == 9
    float n = 22.0 + k * 8.0, id = h11(floor(a * n) + k * 9.0);
    return 0.03 + (0.16 - k * 0.03) * id * pow(1.0 - tri(a * n), 1.6) + 0.02 * sin(t * 3.0 + k);
  #else
    return -9.0;
  #endif
}

#if HORIZON == 10
vec3 bulbs(vec3 wall, float a, float e, float top, float k, float n) {
  float x = a * n, c = floor(x), y = (e - ridge((c + 0.5) / n, k) + 0.035) * n / 6.2831853, l = length(vec2(fract(x) - 0.5, y)), w = fwidth(y);
  float on = 0.5 + 0.5 * sin(c * 2.0943951 + uTime * 2.2);
  wall = mix(wall * 0.9, wall * 1.12, smoothstep(-0.3, 0.0, e - top));
  wall += vec3(1.0, 0.8, 0.45) * exp(-l * 5.5) * on * 0.3;
  return mix(wall, mix(wall * 1.5, vec3(1.0, 0.92, 0.7), 0.35 + 0.65 * on), 1.0 - smoothstep(0.17 - w, 0.17 + w, l));
}
#endif

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(uMid, uTop, pow(smoothstep(0.0, 0.85, h), 0.72)) : mix(uMid, uLow, pow(smoothstep(0.0, 0.8, -h), 0.6));

  #ifdef NEBULA
    vec3 q = d * 1.1;
    float n1 = texture2D(uDetail, q.xy * 0.42 + q.z * 0.31).r, n2 = texture2D(uDetail, q.yz * 0.55 - q.x * 0.23 + 0.4).r;
    float band = 1.0 - smoothstep(0.0, 0.75, abs(dot(d, normalize(vec3(0.35, 0.85, 0.3)))));
    c = mix(c, uNebA, smoothstep(0.45, 0.85, n1) * (0.35 + band * 0.4));
    c = mix(c, uNebB, smoothstep(0.5, 0.95, n2 * 0.7 + n1 * 0.4) * band * 0.55);
  #endif
  #ifdef STARS
    #ifdef NEBULA
      float sky = 1.0;
    #else
      float sky = smoothstep(0.02, 0.3, h);
    #endif
    // Cells of a cube grid; a star counts if its cell centre lies close to the sphere, so that it is not cut at the cell's edge.
    vec3 id = floor(d * 40.0) + 0.5; float len = length(id), r = h31(id), px = length(fwidth(d));
    if (r > 0.84 && abs(len - 40.0) < 0.3) { float big = fract(r * 71.0), tw = 0.7 + 0.3 * sin(uTime * (1.0 + big * 2.0) + r * 900.0), rad = max(px * 0.55, 0.0011 + 0.0026 * big * big); c += mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.92, 0.75), fract(r * 37.0)) * (1.0 - smoothstep(rad * 0.6, rad + px * 0.5, length(d - id / len))) * tw * sky * (0.35 + 0.65 * big); }
    id = floor(d * 9.0) + 0.5; len = length(id); r = h31(id + 7.0);
    if (r > 0.8 && abs(len - 9.0) < 0.35) {
      // A few four-pointed ones.
      vec3 n = id / len, sx = normalize(cross(n, vec3(0.0, 1.0, 0.001))), o = d - n; vec2 m = abs(vec2(dot(o, sx), dot(o, cross(sx, n)))) / (0.012 + 0.016 * fract(r * 53.0) + 0.004 * sin(uTime * 1.3 + r * 60.0));
      c += vec3(1.0, 0.95, 0.82) * (1.0 - smoothstep(0.75, 1.0, sqrt(m.x) + sqrt(m.y))) * sky;
    }
  #endif
  #ifdef RAYS
    #if HORIZON == 8
      // Light shafts falling from the surface.
      float az = atan(d.z, d.x), sh = sin(az * 9.0 + uTime * 0.11) * sin(az * float(RAYS) - uTime * 0.17) + 0.5 * sin(az * 31.0 + uTime * 0.2);
      c += (uTop - c) * smoothstep(0.35, 1.1, sh) * smoothstep(-0.25, 0.6, h) * 0.3;
    #else
      float az = atan(d.x, -d.z) / 6.2831853 * float(RAYS) + uTime * 0.03, wd = fwidth(az) * 0.8;
      float ray = smoothstep(0.25 - wd, 0.25 + wd, tri(az)) - smoothstep(0.75 - wd, 0.75 + wd, tri(az));
      c = mix(c, c * 1.05 + 0.045, ray * smoothstep(0.02, 0.3, h));
    #endif
  #endif

  if (uSunSize > 0.0) {
    float sd = distance(d, uSunDir), w = fwidth(sd);
    #ifdef MOON
      vec3 sr = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), su = cross(sr, uSunDir); vec2 m = vec2(dot(d, sr), dot(d, su)) / uSunSize;
      float disc = 1.0 - smoothstep(uSunSize - w, uSunSize + w, sd);
      #ifndef NEBULA
      c += uSunCol * (0.10 * (1.0 - smoothstep(uSunSize * 1.5 - w, uSunSize * 1.5 + w, sd)) + 0.06 * (1.0 - smoothstep(uSunSize * 2.2 - w, uSunSize * 2.2 + w, sd)));
      #endif
      #ifdef NEBULA
        // A ringed gas planet, banded like painted wood.
        float bandp = sin(m.y * 9.0 + m.x * 1.6 + sin(m.x * 3.0) * 0.35);
        vec3 pc = mix(uSunCol, uSunCol * vec3(0.72, 0.5, 0.62), smoothstep(0.1, 0.2, bandp)); pc = mix(pc, uSunCol * 1.25, smoothstep(0.75, 0.82, -bandp));
        pc *= mix(0.32, 1.0, smoothstep(-0.12, 0.1, dot(m, vec2(-0.75, 0.55)) + 0.25));
        vec2 rm = mat2(0.95, 0.31, -0.31, 0.95) * m; float rl = length(rm * vec2(1.0, 4.2)), rw = fwidth(rl);
        float rg = smoothstep(1.35 - rw, 1.35 + rw, rl) * (1.0 - smoothstep(2.05 - rw, 2.05 + rw, rl)) * (1.0 - 0.6 * smoothstep(0.04, 0.0, abs(rl - 1.66)));
        float front = step(rm.y, 0.0), near = step(sd, 0.6);
        c = mix(c, vec3(1.0, 0.86, 0.72) * 0.85, rg * near * (1.0 - front));
        c = mix(c, pc, disc);
        c = mix(c, vec3(1.0, 0.86, 0.72), rg * near * front);
      #else
        float cr = 0.0; cr = max(cr, 1.0 - smoothstep(0.2, 0.24, length(m - vec2(0.3, 0.25)))); cr = max(cr, 1.0 - smoothstep(0.14, 0.18, length(m - vec2(-0.35, -0.3)))); cr = max(cr, 1.0 - smoothstep(0.09, 0.13, length(m - vec2(-0.2, 0.42)))); cr = max(cr, 1.0 - smoothstep(0.11, 0.15, length(m - vec2(0.28, -0.42))));
        c = mix(c, uSunCol * (1.0 - cr * 0.13) * (1.0 - 0.1 * smoothstep(0.1, 0.16, dot(m, vec2(0.7, -0.5)))), disc);
      #endif
    #else
      // Flat halo steps, like a printed poster.
      c = mix(c, uSunCol, 0.16 * (1.0 - smoothstep(uSunSize * 3.4 - w, uSunSize * 3.4 + w, sd)));
      c = mix(c, uSunCol, 0.24 * (1.0 - smoothstep(uSunSize * 1.9 - w, uSunSize * 1.9 + w, sd)));
      float disc = 1.0 - smoothstep(uSunSize - w, uSunSize + w, sd);
      #if HORIZON == 4
        float k = (d.y - uSunDir.y) / uSunSize; disc *= 1.0 - step(k, 0.45) * step(0.5 + 0.45 * k + 0.25, fract(k * 5.0)); c = mix(c, mix(uSunCol, vec3(1.0, 0.8, 0.25), smoothstep(-0.4, 0.9, k)), disc);
      #else
        c = mix(c, uSunCol, disc);
      #endif
    #endif
  }

  float flat2 = max(1e-3, length(d.xz)), e = h / flat2, a = atan(d.z, d.x) / 6.2831853 + 0.5;
  #if HORIZON > 0
    if (abs(e) < 0.7) {
      float r0 = ridge(a, 0.0), r1 = ridge(a, 1.0), r2 = ridge(a, 2.0);
      vec3 l0 = uL1, l1 = uL2, l2 = uL3;
      #if HORIZON == 2
        // Snow caps with a ragged lower edge.
        float rag = 0.02 * tri(a * 120.0) + 0.012 * tri(a * 53.0);
        l0 = mix(l0, mix(uMid, vec3(1.0), 0.65), step(max(r0 - 0.055, 0.135) + rag, e)); l1 = mix(l1, mix(uMid, vec3(1.0), 0.45), step(max(r1 - 0.045, 0.12) + rag, e));
      #elif HORIZON == 3
        l0 = mix(l0, l0 * vec3(0.93, 0.86, 0.86), step(0.5, fract(e * 34.0))); l1 = mix(l1, l1 * vec3(0.92, 0.84, 0.86), step(0.55, fract(e * 30.0)));
      #elif HORIZON == 4
        vec2 wn = vec2(a * 70.0 * 5.0, e * 95.0), wm = vec2(a * 96.0 * 5.0, e * 85.0); float far = clamp(1.4 - fwidth(wn.x) * 1.4, 0.0, 1.0);
        l0 = mix(l0, uBelow, step(0.6, h31(vec3(floor(wn), 1.0))) * step(0.3, fract(wn.x)) * step(0.35, fract(wn.y)) * step(e, r0 - 0.008) * step(0.0, e) * 0.7 * far);
        l1 = mix(l1, uSunCol, step(0.62, h31(vec3(floor(wm), 2.0))) * step(0.3, fract(wm.x)) * step(0.35, fract(wm.y)) * step(e, r1 - 0.008) * step(0.0, e) * 0.8 * far);
      #elif HORIZON == 6
        // Clouds: a bright bank in front of a pale one, both with a shaded belly, then hills.
        // How white they get depends on how bright the day is.
        float lit = pow(luminance(uMid), 1.6);
        l0 = mix(mix(uMid, vec3(1.0), 0.5 * lit), uMid, smoothstep(0.02, 0.10, r0 - e) * 0.65);
        l1 = mix(mix(uMid, vec3(1.0), 0.9 * lit), uL1, smoothstep(0.012, 0.075, r1 - e) * 0.75); l2 = mix(uL2, uL3, smoothstep(0.075, 0.01, e));
      #elif HORIZON == 10
        // Studio walls: scalloped flats, each edged with a chase of bulbs.
        l0 = bulbs(l0, a, e, r0, 0.0, 96.0); l1 = bulbs(l1, a, e, r1, 1.0, 90.0); l2 = bulbs(l2, a, e, r2, 2.0, 90.0);
      #elif HORIZON == 7
        l0 = mix(l0, l0 * 1.08 + 0.05, aa(-e, -(r0 - 0.03))); l1 = mix(l1, l1 * 1.08 + 0.05, aa(-e, -(r1 - 0.025))); l2 = mix(l2, l2 * 1.08 + 0.05, aa(-e, -(r2 - 0.02)));
      #endif
      float down = smoothstep(0.0, -0.45, e);
      #if HORIZON == 9
        // The roof: teeth hanging down.
        float roof = 0.62 - ridge(a + 0.13, 1.0) * 1.9 , roof2 = 0.5 - ridge(a + 0.4, 0.0) * 1.8;
        c = mix(c, uL1, aa(-e, -roof2)); c = mix(c, uL2, aa(-e, -roof));
      #endif
      c = mix(c, mix(l0, c, down), aa(e, r0) * step(-0.44, e));
      c = mix(c, mix(l1, c, down), aa(e, r1) * step(-0.44, e));
      c = mix(c, mix(l2, c, down), aa(e, r2) * step(-0.44, e));
    }
  #endif

  #if BELOW > 0
    if (h < -0.015) {
      // The world far beneath: a flat plane with true parallax as the camera moves.
      vec2 g = cameraPosition.xz + d.xz * (cameraPosition.y + BELOW_DEPTH) / -h; float fade = smoothstep(0.03, 0.32, -h);
      #if BELOW == 1
        float v1 = texture2D(uDetail, g * 0.011 + vec2(uTime * 0.0012, 0.0)).r, v2 = texture2D(uDetail, g * 0.027 + vec2(0.3, uTime * 0.0016)).r, v = v1 * 0.68 + v2 * 0.32, w = fwidth(v) + 0.004;
        c = mix(c, mix(c, uBelow, 0.34), smoothstep(0.42 - w, 0.42 + w, v) * fade); c = mix(c, mix(c, uBelow, 0.5), smoothstep(0.52 - w, 0.52 + w, v) * fade); c = mix(c, uBelow, 0.7 * smoothstep(0.63 - w, 0.63 + w, v) * fade);
      #elif BELOW == 2
        vec2 q = g / 5.0 + vec2(0.0, uTime * 0.22), w = fwidth(q), l = smoothstep(w * 1.2 + 0.03, w * 0.2 + 0.012, abs(fract(q - 0.5) - 0.5)); float glow = max(l.x, l.y);
        c = mix(c, mix(uBelow, uSunCol, smoothstep(0.05, 0.4, -h)), glow * smoothstep(0.02, 0.12, -h) * 0.85);
      #elif BELOW == 3
        float r = length(g) / 9.0, w = fwidth(r), rg = tri(r); rg = smoothstep(0.5 - w * 2.0, 0.5 + w * 2.0, rg);
        float wa = tri(atan(g.y, g.x) / 6.2831853 * 12.0), ww = fwidth(wa); 
        c = mix(c, uBelow, rg * 0.38 * smoothstep(0.02, 0.25, -h)); c = mix(c, c * 0.86, smoothstep(0.5 - ww, 0.5 + ww, wa) * step(2.0, r) * smoothstep(0.02, 0.25, -h) * 0.6);
      #elif BELOW == 4
        float k1 = texture2D(uDetail, g * 0.02 + uTime * 0.006).a, k2 = texture2D(uDetail, g * 0.023 - uTime * 0.007 + 0.37).a;
        c = mix(c, uBelow, (1.0 - smoothstep(0.03, 0.2, min(k1, k2) + abs(k1 - k2) * 0.25)) * 0.35 * fade);
      #endif
    }
  #endif

  c = c * uDim * uTint;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  // Triangular noise of one 8-bit step: gradients stay free of banding.
  float n = rand(gl_FragCoord.xy) + rand(gl_FragCoord.xy + 17.0) - 1.0;
  gl_FragColor.rgb += n / 255.0;
}
`;

export class Sky {
  readonly key = new THREE.DirectionalLight('#fff', 1);
  readonly hemi = new THREE.HemisphereLight('#fff', '#fff', 1);
  private dome: THREE.Mesh | null = null;
  private puffs: THREE.InstancedMesh | null = null;
  /** Every cloud, and which of them are in the picture. */
  private flock: THREE.Matrix4[] = [];
  private seen = -1;
  private keyBase = new THREE.Color();
  private skyBase = new THREE.Color();
  private groundBase = new THREE.Color();
  private keyPower = 1;
  private hemiPower = 1;
  private sun = new THREE.Vector3(-0.5, 0.8, 0.5);
  private area = 14;
  private map = 0;
  private focus = new THREE.Vector3();
  private rimBase = new THREE.Color();
  private fogBase = new THREE.Color();
  private tint = new THREE.Color('#ffffff');
  private tintTo = new THREE.Color('#ffffff');
  private level = 1;
  private from = 1;
  private to = 1;
  private t = 1;
  private sec = 0.001;
  private tintFrom = new THREE.Color('#ffffff');

  constructor(private scene: THREE.Scene, private shared: SharedUniforms) {
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.radius = 2.4;
    scene.add(this.key, this.key.target, this.hemi);
  }

  set(preset: EnvPreset, o: EnvOpts = {}) {
    const L = LOOKS[preset], P = Math.PI, { scene, shared } = this;
    const horizon = o.horizon ?? (o.bottom && !o.horizon ? 'none' : L.horizon), below = o.below ?? L.below;
    const mid = o.bottom ?? L.mid, top = o.top ?? L.top, low = o.low ?? (o.bottom ? `#${new THREE.Color(o.bottom).lerp(new THREE.Color(top), 0.55).getHexString()}` : L.low);
    const fog = o.fog ?? (o.bottom ? o.bottom : L.fog[0]);
    scene.fog = new THREE.Fog(fog, o.fogNear ?? L.fog[1], o.fogFar ?? L.fog[2]);
    this.fogBase.set(fog);
    this.sun.set(...(o.sun ?? L.key[2])).normalize();
    this.keyBase.set(o.sunColor ?? L.key[0]);
    this.keyPower = (o.sunPower ?? 1) * L.key[1] * P;
    this.skyBase.set(L.hemi[0]); this.groundBase.set(L.hemi[1]);
    this.hemiPower = (o.ambient ?? 1) * L.hemi[2] * P;
    this.area = o.shadowArea ?? 14;
    this.map = 0;
    this.rimBase.set(L.rim[0]).multiplyScalar(L.rim[1]);
    shared.uAoTint.value.set(L.ao); shared.uGround.value = o.ground ?? 0;
    shared.uRefHi.value.set(L.ref[0]); shared.uRefLo.value.set(L.ref[1]);

    this.clearDome();
    const defines: Record<string, unknown> = { HORIZON: HORIZONS.indexOf(horizon), BELOW: BELOWS.indexOf(below), BELOW_DEPTH: '16.0' };
    if (o.stars ?? L.stars) defines.STARS = '';
    if (L.nebula) defines.NEBULA = '';
    if (L.rays) defines.RAYS = L.rays;
    if (L.sun?.moon) defines.MOON = '';
    const col = (c: string) => ({ value: new THREE.Color(c) });
    const at = L.sun?.at ? new THREE.Vector3(...L.sun.at).normalize() : this.sun.clone();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, defines,
      uniforms: {
        uTop: col(top), uMid: col(mid), uLow: col(low), uL1: col(L.layers[0]), uL2: col(L.layers[1]), uL3: col(L.layers[2]), uBelow: col(L.belowTint),
        uNebA: col(L.nebula?.[0] ?? '#000'), uNebB: col(L.nebula?.[1] ?? '#000'), uSunDir: { value: at }, uSunCol: col(L.sun?.color ?? '#fff'), uSunSize: { value: L.sun?.size ?? 0 },
        uTime: shared.uTime, uDetail: shared.uDetail, uDim: { value: 1 }, uTint: { value: this.tint },
      },
      // The dome sits at the far plane around the camera, whatever the camera does.
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: DOME_FRAG,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), mat);
    // Drawn after everything solid, so only sky that is really visible gets shaded.
    this.dome.frustumCulled = false; this.dome.renderOrder = 1000; this.dome.raycast = () => {};
    scene.add(this.dome);

    const cl = o.clouds === false ? null : L.clouds ?? (o.clouds ? ['#ffffff', '#c4dcf4'] as const : null);
    if (cl) this.addPuffs(cl[0], cl[1]);
    this.apply();
  }

  private addPuffs(top: string, belly: string) {
    const blob = (x: number, y: number, z: number, r: number) => ({ g: ballGeo(r, 12), c: '#fff', x, y, z, s: [1, 0.94, 1] as [number, number, number] });
    const geo = fuse([blob(0.1, 0.75, 0, 1.5), blob(1.65, 0.25, 0, 1.1), blob(-1.6, 0.35, 0, 1.2), blob(2.85, -0.1, 0, 0.72), blob(-2.95, -0.05, 0, 0.8), blob(0, 0, 0.3, 1.2)]);
    const mat = new THREE.ShaderMaterial({
      fog: false, uniforms: { uA: { value: new THREE.Color(top) }, uB: { value: new THREE.Color(belly) }, uTime: this.shared.uTime, uDim: { value: 1 }, uTint: { value: this.tint } },
      vertexShader: /* glsl */ `varying vec3 vN; varying float vY; uniform float uTime;
        void main() { vN = normal; vY = position.y; vec4 p = instanceMatrix * vec4(position, 1.0); float a = uTime * ${DRIFT}, s = sin(a), c = cos(a); p.xz = mat2(c, s, -s, c) * p.xz; p.xz += cameraPosition.xz * ${FOLLOW}; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: /* glsl */ `varying vec3 vN; varying float vY; uniform vec3 uA, uB, uTint; uniform float uDim;
        void main() { float k = vN.y * 0.6 + vY * 0.42 + vN.x * -0.25, w = fwidth(k); gl_FragColor = vec4(mix(uB, uA, smoothstep(0.02 - w, 0.06 + w, k) * 0.75 + smoothstep(0.55 - w, 0.6 + w, k) * 0.25) * uDim * uTint, 1.0);
        #include <colorspace_fragment>
        }`,
    });
    const n = 15, m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
    this.flock = []; this.seen = -1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.sin(i * 7.1) * 0.2, r = 78 + 34 * Math.abs(Math.sin(i * 3.3)), s = 4 + 4.5 * Math.abs(Math.sin(i * 5.7));
      o.position.set(Math.cos(a) * r, 17 + 26 * Math.abs(Math.sin(i * 2.9)), Math.sin(a) * r);
      o.rotation.y = -a - Math.PI / 2; o.scale.set(s, s * 0.92, s * 0.8); o.updateMatrix();
      this.flock.push(o.matrix.clone());
    }
    m.frustumCulled = false; m.renderOrder = 900; m.raycast = () => {};
    this.puffs = m;
    this.scene.add(m);
  }

  /** Draws only the clouds in the picture. They are 13,000 triangles, and a camera that looks down on the stage sees none of them. */
  cull(cam: THREE.Camera) {
    const m = this.puffs;
    if (!m) return;
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(toClip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const a = this.shared.uTime.value * DRIFT, s = Math.sin(a), c = Math.cos(a), e = cam.matrixWorld.elements;
    let seen = 0, n = 0;
    for (let i = 0; i < this.flock.length; i++) {
      // The same way the shader moves them. The widest cloud reaches 3.8 units from its middle, before scaling.
      const q = this.flock[i]!.elements, x = q[12]!, z = q[14]!;
      ball.center.set(c * x - s * z + e[12]! * FOLLOW, q[13]!, s * x + c * z + e[14]! * FOLLOW); ball.radius = Math.hypot(q[0]!, q[1]!, q[2]!) * 3.9;
      if (frustum.intersectsSphere(ball)) { seen |= 1 << i; n++; }
    }
    if (seen === this.seen) return;
    this.seen = seen; m.count = n; m.visible = n > 0;
    for (let i = 0, k = 0; i < this.flock.length; i++) if (seen & (1 << i)) m.setMatrixAt(k++, this.flock[i]!);
    m.instanceMatrix.needsUpdate = true;
  }

  /** Eases the whole set to a brightness (1 = normal) and an optional tint. */
  dim(level: number, sec: number, tint?: string) {
    this.from = this.level; this.to = level; this.t = 0; this.sec = Math.max(0.001, sec);
    this.tintFrom.copy(this.tint); this.tintTo.set(tint ?? '#ffffff');
  }

  /** Keeps shadows sharp around a point that travels far from the origin. */
  center(x: number, z: number) { this.focus.set(x, 0, z); }

  private apply() {
    const k = this.level;
    this.key.intensity = this.keyPower * k;
    // Shade falls off more slowly than light, so a dimmed set is moody rather than black.
    this.hemi.intensity = this.hemiPower * (0.25 + 0.75 * k);
    this.key.color.copy(this.keyBase).multiply(this.tint);
    this.hemi.color.copy(this.skyBase).multiply(this.tint); this.hemi.groundColor.copy(this.groundBase).multiply(this.tint);
    this.shared.uKeyC.value.copy(this.key.color).multiplyScalar(this.key.intensity / Math.PI);
    this.shared.uHemiC.value.copy(this.hemi.color).lerp(this.hemi.groundColor, 0.25).multiplyScalar(this.hemi.intensity / Math.PI);
    this.shared.uSun.value.copy(this.sun);
    this.shared.uRimColor.value.copy(this.rimBase).multiply(this.tint).multiplyScalar(0.35 + 0.65 * k);
    if (this.scene.fog) this.scene.fog.color.copy(this.fogBase).multiply(this.tint).multiplyScalar(k);
    for (const m of [this.dome, this.puffs]) if (m) (m.material as THREE.ShaderMaterial).uniforms.uDim!.value = k;
  }

  update(dt: number, q: Quality) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.sec);
      const e = this.t * this.t * (3 - 2 * this.t);
      this.level = this.from + (this.to - this.from) * e;
      this.tint.copy(this.tintFrom).lerp(this.tintTo, e);
      this.apply();
    }
    const size = q === 'high' ? 2048 : 1024;
    this.key.castShadow = q !== 'low';
    const sh = this.key.shadow, cam = sh.camera, a = this.area;
    if (size !== this.map) {
      this.map = size;
      sh.mapSize.set(size, size);
      sh.map?.dispose(); sh.map = null;
      cam.left = -a; cam.right = a; cam.top = a; cam.bottom = -a; cam.near = 1; cam.far = a * 4 + 40;
      cam.updateProjectionMatrix();
      sh.normalBias = Math.min(0.09, (a / size) * 4.2);
      sh.radius = size === 2048 ? 2.4 : 1.6;
    }
    // Move in whole texels of the shadow map, otherwise edges crawl while the focus moves.
    right.crossVectors(this.sun, up).normalize(); upL.crossVectors(right, this.sun);
    const texel = (2 * a) / size, u = Math.round(this.focus.dot(right) / texel) * texel, v = Math.round(this.focus.dot(upL) / texel) * texel;
    this.key.target.position.copy(right).multiplyScalar(u).addScaledVector(upL, v);
    this.key.position.copy(this.key.target.position).addScaledVector(this.sun, a * 2 + 20);
  }

  private clearDome() {
    for (const m of [this.dome, this.puffs]) if (m) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.puffs?.dispose();
    this.dome = this.puffs = null;
  }

  dispose() {
    this.clearDome();
    this.key.shadow.map?.dispose();
    this.key.dispose(); this.hemi.dispose();
    this.key.removeFromParent(); this.key.target.removeFromParent(); this.hemi.removeFromParent();
  }
}

/** How fast the clouds go round, and how much of the way they come along with the camera. */
const DRIFT = 0.004, FOLLOW = 0.85;
const frustum = new THREE.Frustum(), toClip = new THREE.Matrix4(), ball = new THREE.Sphere();
const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), upL = new THREE.Vector3();
