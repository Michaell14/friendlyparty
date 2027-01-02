/**
 * What people hold in their hands: easy controls, who gets a key press on a laptop, the keys drawn in the instructions,
 * what the server accepts from a phone, the words for phone and laptop, and the controllers of every game.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROSTER } from '@/characters/roster';
import { loadLogic } from '@/games/logics';
import { GAMES } from '@/games/registry';
import { gameKeys } from '@/shared/gameKeys';
import { PLAYER_COLORS } from '@/shared/protocol';
import { readNumber, showNumber } from '@/shared/number';
import { createRng } from '@/shared/rng';
import { GameRunner, sanitizeAction } from '@/shared/runner';
import { makeTeams } from '@/shared/scoring';
import type { ControllerSpec, Pid, PadButton, PlayerInfo } from '@/shared/types';

const sources = import.meta.glob<string>('../src/games/*/logic.ts', { query: '?raw', import: 'default', eager: true });
const sent: { x: number; y: number; mask: number }[] = [];
vi.mock('@/engine/net', () => ({ shell: { value: null }, vibrate() {}, act() {}, controller: { value: {} }, pad: (x: number, y: number, mask: number) => { const l = sent.at(-1); if (l && l.x === x && l.y === y && l.mask === mask) return; sent.push({ x, y, mask }); } }));

const crowd = (n: number): PlayerInfo[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, char: ROSTER[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: false }));
const btn = (id: PadButton['id'], label: string, more: Partial<PadButton> = {}): PadButton => ({ id, label, ...more });

