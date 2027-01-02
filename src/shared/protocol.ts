/** Wire protocol between server, screens and phones. JSON text frames. */
import type { Action, ControllerSpec, GameResult, Pid, PlayerShape } from './types';
import type { GameEvent } from './runner';
import type { GameKeys } from './pads';
import type { RoundPoints } from './scoring';
import type { Duel, DuelChoice, PrivateNote, RoundBonus, SurpriseLevel, Twist } from './surprises';

export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 4;
export const NAME_MAX = 12;
/** The album: how many photos a party keeps, and how long one may be as a data URL (about 110 KB of JPEG). */
export const ALBUM_MAX = 8, PHOTO_CHARS = 150_000;

export const PLAYER_COLORS: { color: string; dark: string; name: string; shape: PlayerShape }[] = [
  { color: '#f92b41', dark: '#ad1730', name: 'Red', shape: 'circle' },
  { color: '#5ba8fc', dark: '#1c60bd', name: 'Blue', shape: 'triangle' },
  { color: '#ffce0a', dark: '#b88500', name: 'Yellow', shape: 'square' },
  { color: '#16ce7c', dark: '#0b8250', name: 'Green', shape: 'star' },
  { color: '#9363fa', dark: '#5a2dc0', name: 'Purple', shape: 'diamond' },
  { color: '#ff820a', dark: '#b34d00', name: 'Orange', shape: 'cross' },
  { color: '#14ebf4', dark: '#0a8792', name: 'Cyan', shape: 'heart' },
  { color: '#fa8ec4', dark: '#b33a7d', name: 'Pink', shape: 'hex' },
];

/** Which games may come up. Every GameCategory belongs to exactly one pack. */
export const PACKS = {
  action: { name: 'Action', blurb: 'Run, jump, shove', categories: ['action', 'race', 'sport'] },
  skill: { name: 'Skill', blurb: 'Timing, rhythm, reflexes', categories: ['reflex', 'rhythm', 'luck'] },
  brain: { name: 'Brain', blurb: 'Trivia and puzzles', categories: ['trivia', 'puzzle'] },
  creative: { name: 'Creative', blurb: 'Write, draw, bluff', categories: ['words', 'drawing', 'social'] },
} as const;
export type PackId = keyof typeof PACKS;

export interface PartySettings {
  /** tour = a run of minigames for points; free = pick any game, no party. */
  mode: 'tour' | 'free';
  rounds: number;
  pick: 'vote' | 'shuffle' | 'vip';
  packs: Record<PackId, boolean>;
  bots: 'easy' | 'normal' | 'hard';
  /** Filter rude words out of player-written text. */
  family: boolean;
  /** Mysteries and bonuses around the games, see shared/surprises.ts. */
  surprises: SurpriseLevel;
  /** Calmer picture on every screen: no shaking, flashing or blinking. Rules and speed stay the same. */
  calm: boolean;
  /** Votes, instructions and writing take half as long again. */
  moreTime: boolean;
}

export const DEFAULT_SETTINGS: PartySettings = {
  mode: 'tour', rounds: 8, pick: 'vote', packs: { action: true, skill: true, brain: true, creative: true }, bots: 'normal', family: true, surprises: 'some', calm: false, moreTime: false,
};

export interface RoomPlayer {
  id: Pid;
  name: string;
  char: string;
  color: string;
  shape: PlayerShape;
  slot: number;
  bot: boolean;
  connected: boolean;
  /** Finished choosing a name and character. */
  entered: boolean;
  ready: boolean;
  score: number;
  wins: number;
  /** Place on the leaderboard now, and before the last round (for the climb animation). */
  rank: number;
  prevRank: number;
  /** Points won in the last round. */
  gained: number;
}

export type RoomPhase = 'lobby' | 'guide' | 'intro' | 'play' | 'results' | 'standings' | 'duel' | 'break' | 'finale';

export interface FinaleAward { id: string; title: string; blurb: string; pid: Pid; points: number }

export interface ShellState {
  code: string;
  phase: RoomPhase;
  /** Bumps on every phase change; use as an animation key. */
  phaseId: number;
  /** Server epoch ms when the phase moves on by itself, or null if it waits. */
  endsAt: number | null;
  /** Epoch ms when the phase began. */
  startedAt: number;
  players: RoomPlayer[];
  /** The host: the one person who starts the party, changes its settings and runs its menus. */
  vip: Pid | null;
  /** Nobody is there to be the host, or they are still at the door. Only then may a shared screen do their job, so that no party gets stuck. */
  unhosted: boolean;
  settings: PartySettings;
  /** 1-based round, 0 in the lobby. */
  round: number;
  rounds: number;
  /** The last game of the party. */
  finaleRound: boolean;
  /** What the last game's points are multiplied by: 2, 3 or 4, depending on the length. 1 in a party of one. */
  finaleFactor: number;
  paused: null | { by: string; reason: 'vip' | 'noscreen'; /** server ms: where every clock of the party stands until it goes on */ at: number };
  guide?: { options: string[]; votes: Record<Pid, string>; picked: string | null; chooser: Pid | null };
  game?: { id: string; teams: Pid[][]; solo: Pid | null; seed: number; run: number; /** server ms when the countdown ends */ goAt: number | null;
    /** The keys people are about to get, to draw them in the instructions. Arrives a moment after the phase does; missing for games without keys. */ keys?: GameKeys };
  /**
   * During the instructions, except those of a pirate broadcast: the game itself, running beside the rules, and everybody can play. Nothing in
   * it counts, and when it is over it starts again. Who is the odd one out in a game with a secret is drawn anew for the round that counts.
   */
  practice?: { run: number; teams: Pid[][]; solo: Pid | null; goAt: number };
  results?: { gameId: string; result: GameResult; points: RoundPoints; teams: Pid[][]; solo: Pid | null;
    /** What `points` were multiplied by: last game, pirate broadcast, sealed envelope. */
    multiplier: number;
    /** Extra points on top, already part of everybody's `gained` and `score`. */
    bonus: RoundBonus[];
    /** A silly title for everybody who played; empty when surprises are off. */
    titles: Record<Pid, string> };
  /** The surprise of this round, from the instructions to the results. */
  twist?: Twist;
  /** Split or Steal, in the 'duel' phase. */
  duel?: Duel;
  finale?: { order: Pid[];
    /**
     * The place of everybody in `order`. Same points and same number of won games: same place (1, 1, 3). 0: gone home before the last game
     * began. They are listed where their points put them, but the places, and the title, are for those who are there.
     */
    places: number[];
    awards: FinaleAward[];
    /** Something good and true about everybody's evening, one sentence each. */
    praise: Record<Pid, string>;
    /** Captions of the photos the shared screen took tonight; null while one is still on its way. Get one with { a: 'photo' }. */
    album: (string | null)[];
    /** "That's it for tonight": at which second of the finale the goodbye began. */
    bye: number | null };
  /** Ids of games already played this party. */
  played: string[];
}

