/** The server's building blocks on their own: names, addresses, limits, message shapes, compression, files. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get, type IncomingMessage, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync, gzipSync } from 'node:zlib';
import WebSocket, { WebSocketServer } from 'ws';
import { Bucket, Doorman, clientIp, originAllowed, readMessage } from '../server/guard';
import { DEFLATE, installFastDeflate } from '../server/deflate';
import { lanAddress } from '../server/lan';
import { cleanName, isRude } from '../server/names';
import { serveFolder } from '../server/static';
import { createRng } from '@/shared/rng';

describe('names', () => {
  it.each(['Hancock', 'Hitchcock', 'Scunthorpe', 'Grape', 'Spicy Mike', 'Yoshito', 'Akshita', 'Push it', 'Cash It', 'Nazir', 'Ignazio', 'Atwater', 'Kike', 'Dildora', 'Dick', 'Sniggers', 'Essex', 'Cocktail', 'Therapist', 'Analyst', 'Cumberland', 'Player 13', 'Mr T', 'A B C', 'Glass Hit', '1337', 'J.P. Morgan', 'Titus', 'Assunta', 'Niger'])('%s is a perfectly good name', (n) => {
    expect(isRude(n)).toBe(false);
    expect(cleanName(n, 20, true)).toBe(n);
  });
  it.each(['fuck', 'FUCKER', 'sh1t', '$hit', 'f u c k', 'f.u.c.k', 'fuuuuck', 'Big Cock', 'fück', 'a55hole', 'Hitler', 'xXbitchXx', 'nazi!', 'sh!t', 'shiiiit'])('%s is not', (n) => {
    expect(isRude(n)).toBe(true);
    expect(isRude(cleanName(n, 20, true))).toBe(false);
    expect(cleanName(n, 20, false)).not.toBe('Friendly');
  });
  it('are tidied but keep their alphabet', () => {
    expect(cleanName('  Zoë   <b>Łukasz</b> ', 12, true)).toBe('Zoë bŁukaszb');
    expect(cleanName('Иван Петрович', 12, true)).toBe('Иван Петрови');
    expect(cleanName('さくら🌸', 12, true)).toBe('さくら');
    expect(cleanName('𠮷𠮷𠮷', 2, true)).toBe('𠮷𠮷');
    expect(cleanName('Z\u0351\u0352\u0353\u0354\u0355\u0356algo', 12, true)).toBe('Zalgo');
    expect(cleanName('\u202e\u0000\n', 12, true)).toBe('');
    expect(cleanName('x'.repeat(1e6), 12, true)).toHaveLength(12);
  });
});

describe('messages', () => {
  it('come out with exactly the promised fields and types', () => {
    expect(readMessage('{"t":"p","x":"1","y":null,"b":255,"at":{},"evil":1}')).toEqual({ t: 'p', x: 0, y: 0, b: 15, at: 0 });
    expect(readMessage('{"t":"hello","as":"admin","code":{"toString":1},"token":["x"],"view":"yes"}')).toEqual({ t: 'hello', as: 'player', code: undefined, token: undefined, view: false });
    expect(readMessage('{"t":"ping","c":{"a":1}}')).toEqual({ t: 'ping', c: 0 });
    for (const bad of ['', '{', 'null', '1', '[]', '{}', '{"t":"nope"}', '{"t":"ui"}', '{"t":"ui","u":[]}', '{"t":"ui","u":{"a":1}}', '{"t":"act","act":null}', '{"t":["ui"]}']) expect(readMessage(bad), bad).toBeNull();
  });
});

describe('visitors', () => {
  const req = (headers: Record<string, string>, remoteAddress = '127.0.0.1') => ({ headers, socket: { remoteAddress } }) as unknown as IncomingMessage;
  it('are told apart by address, and by proxy headers only when configured', () => {
    expect(clientIp(req({}, '::ffff:93.184.216.34'), '')).toBe('93.184.216.34');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }, '93.184.216.34'), '')).toBe('93.184.216.34');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }, '10.0.0.7'), '')).toBeNull(); // behind an unknown proxy: everyone shares that address
    expect(clientIp(req({}, '192.168.1.20'), '')).toBeNull();
    expect(clientIp(req({ 'x-forwarded-for': 'forged, 1.2.3.4' }), '1')).toBe('1.2.3.4');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), '2')).toBe('1.2.3.4');
    expect(clientIp(req({ 'fly-client-ip': '1.2.3.4', 'x-forwarded-for': '6.6.6.6' }), 'Fly-Client-IP')).toBe('1.2.3.4');
  });
  it('may connect from our own pages under any address', () => {
    expect(originAllowed(req({ host: '192.168.1.5:3000', origin: 'http://192.168.1.5:3000' }), [], '')).toBe(true);
    expect(originAllowed(req({ host: 'party.example', origin: 'https://party.example' }), [], '')).toBe(true);
    expect(originAllowed(req({ host: 'localhost:3000' }), [], '')).toBe(true);
    expect(originAllowed(req({ host: 'party.example', origin: 'https://evil.example' }), [], '')).toBe(false);
    expect(originAllowed(req({ host: 'party.example', origin: 'null' }), [], '')).toBe(false);
    expect(originAllowed(req({ host: 'party.example', origin: 'https://www.party.example' }), ['https://www.party.example/'], '')).toBe(true);
    expect(originAllowed(req({ host: 'app:3000', 'x-forwarded-host': 'party.example', origin: 'https://party.example' }), [], '')).toBe(false);
    expect(originAllowed(req({ host: 'app:3000', 'x-forwarded-host': 'party.example', origin: 'https://party.example' }), [], '1')).toBe(true);
  });
  it('have limits that refill, and are forgotten afterwards', () => {
    const now = Date.now(), b = new Bucket(10, 5);
    expect([1, 2, 3, 4, 5, 6].map(() => b.take(1, now))).toEqual([true, true, true, true, true, false]);
    expect(b.take(1, now + 100)).toBe(true);
    expect(b.take(1, now + 100)).toBe(false);
    const d = new Doorman(2);
    expect([d.enter('a'), d.enter('a'), d.enter('a'), d.enter('b'), d.enter(null)]).toEqual([true, true, false, true, true]);
    d.leave('a'); d.leave('a'); d.leave('b');
    d.sweep();
    expect(d.size).toBe(0);
  });
});

it('the Wi-Fi address wins over virtual network cards', () => {
  const card = (address: string, internal = false) => [{ address, internal, family: 'IPv4' }] as any;
  expect(lanAddress({ lo: card('127.0.0.1', true), docker0: card('172.17.0.1'), wlan0: card('192.168.1.23') })).toBe('192.168.1.23');
  expect(lanAddress({ 'vEthernet (WSL)': card('172.29.0.1'), 'Wi-Fi': card('10.0.0.12') })).toBe('10.0.0.12');
  expect(lanAddress({ utun3: card('10.8.0.2'), en0: card('172.20.10.2') })).toBe('172.20.10.2');
  expect(lanAddress({ lo: card('127.0.0.1', true) })).toBeNull();
});

describe('compression', () => {
  it('survives any mix of sizes in both directions, including fragments', async () => {
    expect(installFastDeflate()).toBe(true);
    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1', perMessageDeflate: DEFLATE, maxPayload: 100_000 });
    await new Promise((r) => wss.on('listening', r));
    const rng = createRng(3), words = ['score', 'x', 'pose', 'run', 'é', '😀', '{"id":"p1","x":'];
    const text = (n: number) => { let s = ''; while (s.length < n) s += rng.pick(words) + rng.int(0, 999); return s; };
    const down = Array.from({ length: 300 }, () => text(rng.pick([1, 60, 300, 2000, 9000, 40_000])));
    const up = Array.from({ length: 100 }, () => text(rng.pick([1, 60, 500, 20_000])));
    const gotUp: string[] = [], gotDown: string[] = [];
    let wire = 0;
    wss.on('connection', (s, req) => {
      s.on('error', () => s.terminate());
      s.on('message', (m) => gotUp.push(m.toString()));
      down.forEach((d, i) => s.send(d, { compress: i % 7 !== 0 })); // uncompressed ones must not confuse the shared history
      s.on('close', () => { wire = req.socket.bytesWritten; });
    });
    const c = new WebSocket(`ws://127.0.0.1:${(wss.address() as AddressInfo).port}`);
    c.on('message', (m) => gotDown.push(m.toString()));
    await new Promise((r) => c.on('open', r));
    expect(c.extensions).toContain('permessage-deflate');
    up.forEach((u) => { const cut = u.length >> 1; c.send(u.slice(0, cut), { fin: false }); c.send(u.slice(cut), { fin: true }); });
    while (gotUp.length < up.length || gotDown.length < down.length) await new Promise((r) => setTimeout(r, 5));
    expect(gotDown).toEqual(down);
    expect(gotUp).toEqual(up);
    // A small message that unpacks to something huge is refused, not unpacked.
    const closed = new Promise((r) => c.on('close', r));
    c.send('a'.repeat(5_000_000));
    await closed;
    await new Promise((r) => setTimeout(r, 20));
    expect(wire).toBeLessThan(down.reduce((n, d) => n + d.length, 0) * 0.65);
    await new Promise((r) => wss.close(r));
  });
});

describe('files', () => {
  let server: Server, port = 0, root = '';
  const page = '<!doctype html><title>Party</title>' + 'x'.repeat(2000), script = 'console.log("hello");'.repeat(200), sound = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));
  beforeAll(async () => {
    root = join(mkdtempSync(join(tmpdir(), 'fp-')), 'client');
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'index.html'), page);
    writeFileSync(join(root, 'assets/app-1234.js'), script);
    writeFileSync(join(root, 'assets/app-1234.js.br'), brotliCompressSync(script));
    writeFileSync(join(root, 'assets/app-1234.js.gz'), gzipSync(script));
    writeFileSync(join(root, 'boing.mp3'), sound);
    writeFileSync(join(root, '../secret.txt'), 'secret');
    const site = serveFolder(root);
    server = createServer((req, res) => { try { site(req, res, new URL(req.url!, 'http://x')); } catch { res.writeHead(500).end(); } });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => { server.close(); server.closeAllConnections(); rmSync(join(root, '..'), { recursive: true }); });
  const load = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; headers: Record<string, any>; body: Buffer }>((resolve, reject) => {
    get({ host: '127.0.0.1', port, path, headers }, (res) => { const parts: Buffer[] = []; res.on('data', (d) => parts.push(d)); res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) })); }).on('error', reject);
  });

  it('room links open the app, missing files do not', async () => {
    for (const path of ['/', '/ABCD', '/tv/ABCD', '/%zz']) { const r = await load(path); expect(r.body.toString(), path).toBe(page); expect(r.headers['cache-control']).toBe('no-cache'); }
    expect((await load('/nope.png')).status).toBe(404);
  });
  it('are sent compressed and kept for good when their name has a hash', async () => {
    const br = await load('/assets/app-1234.js', { 'accept-encoding': 'gzip, deflate, br' });
    expect(br.headers).toMatchObject({ 'content-encoding': 'br', 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', vary: 'accept-encoding' });
    expect(brotliDecompressSync(br.body).toString()).toBe(script);
    expect((await load('/assets/app-1234.js', { 'accept-encoding': 'gzip' })).headers['content-encoding']).toBe('gzip');
    expect((await load('/assets/app-1234.js')).body.toString()).toBe(script);
    expect((await load('/boing.mp3?v=2')).headers['cache-control']).toContain('immutable');
  });
  it('are not sent again when nothing changed', async () => {
    const first = await load('/');
    const again = await load('/', { 'if-none-match': `W/"other", ${first.headers.etag}` });
    expect(again.status).toBe(304);
    expect(again.body).toHaveLength(0);
    expect((await load('/', { 'if-none-match': '"other"' })).status).toBe(200);
  });
  it('can be read in parts, as Safari insists on for sound', async () => {
    const part = await load('/boing.mp3', { range: 'bytes=0-1' });
    expect(part.status).toBe(206);
    expect(part.headers).toMatchObject({ 'content-range': 'bytes 0-1/1000', 'content-length': '2', 'content-type': 'audio/mpeg' });
    expect((await load('/boing.mp3', { range: 'bytes=990-' })).body).toEqual(sound.subarray(990));
    expect((await load('/boing.mp3', { range: 'bytes=-10' })).body).toEqual(sound.subarray(990));
    expect((await load('/boing.mp3', { range: 'bytes=5000-' })).status).toBe(416);
  });
  it('outside the folder stay out of reach', async () => {
    const raw = (path: string) => new Promise<string>((resolve) => {
      const s = connect(port, '127.0.0.1', () => s.end(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
      let t = '';
      s.on('data', (d) => { t += d; }); s.on('close', () => resolve(t));
    });
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt', '/..\\secret.txt', '//x/../secret.txt']) expect(await raw(path), path).not.toContain('\r\n\r\nsecret');
  });
});
