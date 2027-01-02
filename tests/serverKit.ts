/** For the server tests: tiny games, short timings, and clients that speak the real protocol over real sockets. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { attachParty, type PartyOptions } from '../server/app';
import { TIMINGS, type RoomTimings } from '../server/room';
import type { ClientMsg, RoomPhase, ServerMsg, ShellState, UiAction } from '@/shared/protocol';
import { defineLogic, defineMeta, type ControllerSpec, type GameLogic, type GameMeta, type GameMode } from '@/shared/types';

export const FAST: RoomTimings = {
  ...TIMINGS, guide: 1.2, guideShort: 0.1, reveal: 0.08, intro: 1.5, introAlone: 0.1, countdown: 0.15, opening: 0.05, results: 0.12, standings: 0.1, standingsShort: 0.1, breather: 0.4, breatherMore: 0.4, oneMissing: 0.3, introAgain: 0.6, mostReady: 0.4,
  reveals: 0.02, pirate: 0.2, duel: 0.6, duelHush: 0.05, duelOutcome: 0.15, antenna: 0.5,
  practice: 0.05,
  allVoted: 0.05, allReady: 0.05, dropToBot: 0.12, vipGrace: 0.25, lobbyDrop: 0.35, abandoned: 0.4, reclaim: 0.05,
};

export const tinyMeta = (id: string, mode: GameMode, extra: Partial<GameMeta> = {}): GameMeta => defineMeta({
  id, channel: 1, title: id, tagline: 'Test card', mode, category: 'action', view: '2d', look: 'none', charStyle: 'toon', color: '#12d6df', color2: '#ffd60a',
  music: 'action_a', duration: 1, does: 'Play along', howTo: ['Wait'], controls: [{ icon: 'a', label: 'Go' }], ...extra,
});

/** Runs for `sec`, scores by slot, and shows on the screen what the server believes about every player. */
export const tinyLogic = (sec: number): GameLogic => defineLogic({
  create(ctx) {
    const state = { level: 'static', ids: ctx.ids, bots: [] as string[], taps: 0, xs: {} as Record<string, number>, teams: ctx.teams, t: 0 };
    ctx.control('all', { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'GO' }] });
    return {
      state,
      tick() {
        state.bots = ctx.ids.filter((id) => ctx.isBot(id));
        for (const id of ctx.ids) { const p = ctx.pad(id); state.taps += p.taps; state.xs[id] = p.x; }
        state.t = ctx.time;
        if (ctx.time >= sec) ctx.finish({ scores: Object.fromEntries(ctx.ids.map((id, i) => [id, 10 - i])), winner: ctx.meta.mode === 'teams' || ctx.meta.mode === '1vAll' ? 0 : undefined, stats: { [ctx.ids[0]!]: { hits: 1 } } }, { outro: 0.05 });
      },
      bot() {},
    };
  },
});

export const TINY = [tinyMeta('ffa', 'ffa'), tinyMeta('duo', 'teams', { category: 'sport', view: '3d' }), tinyMeta('boss', '1vAll', { category: 'trivia' }), tinyMeta('pals', 'coop', { category: 'words' })];

type Party = ReturnType<typeof attachParty>;
export interface Host { port: number; party: Party; server: Server; stop(): Promise<void> }

export async function host(opts: Partial<PartyOptions> & { sec?: number } = {}): Promise<Host> {
  const { sec = 0.25, ...rest } = opts;
  const server = createServer((_req, res) => res.end('page'));
  const logic = tinyLogic(sec);
  const party = attachParty(server, { games: TINY, loadLogic: async () => logic, menuMs: 10, maxPerIp: 0, surprise: () => null, trustProxy: '', origins: [], ...rest, timings: { ...FAST, ...rest.timings } });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    port: (server.address() as AddressInfo).port, party, server,
    async stop() { party.stop(); server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); },
  };
}

export class Client {
  shell: ShellState | null = null;
  you: string | null = null;
  token: string | null = null;
  code = '';
  ctl: ControllerSpec | null = null;
  ctls = 0;
  /** Screen state put together from snapshots the way a TV does it. */
  state: any = null;
  fulls = 0; snaps = 0;
  errors: Extract<ServerMsg, { t: 'error' }>[] = [];
  phases: RoomPhase[] = [];
  closeCode = 0;
  onShell: ((s: ShellState) => void) | null = null;
  private static all: Client[] = [];
  private waiting = new Set<() => void>();

