/** Everything between the open internet and a room: message shapes, budgets, who may connect. */
import type { IncomingMessage } from 'node:http';
import { PHOTO_CHARS, type ClientMsg } from '../src/shared/protocol';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

/**
 * Text from a socket → a message with the promised types, or null. Rebuilt field by field, so nothing a
 * stranger invents (extra keys, objects where a string belongs) travels further than this function.
 * `ui.u` and `act.act` keep their payload; the room and the runner check those against the game's state.
 */
export function readMessage(text: string): ClientMsg | null {
  let m: unknown;
  try { m = JSON.parse(text); } catch { return null; }
  if (!isObj(m)) return null;
  switch (m.t) {
    case 'p': return { t: 'p', x: num(m.x), y: num(m.y), b: num(m.b) & 15, at: num(m.at) };
    case 'ping': return { t: 'ping', c: num(m.c) };
    case 'act': return isObj(m.act) && typeof m.act.k === 'string' ? { t: 'act', act: m.act as any, at: num(m.at) } : null;
    case 'ui': return isObj(m.u) && typeof m.u.a === 'string' ? { t: 'ui', u: m.u as any } : null;
    case 'photo': return typeof m.data === 'string' && m.data.length <= PHOTO_CHARS ? { t: 'photo', i: num(m.i), n: num(m.n), caption: str(m.caption, 90) ?? '', data: m.data } : null;
    case 'view': return { t: 'view', on: m.on === true };
    case 'sit': return { t: 'sit' };
    case 'claim': return typeof m.pid === 'string' ? { t: 'claim', pid: m.pid.slice(0, 16) } : null;
    case 'create': return { t: 'create', view: true };
    case 'hello': return { t: 'hello', as: m.as === 'tv' ? 'tv' : 'player', code: str(m.code, 16), token: str(m.token, 64), view: m.view === true };
    default: return null;
  }
}

/** Token bucket: `rate` per second on average, bursts up to `burst`. */
export class Bucket {
  private left: number;
  private at = Date.now();
  constructor(private rate: number, private burst: number) { this.left = burst; }
  take(n = 1, now = Date.now()): boolean {
    this.left = Math.min(this.burst, this.left + (Math.max(0, now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.left < n) return false;
    this.left -= n;
    return true;
  }
  get full() { return this.left + ((Date.now() - this.at) / 1000) * this.rate >= this.burst; }
}

const PRIVATE = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd]|fe80:)/i;
export const isPrivateIp = (ip: string) => PRIVATE.test(ip);
const plainIp = (ip: string) => ip.trim().replace(/^::ffff:/i, '');

/**
 * The address limits are counted against. Forwarding headers can be forged by anyone, so they only count
 * when the owner says there is a proxy (FP_TRUST_PROXY):
 *   a number n       X-Forwarded-For, n-th entry from the right (1 = added by the proxy in front of us)
 *   a header name    e.g. fly-client-ip or cf-connecting-ip, which the platform always overwrites
 * Returns null when the visitor cannot be told apart (home network, or a proxy nobody configured): no per-address limits then.
 */
export function clientIp(req: IncomingMessage, trust: string): string | null {
  const hops = Number(trust);
  if (trust && Number.isInteger(hops) && hops > 0) {
    const list = String(req.headers['x-forwarded-for'] ?? '').split(',').map(plainIp).filter(Boolean);
    const ip = list[list.length - hops];
    if (ip) return ip;
  } else if (trust && trust !== '0') {
    const v = req.headers[trust.toLowerCase()];
    if (typeof v === 'string' && v) return plainIp(v);
  }
  const direct = plainIp(req.socket.remoteAddress ?? '');
  return !direct || isPrivateIp(direct) ? null : direct;
}

/**
 * Browsers name the page a socket was opened from. Only our own pages may, so nobody can run their site on
 * this server's bill. Same host always passes, which covers localhost, LAN addresses, tunnels and custom domains alike.
 */
export function originAllowed(req: IncomingMessage, extra: string[], trust: string): boolean {
  const origin = req.headers.origin;
  if (!origin || extra.includes('*')) return true; // no Origin header: not a browser, so not somebody else's page
  let host: string;
  try { host = new URL(origin).host.toLowerCase(); } catch { return false; }
  if (host === String(req.headers.host ?? '').toLowerCase()) return true;
  if (trust && host === String(req.headers['x-forwarded-host'] ?? '').toLowerCase()) return true;
  return extra.some((o) => o.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '') === host);
}

interface Visitor { conns: number; joins: Bucket; rooms: Bucket }

/** Per-address limits. Generous: a whole office can sit behind one address. */
export class Doorman {
  private seen = new Map<string, Visitor>();
  constructor(private maxConns: number) {}

  private visitor(ip: string): Visitor {
    let v = this.seen.get(ip);
    if (!v) { v = { conns: 0, joins: new Bucket(0.5, 40), rooms: new Bucket(1 / 20, 20) }; this.seen.set(ip, v); }
    return v;
  }
  enter(ip: string | null): boolean {
    if (ip === null) return true;
    const v = this.visitor(ip);
    if (v.conns >= this.maxConns) return false;
    v.conns++;
    return true;
  }
  leave(ip: string | null) { if (ip !== null) { const v = this.seen.get(ip); if (v) v.conns = Math.max(0, v.conns - 1); } }
  /** A wrong room code. false = this address is guessing. */
  missed(ip: string | null): boolean { return ip === null || this.visitor(ip).joins.take(); }
  mayCreate(ip: string | null): boolean { return ip === null || this.visitor(ip).rooms.take(); }
  /** Forget addresses with nothing left to remember. */
  sweep() { for (const [ip, v] of this.seen) if (!v.conns && v.joins.full && v.rooms.full) this.seen.delete(ip); }
  get size() { return this.seen.size; }
}
