/**
 * Development: Vite + party server on one port, so phones on the same Wi-Fi can join while you edit.
 * FP_NO_RELOAD=1 (scripts/devserver.mjs): picks up every edit, but never reloads an open page by itself. Changes in server/ need a restart.
 */
import http from 'node:http';
import { createServer } from 'vite';

const port = Number(process.env.PORT) || 3000, quiet = !!process.env.FP_NO_RELOAD;
const server = http.createServer();

/** Vite does not refresh import.meta.glob lists by itself, so a new game folder would stay invisible. */
const freshGlobs = {
  name: 'fp:fresh-globs',
  configureServer(vite) {
    const refresh = (file) => {
      if (!/\/src\/games\/[^/]+\/(meta|logic|view)\.ts$/.test(file)) return;
      for (const env of Object.values(vite.environments)) for (const list of ['registry', 'views', 'logics']) {
        for (const mod of env.moduleGraph.getModulesByFile(`${vite.config.root}/src/games/${list}.ts`) ?? []) env.moduleGraph.invalidateModule(mod);
      }
    };
    vite.watcher.on('add', refresh).on('unlink', refresh);
  },
};

// Vite's own socket shares our port, and every port keeps its own prepared libraries: several copies can run side by side.
const vite = await createServer({
  cacheDir: `node_modules/.vite/port-${port}`,
  plugins: [freshGlobs],
  server: { middlewareMode: true, ...(quiet ? { hmr: false, ws: false } : { ws: { server } }), watch: { ignored: ['**/dist/**', '**/.shots/**', '**/public/**', '**/docs/**'] } },
  appType: 'spa',
});
const { attachParty } = await vite.ssrLoadModule('/server/app.ts');
const { lanAddress } = await vite.ssrLoadModule('/server/lan.ts');
const { TWISTS } = await vite.ssrLoadModule('/src/shared/surprises.ts');
const ip = lanAddress();

// A new party sees the games as they are now, a new round the logic as it is now.
const games = [];
async function look() {
  try { const m = await vite.ssrLoadModule('/src/games/registry.ts'); games.splice(0, games.length, ...m.GAMES); } catch (err) { console.error('[dev] game list', err.message); }
}
await look();
setInterval(look, 3000).unref();
const party = attachParty(server, { games, loadLogic: async (id) => (await vite.ssrLoadModule('/src/games/logics.ts')).loadLogic(id) });

server.on('request', (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x'), json = (data, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  if (url.pathname === '/api/lan') return json({ ip, port });
  if (url.pathname === '/healthz') return json({ ok: true, ...party.stats() });
  // Every round but the first of this party gets the given surprise: ?code=ABCD&kind=pirate
  if (url.pathname === '/api/dev/surprise') {
    const room = party.rooms.get((url.searchParams.get('code') ?? '').toUpperCase()), kind = url.searchParams.get('kind');
    if (!room || ![...TWISTS, 'duel', ''].includes(kind ?? '')) return json({ ok: false }, 404);
    room.force = kind || null;
    return json({ ok: true });
  }
  vite.middlewares(req, res);
});
server.on('error', (err) => { console.error(err.message); process.exit(1); });
server.listen(port, '0.0.0.0', () => console.log(`\n  Friendly Party (dev)\n  http://localhost:${port}${ip ? `\n  http://${ip}:${port}` : ''}\n`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { party.stop(); await vite.close(); process.exit(0); });
