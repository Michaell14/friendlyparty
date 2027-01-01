/** WebSocket endpoint and room directory. Works with any http.Server. */
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { randomInt } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { Room, TIMINGS, type Conn, type RoomDeps, type RoomTimings } from './room';
import { DEFLATE, installFastDeflate } from './deflate';
import { Bucket, Doorman, clientIp, originAllowed, readMessage } from './guard';
import type { ServerMsg } from '../src/shared/protocol';
import type { SurpriseKind } from '../src/shared/surprises';
import { GAMES } from '../src/games/registry';
import { loadLogic } from '../src/games/logics';

// No vowels (no accidental words), no lookalikes (0/O, 1/I, 5/S, 8/B).
const CODE_CHARS = 'CDFGHJKLMNPQRTVWXZ';
/** People shout the code across the room, and these all rhyme. M and N sound alike too. */
const RHYMES = /[CDGPTVZ].*[CDGPTVZ]/, HUMS = /M.*N|N.*M/;
/** Four letters that survive being read out loud: 49,027 of them. */
export function roomCode(): string {
  for (;;) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    if (!RHYMES.test(code) && !HUMS.test(code)) return code;
  }
}
const FAST_MS = 1000 / 60, SLEEPY_MS = 2000;
/** Eight players plus a few extra screens. */
const MAX_CONNS_PER_ROOM = 20;
const MAX_MSGS_PER_SEC = 140;
/** A drawing is up to ~100 KB and comes once in a while; steady traffic is a few hundred bytes a second. */
const BYTES_PER_SEC = 64 * 1024, BYTES_BURST = 1024 * 1024;
/** Messages shorter than this go out as they are: there is next to nothing to save. */
const COMPRESS_FROM = 100;
/** So much waiting for one device means that it has stopped reading its mail, however lively it still sounds. */
const DEAF_BYTES = 2 * 1024 * 1024;
const HELLO_WITHIN_MS = 15_000;
/** When all places are taken, a party that everybody has left makes room after this long instead of emptyMs. */
const MAKE_ROOM_MS = 60_000;
/** The client pings every 2 s, or once a minute from a browser tab that has been in the background for long. */
const SILENT_MS = 75_000;

export interface PartyOptions {
  games: RoomDeps['games'];
  loadLogic: RoomDeps['loadLogic'];
  timings: Partial<RoomTimings>;
  /** See RoomDeps. FP_SURPRISE=pirate (envelope, mission, allin, antenna, duel) gives every round but the first that surprise. */
  surprise?: RoomDeps['surprise'];
  maxRooms: number;
  /** Simultaneous connections from one public address; 0 = no limit. */
  maxPerIp: number;
  /** See clientIp() in guard.ts. */
  trustProxy: string;
  /** Extra web origins allowed to connect, besides our own; '*' = any. */
  origins: string[];
  /** A room without any connection is forgotten after this long. */
  emptyMs: number;
  /** A party nobody has touched for this long is closed, so forgotten tabs do not keep a paid machine awake. */
  idleMs: number;
  /** Compress messages. Only worth switching off to measure what it does. */
  deflate: boolean;
  /** Pace of rooms without a running minigame, in ms. */
  menuMs: number;
  /** Turn away upgrade requests for other paths. Off in development, where Vite has a socket of its own. */
  exclusive: boolean;
}

