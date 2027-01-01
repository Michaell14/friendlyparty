#!/usr/bin/env node
/**
 * npm run games               the list of all minigames, straight from their meta files
 * npm run games -- --write    brings docs/GAMES.md up to date: the table, the headings and the line below each of them. The notes stay.
 * npm run games -- --check    exit code 1 if that is necessary, or if a game has no note
 * The headings keep their form, because scripts/audio/voice.py reads the titles from them.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const DOC = 'docs/GAMES.md', has = (flag) => process.argv.includes(`--${flag}`);
const vite = await createServer({ cacheDir: 'node_modules/.vite/list', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { GAMES } = await vite.ssrLoadModule('/src/games/registry.ts');
await vite.close();

const MODES = { ffa: 'free-for-all', teams: 'two teams', '1vAll': 'one against all', coop: 'all together' };
const BY = { stick: 'stick', 'stick-x': 'stick, left and right', 'stick-y': 'stick, up and down', a: 'key', b: 'second key', tap: 'tap', mash: 'hammer', hold: 'hold', swipe: 'swipe', tilt: 'tilt', shake: 'shake', draw: 'draw', type: 'type', choose: 'choose', slide: 'slider', sling: 'sling', cut: 'cut', pin: 'pin', look: 'watch' };
const players = (g) => `${g.minPlayers ?? 4} to ${g.maxPlayers ?? 8}`;
const controls = (g) => g.controls.map((c) => `${BY[c.icon] ?? c.icon}: ${c.label.replace(/\.$/, '')}`).join('; ');
const count = (mode) => GAMES.filter((g) => g.mode === mode).length;

if (!has('write') && !has('check')) {
  for (const g of GAMES) console.log(`${String(g.channel).padStart(2)}  ${g.id.padEnd(22)} ${g.title.padEnd(25)} ${MODES[g.mode].padEnd(16)} ${g.category.padEnd(8)} ${players(g)} players  ${String(g.duration).padStart(3)} s  ${controls(g)}`);
  console.log(`\n${GAMES.length} games: ${Object.keys(MODES).map((m) => `${count(m)} ${MODES[m]}`).join(', ')}`);
  process.exit(0);
}

const old = readFileSync(DOC, 'utf8'), [OPEN, CLOSE] = ['<!-- table: npm run games -- --write -->', '<!-- /table -->'];
const top = old.slice(0, old.indexOf(OPEN)), tail = old.slice(old.indexOf(CLOSE) + CLOSE.length, old.indexOf('\n### '));
if (!old.includes(OPEN) || !old.includes(CLOSE)) { console.error(`${DOC} has lost the two comments around its table.`); process.exit(1); }
/** What people wrote below each heading, without the generated line in italics. */
const notes = new Map([...old.matchAll(/^### \d+ · ([\w-]+) — .*\n([\s\S]*?)(?=^### |(?![\s\S]))/gm)].map(([, id, text]) => [id, text.replace(/^\*.*\*\n/, '').trim()]));

const table = [
  `${GAMES.length} games: ${Object.keys(MODES).map((m) => `${count(m)} ${MODES[m]}`).join(', ')}.`, '',
  '| CH | Game | Folder | Who plays | Players | Kind | Controls | Length |', '| ---: | --- | --- | --- | --- | --- | --- | ---: |',
  ...GAMES.map((g) => `| ${g.channel} | ${g.title} | \`${g.id}\` | ${MODES[g.mode]} | ${players(g)} | ${g.category} | ${controls(g)} | ${g.duration} s |`),
].join('\n');
const section = (g) => `### ${g.channel} · ${g.id} — "${g.title}"\n*${g.look}. ${g.view.toUpperCase()}, characters: ${g.charStyle}, music: ${g.music}.*\n${notes.get(g.id) || 'No note yet.'}\n`;
const now = `${top}${OPEN}\n${table}\n${CLOSE}${tail}\n${GAMES.map(section).join('\n')}`;

const gone = [...notes.keys()].filter((id) => !GAMES.some((g) => g.id === id)), bare = GAMES.filter((g) => !notes.get(g.id) || notes.get(g.id) === 'No note yet.').map((g) => g.id);
if (gone.length) console.log(`${has('write') ? 'Removed the notes' : 'There are still notes'} of games that no longer exist: ${gone.join(', ')}`);
if (bare.length) console.log(`Two or three sentences are missing for: ${bare.join(', ')}`);
if (has('write')) { writeFileSync(DOC, now); console.log(`${DOC}: ${GAMES.length} games`); process.exit(0); }
if (now !== old) console.log(`${DOC} does not match the games any more. Run: npm run games -- --write`);
process.exit(now !== old || bare.length ? 1 : 0);
