/** Pairs the lines of the instructions ("Jump", "Kick, hold for power") with the keys people will really get. */
import type { HandKeys } from '@/shared/pads';
import type { ControlHint, PadButton } from '@/shared/types';
import { laneCaps, padKeyCaps } from './hints';
import { keyColors, type KeyShape } from './look';

export interface TaughtKey { shape: KeyShape; /** empty if the game did not say */ label: string; icon?: string; color: string; /** the key on a real keyboard */ cap: string }
export interface Taught {
  icon: ControlHint['icon']; label: string;
  /** Draw a <StickArt axis={stick} />. */
  stick?: true | 'x' | 'y' | 'aim';
  /** Draw a <KeyArt /> for each. Empty for gestures (swipe, draw, type …): show the picture for `icon` instead. */
  keys: TaughtKey[];
  /** What to press on a laptop: <Caps keys={caps} />. Empty if words say it better. */
  caps: string[];
}

const KEY_ICONS = new Set<ControlHint['icon']>(['a', 'b', 'tap', 'mash', 'hold']);
const GESTURES: Partial<Record<ControlHint['icon'], string[]>> = { swipe: ['←', '↑', '↓', '→'], tilt: ['W', 'A', 'S', 'D'], shake: ['Space'], draw: ['Mouse'], choose: ['1', '2', '3'], slide: ['←', '→'], sling: ['Mouse'], cut: ['Mouse'], pin: ['Mouse'] };
/** The key a line is about, if it says so: `key`, or 'a' and 'b' as the icon. */
const keyOf = (h: ControlHint) => h.key ?? (h.icon === 'a' || h.icon === 'b' ? h.icon : undefined);
/** Whether a line talks about keys at all. */
const keyed = (h: ControlHint) => !!h.key || KEY_ICONS.has(h.icon);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/ +/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));

/**
 * `hints` are the controls of the game or of a role, `hand` is game.keys.crew or game.keys.solo of the room (may be
 * missing: then the keys come without words), `field` the colour the keys will stand on (the player's colour).
 */
export function teach(hints: ControlHint[], hand: HandKeys | undefined, field: string): Taught[] {
  if (hand?.kind === 'lanes') return hints.map((h) => ({ icon: h.icon, label: h.label, caps: laneCaps(hand.buttons.length), keys: keyed(h) ? hand.buttons.map((b, i) => ({ shape: 'b' as const, label: b.label, color: b.color!, cap: laneCaps(hand.buttons.length)[i] ?? '' })) : [] }));
  const steers = hints.find((h) => h.icon.startsWith('stick') || h.icon === 'tilt');
  const stick = hand ? hand.stick : steers ? (steers.icon === 'stick-x' ? 'x' : steers.icon === 'stick-y' ? 'y' : true) : false;
  let buttons: HandKeys['buttons'] = hand?.buttons ?? [];
  if (!buttons.length) {
    // Nothing known: one key per line that talks about one, in the usual order.
    const free = (['a', 'b', 'c', 'd'] as const).filter((id) => !hints.some((h) => keyOf(h) === id));
    buttons = hints.filter(keyed).map((h) => ({ id: keyOf(h) ?? free.shift() ?? 'd', label: '' }));
  }
  const caps = padKeyCaps({ stick, buttons: buttons as PadButton[] }), colors = keyColors(buttons, field);
  const mine = hints.map((h) => {
    if (!keyed(h)) return [];
    const said = new Set(words(h.label)), id = keyOf(h);
    if (h.key) return buttons.flatMap((b, i) => (b.id === id ? [i] : []));
    return buttons.flatMap((b, i) => (b.id === id || (b.label && words(b.label).every((w) => said.has(w))) ? [i] : []));
  });
  hints.forEach((h, i) => {
    if (!keyed(h) || mine[i]!.length) return;
    // "Drift", "Dive": the first key nobody else talks about.
    const next = buttons.findIndex((_, k) => !mine.some((m) => m.includes(k)));
    mine[i] = [next >= 0 ? next : 0];
  });
  return hints.map((h, i) => {
    const keys = mine[i]!.filter((k) => buttons[k]).map((k) => { const b = buttons[k]!; return { shape: b.id, label: b.off && !words(b.label).some((w) => words(h.label).includes(w)) ? '' : b.label, icon: b.icon, color: colors[k]!, cap: caps.buttons[k]! }; });
    const st = h.icon.startsWith('stick') ? stick || true : undefined;
    return { icon: h.icon, label: h.label, ...(st && { stick: st }), keys, caps: st ? caps.stick : keys.length ? keys.map((k) => k.cap) : GESTURES[h.icon] ?? [] };
  });
}
