/** Development: Vite + party server on one port, so phones on the same Wi-Fi can join while you edit. */
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { createServer } from 'vite';

const port = Number(process.env.PORT) || 3000;
const ip = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal)?.address ?? null;
const server = http.createServer();
const vite = await createServer({ server: { middlewareMode: true, hmr: process.env.FP_NO_WATCH ? false : { server } }, appType: 'spa' });
const { attachParty } = await vite.ssrLoadModule('/server/app.ts');
server.on('request', (req, res) => {
  if (req.url === '/api/lan') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ip, port })); return; }
  vite.middlewares(req, res);
});
const party = attachParty(server);
server.listen(port, '0.0.0.0', () => console.log(`\n  Friendly Party (dev)\n  http://localhost:${port}${ip ? `\n  http://${ip}:${port}` : ''}\n`));
process.on('SIGINT', async () => { party.stop(); await vite.close(); process.exit(0); });
process.on('SIGTERM', async () => { party.stop(); await vite.close(); process.exit(0); });
