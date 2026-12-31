/** Shared static dev server for the harness and screenshots (no file watching, port 5199). */

const { createServer } = await import('vite');
const server = await createServer({ server: { port: Number(process.env.PORT) || 5199, strictPort: true, hmr: false, watch: { ignored: ['**/dist/**', '**/.shots/**', '**/public/**', '**/docs/**'] } } });
await server.listen();
server.printUrls();
