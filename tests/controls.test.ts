/** The keys under people's thumbs: easy controls, who gets a key press on a laptop, and the keys drawn in the instructions. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROSTER } from '@/characters/roster';
import { loadLogic } from '@/games/logics';
import { GAMES } from '@/games/registry';
import { gameKeys } from '@/shared/gameKeys';
import { PLAYER_COLORS } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { sanitizeAction } from '@/shared/runner';
import { makeTeams } from '@/shared/scoring';
import type { ControllerSpec, PadButton, PlayerInfo } from '@/shared/types';

const sources = import.meta.glob<string>('../src/games/*/logic.ts', { query: '?raw', import: 'default', eager: true });
const sent: { x: number; y: number; mask: number }[] = [];
vi.mock('@/engine/net', () => ({ shell: { value: null }, vibrate() {}, act() {}, controller: { value: {} }, pad: (x: number, y: number, mask: number) => { const l = sent.at(-1); if (l && l.x === x && l.y === y && l.mask === mask) return; sent.push({ x, y, mask }); } }));

const crowd = (n: number): PlayerInfo[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, char: ROSTER[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: false }));
const btn = (id: PadButton['id'], label: string, more: Partial<PadButton> = {}): PadButton => ({ id, label, ...more });

describe('easy controls', () => {
  type Core = InstanceType<typeof import('@/controller/padcore')['PadCore']>;
  let core: Core;
  const A = 1, B = 2;
  const tap = (bit: number) => { core.press('finger', bit); core.release('finger'); };
  /** How often this key went down since `from`. */
  const hits = (bit: number, from = 0) => sent.slice(from).filter((s, i, all) => s.mask & bit && !((i ? all[i - 1]!.mask : sent[from - 1]?.mask ?? 0) & bit)).length;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('requestAnimationFrame', () => 1);
    sent.length = 0;
    core = new (await import('@/controller/padcore')).PadCore();
  });
  afterEach(() => { core.dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('change nothing while they are off', () => {
    core.setSpec({ kind: 'pad', stick: true, buttons: [btn('a', 'DUCK', { press: 'hold' })] });
    core.press('f', A); expect(core.mask).toBe(A);
    vi.advanceTimersByTime(900); expect(core.mask).toBe(A);
    core.release('f'); expect(core.mask).toBe(0);
  });
  it('one press holds a key down, the next lets it go', () => {
    core.setSpec({ kind: 'pad', stick: true, buttons: [btn('a', 'THROW', { press: 'hold' }), btn('b', 'JUMP')] }, true);
    tap(A); vi.advanceTimersByTime(1500);
    expect(core.mask).toBe(A); expect(core.runs(A)).toBe(true);
    tap(A); expect(core.mask).toBe(0); expect(core.runs(A)).toBe(false);
  });
  it('a trembling finger does not switch it off again', () => {
    core.setSpec({ kind: 'tap', label: 'GRAB', press: 'hold' }, true);
    tap(A); vi.advanceTimersByTime(80); tap(A);
    expect(core.mask).toBe(A);
  });
  it('another key takes over from the one that is held', () => {
    core.setSpec({ kind: 'pad', stick: false, buttons: [btn('a', 'SNEAK', { press: 'hold' }), btn('b', 'POSE')] }, true);
    tap(A); vi.advanceTimersByTime(500);
    core.press('g', B); expect(core.mask).toBe(B);
    core.release('g'); expect(core.mask).toBe(0);
  });
  it('one press hammers at the pace of an ordinary thumb, and hammering on does not stop it', () => {
    core.setSpec({ kind: 'tap', label: 'REEL!', press: 'mash' }, true);
    tap(A); vi.advanceTimersByTime(150); tap(A); vi.advanceTimersByTime(150); tap(A);
    const from = sent.length;
    vi.advanceTimersByTime(4000);
    expect(hits(A, from) / 4).toBeGreaterThan(5); expect(hits(A, from) / 4).toBeLessThan(7);
    tap(A); const stopped = sent.length;
    vi.advanceTimersByTime(2000);
    expect(core.mask).toBe(0); expect(sent.length).toBe(stopped);
  });
  it('left and right take turns', () => {
    core.setSpec({ kind: 'alternate', left: 'LEFT', right: 'RIGHT' }, true);
    tap(A); vi.advanceTimersByTime(3000);
    const order = sent.map((s) => s.mask).filter(Boolean);
    expect(order.length).toBeGreaterThan(12);
    order.forEach((m, i) => { if (i) expect(m).not.toBe(order[i - 1]); });
  });
  it('a number is a press of that many seconds', () => {
    core.setSpec({ kind: 'pad', stick: true, buttons: [btn('a', 'KICK')] }, true, 'rocket-boots');
    tap(A); vi.advanceTimersByTime(700); expect(core.mask).toBe(A);
    vi.advanceTimersByTime(200); expect(core.mask).toBe(0);
  });
  it('stop when the key goes dark, changes its job, or the phone is put away', () => {
    const spec = (press: PadButton['press'], disabled = false): ControllerSpec => ({ kind: 'pad', stick: false, buttons: [btn('a', 'PULL', { press, disabled })] });
    core.setSpec(spec('mash'), true); tap(A); vi.advanceTimersByTime(300);
    core.setSpec(spec('mash', true), true); vi.advanceTimersByTime(1000); expect(core.mask).toBe(0); expect(core.runs(A)).toBe(false);
    core.setSpec(spec('hold'), true); tap(A); expect(core.mask).toBe(A);
    core.setSpec(spec(undefined), true); expect(core.mask).toBe(0);
    core.setSpec(spec('hold'), true); vi.advanceTimersByTime(500); tap(A); expect(core.mask).toBe(A);
    core.neutral(); expect(core.mask).toBe(0);
  });

  it('know every game that wants holding or hammering', async () => {
    const { EASY_KEYS } = await import('@/controller/easy');
    const code = (id: string) => sources[`../src/games/${id}/logic.ts`] ?? '';
    for (const [id, keys] of Object.entries(EASY_KEYS)) for (const k of Object.keys(keys)) for (const part of k.split('|')) expect(code(id).includes(part), `${id} has no key "${part}" any more: fix EASY_KEYS or use PadButton.press`).toBe(true);
    for (const g of GAMES) {
      const all = [...g.controls, ...(g.roles ? [...g.roles.solo.controls, ...g.roles.crew.controls] : [])];
      if (!all.some((c) => c.icon === 'hold' || c.icon === 'mash')) continue;
      expect(!!EASY_KEYS[g.id] || /press: ?('hold'|'mash'|[\d.]+)|kind: 'alternate'/.test(code(g.id)), `${g.id} asks for holding or hammering: set PadButton.press on that key`).toBe(true);
    }
  });
});

