/** One party: players, phases, the running minigame. Knows nothing about sockets beyond the Conn interface. */
import { randomBytes, randomInt } from 'node:crypto';
import { AWARD_POINTS, PICK_CUES, tally } from '../src/shared/between';
import { BREAK_SEC, breathers } from '../src/shared/breaks';
import { cues, DEAF, DUEL_CUES, KNOWING, resultSeconds, skipTo } from '../src/shared/night';
import { gameKeys } from '../src/shared/gameKeys';
import { DeltaEncoder } from '../src/shared/pack';
import {
  ALBUM_MAX, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, PACKS, PHOTO_CHARS, PLAYER_COLORS, REACTIONS,
  type ClientMsg, type FinaleAward, type PackId, type PartySettings, type RoomPlayer, type ServerMsg, type ShellState, type UiAction,
} from '../src/shared/protocol';
import { COUNTDOWN_SEC, GameRunner, STEP } from '../src/shared/runner';
import { createRng } from '../src/shared/rng';
import { offer } from '../src/shared/lineup';
import { awardPoints, lastGameFactor, makeTeams, publicSides, rankByScore, type RoundPoints } from '../src/shared/scoring';
import {
  allInChange, canPirate, dealMissions, drawKind, duelPoints, fitsGame, missionDone, schedule, WORTH,
  type Duel, type DuelChoice, type Mission, type PrivateNote, type RoundBonus, type SurpriseKind, type Twist, type TwistKind,
} from '../src/shared/surprises';
import type { GameLogic, GameMeta, GameResult, Pid, PlayerInfo } from '../src/shared/types';
import { ROSTER } from '../src/characters/roster';
import { cleanText } from '../src/content/family';
import { roundTitle, sideRank } from '../src/content/titles';
import { cleanName } from './names';
import { praise, type Outing } from './praise';

export interface Conn {
  id: number;
  send(data: string | Buffer): void;
  /** Bytes waiting in the socket; used to skip snapshots for slow screens. */
  backlog(): number;
  close(): void;
  pid: Pid | null;
  view: boolean;
  isTv: boolean;
  /** Next snapshot must be a full one. */
  needFull: boolean;
  /** When the last full snapshot went out: they are big, so there is a limit on how often one can be asked for. */
  fullAt: number;
  /** Epoch ms of the last message, pings included. The client pings every 2 s. */
  heardAt: number;
}

/** Everything in seconds. Tests run the same party with much shorter ones. */
export const TIMINGS = {
  /** Voting, and the short version when there is nothing to vote on. */
  guide: 16, guideShort: 3.2,
  /** Everybody but one has voted: that one gets this much longer. */
  oneMissing: 5,
  /** Time to enjoy which channel won. */
  reveal: PICK_CUES.total,
  /** Instructions wait for everyone to press ready, but not forever. */
  intro: 45, introAlone: 6,
  /** ... shorter for a game this room has played before, and nobody waits longer than this once most are ready. */
  introAgain: 20, mostReady: 15,
  /** From the moment the first one tries the game out. Whoever joins them for the first time has at least `practiceMore` left; once most people are ready, nobody has more than that. */
  practice: 120, practiceMore: 30,
  countdown: COUNTDOWN_SEC, opening: 1.2,
  results: 8.5, standings: 7,
  /** Standings late in a long party when nobody changed places. */
  standingsShort: 5,
  /** A real pause in long parties, and what "one more minute" adds. */
  breather: BREAK_SEC, breatherMore: 60,
  /** A surprise makes the results last as long as it takes to tell (resultSeconds in shared/night.ts), times this. */
  reveals: 1,
  /** Pirate broadcast: the hijacked picture instead of instructions. */
  pirate: 6.5,
  /** Split or Steal: time to talk each other into it, a beat of silence, and the outcome. */
  duel: 24, duelHush: 1.4, duelOutcome: DUEL_CUES.total,
  /** How long the golden antenna is there for the taking. */
  antenna: 6,
  /** The finale ignores presses this long: at the start, while the winner is up, and right after any other moment began. */
  deafStart: DEAF.start, deafWinner: DEAF.winner, deafMoment: DEAF.moment,
  /** Pause between the last vote / ready and moving on. */
  allVoted: 1.2, allReady: 0.7,
  /** A dropped player is played by a bot after this long, and loses the menus and the lobby seat after these. */
  dropToBot: 4, vipGrace: 6, lobbyDrop: 25,
  /** In a full party, somebody else may have the seat after this, if they ask for it. */
  abandoned: 120,
  /** A page that reloads is away for a second. Only after this may the seat be claimed from another device. */
  reclaim: 2,
  /** No ping for this long means the phone is locked or the laptop lid is shut, whatever the socket says. */
  quiet: 12,
};
export type RoomTimings = Record<keyof typeof TIMINGS, number>;

export interface RoomDeps {
  games: GameMeta[];
  loadLogic(id: string): Promise<GameLogic>;
  timings: RoomTimings;
  /** For tests and for trying one out: decides the surprise of a round instead of chance. */
  surprise?: (round: number) => SurpriseKind | null;
}

interface Seat extends RoomPlayer {
  token: string;
  conn: Conn | null;
  droppedAt: number;
  stats: Record<string, number>;
  lastReact: number;
  lastPhoto: number;
  /** For tonight's titles: wins and last places in a row, second places so far. */
  streak: { win: number; last: number; seconds: number };
  /** Tonight's games as they went for this seat, for the kind word at the end. */
  outings: Outing[];
  /** Bot that only makes up the numbers: first to go when a person wants in. */
  filler: boolean;
  /** A newcomer still choosing a name: whose place this was (null: it was made for them) and the game they joined during its instructions. */
  door: { was: Place | null; run: number } | null;
  /** Bot that finishes the running game for a newcomer who turned out to be somebody else. Gone after it. */
  passing: boolean;
  /** Somebody's seat, and they were not in it when the last game began (or were sent away). Cleared the moment they are back. */
  left: boolean;
}
type Place = Pick<Seat, 'bot' | 'name' | 'char' | 'filler' | 'passing' | 'stats' | 'outings' | 'token' | 'entered' | 'ready' | 'connected' | 'droppedAt' | 'left'>;

/** Screens show the action this much later than the server simulates it (interpolation buffer). */
const VIEW_LAG = 0.07;
const FULL_EVERY_MS = 250;
const SLOW_SCREEN_BYTES = 200_000;

export class Room {
  readonly code: string;
  readonly conns = new Set<Conn>();
  private seats: Seat[] = [];
  private phase: ShellState['phase'] = 'lobby';
  private phaseId = 1;
  private startedAt = Date.now();
  private endsAt: number | null = null;
  /** Whose phone runs the menus right now, and whose job it really is: somebody stands in while that person's phone sleeps. */
  private vip: Pid | null = null;
  private owner: Pid | null = null;
  private settings: PartySettings = structuredClone(DEFAULT_SETTINGS);
  private round = 0;
  private rounds = 0;
  private played: string[] = [];
  private soloCount: Record<Pid, number> = {};
  private paused: ShellState['paused'] = null;
  private pausedAt = 0;
  private guide: ShellState['guide'];
  private game: ShellState['game'];
  private results: ShellState['results'];
  private finale: ShellState['finale'];
  /** Surprises: the rounds that get one, the kinds still to come, the one waiting for its game, and who knows what. */
  private twists = new Set<number>();
  private kinds: SurpriseKind[] = [];
  private pending: SurpriseKind | null = null;
  private lastKind: SurpriseKind | null = null;
  private twist: Twist | undefined;
  private duel: Duel | undefined;
  private missions: Record<Pid, Mission> = {};
  private bets: Record<Pid, 'safe' | 'all'> = {};
  private choices: Record<Pid, DuelChoice> = {};
  private duelled: Pid[] = [];
  private antenna = { at: 0, ends: 0, bot: 0 };
  private titlesUsed = new Set<string>();
  private album: (string | undefined)[] = [];
  private albumFrom: Conn | null = null;
  private dirty = true;
  private runner: GameRunner | null = null;
  private encoder = new DeltaEncoder();
  /**
   * What happened in the game since the last picture. It travels with the next one: screens show both only when their clock, which runs
   * more than one picture behind, gets there, and a packet for each would weigh more than what is in it.
   */
  private events: ServerMsg[] = [];
  /** How the running game ended. A screen that comes on during the last seconds reads everything else off the state, but views stage their winner when they hear this. */
  private ending: ServerMsg | null = null;
  private runId = 0;
  private snapN = 0;
  private snapWait = 0;
  private acc = 0;
  /** The coming game being tried out, see ShellState.practice, and when the instructions would have ended without that. */
  private practice: (NonNullable<ShellState['practice']> & { seed: number }) | undefined;
  private introEnds = 0;
  /** Who has tried it out already: only the first time buys more time, or one prankster could keep everybody waiting. */
  private tried = new Set<Pid>();
  /** Somebody who was not ready has tried it, and with that everybody got the long time. */
  private granted = false;
  private rng = createRng(randomInt(2 ** 31));
  private freePlay = false;
  private loading = false;
  /** Games that crashed in this room, and games the party quit: neither is offered again (the latter: until the next party). */
  private broken = new Set<string>();
  private skipped = new Set<string>();
  /** Games that have stood in a vote in this room. The others come first. */
  private offered = new Set<string>();
  /** Everything this room has played, over several parties, so the second party feels new. */
  private history = new Set<string>();
  /** Seats given up in the lobby, by token: a phone that was locked for a minute gets its character back. */
  private gone = new Map<string, Pick<Seat, 'name' | 'char' | 'slot' | 'entered'>>();
  /** Keys of seats that somebody took back on another device, and whose seat it was. */
  private moved = new Map<string, Pid>();
  private readonly metas: Map<string, GameMeta>;
  private lastBeat = 0;
  private flushedAt = 0;
  /** Set by the clock in app.ts. */
  nextBeat = 0;
  emptySince = Date.now();
  /** Last time a person did something; idle rooms are closed by the clock in app.ts. */
  lastTouch = Date.now();
  closed = false;
  /** Development: every round but the first gets this surprise. Set through /api/dev/surprise, which only the dev server has. */
  force: SurpriseKind | null = null;
  /** A minigame is running and needs the 60 Hz clock. */
  get busy() { return this.runner !== null && !this.paused; }

