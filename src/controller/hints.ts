/** Which keys work for which controller. One source for the key caps on the widgets and for the laptop's help line. */
import { padShape, type PadShape } from '@/shared/pads';
import type { ControllerSpec } from '@/shared/types';
import { worded } from './words';

/** Labels for the pad: arrows when the keys sit left, right and on top; letters otherwise. */
export function padKeyCaps({ stick, buttons }: PadShape): { stick: string[]; buttons: string[] } {
  const arrows = !stick && buttons.length > 1 && buttons.length < 4;
  const names = arrows ? { a: '←', b: '→', c: '↑', d: '↓' } : { a: !stick && buttons.length > 1 ? 'J' : 'Space', b: 'K', c: 'L', d: 'I' };
  return { stick: stick === 'x' ? ['A', 'D'] : stick === 'y' ? ['W', 'S'] : stick ? ['W', 'A', 'S', 'D'] : [], buttons: buttons.map((b) => names[b.id]) };
}

/** Physical keys per lane; hands rest on the home row, thumbs in the middle. */
export const LANE_KEYS: Record<number, string[]> = { 1: ['Space'], 2: ['KeyF', 'KeyJ'], 3: ['KeyF', 'Space', 'KeyJ'], 4: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], 5: ['KeyD', 'KeyF', 'Space', 'KeyJ', 'KeyK'] };
export const laneCaps = (n: number) => (LANE_KEYS[n] ?? []).map((k) => k.replace('Key', ''));

const STICK_WORDS = { x: 'Steer', y: 'Up and down', aim: 'Aim', true: 'Move' } as const;

/** The key stands right in front of it, so "Press an arrow to hop" is just "Hop". */
const bare = (label: string) => label.replace(/^Press an arrow to (\w)/, (_, c: string) => c.toUpperCase());

/** Whether a slider has a "Lock in": not if it is live and nobody waits for it. Then it is a control like a stick, and would only jam. */
export const canLock = (s: Extract<ControllerSpec, { kind: 'slider' }>) => s.lock ?? !(s.live && s.endsAt === undefined);

/** Short help for the laptop view, e.g. [{ keys: 'WASD', label: 'Move' }, { keys: 'Space', label: 'Jump' }]. */
export function keyHints(raw: ControllerSpec): { keys: string; label: string }[] {
  const spec = worded(raw, { keys: true, picture: true });
  const out: { keys: string; label: string }[] = [];
  switch (spec.kind) {
    case 'pad': case 'tap': case 'alternate': case 'tilt': {
      const shape = padShape(spec), caps = padKeyCaps(shape);
      if (shape.stick) out.push({ keys: caps.stick.join(''), label: spec.kind === 'tilt' ? 'Steer' : STICK_WORDS[String(shape.stick) as keyof typeof STICK_WORDS] });
      shape.buttons.forEach((b, i) => out.push({ keys: caps.buttons[i]!, label: b.label }));
      break;
    }
    case 'choice': {
      const n = Math.min(9, spec.options.length);
      out.push({ keys: n > 1 ? `1–${n}` : '1', label: 'Pick' });
      if ((spec.multi ?? 1) > 1 && !spec.live) out.push({ keys: 'Enter', label: 'Send' });
      break;
    }
    case 'text': out.push({ keys: 'Enter', label: spec.submitLabel ?? 'Send' }); break;
    case 'draw': out.push({ keys: 'Mouse', label: 'Draw' }, { keys: 'Z', label: 'Undo' }); break;
    case 'slider': out.push({ keys: '← →', label: 'Adjust' }); if (canLock(spec)) out.push({ keys: 'Enter', label: 'Lock in' }); break;
    case 'swipe': out.push({ keys: 'Arrows', label: bare(spec.label ?? 'Move') }); if (spec.rest) out.push({ keys: 'Space', label: spec.rest }); break;
    case 'sling': out.push({ keys: 'Mouse', label: 'Pull back, let go' }, { keys: 'Arrows', label: 'Aim' }, { keys: 'Space', label: 'Launch' }); break;
    case 'cut': out.push({ keys: 'Mouse', label: 'Draw the cut' }, { keys: 'Enter', label: 'Cut' }); break;
    case 'pin': out.push({ keys: 'Mouse', label: 'Drop the pin' }, { keys: 'Arrows', label: 'Nudge' }, { keys: 'Enter', label: 'Lock in' }); break;
    case 'order': out.push({ keys: 'Mouse', label: 'Drag to sort' }, { keys: 'Enter', label: 'Send' }); break;
    case 'lanes': out.push({ keys: laneCaps(spec.lanes.length).join(' '), label: 'Hit the lanes' }); break;
    case 'shake': out.push({ keys: 'Space', label: 'Press fast' }); break;
    case 'info': break;
  }
  if (spec.secret) out.push({ keys: 'Hold P', label: 'Peek at your card' });
  return out;
}
