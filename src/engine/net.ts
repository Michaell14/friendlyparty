/** One connection per page: reconnects by itself, keeps the seat, exposes state as signals. */
import { computed, signal } from '@preact/signals';
import type { ClientMsg, RoomPlayer, ServerMsg, ShellState, UiAction } from '@/shared/protocol';
import { NO_NOTE, type PrivateNote } from '@/shared/surprises';
import type { Action, ControllerSpec, Pid } from '@/shared/types';
import { reachable, reloadOnce, settled, troubled } from './reload';

export type NetStatus = 'idle' | 'connecting' | 'online' | 'retrying' | 'failed';

export const status = signal<NetStatus>('idle');
export const shell = signal<ShellState | null>(null);
export const you = signal<Pid | null>(null);
/** The controller the server wants this player to see, plus the clock needed for its countdown. */
export const controller = signal<{ spec: ControllerSpec | null; time: number; at: number }>({ spec: null, time: 0, at: 0 });
/** What only this player may know: side job, own bet, own choice in Split or Steal. */
export const note = signal<PrivateNote>(NO_NOTE);
/** Photos of the finale's album this device has asked for, by number, as data URLs. Gone when the finale is. */
export const photos = signal<Record<number, string>>({});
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
const LOOK_MS = 1000, PING_MS = 2000, QUIET_MS = 4200, DEAD_MS = 7000, WAKE_MS = 2500;
/** Nothing comes through any more, although the socket still claims to be open: out of Wi-Fi range, router off. */
export const lineDead = signal(false);
/** Since when somebody has been looking at a screen without a connection, in performance.now() ms. 0 while all is well. */
export const waiting = signal(0);
/**
 * How long one attempt may take before the next one: a connection can hang for minutes without failing, on iPhones after a nap above all.
 * It gets longer each time, or a really slow network would never get through. Straight after waking up nobody has that patience.
 */
const DIAL_MS = [4000, 4000, 7000, 10_000];
let dialTimer = 0, dialedAt = 0, wokeAt = 0, askedAt = 0, beatAt = 0;
/** Attempts in a row that hung: no answer, no refusal. */
let hung = 0;

const seatKey = (c: string) => `fp:seat:${c}`;
const store = {
  get(k: string) { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch { return null; } },
  // sessionStorage lets two tabs on one computer be two players; localStorage survives a closed tab.
  set(k: string, v: string) { try { sessionStorage.setItem(k, v); localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch { /* private mode */ } },
};

/** Server time in ms. */
export const serverNow = () => Date.now() + offset;
/** The same, but it stands still while the party is paused. For everything that is revealed step by step: a pause must not give away what the TV has yet to show. */
export const partyNow = () => shell.peek()?.paused?.at ?? serverNow();
export const ping = signal(0);

function raw(msg: ClientMsg) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); }
const ask = () => { askedAt = performance.now(); raw({ t: 'ping', c: askedAt }); };
const silent = (since = performance.now()) => { lineDead.value = true; waiting.value ||= since; };

/** Same seat, new socket: browsers can take minutes to admit that the old one is gone. */
function redial() {
  const old = ws;
  tries = Math.max(1, tries);
  open();
  old?.close();
}
function beat() {
  const now = performance.now(), late = now - beatAt > LOOK_MS + 1200;
  beatAt = now;
  if (now - askedAt > PING_MS - 100) ask();
  if (status.peek() !== 'online' || document.hidden) return; // hidden pages get their timers and messages late
  // The page itself was busy, loading a game for example. Its mail is still waiting to be read, so this says nothing about the line.
  if (late) { heard = now; return; }
  const quiet = now - heard;
  if (quiet > QUIET_MS || !navigator.onLine) silent(); else if (lineDead.peek()) { lineDead.value = false; waiting.value = 0; }
  if (quiet > DEAD_MS && navigator.onLine) redial();
}
/** This attempt has neither worked nor failed. Dial again; if that keeps happening although the server is there, the page itself is stuck. */
function giveUp(sock: WebSocket) {
  if (ws !== sock || !wanted) return;
  tries++;
  if (!document.hidden) hung++;
  // A TV would lose its sound and full screen, so only phones start over by themselves.
  if (hung === 2 && role.as === 'player') void reloadOnce('line', () => wanted && status.peek() !== 'online', waiting.peek());
  redial();
}
const patience = () => (Date.now() - wokeAt < 8000 ? WAKE_MS : DIAL_MS[Math.min(hung, DIAL_MS.length - 1)]!);

