/** Wire protocol between server, screens and phones. JSON text frames. */
import type { Action, ControllerSpec, GameResult, Pid, PlayerShape } from './types';
import type { GameEvent } from './runner';
import type { RoundPoints } from './scoring';
import type { Duel, DuelChoice, PrivateNote, RoundBonus, SurpriseLevel, Twist } from './surprises';

export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 4;
export const NAME_MAX = 12;
/** The album: how many photos a party keeps, and how long one may be as a data URL (about 110 KB of JPEG). */
export const ALBUM_MAX = 8, PHOTO_CHARS = 150_000;

export const PLAYER_COLORS: { color: string; dark: string; name: string; shape: PlayerShape; glyph: string }[] = [
  { color: '#ff4d4d', dark: '#b81f2d', name: 'Red', shape: 'circle', glyph: '●' },
  { color: '#3b8bff', dark: '#1750b8', name: 'Blue', shape: 'triangle', glyph: '▲' },
  { color: '#ffcc1f', dark: '#b88500', name: 'Yellow', shape: 'square', glyph: '■' },
  { color: '#2fcf73', dark: '#128347', name: 'Green', shape: 'star', glyph: '★' },
  { color: '#a566ff', dark: '#6a2fc0', name: 'Purple', shape: 'diamond', glyph: '◆' },
  { color: '#ff8b2b', dark: '#b85500', name: 'Orange', shape: 'cross', glyph: '✚' },
  { color: '#19d3e0', dark: '#0a8792', name: 'Cyan', shape: 'heart', glyph: '♥' },
  { color: '#ff74c5', dark: '#b8307f', name: 'Pink', shape: 'hex', glyph: '⬢' },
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
  /** tour = a run of minigames for points; board = dice, spaces and stars; free = pick any game, no party. */
  mode: 'tour' | 'board' | 'free';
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

export type RoomPhase = 'lobby' | 'guide' | 'intro' | 'play' | 'results' | 'standings' | 'duel' | 'break' | 'board' | 'finale';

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
  /** The player whose phone runs the menus. */
  vip: Pid | null;
  settings: PartySettings;
  /** 1-based round, 0 in the lobby. */
  round: number;
  rounds: number;
  /** The last game of the party. */
  finaleRound: boolean;
  /** What the last game's points are multiplied by: 2, 3 or 4, depending on the length. 1 in a party of one. */
  finaleFactor: number;
  paused: null | { by: string; reason: 'vip' | 'noscreen' };
  guide?: { options: string[]; votes: Record<Pid, string>; picked: string | null; chooser: Pid | null };
  game?: { id: string; teams: Pid[][]; solo: Pid | null; seed: number; run: number; /** server ms when the countdown ends */ goAt: number | null };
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
  finale?: { order: Pid[]; awards: FinaleAward[]; /** Captions of the photos the shared screen took tonight; null while one is still on its way. Get one with { a: 'photo' }. */ album: (string | null)[] };
  board?: unknown;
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
  | { a: 'skip' }
  /** One more minute of break. */
  | { a: 'more' }
  | { a: 'pause' }
  | { a: 'resume' }
  | { a: 'quitGame' }
  | { a: 'endParty' }
  | { a: 'again' }
  | { a: 'playGame'; id: string }
  | { a: 'react'; emoji: string }
  | { a: 'leave' }
  | { a: 'board'; act: unknown };

export type ClientMsg =
  /** First message on every connection. `view`: this device also draws the big picture (TVs and laptops). */
  | { t: 'hello'; as: 'tv' | 'player'; code?: string; token?: string; view: boolean }
  /** Create a room (sent instead of hello). */
  | { t: 'create'; view: true }
  /** Turn the big picture on or off on this device. */
  | { t: 'view'; on: boolean }
  /** A TV that also wants a seat. */
  | { t: 'sit' }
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
  | { t: 'error'; code: 'no-room' | 'full' | 'kicked' | 'bad' | 'closed'; text: string };

export const REACTIONS = ['😂', '🔥', '👏', '😱', '💀', '😭', '🫵', '👑'] as const;
