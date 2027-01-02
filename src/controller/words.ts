/**
 * Games write for a phone in the hand and a TV across the room. On a computer both are one machine with a mouse and
 * keys, so the phrases that would be wrong there are turned here, once for all games: "Swipe to hop" becomes "Press an
 * arrow to hop", "Eyes on the TV" becomes "Watch the show". Write the phone version and leave the rest to this file.
 *
 * Only set phrases change. "Tap" has to be an order ("Tap it", "Tap DRIFT"), so tap water stays what it is, and a "TV set"
 * or "a TV" is a thing in the game. Options, secrets and questions are not ours: of a question only an order at its
 * very start is turned.
 */
import type { ControllerKind, ControllerSpec } from '@/shared/types';

export interface Place { /** the picture is on this very screen */ picture: boolean; /** mouse and keys instead of a finger */ keys: boolean }

/** What follows "tap" when it is an order. */
const ORDER = '(?= (?:it|to|the|a|an|on|or|and|your|yours|them|what|when|who|which|where|whoever|another|any|anything|anybody|again|fast|faster|like|as|one|once|twice|[A-Z]{2,})\\b)';
const like = (model: string, word: string) => (/^[A-Z]/.test(model) ? word[0]!.toUpperCase() + word.slice(1) : word);

/** `press`: the keyboard is what it is played with. Otherwise somebody points at things with the mouse. */
export function fits(text: string, at: Place, press = false): string {
  let t = text;
  if (at.keys) {
    t = t.replace(/\bswipe to\b/gi, (m) => like(m, 'press an arrow to')).replace(new RegExp(`\\b[Ss]wipe${ORDER}`, 'g'), (m) => like(m, 'press')).replace(/\bswiping\b/gi, (m) => like(m, 'pressing'));
    t = t.replace(new RegExp(`\\b[Tt]ap${ORDER}`, 'g'), (m) => like(m, press ? 'press' : 'click')).replace(/^Tilt to\b/, 'Steer to').replace(/\bthumbs ready\b/gi, (m) => like(m, 'fingers ready'));
  }
  if (at.picture) {
    t = t.replace(/\beyes on the TV\b/gi, (m) => like(m, 'watch the show')).replace(/\bon the TV\b/g, 'on screen');
    t = t.replace(/\bon (?:your|the) phone\b/g, 'on your screen').replace(/\byour phone\b/gi, (m) => like(m, 'your screen'));
  }
  return t;
}

const KEYS = new Set<ControllerKind>(['pad', 'tap', 'alternate', 'swipe', 'lanes', 'tilt', 'shake']);
/** Here the label is a line of text. On a 'tap' it is the word on the key. */
const LABELLED = new Set<ControllerKind>(['swipe', 'tilt', 'shake', 'sling']);

/** The same controller in the words of the place it is used in. */
export function worded(spec: ControllerSpec, at: Place): ControllerSpec {
  if (!at.keys && !at.picture) return spec;
  const press = KEYS.has(spec.kind), out = { ...spec } as Record<string, unknown>;
  const turn = (field: string, how = at) => { const v = out[field]; if (typeof v === 'string') out[field] = fits(v, how, press); };
  for (const f of ['title', 'note', 'body', 'placeholder']) turn(f);
  if (LABELLED.has(spec.kind)) turn('label');
  if (typeof out.prompt === 'string' && /^(?:Tap|Swipe) /.test(out.prompt)) turn('prompt', { ...at, picture: false });
  if (typeof out.prompt === 'string' && /^Eyes on the TV\b/.test(out.prompt)) turn('prompt', { ...at, keys: false });
  return out as unknown as ControllerSpec;
}
