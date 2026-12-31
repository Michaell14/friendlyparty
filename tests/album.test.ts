import { describe, expect, it } from 'vitest';
import { captionOf, splitCaption } from '@/shell/albumPrint';
import { callMoment, captionFor, CAPTION_MAX, choose, momentOf, type Facts, type Moment, type Rated, type ShotKind } from '@/shell/albumWords';

const names = { a: 'Zoe', b: 'Marcus', c: 'Priya', d: 'Jo' }, is = (id: unknown) => typeof id === 'string' && id in names;
const facts = (o: Partial<Facts> = {}): Facts => ({ title: 'Hot Spud', mode: 'ffa', names, place: { a: 1, b: 2, c: 3, d: 4 }, winners: ['a'], solo: null, margin: null, robbed: null, sides: null, titles: {}, ...o });
const moment = (kind: ShotKind, who: string[] = [], o: Partial<Moment> = {}): Moment => ({ kind, who, score: 40, wait: 0, ...o });
const text = (m: Moment, f = facts(), n = 0) => splitCaption(captionFor(m, f, new Set(), () => n).text)[1];

describe('what makes a picture', () => {
  it('names the culprit and the victim only when both are known', () => {
    expect(momentOf('hit', { id: 'a', by: 'b' }, is)).toMatchObject({ kind: 'hit', who: ['a', 'b'] });
    expect(momentOf('knock', { a: 'b', b: 'a' }, is)).toMatchObject({ kind: 'hit', who: ['a', 'b'] });
    expect(momentOf('hit', { id: 'a' }, is)).toBe(null); // in golf that is the ball
    expect(momentOf('hit', { id: 'a', by: 'a' }, is)).toBe(null);
    expect(momentOf('hit', { id: 'boss', by: 'b' }, is)).toBe(null);
    expect(momentOf('goal', { team: 1 }, is)).toMatchObject({ kind: 'scene', who: [] });
    expect(momentOf('goal', { by: 'a', own: true }, is)).toMatchObject({ kind: 'own', who: ['a'] });
    expect(momentOf('arrive', { id: 'a', place: 2 }, is)).toBe(null);
    for (const odd of [null, undefined, 3, 'fall', [], { id: 7 }]) expect(momentOf('fall', odd, is)).toBe(null);
  });
  it('quotes what the game itself said', () => {
    expect(callMoment('HOLE IN ONE!', 'Zoe', names)).toMatchObject({ who: ['a'], said: 'Hole in one, Zoe.' });
    expect(callMoment('OWN GOAL!', 'Marcus says it still counts', names)).toMatchObject({ who: ['b'], said: 'Own goal. Marcus says it still counts.' });
    expect(callMoment('Zoe or Marcus?', 'Level scores. This one decides.', names).said).toBe('Zoe or Marcus? Level scores. This one decides.');
    expect(callMoment('Faster!', 'Mind the gap', names)).toMatchObject({ who: [], said: 'Faster' });
    expect(callMoment('JOKER', undefined, { d: 'Jo' }).who).toEqual([]);
  });
});

