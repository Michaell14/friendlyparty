/**
 * The contract every part of Friendly Party is built against.
 * Shared by the server (simulation) and the client (rendering); keep it free of DOM and Node APIs.
 */
import type { Rng } from './rng';
import type { SfxName, TrackName } from './sounds';

/* ------------------------------------------------------------------ players */

export type Pid = string;

/** What a minigame knows about a player. */
export interface PlayerInfo {
  id: Pid;
  name: string;
  /** Character id, see characters/roster.ts */
  char: string;
  /** Player colour as #rrggbb. Always paired with `shape` so colour is never the only cue. */
  color: string;
  shape: PlayerShape;
  /** 0..7, stable for the whole party. */
  slot: number;
  bot: boolean;
}

export type PlayerShape = 'circle' | 'triangle' | 'square' | 'star' | 'diamond' | 'cross' | 'heart' | 'hex';

/* ------------------------------------------------------------------ game meta */

export type GameMode =
  | 'ffa' // everyone for themselves
  | 'teams' // two teams: 2v2, 2v3, 3v3, 3v4, 4v4
  | '1vAll' // one player against everybody else
  | 'coop'; // all together, ranked by contribution

export type GameCategory = 'action' | 'race' | 'sport' | 'reflex' | 'puzzle' | 'trivia' | 'words' | 'drawing' | 'social' | 'luck' | 'rhythm';

/** Render styles a character can be drawn in. 2D styles go to paintChar, 3D styles to createCharRig. */
export type CharStyle2D =
  | 'toon' | 'flat' | 'pixel' | 'gameboy' | 'paper' | 'neon' | 'ghost' | 'chalk' | 'shadow'
  | 'blueprint' | 'comic' | 'sticker' | 'sketch' | 'stitch' | 'glass' | 'print';
export type CharStyle3D = 'toon3d' | 'clay' | 'lowpoly' | 'voxel' | 'ghost3d' | 'holo' | 'gold' | 'plush' | 'jelly' | 'cardboard';

export interface ControlHint {
  /** Which glyph to show. */
  icon: 'stick' | 'stick-x' | 'stick-y' | 'a' | 'b' | 'tap' | 'mash' | 'hold' | 'swipe' | 'tilt' | 'shake' | 'draw' | 'type' | 'choose' | 'slide' | 'sling' | 'cut' | 'pin' | 'look';
  label: string;
  /** Which key of a pad with several this line is about, if `icon` shows how it is used ('tap', 'hold', 'mash'): { icon: 'hold', key: 'c', label: 'Hold to shield' }. */
  key?: 'a' | 'b' | 'c' | 'd';
}

export interface Role { name: string; howTo: string; tip?: string; controls: ControlHint[] }

export interface GameMeta {
  /** kebab-case, equal to the folder name. */
  id: string;
  /** Unique channel number, shown as "CH 07". */
  channel: number;
  title: string;
  /** One punchy line, max ~60 characters. */
  tagline: string;
  mode: GameMode;
  category: GameCategory;
  view: '2d' | '3d';
  /** Human name of the art style, e.g. "Neon arcade". */
  look: string;
  /** Style the players' characters appear in; used on the intro card too. */
  charStyle: CharStyle2D | CharStyle3D;
  /** Main and secondary channel colours, #rrggbb. */
  color: string;
  color2: string;
  /** "none": the game makes its own music. The track of the menus fades out and nothing is downloaded. */
  music: TrackName | 'none';
  /** Nominal length in seconds (what the intro card promises). */
  duration: number;
  /** How loud and busy it is, how much there is to read, write or say (1 to 3). Only where the category's usual mark is wrong, see shared/lineup.ts. */
  noise?: 1 | 2 | 3;
  words?: 1 | 2 | 3;
  /** What you do, in 2 to 4 words with a verb: "Dodge the wall". On the voting cards. */
  does: string;
  /** The whole card on the TV: the goal in 8 words at most, then at most one more line of 8. Name keys by their word on the phone, never by letter. */
  howTo: string[];
  /** Up to three finer points (14 words each) for those who want to know more: behind "More" on the phone and in the channel guide. */
  tips?: string[];
  controls: ControlHint[];
  /** For 1vAll: separate instructions per side. `howTo` is the side's goal in 8 words at most, `tip` one finer point for its phones (14). */
  roles?: { solo: Role; crew: Role };
  /** For 1vAll: who plays alone is itself the secret. Screens, phones and the view then see one team and `solo: null` until the results; the logic still knows and tells the player through `secret`. */
  secretRoles?: boolean;
  /** The remote shows a secret card at some point (ControllerBase.secret). Such a game gets no secret missions on top. */
  secretCards?: boolean;
  /** Default 4 and 8. */
  minPlayers?: number;
  maxPlayers?: number;
  /** false for calm games (text, drawing) that should open without the 3-2-1 countdown. Default true. */
  countdown?: boolean;
  /** Hard stop in seconds; the runner force-finishes past it. Default duration * 2 + 20. */
  maxTime?: number;
  /** Snapshots per second sent to screens. Default 30; use 60 for very fast games, 15 for slow ones. */
  snapHz?: number;
  /** Positions that jump further than this between two snapshots are not interpolated. Default 260 (2d) / 5 (3d). */
  snapDist?: number;
  /** Extra numeric state keys to interpolate, on top of the defaults (see shared/interp.ts). */
  lerp?: string[];
  /** Interpolate these keys as angles in radians, on top of the defaults. */
  lerpAngles?: string[];
}