  constructor(code: string, private readonly deps: RoomDeps) {
    this.code = code;
    this.metas = new Map(deps.games.map((g) => [g.id, g]));
  }

  /* ------------------------------------------------------------- connections */

  get humans() { return this.seats.filter((s) => !s.bot); }
  get people() { let n = 0; for (const s of this.seats) if (!s.bot && s.connected) n++; return n; }
  private get t() { return this.deps.timings; }
  /** The "more time" setting. */
  private get patience() { return this.settings.moreTime ? 1.5 : 1; }
  /** Party time: stands still while paused, so every deadline set during a pause still has its full length afterwards. */
  private clock() { return this.paused ? this.pausedAt : Date.now(); }

  attach(conn: Conn, msg: Extract<ClientMsg, { t: 'hello' | 'create' }>) {
    if (msg.t === 'hello' && msg.as === 'player' && msg.token && this.moved.has(msg.token)) {
      // The old phone has power again. Letting it in as somebody new would put a stranger on the TV.
      this.sendTo(conn, { t: 'error', code: 'moved', text: this.movedText(this.moved.get(msg.token)!) });
      conn.close();
      return;
    }
    this.conns.add(conn);
    this.lastTouch = Date.now();
    conn.view = msg.view;
    conn.isTv = msg.t === 'create' || msg.as === 'tv';
    conn.needFull = true;
    let seat: Seat | undefined, full = false;
    if (msg.t === 'hello' && msg.token) {
      seat = this.seats.find((s) => s.token === msg.token && !s.bot);
      // Tabs of one browser share their stored seat. A shared screen may pick up its own seat again, but never
      // takes one from under a player who is holding it in another window.
      if (seat && conn.isTv && seat.conn && !seat.conn.isTv && seat.connected) seat = undefined;
    }
    if (!seat && msg.t === 'hello' && msg.as === 'player') {
      seat = this.takeSeat(msg.token);
      full = !seat;
    }
    if (seat) this.bind(seat, conn);
    this.welcome(conn, seat);
    // A full room still gets to watch.
    if (full) this.sayFull(conn);
  }

  private sayFull(conn: Conn) { this.sendTo(conn, { t: 'error', code: 'full', text: 'This party is full (8 players). You can still watch.' }); }

  private welcome(conn: Conn, seat: Seat | undefined) {
    this.sendTo(conn, { t: 'welcome', code: this.code, you: seat?.id ?? null, token: seat?.token ?? null, now: Date.now() });
    this.sendTo(conn, { t: 'shell', s: this.shell() });
    if (seat) this.sendTo(conn, { t: 'note', n: this.noteFor(seat.id) });
    if (seat && this.runner) this.sendTo(conn, { t: 'ctl', spec: this.runner.specs.get(seat.id) ?? null, time: this.runner.time });
  }

  private bind(seat: Seat, conn: Conn, why: ServerMsg = { t: 'error', code: 'tab', text: 'You opened the party on another tab.' }) {
    const old = seat.conn;
    if (old && old !== conn) this.unseat(old, why);
    seat.conn = conn; conn.pid = seat.id;
    this.present(seat);
  }

  /** The device keeps its picture if it is a shared screen; a phone is told why and hung up on. */
  private unseat(conn: Conn, why: ServerMsg) {
    conn.pid = null;
    if (conn.isTv) this.welcome(conn, undefined); else { this.sendTo(conn, why); conn.close(); }
  }

  private present(seat: Seat) {
    seat.connected = true; seat.droppedAt = 0;
    // Back before the winner is called: then they are in it again.
    if (seat.left && !seat.door) { seat.left = false; if (this.finale && this.finale.bye === null && this.sinceStart() < cues(this.finale).podium) Object.assign(this.finale, this.finalTable()); }
    // Somebody who is still choosing a hat cannot see the game yet, so the computer plays on until they are in.
    if (this.plays(seat)) this.runner?.setAuto(seat.id, false);
    this.electVip();
    this.dirty = true;
  }

  /** Whether this person is at the controls of what is running, and not the computer. */
  private plays(seat: Seat) { return !seat.bot && seat.connected && seat.entered && (!this.practice || this.practice.pids.includes(seat.id)); }

  private absent(seat: Seat, since: number) {
    seat.connected = false; seat.droppedAt = since;
    // The person everyone was waiting for may be the one who left.
    if (this.guide && !this.guide.picked && this.guide.chooser === seat.id) this.guide.chooser = null;
    this.electVip();
    this.hurry();
    this.dirty = true;
  }

  /** Any sign of life, pings included. Wakes a seat that had gone quiet without its socket closing. */
  hear(conn: Conn) {
    if (!conn.pid) return;
    const seat = this.seats.find((s) => s.conn === conn);
    if (seat && !seat.connected) { this.lastTouch = Date.now(); this.present(seat); }
  }

  detach(conn: Conn) {
    this.conns.delete(conn);
    const seat = this.seats.find((s) => s.conn === conn);
    if (seat) { seat.conn = null; if (seat.connected) this.absent(seat, Date.now()); }
    if (this.conns.size === 0) {
      this.emptySince = Date.now();
      // The clock skips empty rooms. Freeze, or every deadline would have passed when somebody comes back.
      if (this.phase !== 'lobby' && !this.paused) this.pause('noscreen', '');
    }
  }

  /**
   * The menus belong to one connected person: the first to join, for as long as they keep their seat. A short absence (page
   * reload, tunnel) changes nothing; after a longer one somebody stands in until they are back. A stranger who gets a seat in the middle of
   * the party does not get the menus with it: while they are at the door, the job goes to whoever has been doing it.
   */
  private electVip() {
    const inside = this.humans.filter((s) => this.phase === 'lobby' || !s.door), person = (id: Pid | null) => inside.find((s) => s.id === id);
    const first = inside.find((s) => s.connected) ?? this.humans.find((s) => s.connected);
    const owner = person(this.owner) ?? person(this.vip) ?? first, cur = person(this.vip);
    this.owner = owner?.id ?? null;
    const next = owner && (owner.connected || Date.now() - owner.droppedAt < this.t.vipGrace * 1000) ? owner.id
      : cur?.connected ? cur.id : first?.id ?? cur?.id ?? null;
    if (next !== this.vip) { this.vip = next; this.dirty = true; }
  }

  /**
   * A place for a newcomer, or undefined when all eight belong to people who are here or may still come back. Whoever left on purpose has
   * given their seat up; one that has only been empty for long goes to somebody who `asks`, not to every page that happens to be opened.
   */
  private takeSeat(token?: string, asks = false): Seat | undefined {
    if (this.phase === 'lobby') {
      const old = token ? this.gone.get(token) : undefined;
      if (this.seats.length >= MAX_PLAYERS && !this.dropOneBot()) return undefined;
      const seat = this.addSeat(false);
      if (!old) seat.door = { was: null, run: 0 };
      if (old && token) {
        this.gone.delete(token);
        seat.token = token; seat.name = old.name; seat.entered = old.entered;
        if (!this.seats.some((s) => s !== seat && s.char === old.char)) seat.char = old.char;
        if (!this.seats.some((s) => s !== seat && s.slot === old.slot)) { seat.slot = old.slot; this.paintSeat(seat); this.seats.sort((a, b) => a.slot - b.slot); }
      }
      return seat;
    }
    // Mid-party a newcomer takes over the worst-placed bot: they are in the running game at once, controller and all.
    let seat: Seat | undefined = this.seats.filter((s) => s.bot).sort((a, b) => a.score - b.score)[0];
    if (!seat && this.seats.length >= MAX_PLAYERS) seat = this.seats.find((s) => !s.connected && !s.door && (s.droppedAt === LEFT || (asks && Date.now() - s.droppedAt > this.t.abandoned * 1000)));
    if (seat) {
      const { bot, name, char, filler, passing, stats, outings, token, entered, ready, connected, droppedAt, left } = seat;
      seat.door = { was: { bot, name, char, filler, passing, stats, outings, token, entered, ready, connected, droppedAt, left }, run: 0 };
      seat.bot = false; seat.filler = false; seat.passing = false; seat.left = false; seat.token = newToken(); seat.stats = {}; seat.outings = [];
      this.runner?.setAuto(seat.id, true); // see present()
    } else {
      if (this.seats.length >= MAX_PLAYERS) return undefined;
      seat = this.addSeat(false);
      seat.door = { was: null, run: 0 };
      if (this.phase === 'intro' && this.enlist(seat.id)) { seat.door.run = this.game!.run; if (this.practice) this.rehearse(this.practice.pids); }
    }
    // The character's own name until they have typed one: that is who the TV shows anyway.
    seat.name = botName(seat.char); seat.entered = false; seat.ready = false;
    return seat;
  }

  /**
   * Back without the old phone: empty battery, borrowed phone, private tab. They point at their seat and get it with a new key; the old one
   * is void. Only from the door, only while nobody holds the seat, first come first served. The TV says who is back, so everybody notices.
   */
  private claim(conn: Conn, mine: Seat | undefined, pid: Pid) {
    if (mine && !mine.door) return;
    const seat = this.seats.find((s) => s.id === pid);
    if (!seat || seat.bot || seat.connected || seat.door || !seat.entered || Date.now() - seat.droppedAt < this.t.reclaim * 1000) {
      this.sendTo(conn, { t: 'error', code: 'taken', text: !seat || seat.bot || seat.door ? 'That seat is gone.' : seat.connected ? `Somebody is playing as ${seat.name} right now.` : 'Not so fast. Try again in a second.' });
      return;
    }
    if (mine) this.release(mine);
    this.moved.set(seat.token, seat.id);
    if (this.moved.size > 32) this.moved.delete(this.moved.keys().next().value!);
    seat.token = newToken();
    // A phone that fell asleep may still be on the line.
    this.bind(seat, conn, { t: 'error', code: 'moved', text: this.movedText(seat.id) });
    this.welcome(conn, seat);
  }

