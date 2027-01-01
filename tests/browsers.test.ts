/**
 * Older browsers: what stands in for missing functions, what the build writes for missing CSS, and what it refuses.
 * The build itself checks every finished script, see oldestBrowsers() in vite.config.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseAst, preprocessCSS, resolveConfig } from 'vite';
import { describe, expect, it } from 'vitest';
import { at, findLast, hasOwn, holds, roundRect } from '@/engine/older';
import { tooNew } from '@/shared/browsers';

describe('scripts', () => {
  const check = (code: string) => tooNew(parseAst(code));
  it.each([
    ['a look-behind, which once kept every iPhone before iOS 16.4 in the lobby', 'x.split(/(?<=[.!?]) /)'],
    ['the same in a string', 'new RegExp("(?<!a)b", "g")'], ['the same in a template', 'RegExp(`(?<!${a})b`)'],
    ['the flag v', '/[a--b]/v'], ['toSorted', 'list.toSorted()'], ['Object.groupBy', 'Object.groupBy(list, f)'],
    ['AbortSignal.timeout', 'fetch(u, { signal: AbortSignal.timeout(5) })'], ['structuredClone', 'structuredClone(x)'],
  ])('are refused with %s', (_, code) => expect(check(code)).toHaveLength(1));
  it.each([
    ['a named group', '/(?<year>\\d+)/u'], ['a look-ahead', '/(?=a)(?!b)/g'], ['a question first', 'el.checkVisibility?.()'],
    ['typeof first', 'typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : null'], ['what has a stand-in', 'a.at(-1); a.findLast(f); g.roundRect(0, 0, 1, 1, 1); Object.hasOwn(a, b)'],
  ])('may have %s', (_, code) => expect(check(code)).toEqual([]));
});

describe('stand-ins', () => {
  it('give what the browser would', () => {
    const list = [3, 8, 5, 8, 1], text = 'party';
    for (const i of [0, 2, 4, 5, -1, -5, -6, 1.7, NaN]) { expect(at.call(list, i)).toBe(list.at(i)); expect(at.call(text, i)).toBe(text.at(i)); }
    for (const f of [(n: number) => n === 8, (n: number) => n > 99, (_: number, i: number) => i < 2]) expect(findLast.call(list, f)).toBe(list.findLast(f));
    for (const key of ['a', 'toString', 'b']) expect(hasOwn({ a: undefined }, key)).toBe(Object.hasOwn({ a: undefined }, key));
  });
  it('round the corners of a rectangle', () => {
    const draw = (...a: [number, number, number, number, (number | number[])?]) => {
      const out: unknown[] = [];
      roundRect.call({ moveTo: (x, y) => { out.push([x, y]); }, arcTo: (...c) => { out.push(c); }, closePath() {} }, ...a);
      return out;
    };
    expect(draw(10, 20, 100, 50, 8)).toEqual([[18, 20], [110, 20, 110, 70, 8], [110, 70, 10, 70, 8], [10, 70, 10, 20, 8], [10, 20, 110, 20, 8]]);
    expect(draw(0, 0, 100, 50, [18, 18, 0, 0]).map((c) => (c as number[])[4])).toEqual([undefined, 18, 0, 0, 18]);
    // Half a pill is the most there is room for.
    expect((draw(0, 0, 100, 20, 99)[1] as number[])[4]).toBe(10);
    expect(draw(0, 0, 0, 0)).toHaveLength(5);
  });
  it('answer questions about the size of the remote', () => {
    expect(holds('(max-height: 24rem)', 375, 384, 16)).toBe(true); expect(holds('(max-height: 24rem)', 375, 385, 16)).toBe(false);
    expect(holds('(max-height: 24rem)', 375, 385, 21)).toBe(true);
    expect(holds('(min-aspect-ratio: 5 / 4) and (min-width:30rem)', 667, 331, 16)).toBe(true); expect(holds('(min-aspect-ratio: 5/4) and (min-width: 30rem)', 375, 667, 16)).toBe(false);
  });
});

describe('styles', async () => {
  const config = await resolveConfig({ configFile: resolve(__dirname, '../vite.config.ts'), logLevel: 'silent' }, 'build');
  const css = async (code: string) => (await preprocessCSS(code, '/x.css', config)).code.replace(/\s*([{}])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();

  it('keep a size that older browsers can read', async () => {
    // With a var() in it the older browser would end up with no size at all, hence the block of its own.
    expect(await css('.tv { --u: min(100vw / 1920, 100dvh / 1080); color: red; }')).toBe('.tv { --u: min(100vw / 1920, 100vh / 1080); color: red; } @supports (height: 1dvh) { .tv { --u: min(100vw / 1920, 100dvh / 1080); } }');
    expect(await css('.a { height: clamp(2rem, 8.2cqh, 4rem); }')).toContain('.a { height: clamp(2rem, calc(8.2 * var(--cqh, 1vh)), 4rem); } @supports (width: 1cqw)');
  });
  it('take the fallback somebody has written', async () => {
    expect(await css('.a { --u: inherit; --u: calc(100cqw / 1920); }')).toBe('.a { --u: inherit; } @supports (width: 1cqw) { .a { --u: calc(100cqw / 1920); } }');
  });
  it('ask for the window where the remote cannot ask for its own size', async () => {
    expect(await css('@container rm (max-height: 24rem) { .a { top: 0; } }')).toContain('@supports not (container-type: size) { @media (max-height: 24rem) { .a { top: 0; } } }');
  });
  it('do not lose a whole list to one :has()', async () => {
    expect(await css('.a, .b:has(i), .c { top: 0; }')).toBe('.a, .c { top: 0; } .b:has(i) { top: 0; }');
  });
  it('split up inset', async () => {
    expect(await css('.a { inset: calc(var(--u) * (1 + 2)) 0 auto; }')).toBe('.a { top: calc(var(--u) * (1 + 2)); right: 0; bottom: auto; left: 0; }');
  });
  it.each([['translate: -50%', '.a { translate: -50%; }'], ['color-mix() alone', '.a { color: color-mix(in srgb, red 30%, blue); }'], ['@layer', '@layer x { .a { top: 0; } }']])('are refused with %s', async (_, code) => {
    await expect(css(code)).rejects.toThrow();
  });
  it('all go through', async () => {
    const root = resolve(__dirname, '../src');
    for (const f of (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'))) await preprocessCSS(readFileSync(join(root, f), 'utf8'), join(root, f), config);
  });
});