/* ------------------------------------------------------------------ controllers */

/** Fields every controller can carry. */
export interface ControllerBase {
  /** Short heading, e.g. "Pick a door". */
  title?: string;
  /** One line under the heading. */
  note?: string;
  /** Private information only this player may see. Drawn as a peelable secret card. */
  secret?: { label: string; text: string };
  /** Game time (ctx.time) when input closes; the phone draws a countdown bar. */
  endsAt?: number;
  /** Tints the controller; defaults to the player's own colour. */
  color?: string;
  /**
   * Change this to force a fresh widget (clears typed text, drawings, selections). An answer that was sent stays locked
   * on the phone until the key changes, whatever else the new spec says: for another go, change the key.
   */
  key?: string | number;
}

export interface PadButton {
  id: 'a' | 'b' | 'c' | 'd';
  label: string;
  color?: string;
  icon?: string;
  /** Greyed out (e.g. on cooldown). */
  disabled?: boolean;
  /** 0..1 cooldown ring. */
  cooldown?: number;
  /**
   * How this key is used, if not with single presses: held down, or hammered. People who switched on "easy controls"
   * then press it once to start and once more to stop. A number holds it for that many seconds.
   */
  press?: KeyPress;
}
export type KeyPress = 'hold' | 'mash' | number;

export interface ChoiceOption {
  id: string;
  label: string;
  sub?: string;
  /** Emoji or one of the icon names from controller/icons. */
  icon?: string;
  color?: string;
  disabled?: boolean;
  /** Show a character portrait instead of an icon. */
  char?: string;
}

export type Stroke = { c: string; w: number; /** flat x,y pairs in 0..1000 space */ p: number[] };

