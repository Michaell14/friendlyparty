/** One party: players, phases, the running minigame. Knows nothing about sockets beyond the Conn interface. */
import { randomBytes, randomInt } from 'node:crypto';
import { DeltaEncoder } from '../src/shared/pack';
import {
  DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, PACKS, PLAYER_COLORS, REACTIONS,
  type ClientMsg, type FinaleAward, type PackId, type PartySettings, type RoomPlayer, type ServerMsg, type ShellState, type UiAction,
} from '../src/shared/protocol';
import { COUNTDOWN_SEC, GameRunner } from '../src/shared/runner';
import { createRng } from '../src/shared/rng';
import { awardPoints, makeTeams } from '../src/shared/scoring';
import type { GameMeta, Pid, PlayerInfo } from '../src/shared/types';
import { GAMES, gameMeta } from '../src/games/registry';
import { loadLogic } from '../src/games/logics';
import { ROSTER } from '../src/characters/roster';
import { cleanName } from './names';

export interface Conn {
  id: number;
  send(text: string): void;
  /** Bytes waiting in the socket; used to skip snapshots for slow screens. */
  backlog(): number;
  close(): void;
  pid: Pid | null;
  view: boolean;
  isTv: boolean;
  /** Next snapshot must be a full one. */
  needFull: boolean;
}

interface Seat extends RoomPlayer {
  token: string;
  conn: Conn | null;
  droppedAt: number;
  stats: Record<string, number>;
  lastReact: number;
}

/** Screens show the action this much later than the server simulates it (interpolation buffer). */
const VIEW_LAG = 0.07;
const GUIDE_SEC = 16;
const INTRO_MAX_SEC = 45;
const RESULTS_SEC = 8.5;
const STANDINGS_SEC = 7;
const DROP_TO_BOT_MS = 4000;
const LOBBY_DROP_MS = 25_000;

export class Room {
  readonly code: string;
  readonly conns = new Set<Conn>();
  private seats: Seat[] = [];
  private phase: ShellState['phase'] = 'lobby';
  private phaseId = 1;
  private startedAt = Date.now();
  private endsAt: number | null = null;
  private vip: Pid | null = null;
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
  private dirty = true;
  private runner: GameRunner | null = null;
  private encoder = new DeltaEncoder();
  private runId = 0;
  private snapN = 0;
  private snapWait = 0;
  private acc = 0;
  private rng = createRng(randomInt(2 ** 31));
  private freePlay = false;
  private loading = false;
  emptySince = Date.now();
  /** Last time a person did something; idle rooms are closed by the clock in app.ts. */
  lastTouch = Date.now();
  closed = false;
  /** A minigame is running and needs the 60 Hz clock. */
  get busy() { return this.runner !== null && !this.paused; }

  constructor(code: string) { this.code = code; }

  /* ------------------------------------------------------------- connections */

  get humans() { return this.seats.filter((s) => !s.bot); }

  attach(conn: Conn, msg: Extract<ClientMsg, { t: 'hello' | 'create' }>) {
    this.conns.add(conn);
    this.lastTouch = Date.now();
    conn.view = msg.view;
    conn.isTv = msg.t === 'create' || msg.as === 'tv';
    conn.needFull = true;
    let seat: Seat | undefined;
    if (msg.t === 'hello' && msg.token) seat = this.seats.find((s) => s.token === msg.token && !s.bot);
    if (!seat && msg.t === 'hello' && msg.as === 'player') {
      if (this.seats.length >= MAX_PLAYERS && !this.dropOneBot()) {
        // A full room still gets to watch.
        this.sendTo(conn, { t: 'error', code: 'full', text: 'This party is full (8 players). You can still watch.' });
      } else seat = this.addSeat(false);
    }
    if (seat) this.bind(seat, conn);
    this.welcome(conn, seat);
  }

  private welcome(conn: Conn, seat: Seat | undefined) {
    this.sendTo(conn, { t: 'welcome', code: this.code, you: seat?.id ?? null, token: seat?.token ?? null, now: Date.now() });
    this.sendTo(conn, { t: 'shell', s: this.shell() });
    if (seat && this.runner) this.sendTo(conn, { t: 'ctl', spec: this.runner.specs.get(seat.id) ?? null, time: this.runner.time });
  }

