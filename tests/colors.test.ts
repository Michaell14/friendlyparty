import { afterAll, describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from '@/shared/protocol';
import { Client, host, type Host } from './serverKit';

type V = readonly number[];
const linear = (hex: string): V => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const light = ([r, g, b]: V) => 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
const contrast = (a: string, b: string) => { const x = light(linear(a)) + 0.05, y = light(linear(b)) + 0.05; return Math.max(x, y) / Math.min(x, y); };
/** How people without red, green or blue cones see linear light (Machado 2009). */
const EYES: Record<string, V> = {
  'all cones': [1, 0, 0, 0, 1, 0, 0, 0, 1],
  'no red cones': [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  'no green cones': [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  'no blue cones': [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
const seen = (c: V, m: V): V => [0, 3, 6].map((r) => Math.min(1, Math.max(0, m[r]! * c[0]! + m[r + 1]! * c[1]! + m[r + 2]! * c[2]!)));
const oklab = ([r, g, b]: V): V => {
  const l = Math.cbrt(0.4122214708 * r! + 0.5363325363 * g! + 0.0514459929 * b!), m = Math.cbrt(0.2119034982 * r! + 0.6806995451 * g! + 0.1073969566 * b!), s = Math.cbrt(0.0883024619 * r! + 0.2817188376 * g! + 0.6299787005 * b!);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
function closest(set: string[], eyes: V): [number, string] {
  let min: [number, string] = [9, ''];
  const labs = set.map((c) => oklab(seen(linear(c), eyes)));
  labs.forEach((a, i) => labs.slice(0, i).forEach((b, j) => { const d = Math.hypot(...a.map((v, k) => v - b[k]!)); if (d < min[0]) min = [d, `${PLAYER_COLORS[j]!.name} and ${PLAYER_COLORS[i]!.name}`]; }));
  return min;
}

describe('player colours', () => {
  const set = PLAYER_COLORS.map((c) => c.color);
  const hosts: Host[] = [];
  afterAll(() => Promise.all(hosts.map((h) => h.stop())));

  // The level this set reaches, as a floor for the next one. With no green cones the set before it had two colours only 0.011 apart.
  it.each([['all cones', 0.15], ['no red cones', 0.075], ['no green cones', 0.075], ['no blue cones', 0.055]] as const)('can be told apart with %s', (kind, floor) => {
    const [distance, pair] = closest(set, EYES[kind]!);
    expect(distance, pair).toBeGreaterThan(floor);
  });

  it('carry ink letters and marks', () => {
    for (const c of PLAYER_COLORS) expect(contrast(c.color, '#17122b'), c.name).toBeGreaterThan(4.5);
  });

  it('never stand alone: every colour has its own name, shape and sign', () => {
    for (const key of ['color', 'dark', 'name', 'shape', 'glyph'] as const) expect(new Set(PLAYER_COLORS.map((c) => c[key])).size).toBe(PLAYER_COLORS.length);
  });

  it('are the ones the server hands out', async () => {
    const h = await host(); hosts.push(h);
    const tv = await Client.tv(h.port);
    for (let i = 0; i < 3; i++) await Client.player(h.port, tv.code, `P${i}`);
    await tv.until(() => tv.shell!.players.length === 3, 'three players');
    for (const p of tv.shell!.players) expect(PLAYER_COLORS).toContainEqual(expect.objectContaining({ color: p.color, shape: p.shape }));
  });
});