/** An iPhone counts its touches so high that the number is often below zero. Whoever takes that for "nobody" leaves the drawing unfinished and Done dark. */
describe('fingers', () => {
  const widgets = import.meta.glob<string>('../src/controller/*.tsx', { query: '?raw', import: 'default', eager: true });
  it('may have any number, also one below zero', () => {
    expect(Object.keys(widgets).length).toBeGreaterThan(8);
    for (const [file, code] of Object.entries(widgets)) {
      const wrong = code.match(/\b(pen|drag|touch|s|dragging|hand)\.(id|current) *([<>]=? *0|[!=]==? *-\d|= *-\d)|\{ id: -\d|BY_KEY/g);
      expect(wrong, file).toBeNull();
    }
  });
  it('are let go even if the browser forgets to say so', () => {
    for (const [file, code] of Object.entries(widgets)) if (/onPointerMove=/.test(code) && !/forms\.tsx$/.test(file)) expect(code, file).toMatch(/useLifted\(/);
  });
});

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
  it('a line can say which key it means, also the third and the fourth', async () => {
    const { teach } = await import('@/controller/teach');
    const hand = { kind: 'pad' as const, stick: true as const, buttons: (['a', 'b', 'c', 'd'] as const).map((id, i) => ({ id, label: ['JUMP', 'KICK', 'BLOCK', 'DUCK'][i]! })) };
    const [shield, low] = teach([{ icon: 'hold', key: 'c', label: 'Hold to shield' }, { icon: 'tap', key: 'd', label: 'Get down' }], hand, '#5ba8fc');
    expect([shield!.keys.map((k) => k.label), low!.keys.map((k) => k.label)]).toEqual([['BLOCK'], ['DUCK']]);
    expect(shield!.caps).toEqual(['L']);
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

describe('numbers as people type them', () => {
  it.each([
    ['1500', '1500'], ['1,500', '1500'], ['1.500', '1500'], ['1 500', '1500'], ["1'500", '1500'], ['12.345.678', '12345678'], ['12,345,678', '12345678'],
    ['1.5', '1.5'], ['1,5', '1.5'], ['0,125', '0.125'], ['0.125', '0.125'], ['1234.567', '1234.567'], ['1,50', '1.5'],
    ['1,234.5', '1234.5'], ['1.234,5', '1234.5'], ['1,234,567.89', '1234567.89'],
    ['1500.', '1500'], ['007', '7'], ['0', '0'], ['-12', '-12'], ['-0', '0'], ['about 40 km', '40'], ['', null], ['.', null], ['none', null],
  ])('%s', (typed, plain) => { expect(readNumber(typed)).toBe(plain); });
  it('reading twice changes nothing, and what is shown reads back as the same number', () => {
    for (const t of ['1,500', '1.5', '0.125', '1234.567', '1.234,5', '999999999', '-1500']) { const n = readNumber(t)!; expect(readNumber(n)).toBe(n); expect(readNumber(showNumber(n))).toBe(n); }
    expect(showNumber('1234567.5')).toBe('1,234,567.5');
  });
  it('the server hands the game plain digits, and only in a number field', () => {
    const spec: ControllerSpec = { kind: 'text', prompt: 'How many?', maxLen: 12, numeric: true };
    expect(sanitizeAction(spec, { k: 'text', v: '1,500' })).toEqual({ k: 'text', v: '1500' });
    expect(sanitizeAction({ ...spec, maxLen: 7 }, { k: 'text', v: '1,000,000' })).toEqual({ k: 'text', v: '1000000' });
    expect(sanitizeAction({ ...spec, maxLen: 3 }, { k: 'text', v: '12.5' })).toEqual({ k: 'text', v: '12.5' });
    expect(sanitizeAction(spec, { k: 'text', v: 'many' })).toBeNull();
    expect(sanitizeAction({ ...spec, numeric: false }, { k: 'text', v: '1,500 geese' })).toEqual({ k: 'text', v: '1,500 geese' });
  });
});

describe('picks that can be taken back', () => {
  const options = ['a', 'b', 'c'].map((id) => ({ id, label: id }));
  const sent = (more: object, v: string[]) => sanitizeAction({ kind: 'choice', options, ...more }, { k: 'choice', v });
  it('no pick at all reaches only games that asked for it', () => {
    expect(sent({}, [])).toBeNull(); expect(sent({ changeable: true }, [])).toBeNull(); expect(sent({ multi: 2 }, [])).toBeNull();
    expect(sent({ changeable: true, clearable: true }, [])).toEqual({ k: 'choice', v: [] });
    expect(sent({ multi: 2, live: true }, [])).toEqual({ k: 'choice', v: [] });
  });
  it('a pick that does not exist is not the same as none', () => { expect(sent({ multi: 2, live: true }, ['z'])).toBeNull(); });
});

describe('what a laptop says', () => {
  it('a live slider that nobody waits for has nothing to lock', async () => {
    const { canLock, keyHints } = await import('@/controller/hints');
    const fader = { kind: 'slider' as const, min: 0, max: 10 };
    expect([canLock(fader), canLock({ ...fader, live: true }), canLock({ ...fader, live: true, endsAt: 20 }), canLock({ ...fader, live: true, lock: true }), canLock({ ...fader, lock: false })]).toEqual([true, false, true, true, false]);
    expect(keyHints({ ...fader, live: true }).map((h) => h.label)).toEqual(['Adjust']);
  });
  it('turns the words for a phone and a TV, and leaves things in a game alone', async () => {
    const { fits, worded } = await import('@/controller/words'), lap = { picture: true, keys: true };
    expect(fits('Swipe to hop', lap, true)).toBe('Press an arrow to hop');
    expect(fits('Tap it again', lap)).toBe('Click it again'); expect(fits('Tap DRIFT', lap, true)).toBe('Press DRIFT');
    expect(fits('Eyes on the TV', lap)).toBe('Watch the show'); expect(fits('Your color is on the TV', lap)).toBe('Your color is on screen');
    for (const t of ['Tap water', 'TV SET', 'A man buys a TV', 'Tap dancing']) expect(fits(t, lap)).toBe(t);
    // A keyboard does not put the picture on the same screen, and the other way round.
    expect(fits('Tap it. Eyes on the TV', { picture: false, keys: true })).toBe('Click it. Eyes on the TV');
    expect(fits('Tap it. Eyes on the TV', { picture: true, keys: false })).toBe('Tap it. Watch the show');
    const spec: ControllerSpec = { kind: 'choice', title: 'Tap the liar', prompt: 'Who looks at your phone?', options: [{ id: 'x', label: 'Tap it' }], secret: { label: 'Tap it', text: 'Eyes on the TV' } };
    expect(worded(spec, lap)).toEqual({ ...spec, title: 'Click the liar' });
    expect(worded(spec, { picture: false, keys: false })).toBe(spec);
    expect(worded({ kind: 'slider', prompt: 'Eyes on the TV', min: 0, max: 9 }, lap)).toMatchObject({ prompt: 'Watch the show' });
  });
});

describe('the controllers of every game', async () => {
  const { ICON_NAMES } = await import('@/controller/icons');
  /** A name of ours, or something that is meant to be read: an emoji, a letter, "A+". A longer word is a name nobody drew. */
  const drawn = (icon: string) => ICON_NAMES.includes(icon) || !/[a-z]{2}|\w{3}/i.test(icon);
  it('a wrong icon would be found', () => { expect([drawn('check'), drawn('🦆'), drawn('A+'), drawn('!'), drawn('chekc'), drawn('OK!')]).toEqual([true, true, true, true, false, false]); });
  const only = process.env.GAME?.split(',');
  it.each(GAMES.filter((g) => !only || only.includes(g.id)).map((g) => [g.id, g] as const))('%s', async (id, meta) => {
    const logic = await loadLogic(id), players = crowd(8).map((p) => ({ ...p, bot: true })), { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), createRng(9));
    const now = new Map<Pid, ControllerSpec>(), unknown = new Set<string>(), tells = new Set<string>(); let fresh = false;
    const look = (v: unknown): void => {
      if (!v || typeof v !== 'object') return;
      for (const [k, x] of Object.entries(v)) if (k === 'icon' && typeof x === 'string') { if (!drawn(x)) unknown.add(x); } else look(x);
    };
    const run = new GameRunner({ meta, logic, players, teams, solo, seed: 93, onError() {}, hooks: { event() {}, buzz() {}, control(pid, spec) { now.set(pid, spec); fresh = true; look(spec); } } });
    run.begin();
    while (run.phase !== 'done' && run.time < (meta.maxTime ?? meta.duration * 2 + 20)) {
      run.step(); if (!fresh) continue; fresh = false;
      const labels = new Set([...now.values()].flatMap((s) => (s.secret ? [s.secret.label] : [])));
      if (labels.size > 1) tells.add([...labels].sort().join(' | '));
    }
    expect([...unknown], 'icons without a picture (src/controller/icons.tsx)').toEqual([]);
    expect([...tells], 'the label of a secret card can be read by the neighbours: it has to be the same for everybody').toEqual([]);
  });
});

describe('animations on a phone', () => {
  // From the disk: imported style sheets are empty in tests.
  const css = Object.fromEntries(['src/phone', 'src/controller'].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => [`${dir}/${f}`, readFileSync(`${dir}/${f}`, 'utf8')])));
  /** Exits and clocks: what they hold at the end is "gone", so nothing is missing if the browser stops painting it. */
  const GONE = /rm-drain|rm-gold-out|rm-shine|rm-gold-up 200ms 1650ms var\(--in\) reverse|rm-fade-out/;
  it('no entrance holds its last picture: Chrome now and then stops painting it', () => {
    expect(Object.values(css).join('').match(/animation:/g)?.length, 'the style sheets were read').toBeGreaterThan(20);
    const held = Object.entries(css).flatMap(([file, text]) => (text.replace(/\/\*[\s\S]*?\*\//g, '').match(/animation(?:-fill-mode)?:[^;}]*\b(?:both|forwards)\b[^;}]*/g) ?? []).filter((a) => !GONE.test(a)).map((a) => `${file}: ${a}`));
    expect(held, 'use "backwards", see src/phone/remote.css').toEqual([]);
  });
});