describe('captions', () => {
  it('fit, are about the right people, and tell no joke twice while there are others', () => {
    const long = Object.fromEntries(Object.keys(names).map((id, i) => [id, `Maximiliane${i}`]));
    for (const kind of ['end', 'close', 'out', 'fell', 'hit', 'ouch', 'land', 'meet', 'goal', 'own', 'first', 'points', 'call', 'scene'] as ShotKind[]) for (const mode of ['ffa', 'teams', '1vAll', 'coop'] as const) for (const title of ['Tin Tanks', 'The Extremely Long Name of a Game Show']) {
      const used = new Set<string>(), f = facts({ mode, title, names: long, solo: mode === '1vAll' ? 'a' : null, winners: mode === 'teams' ? ['a', 'c'] : ['a'], success: true, margin: 1 });
      for (let i = 0; i < 12; i++) {
        const { text: t } = captionFor(moment(kind, kind === 'scene' || kind === 'call' ? [] : ['b', 'c'], { n: 3, said: 'Own goal.' }), f, used, (n) => i % Math.max(1, n));
        expect(t.length).toBeLessThanOrEqual(CAPTION_MAX); expect(t.startsWith(title)).toBe(true); expect(t).not.toMatch(/undefined|null|NaN|!|  /);
      }
    }
    const used = new Set<string>(), said = Array.from({ length: 5 }, () => captionFor(moment('fell', ['b']), facts(), used, () => 0).text);
    expect(new Set(said).size).toBe(5);
  });
  it('know how the game ended', () => {
    expect(text(moment('fell', ['a']))).toBe('Zoe goes down. Zoe won anyway.');
    expect(text(moment('hit', ['a', 'b']))).toBe('Marcus gets Zoe. Zoe won anyway.');
    expect(text(moment('close'), facts({ margin: 1 }))).toBe('Zoe wins by 1. We counted twice.');
    expect(text(moment('end'), facts({ robbed: 'b' }))).toBe('Marcus was ahead until the last seconds. Zoe had other plans.');
    expect(text(moment('end'), facts({ mode: '1vAll', solo: 'a' }))).toBe('Zoe against everybody. Everybody lost.');
    expect(text(moment('end'), facts({ mode: '1vAll', solo: 'a', winners: ['b', 'c', 'd'] }))).toBe('Zoe against everybody. Everybody won.');
    expect(text(moment('end'), facts({ mode: 'coop', winners: [], success: false }))).toMatch(/not enough/);
    expect(text(moment('end'), facts({ winners: [] }))).toMatch(/^Nobody won/);
    expect(text(moment('out', ['b'], { n: 3 }))).toBe('Marcus is out first. Somebody had to test it.');
    expect(text(moment('out', ['b'], { n: 1 }))).toBe('And then there was one. It was not Marcus.');
  });
  it('without a name they are about the game', () => {
    for (const kind of ['fell', 'hit', 'out', 'scene'] as ShotKind[]) for (let i = 0; i < 6; i++) expect(text(moment(kind), facts(), i)).not.toMatch(/Zoe|Marcus|Priya|\bJo\b/);
  });
  it('never sell a rule on a banner as the story of the picture', () => {
    const rule = callMoment('Double pops!', 'The tide is up. Get eaten and you stay a shark.', names)!;
    const all = Array.from({ length: 12 }, (_, i) => text(rule, facts(), i));
    for (const t of all) { expect(t).not.toMatch(/Get eaten|tide/); if (t.includes('Double pops')) expect(t).toMatch(/^“Double pops”/); }
    expect(all.some((t) => t.includes('Double pops'))).toBe(true);
  });
  it('come apart again', () => { expect(splitCaption(captionOf('Par-Tee', 'Well. · Hm.'))).toEqual(['Par-Tee', 'Well. · Hm.']); expect(splitCaption('Nothing')).toEqual(['', 'Nothing']); });
});

describe('the choice', () => {
  const shot = (game: number, score: number, kind: ShotKind = 'scene', who: string[] = []): Rated => ({ game, score, kind, who });
  it('spreads over the games and keeps their order', () => {
    const shots = [shot(1, 90), shot(1, 85), shot(1, 80), shot(2, 40), shot(3, 60), shot(4, 58)];
    const games = choose(shots, 4).map((s) => s.game);
    expect(games).toEqual([...games].sort()); expect(new Set(games).size).toBeGreaterThanOrEqual(3);
    expect(choose(shots, 20)).toEqual(shots); expect(choose([], 8)).toEqual([]);
  });
  it('does not make it one person’s album', () => {
    const list = choose([shot(1, 50, 'fell', ['a']), shot(2, 50, 'fell', ['a']), shot(3, 50, 'fell', ['a']), shot(4, 46, 'hit', ['b', 'c'])], 2);
    expect(list.some((s) => s.who.includes('b'))).toBe(true);
  });
});
