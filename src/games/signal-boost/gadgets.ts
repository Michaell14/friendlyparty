/** The control room: what can be on a phone, and what somebody else may want from it. */
import type { ControllerSpec } from '@/shared/types';
import type { Rng } from '@/shared/rng';

export type Kind = 'dial' | 'mode' | 'lever' | 'tap' | 'fader' | 'keys';
export interface Gadget { kind: Kind; name: string; /** settings, directions or key names */ opts: string[]; /** what it is set to; '' if it has no memory */ val: string }
export interface Wish { text: string; /** the option, or the number of presses */ want: string }

/** Four settings at most: that many big keys fit on the smallest phone. */
const NUM = ['1', '2', '3', '4'], TEN = Array.from({ length: 11 }, (_, i) => String(i)), WAYS = ['Up', 'Down', 'Left', 'Right'];
/** Three shelves, one per stage. The last one is mean: everything sounds like everything else. */
const SHELF: Record<Kind, [string, string[]][][]> = {
  dial: [[['Wobbulator', NUM], ['Gravy Gauge', NUM]], [['Moon Dial', NUM], ['Nap Timer', NUM]], [['Bleep Dial', NUM], ['Blip Dial', NUM]]],
  mode: [[['Flavour Filter', ['Salt', 'Mint', 'Ham', 'Fog']], ['Mood Switch', ['Calm', 'Jazzy', 'Damp', 'Smug']]], [['Hat Selector', ['Bowler', 'Beret', 'Fez', 'Bucket']], ['Duck Setting', ['Quack', 'Honk', 'Moo', 'Mute']]], [['Snack Switch', ['Snick', 'Snack', 'Snuck', 'Snock']], ['Flap Setting', ['Flip', 'Flap', 'Flop', 'Flup']]]],
  lever: [[['Moose Lever', WAYS], ['Noodle Arm', WAYS]], [['Banana Crank', WAYS], ['Big Wiggler', WAYS]], [['Big Wobbler', WAYS], ['Bug Wobbler', WAYS]]],
  tap: [[['Goose Horn', ['Honk']], ['Foot Pump', ['Pump']]], [['Panic Bell', ['Ring']], ['Space Whale', ['Poke']]], [['Moose Horn', ['Honk']], ['Goose Bell', ['Ring']]]],
  fader: [[['Hum Fader', TEN], ['Butter Level', TEN]], [['Fuzz Fader', TEN], ['Cosmic Volume', TEN]], [['Hiss Fader', TEN], ['Fizz Fader', TEN]]],
  keys: [[['Snack Panel', ['Soup', 'Toast', 'Bees', 'Tea']], ['Red Panel', ['Zip', 'Lasers', 'Socks', 'Oops']]], [['Zoo Panel', ['Goat', 'Newt', 'Yak', 'Eel']], ['Odd Panel', ['Hats', 'Gravy', 'Sleep', 'Doom']]], [['Zap Panel', ['Zip', 'Zap', 'Zop', 'Zup']], ['Blip Panel', ['Blip', 'Blop', 'Bleep', 'Bloop']]]],
};
const KINDS: Kind[] = ['dial', 'tap', 'lever', 'keys', 'mode', 'fader'];

/** One gadget each, no two alike, and never the same kind twice in a row for anybody. */
export function issue(rng: Rng, n: number, stage: number, turn: number): Gadget[] {
  const used = new Set<string>();
  return Array.from({ length: n }, (_, i) => {
    const kind = KINDS[(i + stage * 2 + turn) % KINDS.length]!, shelf = SHELF[kind][stage]!, free = shelf.filter(([name]) => !used.has(name)), [name, opts] = rng.pick(free.length ? free : shelf);
    used.add(name);
    return { kind, name, opts, val: kind === 'dial' || kind === 'mode' || kind === 'fader' ? rng.pick(opts) : '' };
  });
}

/** Something this gadget is not already doing. */
export function wish(rng: Rng, g: Gadget): Wish {
  if (g.kind === 'tap') { const k = rng.int(2, 5); return { text: `${g.opts[0]} the ${g.name} ${k}\u00a0times`, want: String(k) }; }
  const want = rng.pick(g.opts.filter((o) => o !== g.val));
  if (g.kind === 'keys') return { text: `${g.name}: press\u00a0${want}`, want };
  return { text: g.kind === 'lever' ? `${g.name} ${want.toLowerCase()}` : `${g.name} to\u00a0${want}`, want };
}

/** The gadget as it lies in somebody's hand, with what they have to shout written on top. */
export function pad(g: Gadget, order: string | null, key: number, jam = false): ControllerSpec {
  const top = { title: order ? `Shout: ${order}!` : 'Get to know your gadget', key }, yours = jam ? 'Jammed. Hands off!' : `Your ${g.name}`;
  if (g.kind === 'dial' || g.kind === 'mode') return { kind: 'choice', ...top, prompt: yours, layout: 'big', changeable: true, picked: [String(g.opts.indexOf(g.val))], options: g.opts.map((label, i) => ({ id: String(i), label, disabled: jam })) };
  // A jammed fader is taken away: it would still move, and nobody would listen.
  if (g.kind === 'fader' && jam) return { kind: 'info', title: top.title, body: yours, tone: 'bad' };
  if (g.kind === 'fader') return { kind: 'slider', ...top, prompt: yours, min: 0, max: 10, step: 1, value: Number(g.val), live: true };
  if (g.kind === 'lever') return { kind: 'swipe', ...top, label: g.name, note: yours, dirs: ['up', 'down', 'left', 'right'] };
  if (g.kind === 'tap') return { kind: 'tap', ...top, label: g.name, note: yours };
  return { kind: 'pad', ...top, note: yours, buttons: (['a', 'b', 'c', 'd'] as const).map((id, i) => ({ id, label: g.opts[i]! })) };
}
