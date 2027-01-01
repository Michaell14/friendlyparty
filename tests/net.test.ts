/** The client's side of a bad connection: lines that hang, go quiet, or were never there. A pretend socket and a pretend clock. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Net = typeof import('@/engine/net');
let net: Net;
let socks: Sock[] = [];
/** What the network does with the next connections. */
let mood: 'fine' | 'hang' | 'mute' | 'refuse' = 'fine';
let serverUp = true, reloads = 0;
let doc: EventTarget & { hidden: boolean }, win: EventTarget;
const boxes = [new Map<string, string>(), new Map<string, string>()];
const box = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });

class Sock {
  static OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null; onclose: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  sent: any[] = [];
  mood = mood;
  constructor(readonly url: string) {
    socks.push(this);
    if (this.mood === 'refuse') setTimeout(() => this.drop(), 20);
    if (this.mood === 'fine' || this.mood === 'mute') setTimeout(() => { if (this.readyState) return; this.readyState = 1; this.onopen?.(); }, 30);
  }
  send(data: string) {
    const m = JSON.parse(data);
    this.sent.push(m);
    if (this.mood !== 'fine') return;
    if (m.t === 'hello') this.say({ t: 'welcome', code: m.code, you: 'p1', token: m.token ?? 'key1', now: Date.now() });
    if (m.t === 'ping') this.say({ t: 'pong', c: m.c, s: Date.now() });
  }
  say(m: object) { setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }, 10); }
  drop() { this.readyState = 3; this.onclose?.(); }
  close() { this.readyState = 3; }
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const sleepPhone = () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); };
const wakePhone = () => { doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  socks = []; mood = 'fine'; serverUp = true; reloads = 0; doc = Object.assign(new EventTarget(), { hidden: false }); win = new EventTarget(); boxes.forEach((b) => b.clear());
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', win.addEventListener.bind(win));
  vi.stubGlobal('location', { protocol: 'http:', host: 'tv.test', reload: () => { reloads++; } });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('sessionStorage', box(boxes[0]!)); vi.stubGlobal('localStorage', box(boxes[1]!));
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('WebSocket', Sock);
  vi.stubGlobal('fetch', async () => { if (!serverUp) throw new TypeError('offline'); return { ok: true }; });
  vi.resetModules();
  net = await import('@/engine/net');
});
afterEach(() => { net.stop(); vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const join = async () => { net.joinParty('krxh', false); await pass(100); };

describe('a connection that hangs', () => {
  it('is given up after four seconds and dialled again', async () => {
    mood = 'hang';
    await join();
    expect(net.status.value).toBe('connecting');
    await pass(3800);
    expect(socks).toHaveLength(1);
    mood = 'fine';
    await pass(300);
    expect(socks).toHaveLength(2);
    expect(socks[0]!.readyState).toBe(3); // and not left behind
    expect(net.status.value).toBe('online');
    expect(net.waiting.value).toBe(0);
  });

  it('counts as hanging too when the server accepts and then says nothing', async () => {
    mood = 'mute';
    await join();
    expect(socks[0]!.sent[0]).toMatchObject({ t: 'hello', code: 'KRXH' });
    expect(net.status.value).toBe('connecting');
    await pass(4100);
    expect(socks).toHaveLength(2);
    expect(net.status.value).toBe('retrying');
  });

  it('is retried ever more patiently, so a slow network gets its chance', async () => {
    mood = 'hang';
    await join();
    const at: number[] = [];
    for (let i = 0, n = 1; i < 60; i++) { await pass(1000); if (socks.length > n) { n = socks.length; at.push(i + 1); } }
    const gaps = at.map((t, i) => t - (at[i - 1] ?? 0));
    expect(gaps[0]).toBeLessThanOrEqual(4);
    expect(Math.max(...gaps)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(11);
  });

  it('after a nap is replaced at once', async () => {
    await join();
    sleepPhone();
    mood = 'hang';
    socks[0]!.drop();
    await pass(400); // dialling has begun
    const n = socks.length;
    vi.setSystemTime(Date.now() + 60_000); // the pocket: no timers run
    mood = 'fine';
    wakePhone();
    expect(socks).toHaveLength(n + 1);
    await pass(100);
    expect(net.status.value).toBe('online');
  });

  it('is not dialled again by a phone nobody looks at, and that time does not count as waiting', async () => {
    await join();
    sleepPhone();
    socks[0]!.drop(); // the server gave up on a sleeping phone
    await pass(90_000);
    expect(socks).toHaveLength(1);
    expect(net.waiting.value).toBe(0);
    wakePhone();
    expect(socks).toHaveLength(2);
    await pass(100);
    expect(net.status.value).toBe('online');
  });

  it('is dialled again even if the browser never says that somebody is back', async () => {
    await join();
    doc.hidden = true;
    socks[0]!.drop();
    await pass(5000);
    doc.hidden = false;
    await pass(1200);
    expect(net.status.value).toBe('online');
  });

  it('of a TV is dialled again in any case', async () => {
    net.watchParty('krxh');
    await pass(100);
    doc.hidden = true;
    socks[0]!.drop();
    await pass(1000);
    expect(net.status.value).toBe('online');
  });

  it('reloads the page once at most, and only if the server is there', async () => {
    mood = 'hang';
    serverUp = false;
    await join();
    await pass(40_000);
    expect(reloads).toBe(0); // the browser would only show its own error page
    net.stop();
    serverUp = true;
    await join();
    await pass(8500);
    expect(reloads).toBe(1);
    await pass(1000);
    net.joinParty('KRXH', false); // the page after the reload: help has been due for a while already
    expect(performance.now() - net.waiting.value).toBeGreaterThan(8000);
    await pass(60_000);
    expect(reloads).toBe(1);
    mood = 'fine';
    await pass(11_000);
    expect(net.status.value).toBe('online');
    mood = 'hang'; // the next trouble, another evening
    socks.at(-1)!.drop();
    await pass(20_000);
    expect(reloads).toBe(2);
  });

  it('never reloads a TV, which would lose its sound', async () => {
    mood = 'hang';
    net.watchParty('KRXH');
    await pass(60_000);
    expect(reloads).toBe(0);
  });
});

describe('a line that goes quiet', () => {
  it('is noticed within six seconds, dialled again, and the seat is kept', async () => {
    await join();
    const first = socks[0]!;
    first.mood = 'mute';
    await pass(3000);
    expect(net.lineDead.value).toBe(false);
    await pass(3000);
    expect(net.lineDead.value).toBe(true);
    expect(net.waiting.value).toBeGreaterThan(0);
    await pass(3000);
    expect(socks).toHaveLength(2);
    expect(socks[1]!.sent[0]).toMatchObject({ token: 'key1' });
    expect(net.status.value).toBe('online');
    expect(net.lineDead.value).toBe(false);
    expect(net.waiting.value).toBe(0);
  });

  it('is not blamed when the page itself was busy', async () => {
    await join();
    socks[0]!.mood = 'mute';
    await pass(2000);
    const clock = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => clock() + 9000); // nine seconds of building a 3D level
    await pass(1100);
    expect(net.lineDead.value).toBe(false);
    expect(socks).toHaveLength(1);
  });

  it('knows for how long somebody has been waiting, over all attempts', async () => {
    await join();
    mood = 'refuse';
    const t = performance.now();
    socks[0]!.drop();
    await pass(12_000);
    expect(socks.length).toBeGreaterThan(3);
    expect(net.waiting.value - t).toBeLessThan(50);
  });
});

describe('"Try again"', () => {
  it('dials at once', async () => {
    mood = 'refuse';
    await join();
    await pass(9000);
    const n = socks.length;
    mood = 'fine';
    net.tryAgain();
    expect(socks).toHaveLength(n + 1);
    await pass(100);
    expect(net.status.value).toBe('online');
    expect(reloads).toBe(0);
  });
  it('starts the page afresh when the server answers but the line does not', async () => {
    mood = 'hang';
    await join();
    await pass(10_000);
    const before = reloads;
    net.tryAgain();
    await pass(2600);
    expect(reloads).toBe(before + 1);
  });
});

describe('a refusal', () => {
  const refuse = async (code: string) => { socks.at(-1)!.say({ t: 'error', code, text: '' }); await pass(20); };
  it('from another tab leaves the key alone, so "Play here" gets the same seat', async () => {
    await join();
    await refuse('tab');
    expect(net.status.value).toBe('failed');
    net.joinParty('KRXH', false, true);
    await pass(100);
    expect(socks.at(-1)!.sent[0]).toMatchObject({ token: 'key1' });
  });
  it('because the seat moved to another phone throws the old key away', async () => {
    await join();
    await refuse('moved');
    expect(net.status.value).toBe('failed');
    net.joinParty('KRXH', false);
    await pass(100);
    expect(socks.at(-1)!.sent[0].token).toBeUndefined();
  });
  it('of one seat at the door is only a message', async () => {
    await join();
    await refuse('taken');
    expect(net.status.value).toBe('online');
    expect(net.netError.value?.code).toBe('taken');
    net.claim('p7');
    expect(net.netError.value).toBeNull();
    expect(socks.at(-1)!.sent.at(-1)).toEqual({ t: 'claim', pid: 'p7' });
  });
});

describe('the stick', () => {
  it('answers at once, then at most 40 times a second, and never forgets where it ended up', async () => {
    await join();
    const sent = () => socks[0]!.sent.filter((m) => m.t === 'p');
    net.pad(0.5, 0, 0);
    expect(sent()).toHaveLength(1);
    for (let i = 0; i < 100; i++) { net.pad(Math.sin(i), 0, 0); await pass(5); }
    expect(sent().length).toBeLessThanOrEqual(22);
    net.pad(0.9, 0, 0); net.pad(1, 0, 0); await pass(30);
    expect(sent().at(-1)).toMatchObject({ x: 1, y: 0 });
  });
  it('waits for nothing when a button goes down', async () => {
    await join();
    net.pad(0.5, 0, 0); net.pad(0.6, 0, 1);
    expect(socks[0]!.sent.at(-1)).toMatchObject({ t: 'p', x: 0.6, b: 1 });
  });
});