/** A phone nobody looks at stays quiet: the server hung up because it slept, and would give it somebody's place over and over again. */
function redialSeen() {
  if (role.as === 'tv' || !document.hidden) open();
  else { waiting.value = 0; retryTimer = window.setTimeout(redialSeen, LOOK_MS); }
}

function open() {
  clearTimeout(retryTimer); clearTimeout(dialTimer);
  status.value = tries ? 'retrying' : 'connecting';
  waiting.value ||= performance.now();
  dialedAt = Date.now();
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = sock;
  dialTimer = window.setTimeout(giveUp, patience(), sock);
  sock.onopen = () => {
    if (ws !== sock) return;
    // Open is not enough: something in between may accept and never pass anything on. The welcome counts.
    clearTimeout(dialTimer);
    dialTimer = window.setTimeout(giveUp, patience(), sock);
    if (!code) raw({ t: 'create', view: true });
    else raw({ t: 'hello', as: role.as, code, token: newcomer ? undefined : store.get(seatKey(code)) ?? undefined, view: role.view });
    bestRtt = Infinity;
    for (let i = 0; i < 4; i++) setTimeout(ask, i * 180);
  };
  clearInterval(pingTimer);
  pingTimer = window.setInterval(beat, LOOK_MS);
  heard = beatAt = performance.now(); lineDead.value = false;
  sock.onmessage = (e) => { if (ws === sock) { heard = performance.now(); if (lineDead.peek()) { lineDead.value = false; if (status.peek() === 'online') waiting.value = 0; } receive(JSON.parse(e.data)); } };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    clearInterval(pingTimer); clearTimeout(dialTimer);
    if (!wanted) return;
    waiting.value ||= performance.now();
    tries++;
    status.value = 'retrying';
    retryTimer = window.setTimeout(redialSeen, Math.min(4000, 250 * 1.6 ** tries));
  };
}

function receive(m: ServerMsg) {
  switch (m.t) {
    case 'snap': case 'ev': case 'react': for (const f of streams) f(m); return;
    case 'buzz': vibrate(m.p); for (const f of streams) f(m); return;
    case 'shell': if (m.s.phase !== 'finale' && Object.keys(photos.peek()).length) photos.value = {}; shell.value = m.s; return;
    case 'note': note.value = m.n; return;
    case 'photo': photos.value = { ...photos.peek(), [m.i]: m.data }; return;
    case 'ctl': controller.value = { spec: m.spec, time: m.time, at: performance.now() }; return;
    case 'pong': {
      const rtt = performance.now() - m.c;
      ping.value = Math.round(rtt);
      bestRtt += 2; // let old samples age out
      if (rtt <= bestRtt) { bestRtt = rtt; offset = m.s + rtt / 2 - Date.now(); }
      return;
    }
    case 'welcome':
      tries = hung = 0; clearTimeout(dialTimer); waiting.value = 0; settled('line');
      newcomer = false; code = m.code; you.value = m.you; status.value = 'online'; netError.value = null;
      if (m.token) store.set(seatKey(m.code), m.token);
      // The server let go of everything when the line dropped; a thumb that is still down counts again at once.
      sentX = sentY = sentB = 0; flushPad();
      return;
    case 'error':
      netError.value = m;
      if (m.code === 'no-room' || m.code === 'kicked' || m.code === 'closed' || m.code === 'tab' || m.code === 'moved' || (m.code === 'full' && status.peek() !== 'online')) {
        // The other tab goes on with the same key, and a mistyped code says nothing about the seat.
        if (m.code === 'kicked' || m.code === 'closed' || m.code === 'moved' || (m.code === 'no-room' && tries > 0)) store.del(seatKey(code));
        wanted = false; clearTimeout(dialTimer); clearInterval(pingTimer); waiting.value = 0;
        status.value = 'failed'; ws?.close(); shell.value = m.code === 'closed' ? shell.value : null;
      }
  }
}

