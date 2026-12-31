/** One connection per page: reconnects by itself, keeps the seat, exposes state as signals. */
import { computed, signal } from '@preact/signals';
import type { ClientMsg, RoomPlayer, ServerMsg, ShellState, UiAction } from '@/shared/protocol';
import type { Action, ControllerSpec, Pid } from '@/shared/types';

export type NetStatus = 'idle' | 'connecting' | 'online' | 'retrying' | 'failed';

export const status = signal<NetStatus>('idle');
export const shell = signal<ShellState | null>(null);
export const you = signal<Pid | null>(null);
/** The controller the server wants this player to see, plus the clock needed for its countdown. */
export const controller = signal<{ spec: ControllerSpec | null; time: number; at: number }>({ spec: null, time: 0, at: 0 });
export const netError = signal<Extract<ServerMsg, { t: 'error' }> | null>(null);
export const me = computed<RoomPlayer | null>(() => shell.value?.players.find((p) => p.id === you.value) ?? null);
export const isVip = computed(() => !!you.value && shell.value?.vip === you.value);

type StreamMsg = Extract<ServerMsg, { t: 'snap' | 'ev' | 'react' | 'buzz' }>;
const streams = new Set<(m: StreamMsg) => void>();
/** Snapshots, game events, reactions and vibrations bypass signals to stay cheap. */
export function onStream(fn: (m: StreamMsg) => void): () => void { streams.add(fn); return () => streams.delete(fn); }

let ws: WebSocket | null = null;
let role: { as: 'tv' | 'player'; view: boolean } = { as: 'player', view: false };
let code = '';
let tries = 0;
let retryTimer = 0;
let pingTimer = 0;
let offset = 0; // server clock minus ours, ms
let bestRtt = Infinity;
let wanted = false;

const seatKey = (c: string) => `fp:seat:${c}`;
const store = {
  get(k: string) { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch { return null; } },
  // sessionStorage lets two tabs on one computer be two players; localStorage survives a closed tab.
  set(k: string, v: string) { try { sessionStorage.setItem(k, v); localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch { /* private mode */ } },
};

/** Server time in ms. */
export const serverNow = () => Date.now() + offset;
export const ping = signal(0);

function raw(msg: ClientMsg) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); }

function open() {
  clearTimeout(retryTimer);
  status.value = tries ? 'retrying' : 'connecting';
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () => {
    if (ws !== sock) return;
    if (!code) raw({ t: 'create', view: true });
    else raw({ t: 'hello', as: role.as, code, token: store.get(seatKey(code)) ?? undefined, view: role.view });
    bestRtt = Infinity;
    for (let i = 0; i < 4; i++) setTimeout(() => raw({ t: 'ping', c: performance.now() }), i * 180);
    clearInterval(pingTimer);
    pingTimer = window.setInterval(() => raw({ t: 'ping', c: performance.now() }), 5000);
  };
  sock.onmessage = (e) => { if (ws === sock) receive(JSON.parse(e.data)); };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    clearInterval(pingTimer);
    if (!wanted) return;
    tries++;
    status.value = 'retrying';
    retryTimer = window.setTimeout(open, Math.min(4000, 250 * 1.6 ** tries));
  };
}

function receive(m: ServerMsg) {
  switch (m.t) {
    case 'snap': case 'ev': case 'react': for (const f of streams) f(m); return;
    case 'buzz': vibrate(m.p); for (const f of streams) f(m); return;
    case 'shell': shell.value = m.s; return;
    case 'ctl': controller.value = { spec: m.spec, time: m.time, at: performance.now() }; return;
    case 'pong': {
      const rtt = performance.now() - m.c;
      ping.value = Math.round(rtt);
      bestRtt += 2; // let old samples age out
      if (rtt <= bestRtt) { bestRtt = rtt; offset = m.s + rtt / 2 - Date.now(); }
      return;
    }
    case 'welcome':
      tries = 0; code = m.code; you.value = m.you; status.value = 'online'; netError.value = null;
      if (m.token) store.set(seatKey(m.code), m.token);
      return;
    case 'error':
      netError.value = m;
      if (m.code === 'no-room' || m.code === 'kicked' || m.code === 'closed') {
        if (m.code !== 'no-room' || tries > 0) store.del(seatKey(code));
        wanted = false; status.value = 'failed'; ws?.close(); shell.value = m.code === 'closed' ? shell.value : null;
      }
  }
}

function start(as: 'tv' | 'player', view: boolean, c: string) {
  stop();
  wanted = true; role = { as, view }; code = c.toUpperCase(); tries = 0; netError.value = null; shell.value = null; you.value = null;
  open();
}
export const createParty = () => start('tv', true, '');
export const joinParty = (c: string, view: boolean) => start('player', view, c);
export const watchParty = (c: string) => start('tv', true, c);
export const hasSeat = (c: string) => !!store.get(seatKey(c.toUpperCase()));
export function stop() { wanted = false; clearTimeout(retryTimer); clearInterval(pingTimer); const s = ws; ws = null; s?.close(); status.value = 'idle'; }
/** Leave for good: gives up the seat. */
export function leaveParty() { ui({ a: 'leave' }); store.del(seatKey(code)); setTimeout(stop, 60); shell.value = null; you.value = null; }

export const ui = (u: UiAction) => raw({ t: 'ui', u });
export const act = (a: Action) => raw({ t: 'act', act: a, at: serverNow() });
/** A TV takes a seat of its own (laptop that hosts and plays). */
export const sit = () => raw({ t: 'sit' });
export function setView(on: boolean) { role.view = on; raw({ t: 'view', on }); }

let padX = 0, padY = 0, padB = 0, sentX = 0, sentY = 0, sentB = 0, padQueued = false;
/**
 * Report the gamepad. Button changes go out at once; stick motion is limited to ~40 messages a second
 * and to changes you could notice.
 */
export function pad(x: number, y: number, buttons: number) {
  padX = Math.round(x * 50) / 50; padY = Math.round(y * 50) / 50; padB = buttons;
  if (padB !== sentB) { flushPad(); return; }
  if (padQueued || (padX === sentX && padY === sentY)) return;
  padQueued = true;
  setTimeout(() => { padQueued = false; flushPad(); }, 24);
}
function flushPad() {
  if (padX === sentX && padY === sentY && padB === sentB) return;
  sentX = padX; sentY = padY; sentB = padB;
  raw({ t: 'p', x: padX, y: padY, b: padB, at: serverNow() });
}

const PATTERNS = { tick: [12], hit: [45], win: [40, 50, 40, 50, 120], lose: [180] };
export let haptics = true;
export const setHaptics = (on: boolean) => { haptics = on; };
export function vibrate(p: keyof typeof PATTERNS | number[]) {
  if (!haptics || !('vibrate' in navigator)) return;
  try { navigator.vibrate(Array.isArray(p) ? p : PATTERNS[p]); } catch { /* not allowed yet */ }
}

// Phones freeze sockets in the background; reconnect the moment the player looks again.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pad(0, 0, 0); return; }
  if (wanted && (!ws || ws.readyState > 1)) { tries = Math.min(tries, 1); open(); } else raw({ t: 'ping', c: performance.now() });
});