  private bind(seat: Seat, conn: Conn) {
    if (seat.conn && seat.conn !== conn) { const old = seat.conn; old.pid = null; this.sendTo(old, { t: 'error', code: 'closed', text: 'You opened the party on another tab.' }); if (!old.isTv) old.close(); }
    seat.conn = conn; conn.pid = seat.id; seat.connected = true; seat.droppedAt = 0;
    this.runner?.setAuto(seat.id, false);
    if (!this.vip || !this.seats.some((s) => s.id === this.vip && s.connected && !s.bot)) this.vip = seat.id;
    this.dirty = true;
  }

  detach(conn: Conn) {
    this.conns.delete(conn);
    const seat = this.seats.find((s) => s.conn === conn);
    if (seat) {
      seat.conn = null; seat.connected = false; seat.droppedAt = Date.now();
      if (this.vip === seat.id) this.vip = this.humans.find((s) => s.connected)?.id ?? this.vip;
      this.dirty = true;
    }
    if (this.conns.size === 0) this.emptySince = Date.now();
  }

  private addSeat(bot: boolean): Seat {
    const slots = new Set(this.seats.map((s) => s.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    const usedChars = new Set(this.seats.map((s) => s.char));
    const char = this.rng.pick(ROSTER.filter((c) => !usedChars.has(c.id)));
    const colors = PLAYER_COLORS[slot]!;
    const lowest = this.seats.length ? Math.min(...this.seats.map((s) => s.score)) : 0;
    const seat: Seat = {
      id: `p${randomBytes(4).toString('hex')}`, token: randomBytes(12).toString('hex'),
      name: bot ? char.name.split(' ').slice(-1)[0]!.slice(0, NAME_MAX) : '', char: char.id, color: colors.color, shape: colors.shape, slot, bot,
      connected: true, entered: bot, ready: bot, score: this.phase === 'lobby' ? 0 : lowest, wins: 0, rank: 1, prevRank: 1, gained: 0,
      conn: null, droppedAt: 0, stats: {}, lastReact: 0,
    };
    this.seats.push(seat);
    this.seats.sort((a, b) => a.slot - b.slot);
    this.dirty = true;
    return seat;
  }

  private dropOneBot(): boolean {
    if (this.phase !== 'lobby') return false;
    const i = this.seats.findLastIndex((s) => s.bot);
    if (i < 0) return false;
    this.seats.splice(i, 1);
    this.dirty = true;
    return true;
  }

  private removeSeat(seat: Seat) {
    this.seats = this.seats.filter((s) => s !== seat);
    if (seat.conn) { seat.conn.pid = null; seat.conn = null; }
    if (this.vip === seat.id) this.vip = this.humans.find((s) => s.connected)?.id ?? null;
    this.dirty = true;
  }

  /* ------------------------------------------------------------- messages */

  onMessage(conn: Conn, msg: ClientMsg) {
    this.lastTouch = Date.now();
    const seat = conn.pid ? this.seats.find((s) => s.id === conn.pid) : undefined;
    switch (msg.t) {
      case 'p': {
        if (!seat || !this.runner || this.paused) return;
        this.runner.input(seat.id, msg.x, msg.y, msg.b | 0, this.gameTimeAt(msg.at));
        return;
      }
      case 'act':
        if (seat && this.runner && !this.paused) this.runner.action(seat.id, msg.act);
        return;
      case 'view':
        conn.view = !!msg.on; conn.needFull = true;
        return;
      case 'sit': {
        if (seat) return;
        if (this.seats.length >= MAX_PLAYERS && !this.dropOneBot()) return;
        const s = this.addSeat(false);
        this.bind(s, conn);
        this.welcome(conn, s);
        return;
      }
      case 'ui':
        this.onUi(conn, seat, msg.u);
        this.flush(); // menus run on the slow clock; answer taps right away
    }
  }

  private gameTimeAt(serverMs: number): number {
    const age = Math.min(0.25, Math.max(0, (Date.now() - (Number(serverMs) || Date.now())) / 1000));
    return (this.runner?.time ?? 0) - age - VIEW_LAG;
  }

  private onUi(conn: Conn, seat: Seat | undefined, u: UiAction) {
    if (!u || typeof u !== 'object') return;
    // Menus can be driven by the VIP's phone or by the shared screen itself.
    const boss = conn.isTv || (!!seat && seat.id === this.vip);
    switch (u.a) {
      case 'profile': {
        if (!seat) return;
        if (typeof u.name === 'string') seat.name = cleanName(u.name, NAME_MAX, this.settings.family);
        if (typeof u.char === 'string' && ROSTER.some((c) => c.id === u.char)) {
          const holder = this.seats.find((s) => s.char === u.char && s !== seat);
          if (!holder) seat.char = u.char;
          else if (holder.bot) { holder.char = seat.char; seat.char = u.char; }
        }
        if (u.done && seat.name) seat.entered = true;
        this.dirty = true;
        return;
      }
      case 'settings': if (boss && this.phase === 'lobby') { this.settings = mergeSettings(this.settings, u.patch); this.dirty = true; } return;
      case 'addBot': if (boss && this.phase === 'lobby' && this.seats.length < MAX_PLAYERS) this.addSeat(true); return;
      case 'removeBot': if (boss && this.phase === 'lobby') this.dropOneBot(); return;
      case 'kick': {
        const target = this.seats.find((s) => s.id === u.pid);
        if (!boss || !target || target === seat) return;
        if (target.conn) { this.sendTo(target.conn, { t: 'error', code: 'kicked', text: 'The host removed you from the party.' }); if (!target.conn.isTv) target.conn.close(); }
        if (this.phase === 'lobby') this.removeSeat(target);
        else { target.bot = true; target.token = ''; target.conn = null; target.connected = true; this.runner?.setAuto(target.id, true); this.dirty = true; }
        return;
      }
      case 'start': if (boss && this.phase === 'lobby') this.startParty(); return;
      case 'playGame': if (boss && (this.phase === 'lobby' || this.phase === 'finale') && gameMeta(u.id)) this.startFree(u.id); return;
      case 'vote': {
        if (this.phase !== 'guide' || !this.guide || this.guide.picked || !this.guide.options.includes(u.id)) return;
        if (this.guide.chooser) { if (seat?.id === this.guide.chooser || conn.isTv) this.pickGame(u.id); return; }
        if (!seat) return;
        this.guide.votes[seat.id] = u.id; this.dirty = true;
        const voters = this.humans.filter((s) => s.connected);
        if (voters.every((s) => this.guide!.votes[s.id])) this.endsAt = Math.min(this.endsAt ?? Infinity, Date.now() + 1200);
        return;
      }
      case 'ready': {
        if (!seat || this.phase !== 'intro') return;
        seat.ready = true; this.dirty = true;
        if (this.humans.filter((s) => s.connected).every((s) => s.ready)) this.endsAt = Math.min(this.endsAt ?? Infinity, Date.now() + 700);
        return;
      }
      case 'skip': if (boss && !this.paused && this.phase !== 'lobby' && this.phase !== 'play') this.endsAt = Date.now(); return;
      case 'pause': if (boss && !this.paused && this.phase !== 'lobby' && this.phase !== 'finale') this.pause('vip', seat?.name || 'the TV'); return;
      case 'resume': if (boss && this.paused) this.resume(); return;
      case 'quitGame': if (boss && this.phase === 'play' && this.runner) { this.resume(); if (this.freePlay) this.toLobby(); else { this.round--; this.stopGame(); this.toGuide(); } } return;
      case 'endParty': if (boss && this.phase !== 'lobby') { this.resume(); if (this.freePlay || this.round <= 1) this.toLobby(); else { this.stopGame(); this.toFinale(); } } return;
      case 'again': if (boss && this.phase === 'finale') this.toLobby(); return;
      case 'react': {
        if (!seat || !(REACTIONS as readonly string[]).includes(u.emoji) || Date.now() - seat.lastReact < 350) return;
        seat.lastReact = Date.now();
        this.toViews({ t: 'react', pid: seat.id, emoji: u.emoji });
        return;
      }
      case 'leave': if (seat) { if (this.phase === 'lobby') this.removeSeat(seat); else { seat.connected = false; seat.conn = null; conn.pid = null; seat.droppedAt = 1; this.dirty = true; } } return;
    }
  }

  /* ------------------------------------------------------------- phases */

  private go(phase: ShellState['phase'], seconds: number | null) {
    this.phase = phase; this.phaseId++; this.startedAt = Date.now();
    this.endsAt = seconds === null ? null : Date.now() + seconds * 1000;
    this.dirty = true;
  }

  private fillSeats() {
    for (const s of this.humans) if (!s.entered) { s.name ||= `Player ${s.slot + 1}`; s.entered = true; }
    while (this.seats.length < MIN_PLAYERS) this.addSeat(true);
  }

  private startParty() {
    if (!this.seats.some((s) => !s.bot) && !this.seats.length) return;
    this.fillSeats();
    this.freePlay = false;
    this.round = 0; this.rounds = this.settings.rounds; this.played = []; this.soloCount = {};
    for (const s of this.seats) { s.score = 0; s.wins = 0; s.rank = 1; s.prevRank = 1; s.gained = 0; s.stats = {}; }
    this.toGuide();
  }

  private startFree(id: string) {
    this.fillSeats();
    this.freePlay = true; this.round = 1; this.rounds = 1;
    this.guide = undefined;
    this.toIntro(id);
  }

  private pool(): GameMeta[] {
    const n = this.seats.length;
    const cats = new Set((Object.keys(PACKS) as PackId[]).filter((p) => this.settings.packs[p]).flatMap((p) => PACKS[p].categories as readonly string[]));
    const fits = GAMES.filter((g) => cats.has(g.category) && n >= (g.minPlayers ?? MIN_PLAYERS) && n <= (g.maxPlayers ?? MAX_PLAYERS));
    const list = fits.length >= 3 ? fits : GAMES;
    const fresh = list.filter((g) => !this.played.includes(g.id));
    return fresh.length >= 3 ? fresh : list.filter((g) => !this.played.slice(-6).includes(g.id));
  }

  /** Three options that feel different from each other and from what was just played. */
  private lineup(): string[] {
    const pool = this.rng.shuffle(this.pool());
    const last = this.played.slice(-2).map((id) => gameMeta(id));
    const chosen: GameMeta[] = [];
    while (chosen.length < 3 && pool.length) {
      let best = 0, bestScore = -Infinity;
      pool.forEach((g, i) => {
        let s = this.rng.next();
        for (const c of chosen) { if (c.category === g.category) s -= 3; if (c.mode === g.mode) s -= 1.2; if (c.view === g.view) s -= 0.4; }
        for (const l of last) if (l) { if (l.category === g.category) s -= 1.5; if (l.mode === g.mode && g.mode !== 'ffa') s -= 1; }
        if (s > bestScore) { bestScore = s; best = i; }
      });
      chosen.push(pool.splice(best, 1)[0]!);
    }
    return chosen.map((g) => g.id);
  }

  private toGuide() {
    this.stopGame();
    this.round++;
    this.results = undefined; this.game = undefined;
    const options = this.lineup();
    const connected = this.humans.filter((s) => s.connected);
    // "vip" mode: the player in last place picks the channel – a small catch-up perk.
    const last = connected.slice().sort((a, b) => a.score - b.score || a.slot - b.slot)[0];
    this.guide = { options, votes: {}, picked: null, chooser: this.settings.pick === 'vip' ? last?.id ?? null : null };
    this.go('guide', this.settings.pick === 'shuffle' || !connected.length ? 3.2 : GUIDE_SEC);
  }

  private settleGuide() {
    const g = this.guide!;
    if (g.picked) { this.toIntro(g.picked); return; }
    const tally = g.options.map((id) => Object.values(g.votes).filter((v) => v === id).length);
    const top = Math.max(...tally);
    this.pickGame(this.rng.pick(g.options.filter((_, i) => tally[i] === top)));
  }

  private pickGame(id: string) {
    this.guide!.picked = id;
    this.endsAt = Date.now() + 2800; // time for the reveal
    this.dirty = true;
  }

  private toIntro(id: string) {
    const meta = gameMeta(id)!;
    const ids = this.seats.map((s) => s.id);
    const scores = Object.fromEntries(this.seats.map((s) => [s.id, s.score]));
    const { teams, solo } = makeTeams(meta.mode, ids, this.rng, this.soloCount, scores);
    if (solo) this.soloCount[solo] = (this.soloCount[solo] ?? 0) + 1;
    this.game = { id, teams, solo, seed: this.rng.int(1, 2 ** 31 - 2), run: ++this.runId, goAt: null };
    for (const s of this.seats) s.ready = s.bot;
    this.go('intro', this.humans.some((s) => s.connected) ? INTRO_MAX_SEC : 6);
  }

  private async toPlay() {
    if (this.loading) return;
    const game = this.game!;
    const meta = gameMeta(game.id)!;
    this.loading = true;
    try {
      const logic = await loadLogic(game.id);
      if (this.closed || this.game !== game || this.phase !== 'intro') return;
      const players: PlayerInfo[] = this.seats.map((s) => ({ id: s.id, name: s.name, char: s.char, color: s.color, shape: s.shape, slot: s.slot, bot: s.bot || !s.connected }));
      const send = (pid: Pid, m: ServerMsg) => { const c = this.seats.find((s) => s.id === pid)?.conn; if (c) this.sendTo(c, m); };
      this.encoder = new DeltaEncoder(); this.snapN = 0; this.snapWait = 0; this.acc = 0;
      let runner: GameRunner | null = null;
      runner = new GameRunner({
        meta, logic, players, teams: game.teams, solo: game.solo, seed: game.seed,
        hooks: {
          control: (pid, spec) => send(pid, { t: 'ctl', spec, time: runner?.time ?? 0 }),
          event: (ev) => this.toViews({ t: 'ev', g: game.run, time: runner?.time ?? 0, ev }),
          buzz: (pid, p) => send(pid, { t: 'buzz', p }),
        },
        onError: (err, where) => console.error(`[game ${meta.id}] ${where}`, err),
      });
      this.runner = runner;
      if (this.settings.bots !== 'normal') {
        const shift = this.settings.bots === 'easy' ? -0.25 : 0.25, base = runner.ctx.skill;
        runner.ctx.skill = (pid) => Math.min(0.98, Math.max(0.08, base(pid) + shift));
      }
      for (const c of this.conns) c.needFull = true;
      const wait = meta.countdown === false ? 1.2 : COUNTDOWN_SEC;
      game.goAt = Date.now() + wait * 1000;
      this.go('play', null);
    } catch (err) {
      console.error(`[game ${meta.id}] failed to load`, err);
      if (this.freePlay) this.toLobby(); else { this.round--; this.toGuide(); }
    } finally { this.loading = false; }
  }

  private stopGame() {
    if (!this.runner) return;
    this.runner = null;
    for (const s of this.seats) if (s.conn) this.sendTo(s.conn, { t: 'ctl', spec: null, time: 0 });
  }

  private toResults() {
    const runner = this.runner!, game = this.game!, meta = gameMeta(game.id)!;
    const result = runner.result ?? { scores: {} };
    const ids = runner.ctx.ids.filter((id) => this.seats.some((s) => s.id === id));
    const multiplier = !this.freePlay && this.round === this.rounds && this.rounds > 1 ? 2 : 1;
    const points = awardPoints(meta, ids, game.teams, result, multiplier);
    for (const s of this.seats) { s.prevRank = s.rank; s.gained = 0; }
    for (const id of ids) {
      const s = this.seats.find((x) => x.id === id)!;
      s.gained = points.points[id] ?? 0;
      s.score += s.gained;
      if (points.winners.includes(id)) s.wins++;
      for (const [k, v] of Object.entries(result.stats?.[id] ?? {})) s.stats[k] = (s.stats[k] ?? 0) + v;
      s.stats.lastPlaces = (s.stats.lastPlaces ?? 0) + (points.place[id] === ids.length ? 1 : 0);
    }
    const sorted = this.seats.slice().sort((a, b) => b.score - a.score);
    sorted.forEach((s, i) => { s.rank = i > 0 && sorted[i - 1]!.score === s.score ? sorted[i - 1]!.rank : i + 1; });
    for (const s of this.seats) s.stats.climb = Math.max(s.stats.climb ?? 0, s.prevRank - s.rank);
    this.played.push(game.id);
    this.results = { gameId: game.id, result, points, teams: game.teams, solo: game.solo, multiplier };
    this.stopGame();
    this.go('results', RESULTS_SEC);
  }

  private toFinale() {
    const awards = this.makeAwards();
    for (const a of awards) this.seats.find((s) => s.id === a.pid)!.score += a.points;
    const order = this.seats.slice().sort((a, b) => b.score - a.score || b.wins - a.wins).map((s) => s.id);
    order.forEach((id, i) => { const s = this.seats.find((x) => x.id === id)!; s.prevRank = s.rank; s.rank = i + 1; });
    this.finale = { order, awards };
    this.go('finale', null);
  }

  /** Up to three bonus awards, each to a different player. */
  private makeAwards(): FinaleAward[] {
    const defs: { id: string; title: string; blurb: string; stat: (s: Seat) => number }[] = [
      { id: 'wins', title: 'Channel Champion', blurb: 'Most minigames won', stat: (s) => s.wins },
      { id: 'comeback', title: 'Plot Twist', blurb: 'Biggest single climb up the leaderboard', stat: (s) => s.stats.climb ?? 0 },
      { id: 'wooden', title: 'Cancelled Too Soon', blurb: 'Most last places', stat: (s) => s.stats.lastPlaces ?? 0 },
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
      if (!top || d.stat(top) <= 0 || (ranked[1] && d.stat(ranked[1]) === d.stat(top))) continue;
      taken.add(top.id);
      out.push({ id: d.id, title: d.title, blurb: d.blurb, pid: top.id, points: 5 });
    }
    return out;
  }

  private toLobby() {
    this.stopGame();
    this.freePlay = false; this.round = 0; this.rounds = 0;
    this.guide = undefined; this.game = undefined; this.results = undefined; this.finale = undefined;
    for (const s of this.seats) { s.score = 0; s.wins = 0; s.gained = 0; s.rank = 1; s.prevRank = 1; s.ready = s.bot; s.stats = {}; }
    this.go('lobby', null);
  }

  private pause(reason: 'vip' | 'noscreen', by: string) { this.paused = { by, reason }; this.pausedAt = Date.now(); this.dirty = true; }
  private resume() {
    if (!this.paused) return;
    const d = Date.now() - this.pausedAt;
    if (this.endsAt !== null) this.endsAt += d;
    this.startedAt += d;
    if (this.game?.goAt) this.game.goAt += d;
    this.paused = null; this.dirty = true;
  }

  /* ------------------------------------------------------------- clock */

  /** Called ~60 times a second with the real elapsed seconds. */
  update(dt: number) {
    const now = Date.now();
    this.watchSeats(now);
    if (!this.paused) {
      if (this.phase === 'play') this.updateGame(dt, now);
      else if (this.endsAt !== null && now >= this.endsAt) this.advance();
    }
    this.flush();
  }

  private flush() { if (this.dirty) { this.dirty = false; this.toAll({ t: 'shell', s: this.shell() }); } }

  private advance() {
    switch (this.phase) {
      case 'guide': this.settleGuide(); break;
      case 'intro': void this.toPlay(); break;
      case 'results': if (this.freePlay) this.toLobby(); else this.go('standings', STANDINGS_SEC); break;
      case 'standings': if (this.round >= this.rounds) this.toFinale(); else this.toGuide(); break;
      default: this.endsAt = null;
    }
  }

  private updateGame(dt: number, now: number) {
    const runner = this.runner;
    if (!runner || !this.game) return;
    if (runner.phase === 'ready' && this.game.goAt && now >= this.game.goAt) runner.begin();
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= 1 / 60) { runner.step(); this.acc -= 1 / 60; }
    this.snapWait -= dt;
    if (this.snapWait <= 0) {
      this.snapWait = Math.max(0, this.snapWait + 1 / (gameMeta(this.game.id)!.snapHz ?? 30));
      this.sendSnapshot(runner);
    }
    if (runner.phase === 'done') this.toResults();
  }

  private sendSnapshot(runner: GameRunner) {
    const delta = this.encoder.encode(runner.snapshot());
    const head = `{"t":"snap","g":${this.game!.run},"n":${this.snapN++},"time":${Math.round(runner.time * 1000) / 1000},"d":`;
    let full: string | null = null;
    for (const c of this.conns) {
      if (!c.view) continue;
      if (c.backlog() > 200_000) { c.needFull = true; continue; }
      if (c.needFull) { full ??= head + this.encoder.full() + ',"full":1}'; c.send(full); c.needFull = false; } else c.send(head + delta + '}');
    }
  }

  private watchSeats(now: number) {
    for (const s of this.seats.slice()) {
      if (s.bot || s.connected || !s.droppedAt) continue;
      const gone = now - s.droppedAt;
      if (this.phase === 'lobby') { if (gone > LOBBY_DROP_MS) this.removeSeat(s); } else if (this.runner && gone > DROP_TO_BOT_MS && !this.runner.ctx.isBot(s.id)) this.runner.setAuto(s.id, true);
    }
    // Nobody can see the action: hold it until a screen is back.
    const seen = [...this.conns].some((c) => c.view);
    if (this.phase !== 'lobby' && !seen && !this.paused && this.conns.size) this.pause('noscreen', '');
    else if (this.paused?.reason === 'noscreen' && seen) this.resume();
  }

  /* ------------------------------------------------------------- output */

  private shell(): ShellState {
    return {
      code: this.code, phase: this.phase, phaseId: this.phaseId, endsAt: this.endsAt, startedAt: this.startedAt,
      players: this.seats.map(({ token: _t, conn: _c, droppedAt: _d, stats: _s, lastReact: _l, ...p }) => p),
      vip: this.vip, settings: this.settings, round: this.round, rounds: this.rounds,
      finaleRound: this.rounds > 1 && this.round === this.rounds,
      paused: this.paused, guide: this.guide, game: this.game, results: this.results, finale: this.finale, played: this.played,
    };
  }

  private sendTo(conn: Conn, msg: ServerMsg) { conn.send(JSON.stringify(msg)); }
  private toAll(msg: ServerMsg) { const s = JSON.stringify(msg); for (const c of this.conns) c.send(s); }
  private toViews(msg: ServerMsg) { const s = JSON.stringify(msg); for (const c of this.conns) if (c.view) c.send(s); }

  close() { this.closed = true; for (const c of [...this.conns]) { this.sendTo(c, { t: 'error', code: 'closed', text: 'This party has ended.' }); c.close(); } this.conns.clear(); }
}

function mergeSettings(old: PartySettings, patch: Partial<PartySettings>): PartySettings {
  const s = structuredClone(old);
  if (!patch || typeof patch !== 'object') return s;
  if (patch.mode === 'tour' || patch.mode === 'free' || patch.mode === 'board') s.mode = patch.mode;
  if (Number.isInteger(patch.rounds)) s.rounds = Math.min(30, Math.max(3, patch.rounds!));
  if (patch.pick === 'vote' || patch.pick === 'shuffle' || patch.pick === 'vip') s.pick = patch.pick;
  if (patch.bots === 'easy' || patch.bots === 'normal' || patch.bots === 'hard') s.bots = patch.bots;
  if (typeof patch.family === 'boolean') s.family = patch.family;
  if (patch.packs) for (const k of Object.keys(PACKS) as PackId[]) if (typeof patch.packs[k] === 'boolean') s.packs[k] = patch.packs[k];
  if (!Object.values(s.packs).some(Boolean)) s.packs = { ...old.packs };
  return s;
}
