/** WebSocket endpoint and room directory. Works with any http.Server. */
import type { IncomingMessage, Server } from 'node:http';
import { randomInt } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { Room, type Conn } from './room';
import type { ClientMsg, ServerMsg } from '../src/shared/protocol';

// No vowels (no accidental words), no lookalikes (0/O, 1/I, 5/S, 8/B).
const CODE_CHARS = 'CDFGHJKLMNPQRTVWXZ';
const MAX_ROOMS = 400;
const EMPTY_ROOM_MS = 5 * 60_000;
const MAX_MSGS_PER_SEC = 140;

export function attachParty(server: Server) {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024, perMessageDeflate: { threshold: 2048, zlibDeflateOptions: { level: 1 }, concurrencyLimit: 4 } });
  let nextId = 1;

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return; // Vite's HMR socket shares the server in dev
    wss.handleUpgrade(req, socket, head, (ws) => onSocket(ws));
  });

  function newRoom(): Room | null {
    if (rooms.size >= MAX_ROOMS) return null;
    for (let tries = 0; tries < 200; tries++) {
      const code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      if (!rooms.has(code)) { const r = new Room(code); rooms.set(code, r); return r; }
    }
    return null;
  }

  function onSocket(ws: WebSocket) {
    let room: Room | null = null;
    let alive = true, budget = MAX_MSGS_PER_SEC, budgetAt = Date.now();
    const conn: Conn = {
      id: nextId++, pid: null, view: false, isTv: false, needFull: true,
      send: (text) => { if (ws.readyState === ws.OPEN) ws.send(text); },
      backlog: () => ws.bufferedAmount,
      close: () => ws.close(),
    };
    const fail = (code: Extract<ServerMsg, { t: 'error' }>['code'], text: string) => conn.send(JSON.stringify({ t: 'error', code, text } satisfies ServerMsg));

    ws.on('pong', () => { alive = true; });
    const heart = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; ws.ping(); }, 15_000);
    ws.on('close', () => { clearInterval(heart); room?.detach(conn); });
    ws.on('error', () => ws.terminate());
    ws.on('message', (raw) => {
      const now = Date.now();
      budget = Math.min(MAX_MSGS_PER_SEC, budget + ((now - budgetAt) / 1000) * MAX_MSGS_PER_SEC); budgetAt = now;
      if (--budget < 0) return;
      let msg: ClientMsg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'ping') { conn.send(JSON.stringify({ t: 'pong', c: msg.c, s: now } satisfies ServerMsg)); return; }
      if (room) { if (!room.closed) try { room.onMessage(conn, msg); } catch (err) { console.error('[room] message', err); } return; }
      if (msg.t === 'create') {
        room = newRoom();
        if (!room) return fail('full', 'The studio is fully booked. Try again in a minute.');
        room.attach(conn, msg);
      } else if (msg.t === 'hello') {
        const code = String(msg.code ?? '').toUpperCase().replace(/[^A-Z]/g, '');
        const found = rooms.get(code);
        if (!found) return fail('no-room', `No party with the code ${code.slice(0, 4) || '????'}.`);
        room = found;
        room.attach(conn, msg);
      }
    });
  }

  let last = performance.now();
  const clock = setInterval(() => {
    const t = performance.now(), dt = Math.min(0.25, (t - last) / 1000);
    last = t;
    for (const [code, room] of rooms) {
      try { if (room.conns.size) room.update(dt); } catch (err) { console.error(`[room ${code}]`, err); }
      if (!room.conns.size && Date.now() - room.emptySince > EMPTY_ROOM_MS) { room.close(); rooms.delete(code); }
    }
  }, 1000 / 60);

  return {
    rooms,
    stop() { clearInterval(clock); for (const r of rooms.values()) r.close(); rooms.clear(); wss.close(); },
  };
}
