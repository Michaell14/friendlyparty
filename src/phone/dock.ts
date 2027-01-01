/** Which of its two shapes the remote has next to the picture: a strip of keys below it, or a panel as wide as a phone. */
import type { RoomPhase } from '@/shared/protocol';
import type { ControlHint, ControllerKind } from '@/shared/types';

/** Played with a few keys: a line of key caps is all they need. */
const KEYS_ONLY = new Set<ControllerKind>(['pad', 'tap', 'alternate', 'swipe', 'lanes', 'tilt', 'shake', 'info']);
/** Drawing and aiming: every bit of room helps, and the picture has little to tell meanwhile. */
const ROOMY = new Set<string>(['draw', 'pin', 'cut', 'sling']);
/** Controls that need something to read, write or point at. */
const HANDS_ON = new Set<ControlHint['icon']>(['choose', 'type', 'slide', 'draw', 'pin', 'cut', 'sling']);

export interface DockState {
  phase: RoomPhase;
  /** This computer has a keyboard. Fingers need real buttons, so a tablet always gets the panel. */
  keys: boolean;
  entered: boolean;
  /** Back at the mirror: name and character. */
  editing: boolean;
  /** The controller that is up right now, if any. */
  kind?: ControllerKind;
  /** What the instructions of the running game promise this player. */
  hints?: readonly Pick<ControlHint, 'icon'>[];
  /** The panel was needed in this game already. It stays, or the picture would jump. */
  stay?: boolean;
}

/** The strip is the rule. The panel comes when there is something to choose, write or point at that the picture cannot carry. */
export function dockFor({ phase, keys, entered, editing, kind, hints = [], stay }: DockState): 'strip' | 'panel' {
  if (!keys || !entered || (editing && phase === 'lobby')) return 'panel';
  if (phase !== 'play') return 'strip';
  // Games that mix kinds (watch, then type) say so in their instructions, so the panel is there from the first second.
  return stay || (kind && !KEYS_ONLY.has(kind)) || hints.some((h) => HANDS_ON.has(h.icon)) ? 'panel' : 'strip';
}
/** Whether that panel should be a little wider than usual, for the whole game. */
export const roomy = ({ kind, hints = [] }: Pick<DockState, 'kind' | 'hints'>): boolean => (!!kind && ROOMY.has(kind)) || hints.some((h) => ROOMY.has(h.icon));
