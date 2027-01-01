/**
 * What docs/ACCESS.md promises and a change somewhere else could quietly take away again. Checked in the source, without a browser:
 * colours never alone, text that can be read, text that can be made bigger, and a way around every gesture.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MASH_RATE, pressOf } from '@/controller/easy';
import { PLAYER_COLORS } from '@/shared/protocol';
import type { ControllerSpec } from '@/shared/types';

const ROOT = resolve(__dirname, '..'), read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const plain = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const files = (dir: string, end: string) => (readdirSync(join(ROOT, dir), { recursive: true }) as string[]).filter((f) => f.endsWith(end)).map((f) => `${dir}/${f}`);

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const mix = (top: RGB, under: RGB, a: number): RGB => top.map((v, i) => v * a + under[i]! * (1 - a)) as RGB;
const light = (c: RGB) => c.reduce((sum, v, i) => { const s = v / 255; return sum + [0.2126, 0.7152, 0.0722][i]! * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4); }, 0);
const contrast = (a: RGB, b: RGB) => { const x = light(a) + 0.05, y = light(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
const base = plain(read('src/styles/base.css')), token = (name: string) => rgb(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(base)![1]!);
const ink = token('ink');

describe('who is who', () => {
  it('a face is never shown with only its colour: whoever draws one has the shape as well', () => {
    const bare = ['src/shell', 'src/phone'].flatMap((d) => files(d, '.tsx')).filter((f) => { const code = read(f); return /<(Bust|Portrait)\b[^>]*color=/.test(code) && !/<Shape\b/.test(code); });
    expect(bare).toEqual([]);
  });
  it('a row of faces says its names to somebody who cannot see them', () => {
    expect(read('src/phone/parts.tsx')).toMatch(/export const Faces =[^;]*<Shape[^;]*class="sr">\{p\.name\}/);
  });
});

describe('text on a phone', () => {
  it('can be read over the pattern on every player colour', () => {
    const css = plain(read('src/phone/remote.css')), rule = /\.rm-motif \{([^}]*)\}/.exec(css)![1]!, alpha = Number(/opacity:\s*([\d.]+)/.exec(rule)![1]), tint = token(/stroke:\s*var\(--([\w-]+)\)/.exec(rule)![1]!);
    for (const { name, color } of PLAYER_COLORS) for (const field of [rgb(color), mix(tint, rgb(color), alpha)]) expect(contrast(ink, field), name).toBeGreaterThan(4.5);
  });
  it('can be read on a key that waits for something, too: "Pick up to 3" stands on one', () => {
    const css = plain(read('src/ui/button.css')), text = Number(/\.btn:disabled \{[^}]*color:\s*rgb\(23 18 43 \/ ([\d.]+)\)/.exec(css)![1]), face = Number(/\.btn:disabled \.btn-face \{[^}]*background:\s*rgb\(23 18 43 \/ ([\d.]+)\)/.exec(css)![1]);
    for (const { name, color } of PLAYER_COLORS) { const under = mix(ink, rgb(color), face); expect(contrast(mix(ink, under, text), under), name).toBeGreaterThan(3); }
  });
  it('grows with the text size of the phone, and never gets so big that it no longer fits', () => {
    const [, w, h, flat, least, most] = /html\.rm-lock \{ font-size: min\(([\d.]+)vw, max\(([\d.]+)vh, ([\d.]+)vw\), max\((\d+)px, min\(100%, ([\d.]+)vh\)\)\)/.exec(plain(read('src/phone/remote.css')))!.map(Number);
    const root = (vw: number, vh: number, chosen: number) => Math.min((vw * w!) / 100, Math.max((vh * h!) / 100, (vw * flat!) / 100), Math.max(least!, Math.min(chosen, (vh * most!) / 100)));
    expect(root(390, 664, 16)).toBe(16);
    expect(root(740, 150, 16), 'held sideways, with the keyboard open').toBe(16);
    expect(root(390, 844, 32), 'twice the size asked for').toBeGreaterThan(19);
    for (const [vw, vh] of [[320, 454], [375, 548], [390, 664], [195, 332]] as const) { const r = root(vw, vh, 32); expect(vw / r, 'columns').toBeGreaterThanOrEqual(20); expect(vh / r, 'lines').toBeGreaterThanOrEqual(16); }
  });
  it('can be zoomed: no page forbids it, and two fingers are only caught while somebody steers', () => {
    expect(/<meta name="viewport"[^>]*>/.exec(read('index.html'))![0]).not.toMatch(/user-scalable|maximum-scale/);
    expect(read('index.html')).toMatch(/<html lang="en"/);
    expect(read('src/phone/device.ts')).toMatch(/READ = new Set\(\[[^\]]*'choice'[^\]]*'text'/);
    const shut = files('src/phone', '.css').flatMap((f) => [...plain(read(f)).matchAll(/touch-action:\s*(pan-[xy])\s*;/g)].map(() => f));
    expect(shut, 'pan-x or pan-y alone also forbids zooming').toEqual([]);
  });
});

describe('a screen reader on a phone', () => {
  it('finds a headline on every screen', () => {
    const silent = ['Join', 'Profile', 'Lobby', 'Guide', 'Intro', 'Results', 'Finale'].filter((f) => !/<h1\b|as="h1"/.test(read(`src/phone/${f}.tsx`)));
    expect(silent).toEqual([]);
  });
  it('is told when the screen changes, and the tab is called after it', () => {
    const code = read('src/phone/Remote.tsx');
    expect(code).toContain('document.title = ');
    expect(code).toMatch(/<main class="rm-main" tabIndex=\{-1\}/);
  });
});

describe('a way around every gesture', () => {
  const key = (spec: Partial<ControllerSpec>) => pressOf(undefined, spec as ControllerSpec, { id: 'a', label: 'X' });
  it('hammering runs by itself, no faster than a thumb', () => { expect(key({ kind: 'alternate', left: 'L', right: 'R' })).toBe('mash'); expect(MASH_RATE).toBeLessThan(8); });
  it('sorting, cutting and a secret work with taps, for everybody and without a setting', () => {
    const hands = read('src/controller/hands.tsx'), index = read('src/controller/index.tsx');
    expect(hands).toContain('Now tap its new place.');
    expect(hands).toContain('Now tap the other side.');
    expect(index).toMatch(/PEEK_MS = \d{4}/);
  });
  it('the sling, tilting, shaking and swiping ask for no movement with easy controls', () => {
    expect(read('src/controller/hands.tsx')).toMatch(/taps = easy\.value/);
    expect(read('src/controller/tilt.tsx')).toMatch(/easy\.peek\(\)[^\n]*'stick'/);
    expect(read('src/controller/moves.tsx')).toMatch(/easy\.value \? <Cross/);
  });
  it('the settings for it are one tap away in every lobby, on the phone and next to the picture', () => {
    expect(read('src/phone/Lobby.tsx').match(/<Ease \/>/g)?.length, 'for the host and for everybody else').toBe(2);
    expect(read('src/phone/Strip.tsx')).toMatch(/case 'lobby':[^\n]*openSheet\('comfort'\)/);
  });
});
