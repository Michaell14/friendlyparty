/** Rules every round goes through: points, teams, and the runner's promises about input and timers. */
import { describe, expect, it } from 'vitest';
import { GameRunner, STEP, sanitizeAction, type RunnerHooks } from '@/shared/runner';
import { awardPoints, castOf, makeTeams, rankByScore } from '@/shared/scoring';
import { createRng } from '@/shared/rng';
import type { ControllerSpec, GameCtx, GameRun, HudState, PlayerInfo } from '@/shared/types';
import { tinyMeta } from './serverKit';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('points', () => {
  it('go by place, and ties share one', () => {
    expect(rankByScore(ids(4), { p1: 5, p2: 9, p3: 5, p4: 1 })).toEqual({ p1: 2, p2: 1, p3: 2, p4: 4 });
    const r = awardPoints({ mode: 'ffa' }, ids(4), [], { scores: { p1: 5, p2: 9, p3: 5, p4: 1 } });
    expect(r.points).toEqual({ p1: 7, p2: 10, p3: 7, p4: 4 });
    expect(r.winners).toEqual(['p2']);
    expect(awardPoints({ mode: 'ffa' }, ids(4), [], { scores: { p2: 1 } }, 2).points).toMatchObject({ p2: 20 });
  });
  it('nobody wins when everybody is equal', () => {
    const r = awardPoints({ mode: 'ffa' }, ids(5), [], { scores: {} });
    expect(r.winners).toEqual([]);
    expect(new Set(Object.values(r.points))).toEqual(new Set([4]));
  });
  it('reward a side, the lone player more, and the best of the losers a little', () => {
    const teams = [['p1', 'p2'], ['p3', 'p4']], scores = { p1: 1, p2: 2, p3: 3, p4: 9 };
    expect(awardPoints({ mode: 'teams' }, ids(4), teams, { scores, winner: 0 })).toEqual({ points: { p1: 8, p2: 8, p3: 2, p4: 3 }, place: { p1: 1, p2: 1, p3: 3, p4: 3 }, winners: ['p1', 'p2'] });
    expect(awardPoints({ mode: 'teams' }, ids(4), teams, { scores, winner: -1 }).winners).toEqual([]);
    const solo = [['p1'], ['p2', 'p3', 'p4']];
    expect(awardPoints({ mode: '1vAll' }, ids(4), solo, { scores, winner: 0 }).points).toEqual({ p1: 10, p2: 2, p3: 2, p4: 3 });
    expect(awardPoints({ mode: '1vAll' }, ids(4), solo, { scores, winner: 1 }).points).toEqual({ p1: 2, p2: 6, p3: 6, p4: 6 });
  });
  it('are higher for a group that makes it together', () => {
    const scores = { p1: 3, p2: 2, p3: 1, p4: 0 };
    const [won, lost] = [true, false].map((success) => awardPoints({ mode: 'coop' }, ids(4), [ids(4)], { scores, success }).points);
    for (const id of ids(4)) expect(won![id]! - lost![id]!).toBe(4);
  });
  it('are always whole, finite numbers for every player', () => {
    const rng = createRng(1);
    for (const mode of ['ffa', 'teams', '1vAll', 'coop'] as const) for (let n = 4; n <= 8; n++) for (let i = 0; i < 20; i++) {
      const { teams } = makeTeams(mode, ids(n), rng);
      const r = awardPoints({ mode }, ids(n), teams, { scores: Object.fromEntries(ids(n).map((id) => [id, rng.int(0, 3)])), winner: rng.int(-1, 1), success: rng.chance(0.5) }, rng.int(1, 2));
      expect(Object.keys(r.points).sort()).toEqual(ids(n));
      for (const v of [...Object.values(r.points), ...Object.values(r.place)]) expect(Number.isInteger(v) && v >= 0).toBe(true);
    }
  });
});

