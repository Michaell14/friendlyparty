/** What a messenger sees of a link to the party, and what a phone puts on its home screen. */
import { createServer, get, type Server } from 'node:http';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serveFolder } from '../server/static';

const root = resolve(__dirname, '..'), page = readFileSync(join(root, 'index.html'), 'utf8');

describe('the card of a shared link', () => {
  let server: Server, folder = '';
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'fp-share-'));
    copyFileSync(join(root, 'index.html'), join(folder, 'index.html'));
    const site = serveFolder(folder);
    server = createServer((req, res) => site(req, res, new URL(req.url!, 'http://x')));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  });
  afterAll(() => { server.close(); server.closeAllConnections(); rmSync(folder, { recursive: true }); });
  let status = 0;
  const load = (path: string, headers: Record<string, string>) => new Promise<Buffer>((done, fail) => {
    get({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, headers }, (res) => { const parts: Buffer[] = []; status = res.statusCode!; res.on('data', (d) => parts.push(d)); res.on('end', () => done(Buffer.concat(parts))); }).on('error', fail);
  });
  const picture = (html: Buffer) => /property="og:image" content="([^"]+)"/.exec(html.toString())?.[1];

  it('gives the full address of the picture, under whatever name the server is reached', async () => {
    expect(picture(await load('/', { host: 'party.example.com', 'x-forwarded-proto': 'https' }))).toBe('https://party.example.com/share.jpg');
    expect(picture(await load('/KRTX', { host: '192.168.1.20:3000' }))).toBe('http://192.168.1.20:3000/share.jpg');
    expect(picture(gunzipSync(await load('/KRTX', { host: 'party.example.com', 'x-forwarded-proto': 'https,http', 'accept-encoding': 'gzip' })))).toBe('https://party.example.com/share.jpg');
  });
  it('never puts a made-up name into the page', async () => {
    for (const host of ['"><script>alert(1)</script>', 'a b']) expect((await load('/', { host })).toString(), host).toBe(page);
  });
  it('leads to the front page also when the address has a typo in it, but a missing file is missing', async () => {
    const html = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
    for (const path of ['/foo/bar', '/KRTX.', '/index.php']) expect((await load(path, html)).toString(), path).toContain('<div id="app">');
    expect(status).toBe(404);
    expect((await load('/gone.js', { accept: '*/*' })).toString()).toBe('Not found');
  });
  it('has a picture of the promised size, small enough for every messenger', () => {
    const jpg = readFileSync(join(root, 'public/share.jpg')), at = jpg.indexOf(Buffer.from([0xff, 0xc0]));
    const size = (name: string) => Number(new RegExp(`og:image:${name}" content="(\\d+)"`).exec(page)?.[1]);
    expect([jpg.readUInt16BE(at + 7), jpg.readUInt16BE(at + 5)]).toEqual([size('width'), size('height')]);
    expect(jpg.length).toBeLessThan(300_000);
  });
});

describe('the icon on a home screen', () => {
  it('every picture the page and the manifest name is there, in the size they say', () => {
    const list = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8')).icons as { src: string; sizes: string }[];
    for (const { src, sizes } of list) {
      const file = join(root, 'public', src);
      expect(statSync(file).size, src).toBeGreaterThan(0);
      if (src.endsWith('.png')) { const png = readFileSync(file); expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes); }
    }
    for (const [, href] of page.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)" href="([^"]+)"/g)) expect(statSync(join(root, 'public', href!)).size, href).toBeGreaterThan(0);
  });
});