/** `force`: take the seat back from another tab without asking around. */
function start(as: 'tv' | 'player', view: boolean, c: string, force = false) {
  stop();
  wanted = true; newcomer = false; role = { as, view }; code = c.toUpperCase(); tries = hung = 0; netError.value = null; shell.value = null; you.value = null;
  if (as === 'player') listen();
  // Reloading was part of the same wait, not the start of a new one.
  waiting.value = performance.now() - (as === 'player' ? troubled('line') : 0);
  if (as === 'player' && !force && store.get(seatKey(code))) void seatInUse(code).then((taken) => { if (!wanted || ws || code !== c.toUpperCase()) return; newcomer = taken; open(); });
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
export const joinParty = (c: string, view: boolean, force = false) => start('player', view, c, force);
export const watchParty = (c: string) => start('tv', true, c);
export function stop() { wanted = false; lineDead.value = false; waiting.value = 0; clearTimeout(retryTimer); clearTimeout(dialTimer); clearInterval(pingTimer); const s = ws; ws = null; s?.close(); status.value = 'idle'; }
/** The big button. Dials at once, and if this line stays dead although the server answers, starts the whole page afresh. */
export function tryAgain() {
  if (!wanted) return;
  hung = 0; redial();
  const mine = ws;
  setTimeout(() => { if (wanted && ws === mine && status.peek() !== 'online') void reachable().then((ok) => { if (ok && wanted && status.peek() !== 'online') location.reload(); }); }, WAKE_MS);
}
/** Leave for good: gives up the seat. */
export function leaveParty() { ui({ a: 'leave' }); store.del(seatKey(code)); setTimeout(stop, 60); shell.value = null; you.value = null; }

export const ui = (u: UiAction) => raw({ t: 'ui', u });
export const act = (a: Action) => raw({ t: 'act', act: a, at: serverNow() });
/** A screen gives one of its photos to the room, see shell/album.ts. */
export const handInPhoto = (i: number, n: number, caption: string, data: string) => raw({ t: 'photo', i, n, caption, data });
/** A TV takes a seat of its own (laptop that hosts and plays). */
export const sit = () => { netError.value = null; raw({ t: 'sit' }); };
/** "That's me": take over a seat whose player has lost the connection. The answer is a welcome or an error. */
export const claim = (pid: Pid) => { netError.value = null; raw({ t: 'claim', pid }); };
export function setView(on: boolean) { role.view = on; raw({ t: 'view', on }); }

let padX = 0, padY = 0, padB = 0, sentX = 0, sentY = 0, sentB = 0, padQueued = false, padAt = 0;
/**
 * Report the gamepad. Button changes go out at once, and so does a stick that was at rest; after that its motion is limited to ~40 messages
 * a second and to changes you could notice.
 */
export function pad(x: number, y: number, buttons: number) {
  padX = Math.round(x * 50) / 50; padY = Math.round(y * 50) / 50; padB = buttons;
  if (padB !== sentB) { flushPad(); return; }
  if (padQueued || (padX === sentX && padY === sentY)) return;
  const wait = padAt + 24 - performance.now();
  if (wait <= 0) { flushPad(); return; }
  padQueued = true;
  setTimeout(() => { padQueued = false; flushPad(); }, wait);
}
function flushPad() {
  if (padX === sentX && padY === sentY && padB === sentB) return;
  sentX = padX; sentY = padY; sentB = padB; padAt = performance.now();
  raw({ t: 'p', x: padX, y: padY, b: padB, at: serverNow() });
}

const PATTERNS = { tick: [12], hit: [45], win: [40, 50, 40, 50, 120], lose: [180] };
let haptics = true;
export const setHaptics = (on: boolean) => { haptics = on; };
export function vibrate(p: keyof typeof PATTERNS | number[]) {
  if (!haptics || !('vibrate' in navigator)) return;
  try { navigator.vibrate(Array.isArray(p) ? p : PATTERNS[p]); } catch { /* not allowed yet */ }
}

if (typeof document !== 'undefined') {
  // Phones freeze sockets in the background; reconnect the moment the player looks again.
  const wake = () => {
    if (document.hidden) { pad(0, 0, 0); return; }
    if (!wanted) return;
    wokeAt = Date.now(); hung = 0;
    if (!ws || ws.readyState > 1) { tries = Math.min(tries, 1); open(); return; }
    // Fell asleep in the middle of dialling: that attempt is most likely dead.
    if (status.peek() !== 'online') { if (Date.now() - dialedAt > WAKE_MS) redial(); return; }
    const sock = ws, since = heard = performance.now();
    ask();
    setTimeout(() => { if (ws === sock && heard === since && !document.hidden) redial(); }, WAKE_MS);
  };
  document.addEventListener('visibilitychange', wake);
  // "Back" to a page the browser had put aside whole, sockets closed.
  addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
  addEventListener('offline', () => { if (status.peek() === 'online') silent(); });
  // Back on a network means a new address, so the old socket is of no use.
  addEventListener('online', () => { if (wanted && (lineDead.peek() || status.peek() !== 'online')) redial(); });
}
