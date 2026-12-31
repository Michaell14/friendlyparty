/** Production entry: static files + party server in one process. */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachParty } from './app';
import { isPrivateIp } from './guard';
import { lanAddress } from './lan';
import { serveFolder } from './static';

const root = resolve(fileURLToPath(new URL('../client', import.meta.url)));
if (!existsSync(join(root, 'index.html'))) { console.error('The game has not been built yet. Run "npm run build" first.'); process.exit(1); }

const site = serveFolder(root);
let port = Number(process.env.PORT) || 3000, closing = false;

const server = createServer((req, res) => {
  let url: URL;
  try { url = new URL(req.url ?? '/', 'http://x'); } catch { res.writeHead(400).end(); return; }
  if (url.pathname === '/healthz') {
    res.writeHead(closing ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: !closing, uptimeSec: Math.round(process.uptime()), rssMb: Math.round(process.memoryUsage.rss() / 1e5) / 10, ...party.stats() }));
  } else if (url.pathname === '/api/lan') {
    // Only useful (and only answered) when the TV is this very computer or one next to it.
    const near = isPrivateIp((req.socket.remoteAddress ?? '').replace(/^::ffff:/, '')) && !req.headers['x-forwarded-for'];
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(near ? { ip: lanAddress(), port } : { ip: null, port: null }));
  } else site(req, res, url);
});
// Longer than the idle time of common proxies, so they never reuse a connection we have just closed.
server.keepAliveTimeout = 75_000;
server.headersTimeout = 80_000;

const party = attachParty(server, { exclusive: true });

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'EADDRINUSE') { console.error(err); process.exit(1); }
  if (process.env.PORT) { console.error(`Port ${port} is already in use. Stop the other program or choose another port.`); process.exit(1); }
  if (port >= 3010) { console.error('Ports 3000 to 3010 are all in use.'); process.exit(1); }
  server.listen(++port, '0.0.0.0');
});
server.on('listening', () => {
  const ip = lanAddress();
  console.log(`\n  Friendly Party is on the air\n\n  On this computer:   http://localhost:${port}\n${ip ? `  On the same Wi-Fi:  http://${ip}:${port}\n` : ''}\n  Stop with Ctrl+C\n`);
});
server.listen(port, '0.0.0.0');

// Parties live in memory: one unexpected fault must not end all of them. A steady stream of faults means the
// process is beyond repair, and then a clean restart by the platform is the kinder option.
let faults: number[] = [];
function survive(kind: string, err: unknown) {
  console.error(`[${kind}]`, err);
  const now = Date.now();
  faults = [...faults.filter((t) => now - t < 60_000), now];
  if (faults.length > 30) { console.error('Too many faults in a minute, restarting.'); process.exit(1); }
}
process.on('uncaughtException', (err) => survive('uncaught exception', err));
process.on('unhandledRejection', (err) => survive('unhandled rejection', err));

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => {
  if (closing) process.exit(0); // second Ctrl+C
  closing = true;
  party.stop();
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 2000).unref();
});
