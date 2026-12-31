/** Shared dev server for the harness and screenshots (port 5199). Picks up edits and new files; never reloads a page by itself. */
import { createServer } from 'vite';

/** Without hot reloading Vite does not refresh import.meta.glob lists, so a new game folder would stay invisible. */
const freshGlobs = {
  name: 'fp:fresh-globs',
  configureServer(server) {
    const refresh = (file) => {
      if (!/\/src\/games\/[^/]+\/(meta|logic|view)\.ts$/.test(file)) return;
      for (const env of Object.values(server.environments)) for (const list of ['registry', 'views', 'logics']) {
        for (const mod of env.moduleGraph.getModulesByFile(`${server.config.root}/src/games/${list}.ts`) ?? []) env.moduleGraph.invalidateModule(mod);
      }
    };
    server.watcher.on('add', refresh).on('unlink', refresh);
  },
};

const server = await createServer({
  plugins: [freshGlobs],
  server: { port: Number(process.env.PORT) || 5199, strictPort: true, hmr: false, watch: { ignored: ['**/dist/**', '**/.shots/**', '**/public/**', '**/docs/**'] } },
});
await server.listen();
server.printUrls();
