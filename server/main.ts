/** Production entry: static files + party server in one process. */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachParty } from './app';

const root = resolve(fileURLToPath(new URL('../client', import.meta.url)));
const port = Number(process.env.PORT) || 3000;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.txt': 'text/plain; charset=utf-8',
};

export function lanAddress(): string | null {
  for (const list of Object.values(networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) return n.address;
  return null;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/healthz') { res.end('ok'); return; }
  if (url.pathname === '/api/lan') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ip: lanAddress(), port })); return; }
  let path = '/';
  try { path = normalize(decodeURIComponent(url.pathname)); } catch { /* malformed escape: fall through to the app */ }
  let file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    if (extname(path)) { res.statusCode = 404; res.end('Not found'); return; }
    file = join(root, 'index.html');
  }
  // Prefer the precompressed copy written at build time.
  const accept = String(req.headers['accept-encoding'] ?? '');
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  let encoding = '';
  if (accept.includes('br') && existsSync(file + '.br')) { file += '.br'; encoding = 'br'; } else if (accept.includes('gzip') && existsSync(file + '.gz')) { file += '.gz'; encoding = 'gzip'; }
  const size = statSync(file).size;
  res.setHeader('content-type', type);
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cache-control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : path.startsWith('/audio/') || path.startsWith('/fonts/') ? 'public, max-age=86400' : 'no-cache');
  if (encoding) { res.setHeader('content-encoding', encoding); res.setHeader('vary', 'accept-encoding'); }
  const range = !encoding && /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range ?? ''));
  if (range) {
    const from = Number(range[1]), to = Math.min(size - 1, range[2] ? Number(range[2]) : size - 1);
    if (from > to) { res.statusCode = 416; res.setHeader('content-range', `bytes */${size}`); res.end(); return; }
    res.statusCode = 206;
    res.setHeader('content-range', `bytes ${from}-${to}/${size}`);
    res.setHeader('accept-ranges', 'bytes'); res.setHeader('content-length', to - from + 1);
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file, { start: from, end: to }).pipe(res);
    return;
  }
  res.setHeader('content-length', size);
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

const party = attachParty(server);
server.listen(port, '0.0.0.0', () => {
  const ip = lanAddress();
  console.log(`\n  Friendly Party is on the air\n  This computer:  http://localhost:${port}\n${ip ? `  Same Wi-Fi:     http://${ip}:${port}\n` : ''}`);
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { party.stop(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
