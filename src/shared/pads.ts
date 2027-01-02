/** The keys of a gamepad as data. */
import type { ControllerKind, ControllerSpec, PadButton } from './types';

export type Stick = false | true | 'x' | 'y' | 'aim';
export interface PadShape { stick: Stick; buttons: PadButton[] }

/** Every kind that talks through the gamepad, seen as a stick plus buttons. */
export function padShape(spec: ControllerSpec): PadShape {
  switch (spec.kind) {
    case 'pad': return { stick: spec.stick ?? false, buttons: spec.buttons ?? [] };
    case 'tilt': return { stick: spec.axis ?? true, buttons: spec.buttons ?? [] };
    case 'tap': return { stick: false, buttons: [{ id: 'a', label: spec.label, icon: spec.icon, disabled: spec.disabled, press: spec.press }] };
    case 'alternate': return { stick: false, buttons: [{ id: 'a', label: spec.left }, { id: 'b', label: spec.right }] };
    default: return { stick: false, buttons: [] };
  }
}
export const bitOf = (id: PadButton['id']) => 1 << 'abcd'.indexOf(id);

/** What one side of a game holds at the start. Only looks and words: no titles, notes or secrets. The lanes of a rhythm game count as buttons, left to right. */
export interface HandKeys { kind: ControllerKind; stick: Stick; buttons: (Pick<PadButton, 'id' | 'label' | 'icon' | 'color'> & { /** dark at the start: its word may change before it lights up */ off?: true })[] }
/** `solo` is the one player of a "one against all" game. */
export interface GameKeys { crew?: HandKeys; solo?: HandKeys }