export type ControllerSpec = ControllerBase &
  (
    | {
        /** Virtual gamepad. Read it with ctx.pad(pid). */
        kind: 'pad';
        /** true = 2-axis stick, 'x' / 'y' = single axis, 'aim' = 2-axis stick that keeps its last direction */
        stick?: boolean | 'x' | 'y' | 'aim';
        buttons?: PadButton[];
      }
    | {
        /** One gigantic button; pad.a, plus pad.taps for mashing. */
        kind: 'tap';
        label: string;
        icon?: string;
        disabled?: boolean;
        /** see PadButton.press */
        press?: KeyPress;
      }
    | {
        /** Two buttons to hit alternately (left/right). pad.taps counts valid alternations, pad.a / pad.b are the sides. */
        kind: 'alternate';
        left: string;
        right: string;
      }
    | { kind: 'choice'; prompt?: string; options: ChoiceOption[]; layout?: 'list' | 'grid' | 'big'; /** ids currently picked */ picked?: string[]; /** max selectable; >1 shows a submit button */ multi?: number; /** picking again is allowed until time runs out */ changeable?: boolean; /** a second tap on the picked option takes the pick back: { k: 'choice', v: [] } */ clearable?: boolean; /** with `multi`: every tap sends all picks of the moment, also none. No button to send, nothing locks; one pick too many pushes out the oldest */ live?: boolean }
    | { kind: 'text'; prompt: string; placeholder?: string; maxLen: number; submitLabel?: string; submitted?: boolean; /** keep the box open after sending, for rapid guesses */ rapid?: boolean; /** feedback for the last rapid guess */ feedback?: { ok: boolean; text: string }; /** the game gets plain digits, "1500" or "0.5", however they were typed (shared/number.ts); `maxLen` counts digits then */ numeric?: boolean; /** what the question is about, next to the field also while the keyboard is open. Same strokes as in 'draw' */ picture?: Stroke[] }
    | { kind: 'draw'; prompt: string; colors?: string[]; submitted?: boolean; /** stream strokes as they are drawn ('stroke' actions) */ live?: boolean; /** strokes already on the paper */ under?: Stroke[]; /** max number of strokes */ maxStrokes?: number; /** words on a key for "I have nothing to draw", e.g. 'Nothing to add'. It sends { k: 'draw', v: [] } */ skip?: string }
    | { kind: 'slider'; prompt?: string; min: number; max: number; step?: number; left?: string; right?: string; unit?: string; value?: number; submitted?: boolean; /** stream every change ('slide' actions) */ live?: boolean; /** "Lock in" sends `final: true` and closes the slider. By default it is there, except on a live one without `endsAt`: that is a control, and nobody waits for an answer */ lock?: boolean }
    | { kind: 'swipe'; label?: string; dirs?: ('up' | 'down' | 'left' | 'right')[]; /** label per direction */ labels?: Partial<Record<'up' | 'down' | 'left' | 'right', string>>; /** word on a key in the middle for "back to neutral", e.g. 'STAND' or 'UNDO'; sends { k: 'rest' } */ rest?: string }
    | { kind: 'sling'; label?: string; /** cone of allowed directions */ mode?: 'free' | 'up'; disabled?: boolean; /** what it says while disabled, e.g. 'Next hole soon'. Default 'Reloading' */ wait?: string }
    | { kind: 'cut'; prompt?: string; /** polygon in 0..1000 space */ shape: number[]; submitted?: boolean }
    | { kind: 'pin'; prompt: string; /** built-in picture to pin on */ picture: 'world' | 'grid'; aspect: number; pinned?: { x: number; y: number }; submitted?: boolean }
    | { kind: 'order'; prompt: string; items: { id: string; label: string; icon?: string }[]; submitted?: boolean }
    | { kind: 'lanes'; /** rhythm lanes, left to right */ lanes: { label: string; color: string }[] }
    | { kind: 'tilt'; label?: string; /** only left and right count: no arrows up and down on the stick, no W and S on a laptop */ axis?: 'x'; /** falls back to a stick when motion is unavailable */ buttons?: PadButton[] }
    | { kind: 'shake'; label?: string; icon?: string }
    | { kind: 'info'; icon?: string; body?: string; /** colours the card */ tone?: 'good' | 'bad' | 'calm' | 'secret' }
  );

export type ControllerKind = ControllerSpec['kind'];

/** Discrete things a controller can send. Continuous stick/button input goes through Pad instead. */
export type Action =
  | { k: 'choice'; v: string[] }
  | { k: 'text'; v: string }
  | { k: 'draw'; v: Stroke[] }
  | { k: 'stroke'; v: Stroke }
  | { k: 'undo' }
  | { k: 'slide'; v: number; final: boolean }
  | { k: 'swipe'; v: 'up' | 'down' | 'left' | 'right' }
  /** the middle key of a swipe controller that offers one (`rest`) */
  | { k: 'rest' }
  /** x,y is a unit-disc vector pointing where the shot GOES (opposite of the drag); y down. */
  | { k: 'aim'; v: { x: number; y: number } }
  | { k: 'sling'; v: { x: number; y: number } }
  | { k: 'cut'; v: { x1: number; y1: number; x2: number; y2: number } }
  | { k: 'pin'; v: { x: number; y: number }; final: boolean }
  | { k: 'order'; v: string[] }
  | { k: 'lane'; v: number; /** true on press, false on release */ on: boolean }
  | { k: 'shake'; v: number };

/** Per-tick view of one player's gamepad. x right, y DOWN (in 3D map y to +z, toward the camera). */
export interface Pad {
  x: number;
  y: number;
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
  /** true only on the tick the button went down / up. Fast taps are never lost. */
  aDown: boolean;
  bDown: boolean;
  cDown: boolean;
  dDown: boolean;
  aUp: boolean;
  bUp: boolean;
  /** Number of button presses since the previous tick (mashing). */
  taps: number;
  /** Game time of the last A press, corrected for network latency. Use it for timing games. */
  aAt: number;
  bAt: number;
}

/** What a bot can do: write the pad directly, or submit an action like a human would. */
export interface BotPad {
  x: number;
  y: number;
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
  /** Submit a discrete action; validated against the bot's current controller. */
  act(action: Action): void;
  /** Press and release A within this tick. */
  tapA(): void;
  tapB(): void;
}

/* ------------------------------------------------------------------ simulation */

