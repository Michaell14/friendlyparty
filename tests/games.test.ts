/** Every minigame is played end to end by bots at several party sizes. New games are picked up automatically. */
import { describe, expect, it } from 'vitest';
import { GAMES } from '@/games/registry';
import { logicIds } from '@/games/logics';
import { simulate } from '@/dev/simulate';
import { BUDGET } from '@/shared/budgets';
import { PACKS } from '@/shared/protocol';
import { TRACKS } from '@/shared/sounds';

const only = process.env.GAME?.split(',');
const games = GAMES.filter((g) => !only || only.includes(g.id));
const STYLES = ['toon', 'flat', 'pixel', 'gameboy', 'paper', 'neon', 'ghost', 'chalk', 'shadow', 'blueprint', 'comic', 'sticker', 'sketch', 'stitch', 'glass', 'print', 'toon3d', 'clay', 'lowpoly', 'voxel', 'ghost3d', 'holo', 'gold', 'plush', 'jelly', 'cardboard'];
const STYLES_3D = new Set(STYLES.slice(16));

describe('registry', () => {
  it('has unique ids and channels, one folder per game', () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length);
    const byChannel = new Map<number, string>();
    for (const g of GAMES) { expect(byChannel.get(g.channel), `channel ${g.channel} used by ${g.id}`).toBeUndefined(); byChannel.set(g.channel, g.id); }
    expect(new Set(logicIds())).toEqual(new Set(GAMES.map((g) => g.id)));
  });
  it('every category is in a pack', () => {
    const cats = new Set(Object.values(PACKS).flatMap((p) => p.categories as readonly string[]));
    for (const g of GAMES) expect(cats.has(g.category), `${g.id}: ${g.category}`).toBe(true);
  });
});

describe.each(games.map((g) => [g.id, g] as const))('%s', (id, meta) => {
  it('has complete, consistent metadata', () => {
    expect(meta.title.length).toBeLessThanOrEqual(24);
    expect(meta.tagline.length).toBeGreaterThan(4);
    expect(meta.tagline.length).toBeLessThanOrEqual(72);
    // Nobody reads more than this between a vote and a countdown: docs/GAME_GUIDE.md, "The words on the card".
    const words = (s: string) => s.trim().split(/\s+/).length, roles = meta.roles ? [meta.roles.solo, meta.roles.crew] : [];
    expect(words(meta.does ?? ''), `does: "${meta.does}" should be 2 to 4 words with a verb`).toBeGreaterThanOrEqual(2); expect(words(meta.does), meta.does).toBeLessThanOrEqual(4);
    expect(meta.howTo.length, 'howTo: the goal and at most one more line; the rest goes into tips').toBeLessThanOrEqual(2); expect(meta.howTo.length).toBeGreaterThanOrEqual(1);
    for (const line of [...meta.howTo, ...roles.map((r) => r.howTo)]) expect(words(line), `at most 8 words: "${line}"`).toBeLessThanOrEqual(8);
    expect(meta.tips?.length ?? 0).toBeLessThanOrEqual(3);
    for (const line of [...(meta.tips ?? []), ...roles.map((r) => r.tip ?? '')]) expect(words(line), `at most 14 words: "${line}"`).toBeLessThanOrEqual(14);
    for (const line of [...meta.howTo, ...(meta.tips ?? []), ...roles.flatMap((r) => [r.howTo, r.tip ?? ''])]) expect(line, 'no key is called A on a phone: use the word on it').not.toMatch(/\b(hold|press|tap|hit|use|with) [ABCD]\b/i);
    expect(meta.controls.length).toBeGreaterThan(0);
    expect(meta.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(meta.color2).toMatch(/^#[0-9a-f]{6}$/i);
    expect([...TRACKS, 'none']).toContain(meta.music);
    expect(STYLES).toContain(meta.charStyle);
    expect(STYLES_3D.has(meta.charStyle), `${meta.charStyle} in a ${meta.view} game`).toBe(meta.view === '3d');
    if (meta.mode === '1vAll') expect(meta.roles, '1vAll games describe both roles').toBeTruthy();
  });

  it.each([4, 5, 6, 7, 8])('plays through with %i players', async (n) => {
    const scoresSeen = new Set<string>();
    for (const seed of [n * 11 + 1, n * 17 + 5]) {
      const r = await simulate(id, n, seed);
      expect(r.errors, 'runtime errors').toEqual([]);
      expect(r.noController, 'everyone needs a controller before the countdown').toEqual([]);
      expect(r.timedOut, `ended by the ${r.finishedAt.toFixed(0)}s safety cut-off`).toBe(false);
      expect(r.finishedAt).toBeGreaterThan(Math.min(8, meta.duration * 0.15));
      expect(r.finishedAt).toBeLessThan(meta.duration * 1.8 + 15);
      const vals = Object.values(r.result.scores);
      expect(vals.length).toBe(n);
      for (const v of vals) expect(Number.isFinite(v)).toBe(true);
      if (meta.mode === 'teams' || meta.mode === '1vAll') { expect(r.result.winner, 'team games report a winner index').toBeTypeOf('number'); expect(r.result.winner!).toBeLessThan(r.teams.length); }
      if (n === 8) {
        expect(r.bytesFull, 'first snapshot size').toBeLessThan(BUDGET.snapshotFullBytes);
        expect((r.bytesAvg * (meta.snapHz ?? 30)) / 1024, 'KB per second to one screen').toBeLessThan(BUDGET.snapshotKbPerSecond);
        expect(r.bytesMax, 'largest snapshot').toBeLessThan(BUDGET.snapshotMaxBytes);
        expect(r.controlRate, 'controller messages per second').toBeLessThan(BUDGET.controlPerSecond);
        // Generous factor: CI machines are slow and noisy.
        expect(r.tickMs, 'simulation cost per tick').toBeLessThan(BUDGET.tickAvgMs * 4);
      }
      scoresSeen.add(JSON.stringify(vals));
    }
    // Bots of different skill should not all tie every time.
    if (meta.mode === 'ffa') expect([...scoresSeen].some((s) => new Set(JSON.parse(s)).size > 1), 'scores always tie').toBe(true);
  });

  it('is deterministic for a seed', async () => {
    const [a, b] = [await simulate(id, 5, 99), await simulate(id, 5, 99)];
    expect(a.result).toEqual(b.result);
    expect(a.finishedAt).toBe(b.finishedAt);
  });

  it('plays on when people leave and come back', async () => {
    for (const [n, seed] of [[4, 3], [8, 5], [6, 8]] as const) {
      const r = await simulate(id, n, seed, [], true);
      expect(r.errors, `${n} players, seed ${seed}`).toEqual([]);
      expect(r.timedOut).toBe(false);
    }
  });

  it('finishes even if some humans never touch their phone', async () => {
    const r = await simulate(id, 6, 7, [0, 3, 5]);
    expect(r.errors).toEqual([]);
    expect(r.timedOut).toBe(false);
  });
});
