/**
 * Serves dist/client. The folder is listed once at start-up, so a request is a map lookup: no path can point
 * outside the folder, and nothing touches the disk until a file is actually sent.
 */
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.txt': 'text/plain; charset=utf-8',
};

/** A file, or its content if it was made here. */
interface Copy { path: string; size: number; data?: Buffer }
interface Asset { type: string; etag: string; raw: Copy; br?: Copy; gzip?: Copy }

function* walk(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) yield* walk(join(dir, e.name)); else if (e.isFile()) yield join(dir, e.name);
}

function listAssets(root: string): Map<string, Asset> {
  const copies = new Map<string, Copy & { mtime: number }>();
  for (const path of walk(root)) { const s = statSync(path); copies.set('/' + relative(root, path).split(sep).join('/'), { path, size: s.size, mtime: Math.round(s.mtimeMs) }); }
  const assets = new Map<string, Asset>();
  for (const [url, raw] of copies) {
    // The .br and .gz files written by the build are variants, not pages of their own.
    if (/\.(br|gz)$/.test(url) && copies.has(url.replace(/\.(br|gz)$/, ''))) continue;
    assets.set(url, { type: TYPES[extname(url).toLowerCase()] ?? 'application/octet-stream', etag: `${raw.size.toString(36)}-${raw.mtime.toString(36)}`, raw, br: copies.get(url + '.br'), gzip: copies.get(url + '.gz') });
  }
  return assets;
}

export function serveFolder(root: string) {
  const assets = listAssets(root);
  const index = assets.get('/index.html'), html = index ? readFileSync(index.raw.path, 'utf8') : '', pages = new Map<string, Asset>();

  /**
   * Messengers only show the picture of a link if the page gives its full address, and only the request knows under which name we are
   * reached. So that is filled in here, once per name. Anybody can make up a name: odd ones are ignored, and few are remembered.
   */
  function page(req: IncomingMessage): Asset | undefined {
    const host = String(req.headers.host ?? ''), secure = /^https\b/i.test(String(req.headers['x-forwarded-proto'] ?? ''));
    if (!index || !/^[\w.-]{1,255}(:\d{1,5})?$/.test(host)) return index;
    const origin = `${secure ? 'https' : 'http'}://${host.toLowerCase()}`, known = pages.get(origin);
    if (known) return known;
    const text = html.replace(/(<meta property="og:image" content=")\//, `$1${origin}/`);
    if (text === html) return index;
    const copy = (data: Buffer): Copy => ({ path: '', size: data.length, data }), raw = Buffer.from(text);
    const made = { ...index, raw: copy(raw), br: copy(brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } })), gzip: copy(gzipSync(raw)) };
    if (pages.size >= 20) pages.clear();
    pages.set(origin, made);
    return made;
  }

  return function serve(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }).end(); return; }
    let path = url.pathname;
    try { path = decodeURIComponent(path); } catch { /* malformed escape: no such file */ }
    // Room links like /ABCD are pages of the app. A missing picture is just missing, but whoever typed the address gets the front page.
    const known = assets.get(path), lost = !known && !!extname(path), typed = /\btext\/html\b/.test(String(req.headers.accept ?? ''));
    const found = known ?? (lost && !typed ? undefined : index), asset = found === index ? page(req) : found;
    if (!asset) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' }).end('Not found'); return; }

    if (lost) res.statusCode = 404;
    // Prefer the copy compressed at build time.
    const accept = String(req.headers['accept-encoding'] ?? '');
    const encoding = asset.br && /\bbr\b/.test(accept) ? 'br' : asset.gzip && /\bgzip\b/.test(accept) ? 'gzip' : null;
    const file = encoding === 'br' ? asset.br! : encoding === 'gzip' ? asset.gzip! : asset.raw;
    const etag = `"${asset.etag}${encoding ? `-${encoding}` : ''}"`;

    res.setHeader('content-type', asset.type);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'same-origin');
    res.setHeader('etag', etag);
    // Names in /assets/ contain a hash of the content, and ?v= promises the same: keep those for good. Everything else
    // is checked on every visit, which costs a 200-byte "not modified" and never serves yesterday's file.
    res.setHeader('cache-control', path.startsWith('/assets/') || url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache');
    if (asset.br || asset.gzip) res.setHeader('vary', 'accept-encoding');
    if (String(req.headers['if-none-match'] ?? '').split(',').some((t) => t.trim().replace(/^W\//, '') === etag)) { res.writeHead(304).end(); return; }

    let start = 0, end = file.size - 1;
    if (encoding) res.setHeader('content-encoding', encoding);
    else {
      res.setHeader('accept-ranges', 'bytes');
      // Safari only plays sound from servers that can answer for a part of the file.
      const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
      if (range && (range[1] || range[2])) {
        if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); } else start = Math.max(0, file.size - Number(range[2]));
        if (start > end) { res.writeHead(416, { 'content-range': `bytes */${file.size}` }).end(); return; }
        res.statusCode = 206;
        res.setHeader('content-range', `bytes ${start}-${end}/${file.size}`);
      }
    }
    res.setHeader('content-length', end - start + 1);
    if (req.method === 'HEAD' || !file.size) { res.end(); return; }
    if (file.data) { res.end(file.data.subarray(start, end + 1)); return; }
    const stream = createReadStream(file.path, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy()); // the visitor left half-way: do not keep the file open
    stream.pipe(res);
  };
}