  private movedText(id: Pid) { return `${this.seats.find((s) => s.id === id)?.name || 'Your character'} is playing on another device now.`; }

  /** A newcomer turned round at the door. Whoever had the place gets it back; one that was made for them goes again. */
  private release(seat: Seat) {
    const { was, run } = seat.door!, g = this.game;
    if (seat.conn) { seat.conn.pid = null; seat.conn = null; }
    seat.door = null;
    if (this.guide) { delete this.guide.votes[seat.id]; if (this.guide.chooser === seat.id && !this.guide.picked) this.guide.chooser = null; }
    const plays = !!g?.teams.some((t) => t.includes(seat.id)) || !!this.duel?.pids.includes(seat.id) || !!this.finale?.order.includes(seat.id);
    if (was) {
      const taken = this.seats.some((s) => s !== seat && s.char === was.char), { char } = seat;
      Object.assign(seat, was);
      if (taken) { seat.char = char; if (seat.bot) seat.name = botName(char); }
      this.runner?.setAuto(seat.id, true);
    } else if (this.phase === 'intro' && g && run === g.run) {
      g.teams = g.teams.map((t) => t.filter((id) => id !== seat.id)).filter((t) => t.length);
      this.removeSeat(seat);
      const pids = this.practice?.pids.filter((id) => id !== seat.id);
      if (pids?.length) this.rehearse(pids); else if (pids) this.stopGame();
    } else if (plays) {
      seat.bot = seat.filler = seat.passing = seat.entered = seat.ready = seat.connected = true; seat.token = ''; seat.name = botName(seat.char); seat.droppedAt = 0;
      this.runner?.setAuto(seat.id, true);
    } else this.removeSeat(seat);
    if (!this.finale) this.rankSeats(); // they may have stood at the door for some games, and been in somebody's way in the table
    this.electVip();
    this.hurry();
    this.dirty = true;
  }

  /** Called between two games. */
  private dropPassing() { if (this.seats.some((s) => s.passing)) { this.seats = this.seats.filter((s) => !s.passing); this.rankSeats(); } }

  /** Somebody joined while the instructions were up: there is still time to put them in a team. */
  private enlist(pid: Pid): boolean {
    const g = this.game, meta = g && this.metas.get(g.id);
    if (!g || !meta || this.seats.length > (meta.maxPlayers ?? MAX_PLAYERS)) return false;
    if (meta.mode === 'ffa') g.teams.push([pid]);
    else if (meta.mode === 'coop') g.teams[0]!.push(pid);
    else if (meta.mode === '1vAll') g.teams[1]!.push(pid);
    else g.teams[g.teams[0]!.length <= g.teams[1]!.length ? 0 : 1]!.push(pid);
    return true;
  }

  private paintSeat(seat: Seat) { const c = PLAYER_COLORS[seat.slot]!; seat.color = c.color; seat.shape = c.shape; }