export interface HudState {
  /** Seconds left; omit or null to hide. */
  timer?: number | null;
  /** Small label left of the timer, e.g. "Round 2/5". */
  label?: string | null;
  /** Value next to each player plate. */
  scores?: Record<Pid, number | string>;
  /** Players rendered greyed out. */
  out?: Pid[];
  /** Team totals, index = team. */
  teamScores?: (number | string)[];
  /** Hide the player plates entirely (drawing / story games that need the room). */
  hidePlates?: boolean;
  /** Where the plates sit. Default 'top'. */
  plates?: 'top' | 'bottom' | 'sides';
}

export interface GameResult {
  /** Higher is better. Ties share a placement. */
  scores: Record<Pid, number>;
  /** teams / 1vAll: index of the winning side in ctx.teams (-1 for a draw). Ignored for ffa / coop. */
  winner?: number;
  /** coop: did the group make it? */
  success?: boolean;
  /** Unit shown next to the score on the results screen, e.g. "coins", "m". */
  unit?: string;
  /** What to write on the results screen instead of the number and its unit, e.g. "3 of 12". Places always go by `scores`, high to low. */
  display?: Record<Pid, string>;
  /** Funny one-line facts for the finale awards, e.g. { pid: { falls: 3 } } */
  stats?: Record<Pid, Record<string, number>>;
}

export interface Timer {
  cancel(): void;
}

export interface GameCtx {
  meta: GameMeta;
  /** Slot order. */
  players: PlayerInfo[];
  ids: Pid[];
  player(pid: Pid): PlayerInfo;
  /** teams: [[...],[...]]. 1vAll: [[solo],[everyone else]]. ffa: one entry per player. coop: [[everyone]]. */
  teams: Pid[][];
  teamOf(pid: Pid): number;
  /** 1vAll only. */
  solo: Pid | null;
  /** Seeded: always use this, never Math.random(), so runs can be replayed. */
  rng: Rng;
  /** Seconds since the countdown ended. */
  readonly time: number;
  /** 1, or 1.5 when the party asked for more time. Multiply every deadline for reading, writing, drawing and choosing by it; never the action. */
  readonly patience: number;
  /** Practice beside the rules. All of it has to fit into the 40 seconds people read, so long writing and drawing is a short try here. Nothing else may differ. */
  readonly practice: boolean;

  pad(pid: Pid): Pad;

  /**
   * The part of a written list (questions, words, prompts) that may turn up in this run. Always draw from `ctx.stock(LIST)`, never from the
   * list itself: what people have seen while practising then never comes up in the round that counts. `kind`: the choice is made for every
   * kind by itself, for lists of which the game needs one of each (topic, difficulty).
   */
  stock<T>(list: readonly T[], kind?: (item: T) => unknown): readonly T[];

  /** Show a controller. Cheap to call with an identical spec; only changes are sent. */
  control(who: Pid | Pid[] | 'all', spec: ControllerSpec): void;
  /** One-shot event for the view (view.event) – explosions, hits, reveals. */
  emit(name: string, data?: unknown): void;
  sfx(name: SfxName, opts?: { vol?: number; rate?: number; pan?: number }): void;
  /** Vibrate a phone. */
  buzz(who: Pid | Pid[] | 'all', pattern?: 'tick' | 'hit' | 'win' | 'lose' | number[]): void;
  /** Big centre-screen text in house style, e.g. "SUDDEN DEATH!" */
  banner(text: string, opts?: { sub?: string; color?: string; sec?: number }): void;
  hud(patch: HudState): void;
  /** Timers run on game time and are cancelled when the game ends. */
  after(sec: number, fn: () => void): Timer;
  every(sec: number, fn: () => void): Timer;
  /** Ends the game. tick() keeps running for `outro` seconds (default 2.5) so the finish can be savoured. */
  finish(result: GameResult, opts?: { outro?: number; banner?: string }): void;
  readonly finished: boolean;

  isBot(pid: Pid): boolean;
  /** 0..1, how good this bot is. Around 0.55 on average. */
  skill(pid: Pid): number;
}

export interface GameRun<S = any> {
  /** Everything the view needs, JSON only. Sent to screens; put static data under its own top-level key. */
  state: S;
  /** Fixed 60 Hz step. */
  tick(dt: number): void;
  onAction?(pid: Pid, action: Action): void;
  /** Called before tick for every CPU-controlled player (including humans who dropped out). */
  bot?(pid: Pid, pad: BotPad, dt: number): void;
  /** Called if maxTime is hit. Return the best result you can. */
  timeout?(): GameResult;
}

export interface GameLogic<S = any> {
  create(ctx: GameCtx): GameRun<S>;
}

export function defineLogic<S>(logic: GameLogic<S>): GameLogic<S> {
  return logic;
}

export function defineMeta(meta: GameMeta): GameMeta {
  return meta;
}
