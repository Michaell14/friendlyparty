/** One connection per page: reconnects by itself, keeps the seat, exposes state as signals. */
import { computed, signal } from '@preact/signals';
import type { ClientMsg, RoomPlayer, ServerMsg, ShellState, UiAction } from '@/shared/protocol';
import { NO_NOTE, type PrivateNote } from '@/shared/surprises';
import type { Action, ControllerSpec, Pid } from '@/shared/types';

export type NetStatus = 'idle' | 'connecting' | 'online' | 'retrying' | 'failed';

export const status = signal<NetStatus>('idle');
export const shell = signal<ShellState | null>(null);
export const you = signal<Pid | null>(null);
/** The controller the server wants this player to see, plus the clock needed for its countdown. */
export const controller = signal<{ spec: ControllerSpec | null; time: number; at: number }>({ spec: null, time: 0, at: 0 });
/** What only this player may know: side job, own bet, own choice in Split or Steal. */
export const note = signal<PrivateNote>(NO_NOTE);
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
/** When the last message arrived. A dead line looks exactly like a quiet one, so every ping doubles as "are you there?". */
let heard = 0;
const PING_MS = 4000, QUIET_MS = 6500, DEAD_MS = 11_000, WAKE_MS = 2500;
/** Nothing comes through any more, although the socket still claims to be open: out of Wi-Fi range, router off. */
export const lineDead = signal(false);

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
const ask = () => raw({ t: 'ping', c: performance.now() });

/** Same seat, new socket: browsers can take minutes to admit that the old one is gone. */
function redial() {
  const old = ws;
  tries = Math.max(1, tries);
  open();
  old?.close();
}
function beat() {
  ask();
  if (status.peek() !== 'online' || document.hidden) return; // hidden pages get their timers and messages late
  const quiet = performance.now() - heard;
  if (quiet > DEAD_MS && navigator.onLine) redial(); else lineDead.value = quiet > QUIET_MS || !navigator.onLine;
}

function open() {
  clearTimeout(retryTimer);
  status.value = tries ? 'retrying' : 'connecting';
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () => {
    if (ws !== sock) return;
    if (!code) raw({ t: 'create', view: true });
    else raw({ t: 'hello', as: role.as, code, token: newcomer ? undefined : store.get(seatKey(code)) ?? undefined, view: role.view });
    bestRtt = Infinity;
    for (let i = 0; i < 4; i++) setTimeout(ask, i * 180);
  };
  clearInterval(pingTimer);
  pingTimer = window.setInterval(beat, PING_MS);
  heard = performance.now(); lineDead.value = false;
  sock.onmessage = (e) => { if (ws === sock) { heard = performance.now(); if (lineDead.peek()) lineDead.value = false; receive(JSON.parse(e.data)); } };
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
    case 'note': note.value = m.n; return;
    case 'ctl': controller.value = { spec: m.spec, time: m.time, at: performance.now() }; return;
    case 'pong': {
      const rtt = performance.now() - m.c;
      ping.value = Math.round(rtt);
      bestRtt += 2; // let old samples age out
      if (rtt <= bestRtt) { bestRtt = rtt; offset = m.s + rtt / 2 - Date.now(); }
      return;
    }
    case 'welcome':
      tries = 0; newcomer = false; code = m.code; you.value = m.you; status.value = 'online'; netError.value = null;
      if (m.token) store.set(seatKey(m.code), m.token);
      // The server let go of everything when the line dropped; a thumb that is still down counts again at once.
      sentX = sentY = sentB = 0; flushPad();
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
  wanted = true; newcomer = false; role = { as, view }; code = c.toUpperCase(); tries = 0; netError.value = null; shell.value = null; you.value = null;
  if (as === 'player') listen();
  if (as === 'player' && store.get(seatKey(code))) void seatInUse(code).then((taken) => { if (!wanted || ws || code !== c.toUpperCase()) return; newcomer = taken; open(); });
  else open();
}

/**
 * Tabs of one browser share their storage, so a second tab would push the first one out of its seat. Ask around first:
 * if another open tab is playing in this party, this one joins as somebody new.
 */
let tabs: BroadcastChannel | null = null, newcomer = false;
const tabId = Math.random().toString(36).slice(2);
function seatInUse(c: string): Promise<boolean> {
  const line = listen();
  if (!line) return Promise.resolve(false);
  return new Promise((done) => {
    const hear = (e: MessageEvent) => { if (e.data.a === 'mine' && e.data.code === c && e.data.to === tabId) end(true); };
    const end = (v: boolean) => { line.removeEventListener('message', hear); clearTimeout(id); done(v); };
    const id = setTimeout(() => end(false), 90);
    line.addEventListener('message', hear);
    line.postMessage({ a: 'who', code: c, from: tabId });
  });
}
function listen(): BroadcastChannel | null {
  if (tabs || typeof BroadcastChannel === 'undefined') return tabs;
  tabs = new BroadcastChannel('fp:seats');
  tabs.addEventListener('message', (e) => { if (e.data.a === 'who' && wanted && you.peek() && e.data.code === code) tabs!.postMessage({ a: 'mine', code, to: e.data.from }); });
  return tabs;
}
export const createParty = () => start('tv', true, '');
export const joinParty = (c: string, view: boolean) => start('player', view, c);
export const watchParty = (c: string) => start('tv', true, c);
export const hasSeat = (c: string) => !!store.get(seatKey(c.toUpperCase()));
export function stop() { wanted = false; lineDead.value = false; clearTimeout(retryTimer); clearInterval(pingTimer); const s = ws; ws = null; s?.close(); status.value = 'idle'; }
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

if (typeof document !== 'undefined') {
  // Phones freeze sockets in the background; reconnect the moment the player looks again.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pad(0, 0, 0); return; }
    if (!wanted) return;
    if (!ws || ws.readyState > 1) { tries = Math.min(tries, 1); open(); return; }
    if (ws.readyState !== WebSocket.OPEN) return;
    const sock = ws, since = heard = performance.now();
    ask();
    setTimeout(() => { if (ws === sock && heard === since && !document.hidden) redial(); }, WAKE_MS);
  });
  addEventListener('offline', () => { if (status.peek() === 'online') lineDead.value = true; });
  // Back on a network means a new address, so the old socket is of no use.
  addEventListener('online', () => { if (wanted && lineDead.peek()) redial(); });
}