describe('a laptop keyboard during a game', () => {
  let win: EventTarget, page: string[], stop: () => void, got: string[], listen: typeof import('@/controller/keyboard')['listen'];
  /** A stand-in for an element: `tags` are the selectors it answers to. */
  const thing = (...tags: string[]) => { const el: any = { blurred: 0, blur() { el.blurred++; }, closest: (sel: string) => (sel.split(', ').some((s) => tags.includes(s)) ? el : null) }; return el; };
  const fire = (type: string, code: string, target: any = thing('body'), more: object = {}) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...more });
    Object.defineProperty(e, 'target', { value: target }); win.dispatchEvent(e); return e;
  };
  beforeEach(async () => {
    win = new EventTarget(); page = []; got = [];
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win)); vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win));
    vi.resetModules();
    // The page's own shortcuts: full screen on F, the menu on M.
    win.addEventListener('keydown', (e) => { if (!e.defaultPrevented) page.push((e as KeyboardEvent).code); });
    ({ listen } = await import('@/controller/keyboard'));
    const keys = new Set(['Space', 'KeyF', 'KeyD']);
    stop = listen({ current: { down: (c) => { if (!keys.has(c)) return false; got.push(c); return true; }, up: (c) => got.push(`-${c}`) } });
  });
  afterEach(() => { stop(); vi.unstubAllGlobals(); });

  it('Space jumps after a click on a reaction, and does not press the reaction again', () => {
    const reaction = thing('button');
    win.dispatchEvent(new Event('pointerdown'));
    const e = fire('keydown', 'Space', reaction);
    expect(got).toEqual(['Space']); expect(e.defaultPrevented).toBe(true); expect(reaction.blurred).toBe(1);
    // Browsers click a button when Space comes up.
    expect(fire('keyup', 'Space', reaction).defaultPrevented).toBe(true);
  });
  it('a game without Space does not press the reaction either', () => {
    stop(); got = []; stop = listen({ current: { down: (c) => c === 'KeyJ' } });
    const reaction = thing('button');
    expect(fire('keydown', 'Space', reaction).defaultPrevented).toBe(true); expect(fire('keyup', 'Space', reaction).defaultPrevented).toBe(true);
    expect(reaction.blurred).toBe(1);
    // Nothing focused: the page may scroll as always.
    expect(fire('keydown', 'Space').defaultPrevented).toBe(false);
  });
  it('F and M never open full screen or the menu, whether the game uses them or not', () => {
    for (const code of ['KeyF', 'KeyM']) { const e = fire('keydown', code); expect(e.defaultPrevented).toBe(true); expect(e.cancelBubble).toBe(true); }
    expect(got).toEqual(['KeyF']);
    // Everything else the game has no use for stays with the page, above all Escape.
    for (const code of ['KeyQ', 'Escape']) { const e = fire('keydown', code); expect(e.defaultPrevented).toBe(false); expect(e.cancelBubble).toBe(false); }
  });
  it('leaves the browser, text fields, dialogs and people who walk with Tab alone', () => {
    fire('keydown', 'KeyF', undefined, { ctrlKey: true });
    fire('keydown', 'Space', thing('textarea')); fire('keydown', 'Space', thing('button', '[role=dialog]'));
    fire('keydown', 'Tab'); fire('keydown', 'Space', thing('button'));
    expect(got).toEqual([]);
    fire('keydown', 'KeyD', thing('button')); expect(got).toEqual(['KeyD']);
    // Back to the mouse.
    win.dispatchEvent(new Event('pointerdown')); fire('keydown', 'Space', thing('button'));
    expect(got).toEqual(['KeyD', 'Space']);
  });
  it('hears a key come up wherever the focus has gone', () => {
    fire('keydown', 'KeyD'); fire('keyup', 'KeyD', thing('textarea'));
    expect(got).toEqual(['KeyD', '-KeyD']);
  });
  it('gives everything back at the end of the game', () => {
    stop(); fire('keydown', 'KeyF'); expect(got).toEqual([]); expect(page).toContain('KeyF');
  });
});

