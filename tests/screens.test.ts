/** Two small things on the TV that are easy to break from far away: names on a side's colour, and a state that leaks out of its own screen. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GAMES } from '@/games/registry';
import { EMBLEMS } from '@/shell/parts/emblems';

vi.stubGlobal('location', { pathname: '/', search: '', host: 'party', protocol: 'https:' });
vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
const { sideColors } = await import('@/shell/lib');

const light = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => { const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255; return sum + w * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); }, 0);
const onInk = (hex: string) => (light(hex) + 0.05) / (light('#17122b') + 0.05);

describe('title cards', () => {
  it('every minigame has its own picture', () => {
    expect(GAMES.map((g) => g.id).filter((id) => !EMBLEMS[id])).toEqual([]);
  });
});

describe('the two sides of a game', () => {
  it.each(GAMES.filter((m) => m.mode === 'teams' || m.mode === '1vAll').map((m) => [m.id, m] as const))('%s has names that can be read on both', (_, meta) => {
    for (const c of sideColors(meta)) { expect(c).toMatch(/^#[0-9a-f]{6}$/i); expect(onInk(c)).toBeGreaterThan(4.5); }
  });
});

describe('styles of the screens', () => {
  // Every stylesheet stays loaded for the rest of the evening. ".is-won { z-index: 3 }" of the vote once lifted the winner's name over the envelope.
  it('never dress a state such as .is-won without saying whose state it is', () => {
    const root = resolve(__dirname, '../src'), loose: string[] = [];
    for (const dir of ['shell', 'phone', 'ui', 'controller', 'styles']) for (const f of readdirSync(join(root, dir), { recursive: true }) as string[]) {
      if (!f.endsWith('.css')) continue;
      const css = readFileSync(join(root, dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, list] of css.matchAll(/([^{};]+)\{/g)) for (const one of list!.split(',')) if (/^\s*(\.(is|has)-[\w-]+|:(not|is)\([^)]*\))+\s*$/.test(one)) loose.push(`${dir}/${f}: ${one.trim()}`);
    }
    expect(loose).toEqual([]);
  });
});

describe('a picture while somebody practises', () => {
  const look = async (page: 'tv' | 'join', as: string | null, pids: string[]) => {
    const { rehearsing } = await import('@/shell/lib'), { shell, you } = await import('@/engine/net'), { route } = await import('@/route');
    const player = (id: string) => ({ id, name: id, bot: false, connected: true, entered: true, ready: false });
    route.value = { page, code: 'ABCD' }; you.value = as;
    shell.value = { phase: 'intro', players: [player('a'), player('b')], practice: { run: 2, goAt: 0, pids, teams: [], solo: null } } as never;
    const shown = rehearsing(shell.value!);
    shell.value = null; you.value = null; route.value = { page: 'home' };
    return shown;
  };
  it('shows the game on the screen of the room, whoever started it', async () => {
    expect(await look('tv', null, ['a'])).toBe(true);
    expect(await look('tv', 'b', ['a']), 'a laptop that is the television as well').toBe(true);
  });
  it('leaves the rules on somebody’s own screen until they try the game themselves', async () => {
    expect(await look('join', 'b', ['a'])).toBe(false);
    expect(await look('join', 'b', ['a', 'b'])).toBe(true);
  });
  it('starts on a laptop with a key that no game and no mission uses', () => {
    const controllers = Object.values(import.meta.glob('../src/controller/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).join('\n');
    const strip = Object.values(import.meta.glob('../src/phone/Strip.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0];
    expect(strip).toContain("code === 'KeyT'"); expect(controllers).toContain("'KeyP'"); expect(controllers).not.toMatch(/\bKeyT\b/);
  });
});