const minutes = (v: string | undefined, fallback: number) => (Number(v) > 0 ? Number(v) : fallback) * 60_000;
const envOptions = (env = process.env): PartyOptions => ({
  games: GAMES, loadLogic, timings: {},
  surprise: env.FP_SURPRISE ? (round) => (round > 1 ? (env.FP_SURPRISE as SurpriseKind) : null) : undefined,
  maxRooms: Number(env.FP_MAX_ROOMS) || 300,
  maxPerIp: env.FP_MAX_PER_IP === undefined ? 120 : Number(env.FP_MAX_PER_IP) || 0,
  trustProxy: env.FP_TRUST_PROXY ?? '',
  origins: (env.FP_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  emptyMs: minutes(env.FP_EMPTY_MINUTES, 10),
  idleMs: minutes(env.FP_IDLE_MINUTES, 25),
  menuMs: 100,
  deflate: env.FP_DEFLATE !== 'off',
  exclusive: false,
});

interface Link { ws: WebSocket; conn: Conn; room: Room | null; openedAt: number; ip: string | null; bytes: Bucket; msgs: Bucket; misses: number }

export function attachParty(server: Server, overrides: Partial<PartyOptions> = {}) {
  const opt: PartyOptions = { ...envOptions(), ...overrides };
  const deps: RoomDeps = { games: opt.games, loadLogic: opt.loadLogic, timings: { ...TIMINGS, ...opt.timings }, surprise: opt.surprise };
  const quietMs = deps.timings.quiet * 1000;
  const rooms = new Map<string, Room>();
  const links = new Set<Link>();
  const doorman = new Doorman(opt.maxPerIp || Infinity);
  let nextId = 1, stopping = false, refusedOrigin = false;

  if (opt.deflate) installFastDeflate();
  // No window sizes here: ws turns away every browser that did not offer to have its window limited, Firefox and Safari among them.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024, clientTracking: false, skipUTF8Validation: true, perMessageDeflate: opt.deflate && DEFLATE });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/ws') { if (opt.exclusive) refuse(socket, '404 Not Found'); return; }
    if (stopping) { refuse(socket, '503 Service Unavailable'); return; }
    if (!originAllowed(req, opt.origins, opt.trustProxy)) {
      if (!refusedOrigin) { refusedOrigin = true; console.warn(`[party] refused a connection from ${String(req.headers.origin).slice(0, 100)}. If that is your own address, add it to FP_ORIGINS.`); }
      refuse(socket, '403 Forbidden');
      return;
    }
    const ip = clientIp(req, opt.trustProxy);
    if (!doorman.enter(ip)) { refuse(socket, '429 Too Many Requests'); return; }
    let entered = false;
    socket.once('close', () => { if (!entered) doorman.leave(ip); });
    wss.handleUpgrade(req, socket, head, (ws) => { entered = true; onSocket(ws, socket, ip); });
  });

  function refuse(socket: Duplex, status: string) {
    socket.on('error', () => { /* already gone */ });
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }

  function newRoom(): Room | null {
    if (stopping || overloaded() || (rooms.size >= opt.maxRooms && !makeRoom())) return null;
    for (let tries = 0; tries < 200; tries++) {
      const code = roomCode();
      if (!rooms.has(code)) { const r = new Room(code, deps); rooms.set(code, r); return r; }
    }
    return null;
  }

  /** Booked out. Is there a party nobody is at any more? */
  function makeRoom(): boolean {
    let oldest: Room | undefined;
    for (const r of rooms.values()) if (!r.conns.size && r.emptySince < (oldest?.emptySince ?? Infinity)) oldest = r;
    if (!oldest || Date.now() - oldest.emptySince < MAKE_ROOM_MS) return false;
    oldest.close();
    return rooms.delete(oldest.code);
  }

  function onSocket(ws: WebSocket, socket: Duplex, ip: string | null) {
    const now = Date.now();
    let held = false;
    const conn: Conn = {
      id: nextId++, pid: null, view: false, isTv: false, needFull: true, fullAt: 0, heardAt: now,
      send: (data) => {
        if (ws.readyState !== ws.OPEN) return;
        if (ws.bufferedAmount > DEAF_BYTES) { ws.terminate(); return; }
        // What is said in one breath goes out in one packet.
        if (!held) { held = true; socket.cork(); process.nextTick(() => { held = false; socket.uncork(); }); }
        ws.send(data, { binary: false, compress: data.length >= COMPRESS_FROM });
      },
      backlog: () => ws.bufferedAmount,
      close: () => ws.close(),
    };
    const link: Link = { ws, conn, room: null, openedAt: now, ip, bytes: new Bucket(BYTES_PER_SEC, BYTES_BURST), msgs: new Bucket(MAX_MSGS_PER_SEC, MAX_MSGS_PER_SEC), misses: 0 };
    links.add(link);
    wake();
    ws.on('close', () => { links.delete(link); doorman.leave(ip); link.room?.detach(conn); link.room = null; });
    ws.on('error', () => ws.terminate());
    // One bad message must never take the other parties down with it.
    ws.on('message', (raw) => { try { onMessage(link, raw as Buffer); } catch (err) { console.error('[party] message', err); } });
  }

  function onMessage(link: Link, raw: Buffer) {
    const { conn, room } = link, now = Date.now();
    if (!link.msgs.take(1, now) || !link.bytes.take(raw.length, now)) return;
    const gap = now - conn.heardAt;
    conn.heardAt = now;
    const msg = readMessage(raw.toString());
    if (!msg) return;
    if (room && gap > quietMs) room.hear(conn);
    if (msg.t === 'ping') { conn.send(JSON.stringify({ t: 'pong', c: msg.c, s: now } satisfies ServerMsg)); return; }
    if (room) { if (!room.closed) room.onMessage(conn, msg); return; }

    const fail = (code: Extract<ServerMsg, { t: 'error' }>['code'], text: string) => conn.send(JSON.stringify({ t: 'error', code, text } satisfies ServerMsg));
    if (msg.t === 'create') {
      const made = doorman.mayCreate(link.ip) ? newRoom() : null;
      if (!made) { fail('full', 'The studio is fully booked. Try again in a minute.'); return; }
      link.room = made;
      made.attach(conn, msg);
      wake();
    } else if (msg.t === 'hello') {
      const code = (msg.code ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      const found = rooms.get(code);
      if (!found) {
        fail('no-room', `There is no party with the code ${code || '????'}. Check the code on the TV.`);
        // Four letters are easy to try out one by one. People mistype a few times; guessing machines are shown the door.
        if (++link.misses > 8 || !doorman.missed(link.ip)) link.ws.close();
        return;
      }
      if (found.conns.size >= MAX_CONNS_PER_ROOM) { fail('full', 'Too many screens are watching this party. Close one and try again.'); return; }
      link.room = found;
      found.attach(conn, msg);
      wake();
    }
  }

  // One clock for all rooms: 60 Hz while a minigame is running somewhere, 10 Hz for menus, a glance every
  // two seconds while nobody is connected, and no timer at all without rooms – an idle server costs nothing.
  let timer: ReturnType<typeof setTimeout> | null = null;
  let due = 0, lag = 0, housekeeping = 0;
  /** Smoothed delay of the 60 Hz clock. A machine that cannot keep up protects the parties it already has. */
  const overloaded = () => lag > 25;

  function wake() {
    if (timer) clearTimeout(timer);
    due = performance.now();
    timer = setTimeout(beat, 0);
  }

  function beat() {
    const t = performance.now();
    let pace = rooms.size || links.size ? SLEEPY_MS : 0;
    for (const room of rooms.values()) {
      if (!room.conns.size) continue;
      if (t >= room.nextBeat) {
        try { room.update(t); } catch (err) { room.rescue(err); }
        room.nextBeat = room.busy ? 0 : t + opt.menuMs * 0.95;
      }
      pace = Math.min(pace, room.busy ? FAST_MS : opt.menuMs);
    }
    if (pace === FAST_MS) lag += (Math.min(500, t - due) - lag) * 0.01; else lag = 0;
    if (t > housekeeping) { housekeeping = t + 5000; tidy(Date.now()); }
    if (!pace) { timer = null; return; }
    // Aim at a fixed grid so timer jitter does not add up.
    due = Math.max(due + pace, t);
    timer = setTimeout(beat, Math.max(0, due - performance.now()));
  }

  function tidy(now: number) {
    for (const [code, room] of rooms) {
      const empty = !room.conns.size && now - room.emptySince > opt.emptyMs;
      if (!empty && now - room.lastTouch <= opt.idleMs) continue;
      room.close('Nobody was watching, so we went off the air. Start a new party any time.');
      rooms.delete(code);
    }
    for (const l of links) {
      if (now - l.conn.heardAt > SILENT_MS) l.ws.terminate(); // vanished without saying goodbye
      else if (!l.room && now - l.openedAt > HELLO_WITHIN_MS) l.ws.close();
    }
    doorman.sweep();
  }

  return {
    rooms,
    /** For /healthz and the load test. No names, no codes. */
    stats() {
      let playing = 0, people = 0;
      for (const r of rooms.values()) { if (r.busy) playing++; people += r.people; }
      return { rooms: rooms.size, playing, people, connections: links.size, lagMs: Math.round(lag * 10) / 10, overloaded: overloaded() };
    },
    /** Hang up on everybody with "service restart": browsers come back by themselves and find the new process. */
    stop() {
      stopping = true;
      if (timer) clearTimeout(timer);
      timer = null;
      for (const r of rooms.values()) r.closed = true;
      rooms.clear();
      for (const l of links) l.ws.close(1012, 'restarting');
      // Phones that are asleep never answer the goodbye.
      setTimeout(() => { for (const l of links) l.ws.terminate(); }, 800).unref();
      wss.close();
    },
  };
}
