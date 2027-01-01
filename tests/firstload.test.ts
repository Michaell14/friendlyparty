/**
 * What a phone downloads before somebody can type their name, checked in the source: whoever imports a game, the drawings of the cast or a
 * piece of the TV on the way in is named here, long before a build says "too heavy". The sizes themselves are checked by vite.config.ts.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SFX } from '@/shared/sounds';

const ROOT = resolve(__dirname, '..'), at = (path: string) => join(ROOT, path);
const exists = (base: string) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => base + e).find((f) => /\.\w+$/.test(f) && existsSync(f));

/** The modules a file cannot run without. Types and import() do not count. */
function needs(file: string): string[] {
  if (!/\.tsx?$/.test(file)) return [];
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), found: string[] = [];
  for (const [, what = '', from] of code.matchAll(/^(?:import|export)\s+(?!type\b)(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+)['"]/gm)) {
    const names = /^\{([^}]*)\}$/.exec(what.trim())?.[1];
    if (names !== undefined && names.split(',').every((n) => !n.trim() || /^\s*type\s/.test(n))) continue;
    const path = from!.startsWith('@/') ? exists(at(`src/${from!.slice(2)}`)) : from!.startsWith('.') ? exists(resolve(dirname(file), from!)) : undefined;
    if (path) found.push(path);
  }
  for (const [, pattern] of code.matchAll(/import\.meta\.glob(?:<[^(]*>)?\(\s*'([^']+)',\s*\{[^}]*eager:\s*true/g)) found.push(resolve(dirname(file), pattern!));
  return found;
}
/** Everything that is loaded along with these files, each with the way that leads to it. */
function firstLoad(...from: string[]): Map<string, string> {
  const ways = new Map<string, string>(), todo = from.map((f) => [at(f), f] as const);
  for (const [file, way] of todo) {
    const name = relative(ROOT, file);
    if (ways.has(name)) continue;
    ways.set(name, way);
    for (const next of needs(file)) todo.push([next, `${way} > ${relative(ROOT, next).replace(/^src\//, '')}`]);
  }
  return ways;
}
const intruders = (load: Map<string, string>, what: RegExp) => [...load].filter(([file]) => what.test(file)).map(([, way]) => way);

describe('the first load of a phone', () => {
  const load = firstLoad('src/main.tsx', 'src/phone/PhoneApp.tsx');

  it('is followed at all', () => {
    for (const f of ['src/phone/Profile.tsx', 'src/phone/Lobby.tsx', 'src/engine/net.ts', 'src/engine/audio.ts', 'src/phone/screens.css']) expect([...load.keys()]).toContain(f);
    expect(intruders(firstLoad('src/phone/Show.tsx'), /^src\/games\//).length, 'the walker sees games where there are some').toBeGreaterThan(0);
  });
  it('does not grow with the number of games: their names and rules come with src/phone/Show.tsx', () => {
    expect(intruders(load, /^src\/games\//)).toEqual([]);
  });
  it('comes without the drawings of the cast, which src/ui/Portrait.tsx fetches by itself', () => {
    expect(intruders(load, /^src\/characters\/(paint|model)/)).toEqual([]);
  });
  it('has nothing in it of the TV, the controllers, the word lists or the 3D engine', () => {
    expect(intruders(load, /^src\/(shell|content)\/|^src\/controller\/(index|pad|forms|moves|tools|strip)|^src\/engine\/(stage|kit3d|fx2d|draw2d|view)/)).toEqual([]);
  });
});

describe('the first load of the TV and the front page', () => {
  it('has the names of the games in it, but none of the games', () => {
    const load = firstLoad('src/main.tsx', 'src/shell/TvApp.tsx', 'src/shell/Home.tsx');
    expect(intruders(load, /^src\/games\/[^/]+\/(?!meta)\w+\.ts$|^src\/content\/|^src\/engine\/(stage|kit3d)|^src\/characters\/model/)).toEqual([]);
  });
});

describe('the small sound set of the phones', () => {
  it('has every sound a phone screen or a controller asks for (add it to PHONE in scripts/audio/sfx/build.py)', () => {
    const have = new Set(Object.keys(JSON.parse(readFileSync(at('public/audio/sfx/phone.json'), 'utf8')))), all = new Set<string>(SFX), missing: string[] = [];
    for (const dir of ['src/phone', 'src/controller', 'src/ui']) for (const f of readdirSync(at(dir)).filter((n) => /\.tsx?$/.test(n))) {
      const code = readFileSync(at(`${dir}/${f}`), 'utf8');
      // sfx('pop'), feel(late ? 'ui_tap' : 'slice', …), sound="ui_back", and the second argument of press(() => …, 'vote')
      const asked = [...code.matchAll(/\b(?:sfx|feel)\(([^)]*)/g), ...code.matchAll(/\bsound=\{?([^}\s>]*)/g), ...code.matchAll(/\bpress\(.*?,\s*('\w+')\)/g)].flatMap((m) => [...m[1]!.matchAll(/['"](\w+)['"]/g)].map((x) => x[1]!));
      for (const name of new Set(asked)) if (all.has(name) && !have.has(name)) missing.push(`${name} in ${dir}/${f}`);
    }
    expect(missing).toEqual([]);
  });
});

describe('what is fetched later', () => {
  // A download that fails is thrown again at every later try, and without a boundary around it the whole page goes dark.
  it('goes through load() or part() of src/screen.tsx, which know what to do when it does not arrive', () => {
    const bare = (readdirSync(at('src'), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && f !== 'screen.tsx' && !f.startsWith('dev') && /\blazy\(/.test(readFileSync(at(`src/${f}`), 'utf8')));
    expect(bare).toEqual([]);
  });
});
