/** Which keys a game hands out when it starts. The instructions are drawn from this, so they show exactly the keys people are about to get. */
import { padShape, type GameKeys, type HandKeys } from './pads';
import { GameRunner } from './runner';
import type { ControllerKind, ControllerSpec, GameLogic, GameMeta, Pid, PlayerInfo } from './types';

const PADS = new Set<ControllerKind>(['pad', 'tap', 'alternate', 'tilt']);

/** The keys these players have in common. A key that only some of them have is left out: it might give a secret away. */
function shared(specs: (ControllerSpec | undefined)[]): HandKeys | undefined {
  const first = specs[0];
  if (first?.kind === 'lanes') return { kind: 'lanes', stick: false, buttons: first.lanes.slice(0, 5).map((l, i) => ({ id: 'abcda'[i] as 'a', label: l.label, color: l.color })) };
  if (!first || !PADS.has(first.kind) || specs.some((s) => s?.kind !== first.kind)) return undefined;
  const shapes = specs.map((s) => padShape(s!)), { stick, buttons } = shapes[0]!;
  if (shapes.some((s) => s.stick !== stick)) return undefined;
  const same = buttons.filter((b) => shapes.every((s) => s.buttons.some((o) => o.id === b.id && o.label === b.label)));
  if (!stick && !same.length) return undefined;
  return { kind: first.kind, stick, buttons: same.map(({ id, label, icon, color, disabled }) => ({ id, label, ...(icon && { icon }), ...(color && { color }), ...(disabled && { off: true as const }) })) };
}

/** Sets a game up without playing it and looks at the controllers it deals. Undefined when there are no keys to show. */
export function gameKeys(o: { meta: GameMeta; logic: GameLogic; players: PlayerInfo[]; teams: Pid[][]; solo: Pid | null; seed: number }): GameKeys | undefined {
  try {
    const { specs } = new GameRunner({ ...o, hooks: { control() {}, event() {}, buzz() {} } });
    const ids = o.teams.flat(), crew = shared(ids.filter((id) => id !== o.solo).map((id) => specs.get(id))), solo = o.solo ? shared([specs.get(o.solo)]) : undefined;
    return crew || solo ? { ...(crew && { crew }), ...(solo && { solo }) } : undefined;
  } catch { return undefined; } // a broken game is reported when it is played
}