  private constructor(readonly ws: WebSocket) {
    ws.on('message', (raw) => { this.receive(JSON.parse(raw.toString())); for (const f of [...this.waiting]) f(); });
    ws.on('close', (c) => { this.closeCode = c; for (const f of [...this.waiting]) f(); });
    ws.on('error', () => { /* reported through close */ });
  }

  static async open(port: number, options: WebSocket.ClientOptions = {}) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, options);
    const c = new Client(ws); Client.all = [...Client.all.filter((o) => o.ws.readyState <= WebSocket.OPEN), c];
    await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    return c;
  }
  static async tv(port: number, code?: string, token?: string) {
    const c = await Client.open(port);
    c.send(code ? { t: 'hello', as: 'tv', code, token, view: true } : { t: 'create', view: true });
    await c.until(() => !!c.shell, 'TV welcome');
    return c;
  }
  static async player(port: number, code: string, name = '', token?: string, view = false) {
    const c = await Client.open(port);
    c.send({ t: 'hello', as: 'player', code, token, view });
    await c.until(() => !!c.shell || c.errors.length > 0, 'player welcome');
    if (name) { c.ui({ a: 'profile', name, done: true }); await c.until(() => c.me?.entered === true, `${name} entered`); }
    return c;
  }

  private receive(m: ServerMsg) {
    switch (m.t) {
      case 'welcome': this.you = m.you; this.token = m.token; this.code = m.code; return;
      case 'shell':
        if (this.phases.at(-1) !== m.s.phase || this.shell?.phaseId !== m.s.phaseId) this.phases.push(m.s.phase);
        this.shell = m.s; this.onShell?.(m.s);
        return;
      case 'ctl': this.ctl = m.spec; this.ctls++; return;
      case 'snap':
        this.snaps++;
        if (m.full) { this.fulls++; this.state = m.d; } else { if (!this.state) throw new Error('delta before a full snapshot'); this.state = { ...this.state, ...m.d }; }
        return;
      case 'error': this.errors.push(m);
    }
  }

  get me() { return this.shell?.players.find((p) => p.id === this.you); }
  get phase() { return this.shell?.phase; }
  player(id: string | null) { return this.shell?.players.find((p) => p.id === id); }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)); }
  ui(u: UiAction) { this.send({ t: 'ui', u }); }
  /** What only the host may do, done by whoever that is right now: one of these clients, or the screen itself while there is none. */
  run(u: UiAction) { const s = this.shell!; (s.unhosted ? this : Client.all.find((c) => c.code === this.code && c.you === s.vip && c.ws.readyState === WebSocket.OPEN)!).ui(u); }

  async until(ok: () => unknown, what: string, ms = 10_000): Promise<void> {
    if (ok()) return;
    await new Promise<void>((resolve, reject) => {
      const done = (err?: Error) => { clearTimeout(timer); this.waiting.delete(check); if (err) reject(err); else resolve(); };
      const check = () => { if (ok()) done(); };
      const timer = setTimeout(() => done(new Error(`waited ${ms} ms for: ${what} (phase ${this.phase}, close ${this.closeCode})`)), ms);
      this.waiting.add(check);
    });
  }
  inPhase(p: RoomPhase, ms?: number) { return this.until(() => this.phase === p, `phase ${p}`, ms); }
  closed(ms?: number) { return this.until(() => this.ws.readyState === WebSocket.CLOSED, 'socket closed', ms); }
  /** Drop off the network without a word. */
  vanish() { this.ws.terminate(); }

  /** Votes for the first option and presses ready as soon as either is asked for. */
  eager(option = 0) {
    let done = 0;
    this.onShell = (s) => {
      if (s.phaseId === done) return;
      if (s.phase === 'guide' && s.guide && !s.guide.picked) { done = s.phaseId; this.ui({ a: 'vote', id: s.guide.options[option]! }); }
      if (s.phase === 'intro') { done = s.phaseId; this.ui({ a: 'ready' }); }
    };
    if (this.shell) this.onShell(this.shell);
    return this;
  }
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** For what no client is told. The limit only says when to give up, so it can be long: a busy machine takes its time. */
export async function eventually(ok: () => unknown, what: string, ms = 30_000) {
  for (const till = Date.now() + ms; !ok(); await sleep(10)) if (Date.now() > till) throw new Error(`waited ${ms} ms for: ${what}`);
}
/** From now on nobody counts as asleep, however long this machine takes to deliver their pings. */
export const nobodyDozes = (h: Host, code: string) => { (h.party.rooms.get(code) as unknown as { deps: { timings: RoomTimings } }).deps.timings.quiet = 1000; };
