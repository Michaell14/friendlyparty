/**
 * Easy controls: every key that has to be held or hammered also works with single presses. The game cannot tell the
 * difference, it gets the same signals: a held key is held, a hammered key goes up and down at the pace of an ordinary
 * thumb. Nobody gets more out of it than a good player does by hand.
 *
 * A game says which keys these are with PadButton.press. The table below does it for games that do not say.
 */
import type { ControllerSpec, KeyPress, PadButton } from '@/shared/types';

/** Presses per second of a self-hammering key. A thumb does 5 to 8. */
export const MASH_RATE = 6.2;
/** Hammering on out of habit: presses this close together do not switch the key off again. */
export const HABIT_MS = 450;
/** Two presses this close are one press of a trembling hand. */
export const TREMBLE_MS = 150;

/** Game, word on the key (plus "|note" where the same key changes its job), how it is used. */
export const EASY_KEYS: Record<string, Record<string, KeyPress>> = {
  'rope-burn': { DUCK: 'hold', HYPE: 'mash' },
  'cardboard-grand-prix': { DRIFT: 'hold' },
  snowmageddon: { THROW: 'hold', 'BIG ONE': 'hold', DUCK: 'hold' },
  'rocket-boots': { KICK: 0.8 },
  'free-fallin': { DIVE: 'hold' },
  'gone-fishin': { 'Hold to cast': 'hold', 'REEL!': 'mash', 'LET IT RUN': 'mash', 'UNTANGLE!': 'mash' },
  'claw-and-disorder': { 'WRIGGLE!': 'mash', PULL: 'mash' },
  'tug-of-roar': { 'HEAVE|As fast as you can!': 'mash' },
  'haunt-and-seek': { 'BRIGHT BEAM': 'hold' },
  'balloon-brawl': { FLAP: 'hold', 'PUMP!': 'mash' },
  'couch-clash': { JUMP: 0.3, HIT: 0.9 },
  'statue-of-limitations': { SNEAK: 'hold' },
  'chalk-dash': { Left: 'mash', Right: 'mash' },
  'whack-a-pal': { 'Pop up': 'hold' },
  'perfect-toast': { PUSH: 'hold' },
  'punch-line': { 'PUNCH THE BAG': 'mash' },
};

/** "Hold KICK for power" is "Press KICK for power" for somebody who only has to press. */
export const easyWords = (text: string) => text.replace(/^(Hold|Swipe)(?= to\b| [A-Z]{2,}\b)/, 'Press');

/** How a key is used, or undefined for one that is simply pressed. */
export function pressOf(game: string | undefined, spec: ControllerSpec, b: PadButton): KeyPress | undefined {
  if (spec.kind === 'alternate') return 'mash';
  const keys = (game && EASY_KEYS[game]) || {};
  return b.press ?? keys[`${b.label}|${spec.note ?? ''}`] ?? keys[b.label];
}