/* ------------------------------------------------------------- client → server */

export type UiAction =
  | { a: 'profile'; name?: string; char?: string; done?: boolean }
  | { a: 'settings'; patch: Partial<PartySettings> }
  | { a: 'addBot' }
  | { a: 'removeBot' }
  | { a: 'kick'; pid: Pid }
  /** The host makes somebody else the host. */
  | { a: 'host'; pid: Pid }
  | { a: 'start' }
  | { a: 'vote'; id: string }
  | { a: 'ready' }
  /** All in: counts as ready. */
  | { a: 'bet'; v: 'safe' | 'all' }
  /** The golden antenna. */
  | { a: 'grab' }
  /** Send me photo i of the album. */
  | { a: 'photo'; i: number }
  | { a: 'duel'; v: DuelChoice }
  /** On to what comes next. In the finale: one moment further, or with `all` straight to the final table. */
  | { a: 'skip'; all?: boolean }
  /** One more minute of break. */
  | { a: 'more' }
  | { a: 'pause' }
  | { a: 'resume' }
  | { a: 'quitGame' }
  | { a: 'endParty' }
  | { a: 'again' }
  /** The finale ends with a goodbye instead of another party. */
  | { a: 'goodnight' }
  | { a: 'playGame'; id: string }
  | { a: 'react'; emoji: string }
  | { a: 'leave' };

export type ClientMsg =
  /** First message on every connection. `view`: this device also draws the big picture (TVs and laptops). */
  | { t: 'hello'; as: 'tv' | 'player'; code?: string; token?: string; view: boolean }
  /** Create a room (sent instead of hello). */
  | { t: 'create'; view: true }
  /** Turn the big picture on or off on this device. */
  | { t: 'view'; on: boolean }
  /** A TV that also wants a seat, or somebody new in a full party who wants the one that has been empty for a while. */
  | { t: 'sit' }
  /** "That's me": back on another phone or in another browser. The seat has to be empty right now, and the sender still at the door. */
  | { t: 'claim'; pid: Pid }
  | { t: 'ui'; u: UiAction }
  /** Gamepad: stick, button bitmask (a=1 b=2 c=4 d=8), server time of the event. */
  | { t: 'p'; x: number; y: number; b: number; at: number }
  | { t: 'act'; act: Action; at: number }
  /** A shared screen hands in what it photographed, one by one, when the finale starts. JPEG as a data URL. */
  | { t: 'photo'; i: number; n: number; caption: string; data: string }
  | { t: 'ping'; c: number };

/* ------------------------------------------------------------- server → client */

export type ServerMsg =
  | { t: 'welcome'; code: string; you: Pid | null; token: string | null; now: number }
  | { t: 'shell'; s: ShellState }
  /** Secrets for this phone alone: side job, own bet, own choice in the duel. Sent when it changes and after every welcome. */
  | { t: 'note'; n: PrivateNote }
  /** Your controller, or null when no game needs one. `time`: game time now, for endsAt. */
  | { t: 'ctl'; spec: ControllerSpec | null; time: number }
  /** Snapshot: n = running number, g = game run id, time = game time, d = changed keys, full = replaces everything */
  | { t: 'snap'; g: number; n: number; time: number; d: Record<string, any>; full?: 1 }
  | { t: 'ev'; g: number; time: number; ev: GameEvent }
  | { t: 'buzz'; p: 'tick' | 'hit' | 'win' | 'lose' | number[] }
  | { t: 'react'; pid: Pid; emoji: string }
  | { t: 'photo'; i: number; data: string }
  | { t: 'pong'; c: number; s: number }
  /** tab: another window of this browser has the seat, the key still fits. moved: another device took it back, the key is void. taken: too late for this seat. */
  | { t: 'error'; code: 'no-room' | 'full' | 'kicked' | 'bad' | 'closed' | 'tab' | 'moved' | 'taken'; text: string };

export const REACTIONS = ['😂', '🔥', '👏', '😱', '💀', '😭', '🫵', '👑'] as const;
