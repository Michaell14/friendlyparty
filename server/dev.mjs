/** Development: Vite + party server on one port, so phones on the same Wi-Fi can join while you edit. */
import http from 'node:http';
import { createServer } from 'vite';

const port = Number(process.env.PORT) || 3000;
const server = http.createServer();
// Vite's own socket shares our port: several copies can run side by side. With FP_NO_WATCH=1 nothing ever reloads.
const vite = await createServer({ server: { middlewareMode: true, ws: { server } }, appType: 'spa' });
const { attachParty } = await vite.ssrLoadModule('/server/app.ts');
const { lanAddress } = await vite.ssrLoadModule('/server/lan.ts');
const ip = lanAddress();
const party = attachParty(server);
server.on('request', (req, res) => {
  const path = (req.url ?? '').split('?')[0];
  if (path === '/api/lan') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ip, port })); return; }
  if (path === '/healthz') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, ...party.stats() })); return; }
  vite.middlewares(req, res);
});
server.listen(port, '0.0.0.0', () => console.log(`\n  Friendly Party (dev)\n  http://localhost:${port}${ip ? `\n  http://${ip}:${port}` : ''}\n`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { party.stop(); await vite.close(); process.exit(0); });
