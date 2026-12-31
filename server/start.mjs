/** `npm start`: runs the finished game, building it first when there is no build yet. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const built = new URL('../dist/server/main.js', import.meta.url);
if (!existsSync(built)) {
  console.log('First start: building the game. This takes a minute, once.');
  const r = spawnSync('npm run build', { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
await import(built.href);