describe('the middle key of a swipe pad', () => {
  it('counts only where the game offers it', () => {
    expect(sanitizeAction({ kind: 'swipe', rest: 'Stand' }, { k: 'rest' })).toEqual({ k: 'rest' });
    expect(sanitizeAction({ kind: 'swipe' }, { k: 'rest' })).toBeNull();
    expect(sanitizeAction({ kind: 'pad', stick: true, buttons: [] }, { k: 'rest' })).toBeNull();
  });
});

describe('keys in the instructions', () => {
  const NEED = new Set(['a', 'b', 'tap', 'mash', 'hold']);
  it.each(GAMES.map((g) => [g.id, g] as const))('%s', async (id, meta) => {
    const { teach } = await import('@/controller/teach');
    const logic = await loadLogic(id), players = crowd(8), { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), createRng(5));
    const keys = gameKeys({ meta, logic, players, teams, solo, seed: 77 });
    const sides = meta.roles ? [[meta.roles.solo.controls, keys?.solo], [meta.roles.crew.controls, keys?.crew]] as const : [[meta.controls, keys?.crew]] as const;
    for (const [hints, hand] of sides) for (const t of teach(hints, hand, '#5ba8fc')) {
      if (NEED.has(t.icon)) { expect(t.keys.length, `"${t.label}" shows a key`).toBeGreaterThan(0); expect(t.caps).toHaveLength(t.keys.length); }
      if (t.icon.startsWith('stick')) expect(t.stick, `"${t.label}" shows a stick`).toBeTruthy();
      for (const k of t.keys) { expect(k.cap, `"${t.label}" has a key on a laptop`).toBeTruthy(); expect(k.color).toMatch(/^#/); }
    }
    // Titles, notes and secret cards never leave the server this way.
    expect(JSON.stringify(keys ?? {})).not.toMatch(/"(title|note|secret|text)"/);
  });
  it('leaves out a key that only some people have', () => {
    const meta = GAMES.find((g) => g.mode === 'ffa')!, players = crowd(4);
    const deal = (special: string): any => ({ create: (ctx: any) => { for (const p of players) ctx.control(p.id, { kind: 'pad', stick: true, buttons: [btn('a', 'JUMP'), ...(p.id === 'p2' ? [btn('b', special)] : [])] }); return { state: {} }; } });
    const keys = gameKeys({ meta, logic: deal('BETRAY'), players, teams: [players.map((p) => p.id)], solo: null, seed: 1 });
    expect(keys?.crew?.buttons.map((b) => b.label)).toEqual(['JUMP']);
  });
  it('a broken game costs nothing', () => {
    const players = crowd(4);
    expect(gameKeys({ meta: GAMES[0]!, logic: { create() { throw new Error('no'); } } as any, players, teams: [players.map((p) => p.id)], solo: null, seed: 1 })).toBeUndefined();
  });
});