  private addSeat(bot: boolean, filler = false): Seat {
    const slots = new Set(this.seats.map((s) => s.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    const usedChars = new Set(this.seats.map((s) => s.char));
    const char = this.rng.pick(ROSTER.filter((c) => !usedChars.has(c.id)));
    const colors = PLAYER_COLORS[slot]!;
    // In with as many points as whoever is last, and in that place: a newcomer has not fallen from the top.
    const lowest = this.seats.length ? Math.min(...this.seats.map((s) => s.score)) : 0;
    const place = this.phase === 'lobby' ? 1 : 1 + this.seats.filter((s) => s.score > lowest).length;
    const seat: Seat = {
      id: `p${randomBytes(4).toString('hex')}`, token: bot ? '' : newToken(),
      name: bot ? botName(char.id) : '', char: char.id, color: colors.color, shape: colors.shape, slot, bot, filler, door: null, passing: false, left: false,
      connected: true, entered: bot, ready: bot, score: this.phase === 'lobby' ? 0 : lowest, wins: 0, rank: place, prevRank: place, gained: 0,
      conn: null, droppedAt: 0, stats: {}, outings: [], lastReact: 0, lastPhoto: 0, streak: { win: 0, last: 0, seconds: 0 },
    };
    this.seats.push(seat);
    this.seats.sort((a, b) => a.slot - b.slot);
    this.dirty = true;
    return seat;
  }

  private dropOneBot(): boolean {
    const i = this.phase === 'lobby' ? this.seats.findLastIndex((s) => s.bot) : -1;
    if (i < 0) return false;
    this.seats.splice(i, 1);
    this.dirty = true;
    return true;
  }

  private removeSeat(seat: Seat) {
    this.seats = this.seats.filter((s) => s !== seat);
    if (seat.conn) { seat.conn.pid = null; seat.conn = null; }
    if (this.vip === seat.id) this.vip = null;
    if (this.owner === seat.id) this.owner = null;
    this.electVip();
    this.dirty = true;
  }

  /** Their place went to sleep and is gone. A screen goes on watching; a phone is hung up on, and asks again by itself when it wakes up. */
  private hangUp(conn: Conn | null) { if (conn?.isTv) this.welcome(conn, undefined); else conn?.close(); }

  /** Lobby seat of somebody who wandered off. Their place is free, but who they were is remembered. */
  private expireSeat(seat: Seat) {
    this.gone.set(seat.token, { name: seat.name, char: seat.char, slot: seat.slot, entered: seat.entered });
    if (this.gone.size > 16) this.gone.delete(this.gone.keys().next().value!);
    const { conn } = seat;
    this.removeSeat(seat);
    this.hangUp(conn);
  }

  /* ------------------------------------------------------------- messages */

  onMessage(conn: Conn, msg: ClientMsg) {
    this.lastTouch = Date.now();
    const seat = conn.pid ? this.seats.find((s) => s.id === conn.pid) : undefined;
    switch (msg.t) {
      case 'p': {
        // Also while paused: a stick let go during a pause must not still be pushed when the game goes on.
        if (seat && this.runner && this.plays(seat)) this.runner.input(seat.id, msg.x, msg.y, msg.b, this.gameTimeAt(msg.at));
        return;
      }
      case 'act':
        if (seat && this.runner && !this.paused && this.plays(seat)) this.runner.action(seat.id, msg.act);
        return;
      case 'view':
        conn.view = !!msg.on; conn.needFull = true;
        return;
      case 'sit': {
        if (seat) return;
        const s = this.takeSeat(undefined, true);
        if (!s) { this.sayFull(conn); return; }
        this.bind(s, conn);
        this.welcome(conn, s);
        return;
      }
      case 'claim': this.claim(conn, seat, msg.pid); return;
      case 'photo': this.takePhoto(conn, msg); return;
      case 'ui':
        this.onUi(conn, seat, msg.u);
        // Menus run on the slow clock; answer taps right away, but let a burst of them share one update.
        if (Date.now() - this.flushedAt > 40) this.flush();
    }
  }

  private gameTimeAt(serverMs: number): number {
    const age = serverMs ? Math.min(0.25, Math.max(0, (Date.now() - serverMs) / 1000)) : 0;
    return (this.runner?.time ?? 0) - age - VIEW_LAG;
  }

  private onUi(conn: Conn, seat: Seat | undefined, u: UiAction) {
    // Menus can be driven by the VIP's phone or by the shared screen itself.
    const boss = conn.isTv || (!!seat && seat.id === this.vip);
    switch (u.a) {
      case 'profile': {
        if (!seat) return;
        if (typeof u.name === 'string') seat.name = cleanName(u.name, NAME_MAX, this.settings.family);
        if (typeof u.char === 'string' && ROSTER.some((c) => c.id === u.char)) {
          const holder = this.seats.find((s) => s.char === u.char && s !== seat);
          if (!holder) seat.char = u.char;
          else if (holder.bot) { holder.char = seat.char; holder.name = botName(holder.char); seat.char = u.char; }
        }
        if (u.done) {
          // Nobody is stopped at the door over a name: an empty one, or one made of emoji, becomes the character's.
          seat.name ||= botName(seat.char);
          if (!seat.entered) { seat.entered = true; seat.door = null; if (this.plays(seat)) this.runner?.setAuto(seat.id, false); this.electVip(); }
        }
        this.dirty = true;
        return;
      }
      case 'settings': {
        const { calm, moreTime } = u.patch ?? {};
        // Anybody may ask for a calmer picture: whoever needs it should not have to say so out loud. Only the host can undo it.
        if (!boss) { if (seat && calm === true && !this.settings.calm) { this.settings = mergeSettings(this.settings, { calm }); this.dirty = true; } return; }
        // The picture and the time to read can be made easier at any moment; everything else is settled in the lobby.
        this.settings = mergeSettings(this.settings, this.phase === 'lobby' ? u.patch : { calm, moreTime }); this.dirty = true;
        return;
      }
      case 'addBot': if (boss && this.phase === 'lobby' && this.seats.length < MAX_PLAYERS) this.addSeat(true); return;
      case 'removeBot': if (boss && this.phase === 'lobby') this.dropOneBot(); return;
      case 'kick': {
        const target = this.seats.find((s) => s.id === u.pid);
        if (!boss || !target || target === seat) return;
        const conn = target.conn;
        if (this.phase === 'lobby') this.removeSeat(target);
        else if (target.door) this.release(target);
        else if (!target.bot) {
          this.stopTrying(target);
          // The seat plays on as a bot under a bot's name: the old one may be the reason for the kick.
          target.bot = true; target.left = true; target.token = ''; target.conn = null; target.name = botName(target.char); target.entered = true; target.ready = true;
          if (this.guide) delete this.guide.votes[target.id];
          this.absent(target, 0);
          target.connected = true;
          this.runner?.setAuto(target.id, true);
        }
        if (conn) this.unseat(conn, { t: 'error', code: 'kicked', text: 'The host removed you from the party.' });
        return;
      }
      case 'start': if (boss && this.phase === 'lobby') this.startParty(); return;
      case 'playGame': {
        const meta = this.metas.get(u.id);
        if (!boss || !meta || (this.phase !== 'lobby' && this.phase !== 'finale')) return;
        const max = meta.maxPlayers ?? MAX_PLAYERS;
        if (this.seats.filter((s) => !s.filler).length > max) this.sendTo(conn, { t: 'error', code: 'bad', text: `That one is for up to ${max} players. Pick another.` });
        else this.startFree(meta);
        return;
      }
      case 'vote': {
        const g = this.guide;
        if (this.phase !== 'guide' || !g || g.picked || !g.options.includes(u.id)) return;
        if (g.chooser) { if (seat?.id === g.chooser || conn.isTv) this.pickGame(u.id); return; }
        if (!seat || this.settings.pick === 'shuffle') return;
        g.votes[seat.id] = u.id; this.dirty = true;
        this.hurry();
        return;
      }
      case 'ready':
        if (!seat || this.phase !== 'intro' || this.twist?.k === 'pirate') return;
        if (this.twist?.k === 'allin' && !this.bets[seat.id]) this.bet(seat, 'safe');
        seat.ready = true; this.dirty = true; this.hurry();
        return;
      case 'practice':
        // Of a pirate broadcast nobody may know more than that it is one.
        if (!seat?.entered || this.paused || this.phase !== 'intro' || this.twist?.k === 'pirate' || !this.game?.teams.some((t) => t.includes(seat.id))) return;
        if (u.on) this.tryOut(seat); else this.stopTrying(seat);
        return;
      case 'bet': {
        if (!seat || this.phase !== 'intro' || this.twist?.k !== 'allin' || (u.v !== 'safe' && u.v !== 'all')) return;
        this.bet(seat, u.v);
        seat.ready = true; this.hurry();
        return;
      }
      case 'grab': if (seat && !this.paused) this.grab(seat.id); return;
      case 'duel': {
        if (!seat || this.phase !== 'duel' || !this.duel || this.duel.outcome || !this.duel.pids.includes(seat.id) || (u.v !== 'split' && u.v !== 'steal')) return;
        this.choose(seat.id, u.v);
        return;
      }
      case 'photo': {
        const data = Number.isInteger(u.i) ? this.album[u.i] : undefined;
        if (!data || !seat || Date.now() - seat.lastPhoto < 100) return;
        seat.lastPhoto = Date.now();
        this.sendTo(conn, { t: 'photo', i: u.i, data });
        return;
      }
      case 'skip':
        if (!boss || this.paused) return;
        if (this.finale) this.skipFinale(u.all === true); else if (this.endsAt !== null) { this.endsAt = Date.now(); this.dirty = true; }
        return;
      case 'more': if (boss && !this.paused && this.phase === 'break' && this.endsAt !== null) { this.endsAt = Math.min(this.endsAt + this.t.breatherMore * 1000, this.clock() + 600_000); this.dirty = true; } return;
      case 'pause': if (boss && !this.paused && this.phase !== 'lobby' && this.phase !== 'finale') this.pause('vip', seat?.name || 'the TV'); return;
      case 'resume': if (boss) this.resume(); return;
      case 'quitGame': {
        if (!boss || !this.game || (this.phase !== 'play' && this.phase !== 'intro')) return;
        this.resume();
        this.skipped.add(this.game.id);
        this.replayRound();
        return;
      }
      case 'endParty': {
        if (!boss || this.phase === 'lobby') return;
        this.resume(); this.stopGame();
        if (this.freePlay || this.phase === 'finale' || !this.played.length) this.toLobby(); else this.toFinale();
        return;
      }
      case 'again': if (boss && this.phase === 'finale') this.toLobby(); return;
      case 'goodnight': {
        const f = this.finale, t = this.sinceStart();
        // Offered with the final table, and not before.
        if (boss && !this.paused && f?.bye === null && t >= cues(f).table) { f.bye = t; this.dirty = true; }
        return;
      }
      case 'react': {
        if (!seat || !(REACTIONS as readonly string[]).includes(u.emoji) || Date.now() - seat.lastReact < 350) return;
        seat.lastReact = Date.now();
        this.toViews({ t: 'react', pid: seat.id, emoji: u.emoji });
        return;
      }
      case 'leave': {
        if (!seat) return;
        if (this.phase === 'lobby') this.removeSeat(seat);
        else if (seat.door) this.release(seat);
        else { this.stopTrying(seat); seat.conn = null; conn.pid = null; this.absent(seat, LEFT); } // a bot plays on for them from now
        if (conn.isTv) this.welcome(conn, undefined);
        return;
      }
    }
  }

  /** Everyone who is here has answered: do not make them wait for the clock, or for a newcomer still choosing a hat. */
  private hurry() {
    const here = this.humans.filter((s) => s.connected && s.entered);
    if (!here.length) return;
    const cut = (sec: number) => { const at = this.clock() + sec * 1000; if (at < (this.endsAt ?? Infinity)) { this.endsAt = at; this.dirty = true; } };
    const patient = (sec: number) => sec * this.patience;
    const g = this.guide;
    if (this.phase === 'guide' && g && !g.picked && !g.chooser && here.every((s) => g.votes[s.id])) cut(this.t.allVoted);
    else if (this.phase === 'guide' && g && !g.picked && !g.chooser && here.length >= 3 && here.filter((s) => !g.votes[s.id]).length === 1) cut(patient(this.t.oneMissing));
    else if (this.phase === 'intro' && here.every((s) => s.ready)) cut(this.t.allReady);
    else if (this.phase === 'intro' && here.filter((s) => s.ready).length > here.length / 2) cut(patient(this.practice ? this.t.practiceMore : this.t.mostReady));
    // Whoever wanted to practise is done: back to the time everybody had for reading.
    else if (this.phase === 'intro' && this.tried.size && !this.trying(false)) cut(Math.max(patient(this.t.mostReady), (this.introEnds - this.clock()) / 1000));
    else if (this.phase === 'duel' && this.duel && !this.duel.outcome && this.duel.pids.every((id) => this.duel!.decided.includes(id) || !here.some((s) => s.id === id))) cut(this.t.duelHush);
  }

  /* ------------------------------------------------------------- phases */

  private go(phase: ShellState['phase'], seconds: number | null) {
    this.phase = phase; this.phaseId++; this.startedAt = this.clock();
    this.endsAt = seconds === null ? null : this.startedAt + seconds * 1000;
    this.dirty = true;
  }

  private fillSeats(want = MIN_PLAYERS) {
    for (const s of this.humans) { s.name ||= botName(s.char); s.entered = true; s.door = null; } // also somebody who had just cleared the field to type another name
    while (this.seats.length < Math.min(want, MAX_PLAYERS)) this.addSeat(true, true);
  }

  private resetScores() {
    for (const s of this.seats) { s.score = 0; s.wins = 0; s.rank = 1; s.prevRank = 1; s.gained = 0; s.stats = {}; s.outings = []; s.streak = { win: 0, last: 0, seconds: 0 }; s.left = false; }
    this.guide = undefined; this.game = undefined; this.results = undefined; this.finale = undefined; this.duel = undefined;
    this.twists.clear(); this.kinds = []; this.pending = null; this.lastKind = null; this.duelled = []; this.titlesUsed.clear(); this.album = []; this.albumFrom = null;
    this.clearTwist();
  }

  private startParty() {
    if (!this.seats.length) return;
    this.fillSeats();
    this.resetScores();
    if (this.settings.mode === 'free') { this.startFree(this.metas.get(this.lineup()[0]!)!); return; }
    this.freePlay = false;
    this.round = 0; this.rounds = this.settings.rounds; this.played = []; this.soloCount = {}; this.skipped.clear();
    this.twists = schedule(this.rounds, this.settings.surprises, this.rng);
    this.toGuide();
  }

  private startFree(meta: GameMeta) {
    while (this.seats.length > (meta.maxPlayers ?? MAX_PLAYERS) && this.seats.some((s) => s.filler)) this.seats.splice(this.seats.findLastIndex((s) => s.filler), 1);
    this.fillSeats(Math.max(MIN_PLAYERS, meta.minPlayers ?? 0));
    this.resetScores();
    this.freePlay = true; this.round = 1; this.rounds = 1;
    this.toIntro(meta.id);
  }

  /** The round did not count (quit, or the game broke): offer something else instead. */
  private replayRound() {
    this.stopGame();
    if (this.freePlay) { this.toLobby(); return; }
    this.round--;
    this.toGuide();
  }

  private pool(): GameMeta[] {
    const n = this.seats.length, all = this.deps.games;
    const whole = all.filter((g) => !this.broken.has(g.id) && !this.skipped.has(g.id));
    const fits = (whole.length ? whole : all).filter((g) => n >= (g.minPlayers ?? MIN_PLAYERS) && n <= (g.maxPlayers ?? MAX_PLAYERS));
    const cats = new Set((Object.keys(PACKS) as PackId[]).filter((p) => this.settings.packs[p]).flatMap((p) => PACKS[p].categories as readonly string[]));
    const wanted = fits.filter((g) => cats.has(g.category));
    const recent = this.played.slice(-6);
    // The first list with a real choice in it, giving up the least important wish first.
    const wishes = [wanted.filter((g) => !this.played.includes(g.id)), wanted.filter((g) => !recent.includes(g.id)), wanted, fits];
    return wishes.find((l) => l.length >= 3) ?? wishes.find((l) => l.length) ?? all;
  }

  /** Three options for the vote. What may follow what: shared/lineup.ts. */
  private lineup(): string[] {
    const played = this.played.map((id) => this.metas.get(id)).filter((g): g is GameMeta => !!g);
    const three = offer(this.pool(), { round: this.round, rounds: this.rounds, played, seen: this.history, offered: this.offered }, this.rng).map((g) => g.id);
    for (const id of three) this.offered.add(id);
    return three;
  }

  private toGuide() {
    this.stopGame();
    this.dropPassing();
    this.round++;
    this.results = undefined; this.game = undefined;
    this.clearTwist();
    if (this.comesUp() === 'duel') { this.toDuel(); return; }
    this.openGuide();
  }

  private openGuide() {
    this.duel = undefined;
    const options = this.lineup();
    const connected = this.humans.filter((s) => s.connected && s.entered);
    // "vip" mode: the player in last place picks the channel – a small catch-up perk.
    const last = connected.slice().sort((a, b) => a.score - b.score || a.slot - b.slot)[0];
    this.guide = { options, votes: {}, picked: null, chooser: this.settings.pick === 'vip' ? last?.id ?? null : null };
    this.go('guide', this.settings.pick === 'shuffle' || !connected.length ? this.t.guideShort : this.t.guide * this.patience);
  }

  private settleGuide() {
    const g = this.guide!;
    if (g.picked) { this.toIntro(g.picked); return; }
    this.pickGame(this.rng.pick(tally(g).top));
  }

  private pickGame(id: string) {
    this.guide!.picked = id;
    this.endsAt = this.clock() + this.t.reveal * 1000;
    this.dirty = true;
  }

  private toIntro(voted: string) {
    const id = this.arrange(voted), meta = this.metas.get(id)!;
    // Somebody still at the door of a seat made for them joins like one who arrives now: last, and without a trace if they turn round.
    const late = this.seats.filter((s) => s.door && !s.door.was), ids = this.seats.filter((s) => !late.includes(s)).map((s) => s.id);
    const scores = Object.fromEntries(this.seats.map((s) => [s.id, s.score]));
    const { teams, solo } = makeTeams(meta.mode, ids, this.rng, this.soloCount, scores);
    this.game = { id, teams, solo, seed: this.rng.int(1, 2 ** 31 - 2), run: ++this.runId, goAt: null };
    for (const s of this.seats) s.ready = s.bot;
    this.tried.clear(); this.granted = false;
    this.dealSecrets(meta);
    for (const s of late) if (this.enlist(s.id)) s.door!.run = this.game.run;
    this.go('intro', this.twist?.k === 'pirate' ? this.t.pirate : this.people ? (this.history.has(id) ? this.t.introAgain : this.t.intro) * this.patience : this.t.introAlone);
    this.introEnds = this.endsAt!;
    this.sendNotes();
    // Warm the code up while people read, so the first round of a game does not start with a hiccup. And see which keys it will hand out.
    const game = this.game;
    this.deps.loadLogic(id).then((logic) => {
      if (this.closed || this.game !== game || this.phase !== 'intro') return;
      const keys = gameKeys({ meta, logic, players: this.infoOf(game), teams, solo, seed: game.seed });
      if (keys) { game.keys = keys; this.dirty = true; }
    }).catch(() => { /* reported when it is needed */ });
  }

  /** The seats of a game, as the game sees them. */
  private infoOf(game: { teams: Pid[][] }): PlayerInfo[] {
    const playing = new Set(game.teams.flat());
    return this.seats.filter((s) => playing.has(s.id))
      .map((s) => ({ id: s.id, name: s.name || botName(s.char), char: s.char, color: s.color, shape: s.shape, slot: s.slot, bot: !this.plays(s) }));
  }

  private async toPlay() {
    if (this.loading) return;
    const game = this.game!;
    const meta = this.metas.get(game.id)!;
    this.loading = true;
    try {
      const logic = await this.deps.loadLogic(game.id);
      // Loading takes a moment, and in that moment people quit, leave and end parties.
      if (this.closed || this.game !== game || this.phase !== 'intro') return;
      this.stopGame(); // it may still be tried out
      this.launch(meta, logic, game, this.tried.size ? 'show' : undefined);
      // Somewhere in the middle, when everybody is busy.
      this.antenna = { at: this.twist?.k === 'antenna' ? meta.duration * this.rng.range(0.3, 0.6) : Infinity, ends: 0, bot: 0 };
      for (const s of this.seats) for (const who of [s, s.door?.was]) if (who && !who.bot) who.left = !who.connected;
      game.goAt = this.clock() + (meta.countdown === false ? this.t.opening : this.t.countdown) * 1000;
      this.go('play', null);
    } catch (err) {
      if (this.closed || this.game !== game) return;
      this.scrapGame(err);
    } finally { this.loading = false; }
  }

  /** A run of the coming game: the one that counts, or one to practise. Whatever was left of another run is forgotten. */
  private launch(meta: GameMeta, logic: GameLogic, cast: { teams: Pid[][]; solo: Pid | null; seed: number; run: number }, part?: 'practice' | 'show') {
    const send = (pid: Pid, m: ServerMsg) => { const c = this.seats.find((s) => s.id === pid)?.conn; if (c) this.sendTo(c, m); };
    this.encoder = new DeltaEncoder(meta.view === '2d'); this.events = []; this.ending = null; this.snapN = 0; this.snapWait = 0; this.acc = 0;
    let runner: GameRunner | null = null, faults = 0;
    runner = new GameRunner({
      meta, logic, players: this.infoOf(cast), teams: cast.teams, solo: cast.solo, seed: cast.seed, stock: part && { part, by: this.game!.seed },
      clean: (text) => cleanText(text, this.settings.family), patience: this.patience,
      hooks: {
        control: (pid, spec) => send(pid, { t: 'ctl', spec, time: runner?.time ?? 0 }),
        event: (ev) => {
          const m: ServerMsg = { t: 'ev', g: cast.run, time: runner?.time ?? 0, ev };
          this.events.push(m);
          if (ev.e === 'fx' && ev.name === 'finish') this.ending = m;
        },
        buzz: (pid, p) => { if (!this.practice || this.practice.pids.includes(pid)) send(pid, { t: 'buzz', p }); },
      },
      // A game that throws every tick would fill the log 60 times a second.
      onError: (err, where) => { if (++faults <= 3) console.error(`[game ${meta.id}] ${where}`, err); },
    });
    this.runner = runner;
    if (this.settings.bots !== 'normal') {
      const shift = this.settings.bots === 'easy' ? -0.25 : 0.25, base = runner.ctx.skill;
      runner.ctx.skill = (pid) => Math.min(0.98, Math.max(0.08, base(pid) + shift));
    }
    for (const c of this.conns) { c.needFull = true; c.fullAt = 0; }
  }

  /* ------------------------------------------------------------- practice */

  /** Somebody wants to try the coming game out. The first one starts it, everybody after that takes their character over from the computer. */
  private tryOut(seat: Seat) {
    const p = this.practice;
    if (p?.pids.includes(seat.id)) return;
    if (!seat.ready && !this.tried.has(seat.id)) {
      this.endsAt = Math.max(this.endsAt ?? 0, this.clock() + (this.granted ? this.t.practiceMore : this.t.practice) * this.patience * 1000);
      this.granted = true;
    }
    this.tried.add(seat.id);
    if (p) { p.pids.push(seat.id); this.runner?.setAuto(seat.id, false); } else this.rehearse([seat.id]);
    this.dirty = true;
    this.hurry();
  }

  /** Whether anybody is practising, or comes back to it in a moment: a phone that drops out for a second costs nobody the run. `ready`: also those who only play on for fun. */
  private trying(ready: boolean) {
    return !!this.practice && this.seats.some((s) => this.practice!.pids.includes(s.id) && (ready || !s.ready) && (s.connected || Date.now() - s.droppedAt < this.t.dropToBot * 1000));
  }

  /** Back to the instructions. When the last one goes, the picture goes too. */
  private stopTrying(seat: Seat) {
    const p = this.practice;
    if (!p?.pids.includes(seat.id)) return;
    p.pids = p.pids.filter((id) => id !== seat.id);
    if (p.pids.length) this.runner?.setAuto(seat.id, true); else this.stopGame();
    this.dirty = true;
    this.hurry();
  }

  /** A run in which nothing counts, and another one after it, for as long as somebody is there to play. Also when the cast has changed. */
  private rehearse(pids: Pid[]) {
    const game = this.game!, meta = this.metas.get(game.id)!;
    this.stopGame();
    // In a game with a secret, practice must not give away who has it.
    const { teams, solo } = meta.secretRoles ? makeTeams(meta.mode, game.teams.flat(), this.rng) : { teams: game.teams.map((t) => t.slice()), solo: game.solo };
    const p = this.practice = { run: ++this.runId, teams, solo, pids, goAt: this.clock() + this.t.opening * 1000, seed: this.rng.int(1, 2 ** 31 - 2) };
    this.dirty = true;
    this.deps.loadLogic(game.id).then((logic) => {
      if (this.closed || this.practice !== p) return;
      this.launch(meta, logic, p, 'practice');
      p.goAt = this.clock() + this.t.opening * 1000;
      this.dirty = true;
    }).catch((err) => { if (!this.closed && this.practice === p) this.scrapGame(err); });
  }

  /** The game is beyond saving. The party is not: say what happened in the log and offer another channel. */
  private scrapGame(err: unknown) {
    console.error(`[game ${this.game?.id}] scrapped`, err);
    if (this.game) this.broken.add(this.game.id);
    this.replayRound();
  }

  private stopGame() {
    this.practice = undefined;
    if (!this.runner) return;
    this.runner = null;
    for (const s of this.seats) if (s.conn) this.sendTo(s.conn, { t: 'ctl', spec: null, time: 0 });
  }

  private toResults() {
    const runner = this.runner!, game = this.game!, meta = this.metas.get(game.id)!;
    const result = runner.result ?? { scores: {} };
    const ids = runner.ctx.ids.filter((id) => this.seats.some((s) => s.id === id));
    const twist = this.twist;
    if (twist?.k === 'envelope') twist.factor = this.rng.pick(WORTH.envelope);
    if (twist?.k === 'antenna' && !twist.by) twist.state = 'gone';
    const multiplier = !this.freePlay && this.round === this.rounds ? lastGameFactor(this.rounds) : twist?.k === 'pirate' ? WORTH.pirate : twist?.k === 'envelope' ? twist.factor! : 1;
    const points = awardPoints(meta, ids, game.teams, result, multiplier);
    for (const s of this.seats) { s.prevRank = s.rank; s.gained = 0; }
    for (const id of ids) {
      const s = this.seats.find((x) => x.id === id)!;
      s.gained = points.points[id] ?? 0;
      s.score += s.gained;
      if (tookIt(meta, result, points, id)) s.wins++;
      for (const [k, v] of Object.entries(result.stats?.[id] ?? {})) if (k !== 'correct' || KNOWING.has(meta.category)) s.stats[k] = (s.stats[k] ?? 0) + v;
      s.stats.lastPlaces = (s.stats.lastPlaces ?? 0) + (points.place[id] === ids.length ? 1 : 0);
      s.outings.push({
        game: meta.title, how: meta.mode === 'coop' ? 'together' : meta.mode === 'ffa' || id === game.solo ? 'alone' : 'side',
        place: points.place[id]!, of: ids.length, won: meta.mode === 'coop' ? !!result.success : points.winners.includes(id),
      });
    }
    const bonus = this.bonuses(ids, points, game.teams, result.scores);
    for (const b of bonus) { const s = this.seats.find((x) => x.id === b.pid)!; s.gained += b.points; s.score += b.points; }
    this.rankSeats();
    for (const s of this.seats) if (!ids.includes(s.id)) s.prevRank = s.rank; // only watched this one: no way up, and above all none down
    const titles = this.freePlay || this.settings.surprises === 'off' ? {} : this.makeTitles(meta, ids, points, result, game.solo);
    for (const s of this.seats) s.stats.climb = Math.max(s.stats.climb ?? 0, s.prevRank - s.rank);
    if (game.solo) this.soloCount[game.solo] = (this.soloCount[game.solo] ?? 0) + 1;
    this.played.push(game.id); this.history.add(game.id);
    this.results = { gameId: game.id, result, points, teams: game.teams, solo: game.solo, multiplier, bonus, titles };
    if (twist) { this.lastKind = twist.k; this.pending = null; this.twists.delete(this.round); }
    this.stopGame();
    this.go('results', Math.max(this.t.results, twist ? resultSeconds({ results: this.results, twist }) * this.t.reveals : 0));
  }

  private toStandings() {
    this.dropPassing();
    const still = this.rounds >= 12 && this.seats.every((s) => s.rank === s.prevRank);
    this.go('standings', still ? this.t.standingsShort : this.t.standings);
  }

  /** Equal scores share a place. */
  private rankSeats() {
    const place = rankByScore(this.seats.map((s) => s.id), Object.fromEntries(this.seats.map((s) => [s.id, s.score])));
    for (const s of this.seats) s.rank = place[s.id]!;
  }

  /* ------------------------------------------------------------- surprises (rules: shared/surprises.ts) */

  private clearTwist() {
    this.twist = undefined; this.missions = {}; this.bets = {}; this.choices = {};
    this.sendNotes();
  }

  private noteFor(id: Pid): PrivateNote { return { mission: this.missions[id] ?? null, bet: this.bets[id] ?? null, duel: this.choices[id] ?? null }; }
  private sendNotes() { for (const s of this.seats) if (s.conn) this.sendTo(s.conn, { t: 'note', n: this.noteFor(s.id) }); }
  private tell(id: Pid) { const c = this.seats.find((s) => s.id === id)?.conn; if (c) this.sendTo(c, { t: 'note', n: this.noteFor(id) }); }

  /** What this round has in store, if anything. A round that is played again keeps its surprise. */
  private comesUp(): SurpriseKind | null {
    if (this.pending) return this.pending;
    const canDuel = this.humans.some((s) => s.connected && s.entered) && this.seats.length >= 2;
    if (this.deps.surprise) this.pending = this.deps.surprise(this.round);
    else if (this.force) this.pending = this.round > 1 ? this.force : null;
    else if (this.twists.has(this.round)) this.pending = drawKind(this.kinds, (k) => (k === 'duel' ? canDuel : k !== 'pirate' || this.pirateTime), this.rng, this.lastKind);
    return this.pending;
  }

  /** A game without rules is fun once people know the show, and not for those who asked for a calmer picture. */
  private get pirateTime() { return this.round > this.rounds / 2 && !this.settings.calm; }

  /** Prepares this round's surprise for the game that was voted for. Pirates bring a game of their own. */
  private arrange(voted: string): string {
    this.twist = undefined;
    if (this.freePlay || !this.pending || this.pending === 'duel') return voted;
    const meta = this.metas.get(voted)!, pirates = this.pool().filter((g) => canPirate(g) && g.id !== voted);
    const fits = (k: SurpriseKind) => (k === 'pirate' ? pirates.length > 0 && (this.pirateTime || k === this.pending) : k !== 'duel' && (!!this.deps.surprise || !!this.force || fitsGame(k, meta)));
    if (!fits(this.pending)) {
      const other = drawKind(this.kinds, fits, this.rng, this.lastKind);
      this.kinds.unshift(this.pending); // its turn comes with a game it goes with
      this.pending = other;
    }
    switch (this.pending as TwistKind | null) {
      case 'pirate': this.twist = { k: 'pirate' }; return this.rng.pick(pirates).id;
      case 'envelope': this.twist = { k: 'envelope', factor: null }; break;
      case 'mission': this.twist = { k: 'mission' }; break;
      case 'allin': this.twist = { k: 'allin', decided: [] }; break;
      case 'antenna': this.twist = { k: 'antenna', state: 'waiting', by: null, at: 0, until: 0 }; break;
    }
    return voted;
  }

  private dealSecrets(meta: GameMeta) {
    this.missions = {}; this.bets = {};
    if (this.twist?.k === 'mission') this.missions = dealMissions(meta, this.game!.teams, this.game!.solo, this.seats.filter((s) => this.game!.teams.some((t) => t.includes(s.id))), this.rng);
    if (this.twist?.k === 'allin') for (const s of this.seats) if (s.bot) this.bet(s, this.rng.chance(0.35) ? 'all' : 'safe');
  }

  private bet(seat: Seat, v: 'safe' | 'all') {
    if (this.twist?.k !== 'allin') return;
    this.bets[seat.id] = v;
    if (!this.twist.decided.includes(seat.id)) this.twist.decided.push(seat.id);
    this.dirty = true;
    this.tell(seat.id);
  }

  /** Called while a game runs. Game time, so a pause holds the antenna too. */
  private watchAntenna(runner: GameRunner, now: number) {
    const a = this.twist, m = this.antenna;
    if (a?.k !== 'antenna' || a.state === 'taken' || a.state === 'gone') return;
    if (runner.phase !== 'run') { if (runner.phase !== 'ready' && a.state === 'live') { a.state = 'gone'; this.dirty = true; } return; }
    if (a.state === 'waiting' && runner.time >= m.at) {
      a.state = 'live'; a.at = now; a.until = now + this.t.antenna * 1000;
      m.ends = runner.time + this.t.antenna;
      // People get the first chance; a bot only picks up what nobody wanted.
      m.bot = this.rng.chance(0.4) ? runner.time + this.t.antenna * this.rng.range(0.6, 0.95) : Infinity;
      this.dirty = true;
    } else if (a.state === 'live' && runner.time >= m.bot) {
      const bots = runner.ctx.ids.filter((id) => runner.ctx.isBot(id));
      m.bot = Infinity;
      if (bots.length) this.grab(this.rng.pick(bots));
    } else if (a.state === 'live' && runner.time >= m.ends) { a.state = 'gone'; this.dirty = true; }
  }

  private grab(id: Pid) {
    const a = this.twist;
    if (a?.k !== 'antenna' || a.state !== 'live' || !this.runner?.ctx.ids.includes(id)) return;
    a.state = 'taken'; a.by = id; this.dirty = true;
  }

  private bonuses(ids: Pid[], points: RoundPoints, teams: Pid[][], scores: Record<Pid, number>): RoundBonus[] {
    const t = this.twist, out: RoundBonus[] = [];
    if (t?.k === 'mission') for (const id of ids) { const m = this.missions[id]; if (m && missionDone(m, id, points, teams, scores)) out.push({ pid: id, k: 'mission', text: m.text, points: m.points }); }
    if (t?.k === 'allin') for (const id of ids) { const d = this.bets[id] === 'all' ? allInChange(id, points) : 0; if (d) out.push({ pid: id, k: 'allin', text: d > 0 ? 'All in, and it paid off' : 'All in, and it did not pay off', points: d }); }
    if (t?.k === 'antenna' && t.by && ids.includes(t.by)) out.push({ pid: t.by, k: 'antenna', text: 'Caught the golden antenna', points: WORTH.antenna });
    return out;
  }

  private makeTitles(meta: GameMeta, ids: Pid[], points: RoundPoints, result: GameResult, solo: Pid | null): Record<Pid, string> {
    const last = Math.max(...ids.map((id) => points.place[id] ?? 1)), out: Record<Pid, string> = {};
    const sides = meta.mode === 'teams' || meta.mode === '1vAll' ? this.game!.teams : [];
    // Only the best of a side. Its weakest is not pointed out on a result screen.
    const best = (id: Pid): Record<string, number> => { const side = sides.find((t) => t.includes(id)); return side && sideRank(id, side.filter((x) => x in points.place), result.scores).best ? { best: 1 } : {}; };
    for (const s of this.seats) {
      const place = points.place[s.id];
      if (!place) continue;
      const won = points.winners.includes(s.id);
      s.streak.win = tookIt(meta, result, points, s.id) ? s.streak.win + 1 : 0;
      s.streak.last = !won && place === last && last > 1 ? s.streak.last + 1 : 0;
      if (place === 2 && (meta.mode === 'ffa' || meta.mode === 'coop')) s.streak.seconds++; // a crew beaten by one player is "second" on paper only
      out[s.id] = roundTitle({
        place, total: ids.length, won, mode: meta.mode, category: meta.category, gameId: meta.id, solo: s.id === solo, stats: { ...result.stats?.[s.id], ...best(s.id) },
        winStreak: s.streak.win, lastStreak: s.streak.last, seconds: s.streak.seconds, climbed: s.prevRank - s.rank,
      }, this.rng, this.titlesUsed);
    }
    return out;
  }

  /** Split or Steal, before the vote. Somebody from the lower half of the table and somebody who has not had a turn yet. */
  private toDuel() {
    this.twists.delete(this.round); this.pending = null; this.lastKind = 'duel';
    const people = this.humans.filter((s) => s.connected && s.entered), fresh = (l: Seat[]) => { const f = l.filter((s) => !this.duelled.includes(s.id)); return f.length ? f : l; };
    const low = fresh(people).sort((a, b) => a.score - b.score);
    const a = this.rng.pick(low.slice(0, Math.ceil(low.length / 2))), rest = people.filter((s) => s !== a), b = rest.length ? this.rng.pick(fresh(rest)) : this.rng.pick(this.seats.filter((s) => s !== a));
    if (!a || !b) { this.openGuide(); return; }
    this.duelled.push(a.id, b.id);
    this.choices = {};
    this.duel = { pids: [a.id, b.id], pot: WORTH.pot, decided: [], outcome: null };
    this.go('duel', this.t.duel);
    this.sendNotes();
    for (const s of [a, b]) if (s.bot) this.choose(s.id, this.rng.chance(0.55) ? 'split' : 'steal');
  }

  private choose(id: Pid, v: DuelChoice) {
    const d = this.duel!;
    this.choices[id] = v;
    if (!d.decided.includes(id)) d.decided.push(id);
    this.dirty = true;
    this.tell(id);
    this.hurry();
  }

  /** Whoever said nothing is taken for a nice person. */
  private settleDuel() {
    const d = this.duel!;
    if (d.outcome) { this.openGuide(); return; }
    for (const id of d.pids) this.choices[id] ??= 'split';
    const points = duelPoints(d.pids, this.choices, d.pot);
    d.outcome = { choices: { ...this.choices }, points };
    for (const id of d.pids) { const s = this.seats.find((x) => x.id === id); if (s) s.score += points[id]!; }
    this.rankSeats();
    this.endsAt = this.clock() + this.t.duelOutcome * 1000;
    this.dirty = true;
  }

  /** Photos live here only while the finale is on, so phones can fetch the ones they want to keep. */
  private takePhoto(conn: Conn, m: Extract<ClientMsg, { t: 'photo' }>) {
    // One screen's album, not a mix. If that screen is gone (a TV that reloads comes back as somebody new), the next one may finish it.
    if (this.phase !== 'finale' || !this.finale || !conn.view || (this.albumFrom && this.albumFrom !== conn && this.conns.has(this.albumFrom))) return;
    // A laptop only hands in its pictures when there is no TV that could.
    if (!conn.isTv && [...this.conns].some((c) => c.isTv && c.view)) return;
    if (!Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n < 1 || m.n > ALBUM_MAX || m.i < 0 || m.i >= m.n || this.album[m.i]) return;
    if (typeof m.data !== 'string' || m.data.length > PHOTO_CHARS || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(m.data)) return;
    this.albumFrom = conn;
    this.album[m.i] = m.data;
    const list = this.finale.album.length ? this.finale.album : (this.finale.album = Array.from({ length: m.n }, () => null));
    if (m.i < list.length) list[m.i] = cleanText(String(m.caption ?? '').slice(0, 90), this.settings.family);
    this.dirty = true;
  }

  /**
   * Gone for good: left before the last game began and not back since, so the computer played it for them. They keep their points and
   * their line in the table, but prizes and the title go to somebody who is in the room. With nobody in the room there is nobody to give them to.
   */
  private goneHome(s: Seat) { return s.left && (s.bot || !s.connected) && this.humans.some((p) => p.connected && p.entered); }

  /** Same points and same number of won games: same place. Who sat down first decides nothing but who is listed first. */
  private finalTable(): { order: Pid[]; places: number[] } {
    const out = new Set(this.seats.filter((s) => this.goneHome(s))), listed = this.finale?.order; // whoever walks in during the credits has not earned a line in them
    const order = this.seats.filter((s) => !listed || listed.includes(s.id)).sort((a, b) => b.score - a.score || Number(out.has(a)) - Number(out.has(b)) || b.wins - a.wins || a.slot - b.slot);
    let up: Seat | undefined, n = 0;
    order.forEach((s, i) => {
      if (out.has(s)) { s.rank = i + 1; return; }
      n++;
      s.rank = up && up.score === s.score && up.wins === s.wins ? up.rank : n;
      up = s;
    });
    return { order: order.map((s) => s.id), places: order.map((s) => (out.has(s) ? 0 : s.rank)) };
  }

  private toFinale() {
    this.dropPassing();
    const awards = this.makeAwards();
    for (const a of awards) this.seats.find((s) => s.id === a.pid)!.score += a.points;
    for (const s of this.seats) s.prevRank = s.rank;
    const table = this.finalTable(), order = table.order.map((id) => this.seats.find((s) => s.id === id)!);
    const evening = (s: Seat) => ({ outings: s.outings, stats: s.stats, awards: awards.filter((a) => a.pid === s.id).map((a) => a.id) });
    const kind = Object.fromEntries(order.map((s) => [s.id, praise(evening(s), order.filter((o) => o !== s).map(evening))]));
    this.finale = { ...table, awards, praise: kind, album: [], bye: null };
    this.clearTwist(); this.duel = undefined; this.album = []; this.albumFrom = null;
    this.go('finale', null);
  }

  private sinceStart() { return (this.clock() - this.startedAt) / 1000; }
  /** The whole room lives on the time since the finale began, so a press moves the beginning back: every screen arrives at the same moment. */
  private skipFinale(all: boolean) {
    const t = this.sinceStart(), { deafStart: start, deafWinner: winner, deafMoment: moment } = this.t, to = skipTo(this.finale!, t, all, { start, winner, moment });
    if (to !== null && to > t) { this.startedAt -= (to - t) * 1000; this.dirty = true; }
  }

  /** Up to three bonus awards, each to a different player. */
  private makeAwards(): FinaleAward[] {
    const defs: { id: string; title: string; blurb: string; stat: (s: Seat) => number }[] = [
      { id: 'wins', title: 'Channel Champion', blurb: 'Most minigames won', stat: (s) => s.wins },
      { id: 'comeback', title: 'Plot Twist', blurb: 'Biggest single climb up the leaderboard', stat: (s) => s.stats.climb ?? 0 },
      { id: 'wooden', title: 'Cancelled Too Soon', blurb: 'Deserved better luck tonight', stat: (s) => s.stats.lastPlaces ?? 0 },
      { id: 'falls', title: 'Stunt Double', blurb: 'Fell off the most things', stat: (s) => s.stats.falls ?? 0 },
      { id: 'hits', title: 'Action Hero', blurb: 'Landed the most hits', stat: (s) => s.stats.hits ?? 0 },
      { id: 'laughs', title: 'Writers’ Room MVP', blurb: 'Most votes for written and drawn work', stat: (s) => s.stats.votes ?? 0 },
      { id: 'coins', title: 'Ratings Grabber', blurb: 'Collected the most loot', stat: (s) => s.stats.coins ?? 0 },
      { id: 'brains', title: 'Know-It-All', blurb: 'Most correct answers', stat: (s) => s.stats.correct ?? 0 },
    ];
    const taken = new Set<Pid>(), out: FinaleAward[] = [];
    for (const d of this.rng.shuffle(defs)) {
      if (out.length >= 3) break;
      const ranked = this.seats.filter((s) => !taken.has(s.id)).sort((a, b) => d.stat(b) - d.stat(a));
      const top = ranked[0];
      // "Most games won" has to be true, so a prize that belongs to somebody who has gone home is not handed on. There are others.
      if (!top || d.stat(top) <= 0 || (ranked[1] && d.stat(ranked[1]) === d.stat(top)) || this.goneHome(top)) continue;
      taken.add(top.id);
      out.push({ id: d.id, title: d.title, blurb: d.blurb, pid: top.id, points: AWARD_POINTS });
    }
    return out;
  }

  private toLobby() {
    this.stopGame();
    this.freePlay = false; this.round = 0; this.rounds = 0; this.played = [];
    this.resetScores();
    this.seats = this.seats.filter((s) => !s.filler);
    for (const s of this.seats) { s.ready = s.bot; if (s.door) s.door = { was: null, run: 0 }; }
    this.go('lobby', null);
  }

  /** Last resort for a fault outside the games: the same people, back in the lobby, instead of a frozen screen. */
  rescue(err: unknown) {
    console.error('[room] back to the lobby after', err);
    this.paused = null; this.runner = null; this.practice = undefined;
    this.toLobby();
  }

  private pause(reason: 'vip' | 'noscreen', by: string) { this.pausedAt = Date.now(); this.paused = { by, reason, at: this.pausedAt }; this.dirty = true; }
  private resume() {
    if (!this.paused) return;
    const d = Date.now() - this.pausedAt;
    if (this.endsAt !== null) this.endsAt += d;
    this.startedAt += d;
    if (this.game?.goAt) this.game.goAt += d;
    if (this.practice) this.practice.goAt += d;
    this.introEnds += d;
    if (this.twist?.k === 'antenna' && this.twist.state === 'live') { this.twist.at += d; this.twist.until += d; }
    this.lastBeat = 0;
    this.runner?.forgetTaps();
    this.paused = null; this.dirty = true;
  }

  /* ------------------------------------------------------------- clock */

  /** Called ~60 times a second while `busy`, ~10 times otherwise. `t` is a monotonic clock in ms. */
  update(t: number) {
    const now = Date.now(), dt = this.lastBeat ? Math.min(0.25, (t - this.lastBeat) / 1000) : 1 / 60;
    this.lastBeat = t;
    this.watchSeats(now);
    if (!this.paused) {
      if (this.phase === 'play' || this.practice) { try { this.updateGame(dt, now); } catch (err) { this.scrapGame(err); } }
      if (this.phase !== 'play' && this.endsAt !== null && now >= this.endsAt) this.advance();
    } else if (this.runner && [...this.conns].some((c) => c.view && c.needFull)) this.sendSnapshot(this.runner, now); // a screen that connects during a pause
    if (this.dirty) this.flush();
  }

  private flush() {
    if (!this.dirty) return;
    this.dirty = false; this.flushedAt = Date.now();
    const data = Buffer.from(JSON.stringify({ t: 'shell', s: this.shell() } satisfies ServerMsg));
    for (const c of this.conns) c.send(data);
  }

  private advance() {
    switch (this.phase) {
      case 'guide': this.settleGuide(); break;
      case 'duel': this.settleDuel(); break;
      case 'intro': void this.toPlay(); break;
      case 'results': if (this.freePlay) this.toLobby(); else this.toStandings(); break;
      case 'standings': if (this.round >= this.rounds) this.toFinale(); else if (breathers(this.rounds).includes(this.round)) this.go('break', this.t.breather); else this.toGuide(); break;
      case 'break': this.toGuide(); break;
      default: this.endsAt = null;
    }
  }

  private updateGame(dt: number, now: number) {
    const runner = this.runner, goAt = (this.practice ?? this.game)?.goAt;
    if (!runner || !this.game) return;
    if (runner.phase === 'ready' && goAt && now >= goAt) runner.begin();
    // Snapshots are counted in game steps, not in wall time: screens then get them evenly spaced on the clock they
    // interpolate with. During the countdown no steps are made, and real time stands in.
    if (runner.phase === 'ready') this.snapWait -= dt;
    else {
      this.acc = Math.min(this.acc + dt, 0.25);
      // Timers fire up to a millisecond or two early; without the tolerance that beat would do nothing and the next one twice as much.
      while (this.acc >= STEP - 0.002) { runner.step(); this.acc -= STEP; this.snapWait -= STEP; }
    }
    if (this.snapWait <= 0.001) {
      this.snapWait = Math.max(0, this.snapWait + 1 / (this.metas.get(this.game.id)!.snapHz ?? 30));
      this.sendSnapshot(runner, now);
    }
    if (!this.practice) this.watchAntenna(runner, now);
    if (runner.phase === 'done') { this.sendEvents(); if (this.practice) this.rehearse(this.practice.pids); else this.toResults(); }
  }

  private sendEvents() { for (const ev of this.events.splice(0)) this.toViews(ev); }

  private sendSnapshot(runner: GameRunner, now: number) {
    this.sendEvents();
    const delta = this.encoder.encode(runner.snapshot());
    // Nothing moved and the clock stands still (countdown, pause): only screens that lack the picture need a message.
    const still = delta === '{}' && (runner.phase === 'ready' || this.paused !== null);
    const head = `{"t":"snap","g":${(this.practice ?? this.game!).run},"n":${this.snapN++},"time":${Math.round(runner.time * 1000) / 1000},"d":`;
    // Encoded once, however many screens there are.
    let full: Buffer | null = null, part: Buffer | null = null;
    for (const c of this.conns) {
      if (!c.view) continue;
      if (c.backlog() > SLOW_SCREEN_BYTES) { c.needFull = true; continue; }
      if (c.needFull) {
        if (now - c.fullAt < FULL_EVERY_MS) continue;
        c.send(full ??= Buffer.from(head + this.encoder.full() + ',"full":1}'));
        if (this.ending) this.sendTo(c, this.ending); // a screen that has heard it before does not listen twice, see stage.ts
        c.needFull = false; c.fullAt = now;
      } else if (!still) c.send(part ??= Buffer.from(head + delta + '}'));
    }
  }

  private watchSeats(now: number) {
    const quiet = this.t.quiet * 1000;
    let seen = false;
    for (const c of this.conns) if (c.view && now - c.heardAt < quiet) { seen = true; break; }
    for (const s of this.seats) {
      if (s.bot) continue;
      if (s.connected && s.conn && now - s.conn.heardAt > quiet) this.absent(s, s.conn.heardAt);
      if (s.connected) continue;
      const gone = (now - s.droppedAt) / 1000;
      if (this.phase === 'lobby') { if (gone > this.t.lobbyDrop) { this.expireSeat(s); break; } } // one per beat: the list just changed
      else if (s.door) { if (gone > this.t.lobbyDrop) { const { conn } = s; this.release(s); this.hangUp(conn); break; } } // looked in and went away again
      else if (this.runner && gone > this.t.dropToBot && !this.runner.ctx.isBot(s.id)) this.runner.setAuto(s.id, true);
      if (s.id === this.vip) this.electVip();
    }
    // Whoever practised is gone for good. The computer needs no practice.
    if (this.practice && !this.paused && !this.trying(true)) { this.stopGame(); this.dirty = true; this.hurry(); }
    // Nobody can see the action: hold it until a screen is back.
    if (this.phase !== 'lobby' && !seen && !this.paused) this.pause('noscreen', '');
    else if (this.paused?.reason === 'noscreen' && seen) this.resume();
  }

  /* ------------------------------------------------------------- output */

  private shell(): ShellState {
    return {
      code: this.code, phase: this.phase, phaseId: this.phaseId, endsAt: this.endsAt, startedAt: this.startedAt,
      // Field by field: a seat also holds its secret token.
      players: this.seats.map((s) => ({
        id: s.id, name: s.name, char: s.char, color: s.color, shape: s.shape, slot: s.slot, bot: s.bot, connected: s.connected, entered: s.entered,
        ready: s.ready, score: s.score, wins: s.wins, rank: s.rank, prevRank: s.prevRank, gained: s.gained,
      })),
      vip: this.vip, settings: this.settings, round: this.round, rounds: this.rounds,
      finaleRound: this.rounds > 1 && this.round === this.rounds, finaleFactor: lastGameFactor(this.rounds),
      paused: this.paused, guide: this.guide, game: this.game && { ...this.game, ...this.sidesOf(this.game) }, practice: this.practice && { run: this.practice.run, goAt: this.practice.goAt, pids: this.practice.pids, ...this.sidesOf(this.practice) }, results: this.results, twist: this.twist, duel: this.duel, finale: this.finale, played: this.played,
    };
  }

  /** Who is with whom, as far as everybody may know. */
  private sidesOf({ teams, solo }: { teams: Pid[][]; solo: Pid | null }) { return publicSides(this.metas.get(this.game!.id)!, teams, solo); }

  private sendTo(conn: Conn, msg: ServerMsg) { conn.send(JSON.stringify(msg)); }
  private toViews(msg: ServerMsg) {
    let data: Buffer | null = null;
    for (const c of this.conns) if (c.view && c.backlog() < SLOW_SCREEN_BYTES) c.send(data ??= Buffer.from(JSON.stringify(msg)));
  }

  close(text = 'This party has ended.') {
    this.closed = true; this.runner = null;
    for (const c of [...this.conns]) { this.sendTo(c, { t: 'error', code: 'closed', text }); c.close(); }
    this.conns.clear();
  }
}

/** `droppedAt` of somebody who left on purpose. */
const LEFT = 1;
/** Whether this round counts as won. A crew that failed still has a best helper, but nobody won anything. */
const tookIt = (meta: GameMeta, r: GameResult, p: RoundPoints, id: Pid) => p.winners.includes(id) && (meta.mode !== 'coop' || !!r.success);
const newToken = () => randomBytes(12).toString('hex');
const botName = (char: string) => (ROSTER.find((c) => c.id === char)?.name.split(' ').slice(-1)[0] ?? 'Bot').slice(0, NAME_MAX);

function mergeSettings(old: PartySettings, patch: Partial<PartySettings>): PartySettings {
  const s = structuredClone(old);
  if (!patch || typeof patch !== 'object') return s;
  if (patch.mode === 'tour' || patch.mode === 'free') s.mode = patch.mode;
  if (Number.isInteger(patch.rounds)) s.rounds = Math.min(30, Math.max(3, patch.rounds!));
  if (patch.pick === 'vote' || patch.pick === 'shuffle' || patch.pick === 'vip') s.pick = patch.pick;
  if (patch.bots === 'easy' || patch.bots === 'normal' || patch.bots === 'hard') s.bots = patch.bots;
  if (typeof patch.family === 'boolean') s.family = patch.family;
  if (typeof patch.calm === 'boolean') s.calm = patch.calm;
  if (typeof patch.moreTime === 'boolean') s.moreTime = patch.moreTime;
  if (patch.surprises === 'off' || patch.surprises === 'some' || patch.surprises === 'lots') s.surprises = patch.surprises;
  if (patch.packs && typeof patch.packs === 'object') for (const k of Object.keys(PACKS) as PackId[]) if (typeof patch.packs[k] === 'boolean') s.packs[k] = patch.packs[k];
  if (!Object.values(s.packs).some(Boolean)) s.packs = { ...old.packs };
  return s;
}