describe('teams', () => {
  it('hold everybody once and are as even as they can be', () => {
    const rng = createRng(2);
    for (let n = 4; n <= 8; n++) for (let i = 0; i < 30; i++) {
      const { teams, solo } = makeTeams('teams', ids(n), rng, {}, { p1: 50, p2: 40 });
      expect(solo).toBeNull();
      expect(teams.flat().sort()).toEqual(ids(n));
      expect(Math.abs(teams[0]!.length - teams[1]!.length)).toBeLessThanOrEqual(1);
      expect(teams.some((t) => t.includes('p1') && t.includes('p2')), 'the two leaders on one side').toBe(false);
    }
    expect(makeTeams('ffa', ids(4), rng).teams).toEqual([['p1'], ['p2'], ['p3'], ['p4']]);
    expect(makeTeams('coop', ids(4), rng).teams).toEqual([ids(4)]);
  });
  it('let everybody be the lone player before anybody is twice', () => {
    const rng = createRng(3), count: Record<string, number> = {};
    for (let i = 0; i < 12; i++) {
      const { teams, solo } = makeTeams('1vAll', ids(6), rng, count);
      expect(teams[0]).toEqual([solo]);
      expect(teams[1]).toHaveLength(5);
      count[solo!] = (count[solo!] ?? 0) + 1;
    }
    expect(Object.values(count)).toEqual([2, 2, 2, 2, 2, 2]);
  });
});

