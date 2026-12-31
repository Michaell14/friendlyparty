/** Tonight's Titles: short, kind, never twice, and always something that fits what happened. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanText } from '@/content/family';
import { ALL_TITLES, roundTitle, sideRank, type TitleFacts } from '@/content/titles';
import { createRng, type Rng } from '@/shared/rng';
import { awardPoints, makeTeams } from '@/shared/scoring';
import type { GameCategory, GameMode } from '@/shared/types';

const MODES: GameMode[] = ['ffa', 'teams', '1vAll', 'coop'];
const CATEGORIES: GameCategory[] = ['action', 'race', 'sport', 'reflex', 'puzzle', 'trivia', 'words', 'drawing', 'social', 'luck', 'rhythm'];
interface Game { id: string; mode: GameMode; category: GameCategory }
/** All channels, built or not, from the design document. */
const GAMES: Game[] = [...readFileSync('docs/GAMES.md', 'utf8').matchAll(/^### \d+ · (\S+) — .*\n(?:Batch.*\n)?(\S+) · (\S+) ·/gm)].map((m) => ({ id: m[1]!, mode: m[2] as GameMode, category: m[3] as GameCategory }));

const none = (bad: string[]) => expect(bad).toEqual([]);
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const facts = (f: Partial<TitleFacts> = {}): TitleFacts => ({ place: 3, total: 8, won: false, mode: 'ffa', category: 'action', gameId: 'none', solo: false, stats: {}, winStreak: 0, lastStreak: 0, seconds: 0, climbed: 0, ...f });
/** Everything these facts can lead to. `night`: titles given out before, so the table counts. */
const all = (f: Partial<TitleFacts>, seeds = 400, night: string[] = []) => new Set(Array.from({ length: seeds }, (_, i) => roundTitle(facts(f), createRng(i * 7919 + 1), new Set(night))));

/** What the server does round after round, with the real rules for sides, places and points. */
function party(games: Game[], people: number, rng: Rng, stats: (g: Game) => Record<string, number>) {
  const ids = Array.from({ length: people }, (_, i) => `p${i}`), used = new Set<string>(), score: Record<string, number> = {}, solos: Record<string, number> = {};
  const run = Object.fromEntries(ids.map((id) => [id, { win: 0, last: 0, seconds: 0 }]));
  let rank = Object.fromEntries(ids.map((id) => [id, 1]));
  return games.map((g) => {
    const { teams, solo } = makeTeams(g.mode, ids, rng, solos, score), scores = Object.fromEntries(ids.map((id) => [id, rng.int(0, 30)]));
    if (solo) solos[solo] = (solos[solo] ?? 0) + 1;
    const r = awardPoints(g, ids, teams, { scores, winner: rng.chance(0.08) ? -1 : rng.int(0, 1), success: rng.chance(0.5) }), last = Math.max(...Object.values(r.place)), before = rank;
    for (const id of ids) score[id] = (score[id] ?? 0) + r.points[id]!;
    rank = Object.fromEntries(ids.map((id) => [id, 1 + ids.filter((o) => score[o]! > score[id]!).length]));
    return ids.map((id) => {
      const won = r.winners.includes(id), place = r.place[id]!, s = run[id]!;
      s.win = won ? s.win + 1 : 0; s.last = !won && place === last && last > 1 ? s.last + 1 : 0;
      if (place === 2 && (g.mode === 'ffa' || g.mode === 'coop')) s.seconds++;
      const side = g.mode === 'teams' ? sideRank(id, teams.find((t) => t.includes(id))!, scores) : {};
      const f = facts({ place, total: people, won, mode: g.mode, category: g.category, gameId: g.id, solo: id === solo, stats: { ...stats(g), ...side }, winStreak: s.win, lastStreak: s.last, seconds: s.seconds, climbed: before[id]! - rank[id]! });
      return roundTitle(f, rng, used);
    });
  });
}

describe('the words', () => {
  it('there are plenty, short enough, and none twice', () => {
    expect(ALL_TITLES.length).toBeGreaterThanOrEqual(220);
    none(ALL_TITLES.filter((t) => [...t].length > 26 || t !== t.trim() || !t).map((t) => `${[...t].length}: ${t}`));
    const seen = new Set<string>();
    none(ALL_TITLES.filter((t) => { const k = plain(t), dup = seen.has(k); seen.add(k); return dup; }));
  });

  it('the finale’s prizes keep their names to themselves', () => {
    const prizes = [...readFileSync('server/room.ts', 'utf8').matchAll(/title: '([^']+)', blurb/g)].map((m) => plain(m[1]!));
    expect(prizes.length).toBeGreaterThan(5);
    none(ALL_TITLES.filter((t) => prizes.includes(plain(t))));
  });

  it('pass the family filter untouched', () => none(ALL_TITLES.filter((t) => cleanText(t, true) !== t || cleanText(t, false) !== t)));

  it('stay typographic, neutral and kind', () => {
    none(ALL_TITLES.filter((t) => /['"!]|\.\.|--/.test(t)));
    // Spelled differently on the two sides of the Atlantic, or not the same word at all.
    none(ALL_TITLES.filter((t) => /\w(our|ours)\b(?<!\b(four|hour|your|our|tour)s?)|favou?r|cent(re|er)\b|theat(re|er)|practi[cs]e|\w{3}i[sz](e|ed|er|ing)\b(?<!\b(super|impro)vised)|\b(mum|mom|telly|soccer|football|holiday|vacation|grey|gray|neighbou?rs?|licen[cs]e|program(me)?|catalog(ue)?)\b/i.test(t)));
    none(ALL_TITLES.filter((t) => /\b(fat|thin|ugly|pretty|handsome|stupid|dumb|idiots?|genius|brain\w*|smart\w*|clever\w*|crazy|insane|mad|lame|blind|deaf|old|boys?|girls?|m[ae]n|wom[ae]n|he|she|his|her|god|holy|saint|pray\w*|kill\w*|dead|die|drunk|hate\w*)\b/i.test(t)));
  });
});

describe('who gets which', () => {
  it('the design document is read right, and every game with jokes of its own exists', () => {
    expect(GAMES.length).toBeGreaterThanOrEqual(82);
    none(GAMES.filter((g) => !MODES.includes(g.mode) || !CATEGORIES.includes(g.category)).map((g) => g.id));
    const ids = [...readFileSync('src/content/titles.ts', 'utf8').matchAll(/^ {2}'?([\w-]+)'?: (?:\[\[|\{ \w+:)/gm)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThan(60);
    none(ids.filter((id) => !GAMES.some((g) => g.id === id)));
  });

  it('every combination of mode, category and place gives a title', () => {
    for (const mode of MODES) for (const category of CATEGORIES) for (const total of [2, 4, 5, 8]) for (let place = 1; place <= total; place++) for (const won of place === 1 ? [true, false] : [mode === 'ffa', false]) for (const solo of mode === '1vAll' ? [true, false] : [false]) {
      const used = new Set<string>(), t = roundTitle(facts({ mode, category, total, place, won, solo }), createRng(place * 31 + total), used);
      expect(ALL_TITLES).toContain(t); expect([...used]).toEqual([t]);
    }
  });

  it('every title can come up', () => {
    const left = new Set(ALL_TITLES), rng = createRng(77), counts = [0, 0, 1, 3, 5, 7, 12, 16, 40], early = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let i = 0; i < 30; i++) for (const g of GAMES) for (const [place, won] of [[1, true], [1, false], [2, false], [3, false], [4, false], [7, false], [8, false]] as const) {
      const stats = Object.fromEntries(['falls', 'hits', 'coins', 'votes', 'correct', 'stunts', 'dunks', 'owngoals', 'best', 'worst'].filter(() => rng.chance(0.25)).map((k) => [k, k === 'best' || k === 'worst' ? 1 : rng.pick(counts)]));
      const f = facts({ place, won, mode: g.mode, category: g.category, gameId: g.id, solo: g.mode === '1vAll' && rng.chance(0.5), stats, climbed: rng.pick([0, 0, 4, -4]),
        winStreak: won ? rng.pick([1, 1, 2, 3, 4]) : 0, lastStreak: place === 8 ? rng.pick([1, 1, 2, 3]) : 0, seconds: place === 2 ? rng.pick([1, 1, 2, 3]) : 0 });
      // Only what has not been seen yet is fresh, so whatever fits comes out.
      while (left.delete(roundTitle(f, rng, new Set([...early, ...ALL_TITLES.filter((t) => !left.has(t))]))));
    }
    none([...left]);
  });

  it('equal facts, different titles', () => {
    for (const f of [{ place: 1, won: true, winStreak: 1 }, { place: 2, seconds: 1 }, { place: 5 }, { place: 8, lastStreak: 1 }, { place: 1, won: true, winStreak: 3 }, { place: 8, stats: { falls: 6 }, lastStreak: 3 }]) expect(all(f).size).toBeGreaterThan(5);
  });

  it('nobody gets what belongs to somebody else', () => {
    for (const category of CATEGORIES) {
      const first = all({ category, place: 1, won: true, winStreak: 1 }), draw = all({ category, place: 1 }), second = all({ category, place: 2, seconds: 1 }), middle = all({ category, place: 5 }), last = all({ category, place: 8, lastStreak: 1 });
      for (const others of [draw, second, middle, last]) none([...others].filter((t) => first.has(t)));
      for (const others of [second, middle, last]) none([...others].filter((t) => draw.has(t)));
      expect(last).toContain('Best Supporting Disaster'); expect(middle).not.toContain('Best Supporting Disaster');
    }
    // Beaten by the one player who stood alone: that is not second place, whatever the number says.
    none([...all({ mode: '1vAll', place: 2, lastStreak: 1 })].filter((t) => /Second|Silver|Runner/.test(t)));
    none([...all({ mode: 'teams', place: 5, lastStreak: 3 })].filter((t) => /Last Place/.test(t)));
    // Two share last place among eight.
    expect(all({ place: 7, lastStreak: 1 })).not.toContain('Not Last, Which Counts');
    expect(all({ place: 7 })).toContain('Not Last, Which Counts');
  });

  it('says what really happened', () => {
    const share = (f: Partial<TitleFacts>, list: string[], night?: string[]) => { let n = 0; for (let i = 0; i < 300; i++) if (list.includes(roundTitle(facts(f), createRng(i * 104729 + 3), new Set(night)))) n++; return n / 300; };
    expect(share({ mode: '1vAll', solo: true, won: true, place: 1, winStreak: 1 }, [...all({ mode: '1vAll', solo: true, won: true, place: 1, winStreak: 1 })].filter((t) => /One|Party|Final Boss|Every|Outnumbered|Should|Villain|Solo/.test(t)))).toBeGreaterThan(0.6);
    expect(share({ won: true, place: 1, winStreak: 3 }, ['Three in a Row, Show-Off', 'Hat Trick, No Rabbit', 'The Winning Trilogy', 'Third Trophy, Full Shelf'])).toBeGreaterThan(0.8);
    expect(share({ gameId: 'gone-fishin', category: 'luck', stats: { falls: 1, hits: 0, correct: 6 } }, ['The One That Got Away'])).toBeGreaterThan(0.5);
    expect(all({ mode: 'teams', won: true, place: 1, winStreak: 1, stats: { best: 1 } })).toContain('Carried the Whole Team');
    expect(all({ mode: 'teams', place: 5, lastStreak: 1, stats: { worst: 1 } })).toContain('Double Agent, Apparently');
    // A snowball is not gravity, and nine tangled lines are not violence.
    expect(all({ gameId: 'snowmageddon', mode: 'teams', place: 5, lastStreak: 1, stats: { falls: 5 } })).not.toContain('Gravity’s Best Friend');
    expect(all({ gameId: 'gone-fishin', category: 'luck', stats: { hits: 9 } })).not.toContain('Started It');
    // Everybody starts the night in first place, so the first round is no fall from grace.
    const night = ALL_TITLES.filter((t) => t.startsWith('Blames'));
    expect(all({ place: 6, climbed: -5 })).not.toContain('Took the Fast Way Down');
    expect(all({ place: 6, climbed: -5 }, 400, [...night, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])).toContain('Took the Fast Way Down');
  });

  it('best and worst of a side', () => {
    const scores = { a: 5, b: 3, c: 3, d: 9 };
    expect([sideRank('a', ['a', 'b', 'c'], scores), sideRank('b', ['a', 'b', 'c'], scores), sideRank('b', ['a', 'b'], scores), sideRank('d', ['d'], scores), sideRank('b', ['b', 'c'], scores)]).toEqual([{ best: 1 }, {}, { worst: 1 }, {}, {}]);
  });
});

describe('a whole party', () => {
  const some = (rng: Rng) => (): Record<string, number> => Object.fromEntries(['falls', 'hits', 'coins', 'votes', 'correct'].filter(() => rng.chance(0.4)).map((k) => [k, rng.int(0, 12)]));
  const twice = (rounds: string[][]) => { const flat = rounds.flat(), seen = new Set<string>(); return flat.filter((t) => { const dup = seen.has(t); seen.add(t); return dup; }); };

  it('22 rounds with 8 players: no title comes back', () => {
    for (let seed = 1; seed <= 150; seed++) { const rng = createRng(seed); none(twice(party(rng.sample(GAMES, 22), 8, rng, some(rng)))); }
    for (let seed = 1; seed <= 150; seed++) { const rng = createRng(seed + 900); none(twice(party(rng.sample(GAMES, 22), 8, rng, () => ({})))); }
  });

  it('not even when every game is alike and counts nothing', () => {
    for (const category of CATEGORIES) for (let seed = 1; seed <= 8; seed++) { const rng = createRng(seed); none(twice(party(Array.from({ length: 22 }, () => ({ id: 'none', mode: 'ffa' as const, category })), 8, rng, () => ({})))); }
  });

  it('much later the oldest come back first, and never two alike in one round', () => {
    for (const mode of MODES) for (const people of [4, 8]) {
      const rng = createRng(people), rounds = party(Array.from({ length: 120 }, () => ({ id: 'none', mode, category: 'action' as const })), people, rng, () => ({}));
      for (const r of rounds) expect(new Set(r).size).toBe(people);
      expect(twice(rounds).length).toBeGreaterThan(0);
      expect(twice(rounds.slice(0, 6))).toEqual([]);
    }
  });
});
