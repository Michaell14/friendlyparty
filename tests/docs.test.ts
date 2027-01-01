/** The documents go out of date quietly. What can be checked, is. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { GAMES } from '@/games/registry';

const DOCS = ['README.md', 'CREDITS.md', ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];

it('lists every game as it is now (if not: npm run games -- --write)', () => {
  expect(execFileSync(process.execPath, ['scripts/list-games.mjs', '--check'], { encoding: 'utf8' })).toBe('');
  expect(readFileSync('README.md', 'utf8')).toContain(`There are ${GAMES.length} minigames`);
}, 30_000);

it('has no dead links between the documents', () => {
  const dead = DOCS.flatMap((doc) => [...readFileSync(doc, 'utf8').matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)].filter(([, to]) => !existsSync(join(dirname(doc), to!))).map(([, to]) => `${doc}: ${to}`));
  expect(dead).toEqual([]);
});

it('names only npm commands that exist', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
  const used = DOCS.flatMap((doc) => [...readFileSync(doc, 'utf8').matchAll(/npm run ([\w-]+)/g)].map(([, name]) => name!));
  expect(used.filter((name) => !(name in scripts))).toEqual([]);
});