describe('the runner', () => {
  function run(make: (ctx: GameCtx) => GameRun, hooks: Partial<RunnerHooks> = {}) {
    const players: PlayerInfo[] = ids(4).map((id, slot) => ({ id, name: id, char: 'axl', color: '#ff4d4d', shape: 'circle', slot, bot: false }));
    return new GameRunner({ meta: tinyMeta('t', 'ffa'), logic: { create: make }, players, teams: players.map((p) => [p.id]), solo: null, seed: 1, hooks: { control() {}, event() {}, buzz() {}, ...hooks } });
  }
  const pad: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }] };

  it('never loses a quick tap, and ignores buttons that are not there', () => {
    const seen: [boolean, boolean, number][] = [];
    const r = run((ctx) => { ctx.control('all', pad); return { state: {}, tick() { const p = ctx.pad('p1'); seen.push([p.aDown, p.a, p.taps]); } }; });
    r.begin();
    r.input('p1', 0, 0, 1); r.input('p1', 0, 0, 0); r.input('p1', 0, 0, 1); r.input('p1', 0, 0, 0);
    r.input('p1', 0, 0, 2 | 4);
    r.step(); r.step();
    expect(seen).toEqual([[true, true, 2], [false, false, 0]]);
  });
  it('gives no head start for hammering during the countdown, but keeps what is held', () => {
    let first: any = null;
    const r = run((ctx) => { ctx.control('all', pad); return { state: {}, tick() { const { a, aDown, taps, x } = ctx.pad('p1'); first ??= { a, aDown, taps, x }; } }; });
    for (let i = 0; i < 30; i++) r.input('p1', 0.5, 0, i % 2);
    r.step();
    r.begin();
    r.step();
    expect(first).toEqual({ a: true, aDown: false, taps: 0, x: 0.5 });
  });
  it('does not fire timers once the game is finished, not even those due in the same moment', () => {
    const log: string[] = [];
    const r = run((ctx) => { ctx.after(0.1, () => { log.push('end'); ctx.finish({ scores: {} }, { outro: 0.2 }); }); ctx.after(0.1, () => log.push('late')); ctx.every(0.05, () => log.push('beat')); return { state: {}, tick() {} }; });
    r.begin();
    while (r.phase !== 'done') r.step();
    expect(log.filter((l) => l !== 'beat')).toEqual(['end']);
    expect(log.indexOf('end')).toBeGreaterThan(0);
    expect(log.slice(log.indexOf('end') + 1)).toEqual([]);
    expect(r.result!.scores).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });
  it('does not care who else is in the room: only its own players are ever played by the computer', () => {
    const played = new Set<string>();
    const r = run((ctx) => ({ state: {}, tick() {}, bot(id) { played.add(id); } }));
    r.begin();
    r.setAuto('p2', true); r.setAuto('guest', true);
    r.input('guest', 1, 0, 1); r.action('guest', { k: 'choice', v: ['a'] });
    r.step();
    r.setAuto('guest', false);
    r.step();
    expect([...played]).toEqual(['p2']);
    expect(r.ctx.isBot('guest')).toBe(false);
  });
  it('says "1 point", whatever the game wrote', () => {
    const r = run((ctx) => ({ state: {}, tick() { ctx.finish({ scores: { p1: 1 }, display: { p1: '1 points', p2: '11 pts', p3: '1 pts, 4 km off', p4: '0 points' } }); } }));
    r.begin(); r.step();
    expect(r.result!.display).toEqual({ p1: '1 point', p2: '11 pts', p3: '1 pt, 4 km off', p4: '0 points' });
  });
  it('ends a game that never ends', () => {
    const r = run(() => ({ state: {}, tick() {}, timeout: () => ({ scores: { p1: 1 } }) }));
    r.begin();
    let n = 0;
    while (r.phase !== 'done' && n++ < 60 * 60) r.step();
    expect(r.result!.scores.p1).toBe(1);
    expect(r.time).toBeLessThan(26);
    expect(STEP).toBeCloseTo(1 / 60);
  });
  it('keeps a banner that comes too early until GO! is gone, and only the last of them', () => {
    const shown: [string, number][] = [];
    const r = run((ctx) => {
      ctx.banner('FIRST'); ctx.banner('SECOND'); ctx.after(1.5, () => ctx.banner('LATER'));
      return { state: {}, tick() {} };
    }, { event(ev) { if (ev.e === 'banner') shown.push([ev.text, r.time]); } });
    for (let i = 0; i < 60; i++) r.step();
    expect(shown, 'during the countdown').toEqual([]);
    r.begin();
    while (r.time < 2) r.step();
    expect(shown.map((s) => s[0])).toEqual(['SECOND', 'LATER']);
    expect(shown[0]![1]).toBeGreaterThan(0.75);
    expect(shown[0]![1]).toBeLessThan(0.9);
  });
  it('takes the clock away at the end, whatever the game still says, and marks the closing banner', () => {
    const banners: { text: string; kind?: string }[] = [];
    const r = run((ctx) => ({ state: {}, tick() {
      ctx.hud({ timer: Math.max(0, 1 - ctx.time), scores: { p1: 3 } });
      if (ctx.time >= 1) ctx.finish({ scores: { p1: 3 } }, { outro: 0.5 });
    } }), { event(ev) { if (ev.e === 'banner') banners.push({ text: ev.text, kind: ev.kind }); } });
    const hud = () => r.snapshot()._hud as HudState;
    r.begin();
    while (r.time < 0.52) r.step();
    expect(hud().timer, 'tenths, every other digit would only be sent').toBe(0.5);
    while (!r.result) r.step();
    expect(hud().timer).toBeNull();
    while (r.phase !== 'done') { r.step(); expect(hud().timer).toBeNull(); }
    expect(hud().scores).toEqual({ p1: 3 });
    expect(banners).toEqual([{ text: 'FINISH!', kind: 'finish' }]);
  });
  it('lets only actions through that fit the controller on the phone', () => {
    const choice: ControllerSpec = { kind: 'choice', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }, { id: 'c', label: 'C' }] };
    expect(sanitizeAction(choice, { k: 'choice', v: ['b', 'c', 'c', 'a'] })).toEqual({ k: 'choice', v: ['c'] });
    expect(sanitizeAction(choice, { k: 'choice', v: ['b', '__proto__'] })).toBeNull();
    expect(sanitizeAction(choice, { k: 'text', v: 'x' })).toBeNull();
    expect(sanitizeAction({ kind: 'text', prompt: '', maxLen: 5 }, { k: 'text', v: ' <b>\u202ehey you ' })).toEqual({ k: 'text', v: 'b hey' });
    expect(sanitizeAction({ kind: 'slider', min: 0, max: 10 }, { k: 'slide', v: 99, final: true })).toEqual({ k: 'slide', v: 10, final: true });
    expect(sanitizeAction({ kind: 'slider', min: 0, max: 10 }, { k: 'slide', v: NaN, final: true })).toBeNull();
    expect(sanitizeAction({ kind: 'draw', prompt: '' }, { k: 'draw', v: [{ c: 'red', w: 1, p: [1, 2] }, { c: '#fff', w: 999, p: [1, 2, 3] }, null as any] })).toEqual({ k: 'draw', v: [{ c: '#fff', w: 80, p: [1, 2] }] });
    expect(sanitizeAction({ kind: 'order', prompt: '', items: [{ id: 'a', label: '' }, { id: 'b', label: '' }] }, { k: 'order', v: ['a', 'a'] })).toBeNull();
    expect(sanitizeAction({ kind: 'sling' }, { k: 'sling', v: { x: 3, y: 4 } })).toEqual({ k: 'sling', v: { x: 0.6, y: 0.8 } });
  });
});

describe('who is on the picture', () => {
  it('is whoever plays this game, in the order of the room, and nobody who came too late for it', () => {
    const room = ['a', 'b', 'late', 'c'].map((id) => ({ id }));
    expect(castOf(room, [['c'], ['a', 'b']]).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(castOf(room, [])).toEqual([]);
  });
});
