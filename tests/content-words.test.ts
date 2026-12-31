/** Guards the creative content: enough of it, short enough for the screens, no repeats, family-friendly, and drawings and helpers that work. */
import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALIBIS, ALIBI_CLOSERS, ALIBI_PICS } from '@/content/alibis';
import { DRAW_PROMPTS, doodleFor } from '@/content/drawPrompts';
import { DRAW_WORDS, judgeGuess, roughen, sketchOf } from '@/content/drawWords';
import { SYLLABLES, commonCount, isWord, pickSyllable, wordsWith } from '@/content/dictionary';
import { BLEEP, cleanText, isUnclean } from '@/content/family';
import { MOST_LIKELY } from '@/content/mostLikely';
import { QUIPS, QUIP_FINALS } from '@/content/quips';
import { SPECTRUMS } from '@/content/spectrums';
import { SPELLING } from '@/content/spelling';
import { UNDERCOVER } from '@/content/undercover';
import { lonLatToMap, mapToLonLat, worldBorderLines, worldLand, worldPath } from '@/content/worldMap';
import { createRng } from '@/shared/rng';

const len = (s: string) => [...s].length;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Collects every offender before failing, so one run shows the whole to-do list. */
const none = (bad: string[]) => expect(bad).toEqual([]);
const repeats = (all: string[]) => { const seen = new Set<string>(); return all.filter((s) => { const k = norm(s); if (seen.has(k)) return true; seen.add(k); return false; }); };
const tooLong = (all: string[], max: number) => all.filter((s) => len(s) > max || !s.trim() || s !== s.trim()).map((s) => `${len(s)}: ${s}`);

describe('written content', () => {
  const quips = [...QUIPS, ...QUIP_FINALS];

  it('has enough of everything', () => {
    expect(QUIPS.length).toBeGreaterThanOrEqual(160);
    expect(QUIP_FINALS.length).toBeGreaterThanOrEqual(10);
    expect(DRAW_PROMPTS.length).toBeGreaterThanOrEqual(140);
    expect(DRAW_WORDS.length).toBeGreaterThanOrEqual(260);
    expect(UNDERCOVER.length).toBeGreaterThanOrEqual(90);
    expect(MOST_LIKELY.length).toBeGreaterThanOrEqual(120);
    expect(SPECTRUMS.length).toBeGreaterThanOrEqual(90);
  });

  it('never repeats itself', () => {
    none(repeats(quips.map((q) => q.text)));
    none(repeats(quips.flatMap((q) => q.samples)));
    none(repeats([...DRAW_PROMPTS.map((p) => p.text), ...DRAW_PROMPTS.flatMap((p) => p.decoys)]));
    none(repeats(DRAW_WORDS.map((w) => w.word)));
    none(repeats(UNDERCOVER.flatMap((u) => [u.real, u.fake])));
    none(repeats(MOST_LIKELY.map((m) => m.text)));
    none(repeats(MOST_LIKELY.map((m) => m.award)));
    none(repeats(SPECTRUMS.map((s) => `${s.left} ${s.right}`)));
    for (const s of SPECTRUMS) none(repeats(s.samples.map((c) => c.clue)));
  });

  it('fits the screens', () => {
    none(tooLong(quips.map((q) => q.text), 90));
    none(tooLong(quips.flatMap((q) => q.samples), 45));
    none(tooLong(DRAW_PROMPTS.map((p) => p.text), 60));
    none(tooLong(DRAW_PROMPTS.flatMap((p) => p.decoys), 45));
    none(tooLong(DRAW_WORDS.map((w) => w.word), 28));
    none(tooLong(UNDERCOVER.flatMap((u) => [u.real, u.fake]), 80));
    none(tooLong(UNDERCOVER.flatMap((u) => [...(u.samplesReal ?? []), ...(u.samplesFake ?? [])]), 32));
    none(tooLong(MOST_LIKELY.map((m) => m.text), 70));
    none(tooLong(MOST_LIKELY.map((m) => m.award), 36));
    none(tooLong(SPECTRUMS.flatMap((s) => [s.left, s.right]), 32));
    none(tooLong(SPECTRUMS.flatMap((s) => s.samples.map((c) => c.clue)), 28));
  });

  it('is family-friendly by its own filter', () => {
    const all = [
      ...quips.flatMap((q) => [q.text, ...q.samples]), ...DRAW_PROMPTS.flatMap((p) => [p.text, ...p.decoys]), ...DRAW_WORDS.flatMap((w) => [w.word, ...(w.also ?? [])]),
      ...UNDERCOVER.flatMap((u) => [u.real, u.fake, ...(u.options ?? []), ...(u.samplesReal ?? []), ...(u.samplesFake ?? [])]), ...MOST_LIKELY.flatMap((m) => [m.text, m.award]),
      ...SPECTRUMS.flatMap((s) => [s.left, s.right, ...s.samples.map((c) => c.clue)]),
    ];
    none(all.filter((t) => isUnclean(t, true)));
    // Shown exactly as written: the filter's tidying must not change our own text either.
    none(all.filter((t) => cleanText(t, true) !== t));
  });

  it('gives every quip prompt its canned answers', () => {
    none(QUIPS.filter((q) => q.samples.length !== 4).map((q) => q.text));
    none(QUIP_FINALS.filter((q) => q.samples.length < 8).map((q) => q.text));
  });

  it('writes fake titles in the style of the real ones', () => {
    none(DRAW_PROMPTS.filter((p) => p.decoys.length !== 4).map((p) => p.text));
    // Fakes that sound like a caption instead of a subject would be ruled out by their grammar.
    none(DRAW_PROMPTS.flatMap((p) => [p.text, ...p.decoys]).filter((t) => !/^(an?|the|two|three) /.test(t) || /[.!?,:]$|[!?:]|, /.test(t)));
  });

  it('has fair impostor questions of all four kinds', () => {
    for (const kind of ['player', 'number', 'text', 'choice'] as const) expect(UNDERCOVER.filter((u) => u.kind === kind).length).toBeGreaterThanOrEqual(18);
    const bad: string[] = [];
    for (const u of UNDERCOVER) {
      const real = u.samplesReal ?? [], fake = u.samplesFake ?? [];
      if (u.kind === 'player') { if (!/^Who here/.test(u.real) || !/^Who here/.test(u.fake)) bad.push(u.real); continue; }
      if (real.length < 3 || fake.length < 3) bad.push(`samples: ${u.real}`);
      if (u.kind === 'number') {
        if (u.min === undefined || u.max === undefined || u.min >= u.max || [...real, ...fake].some((v) => !(Number(v) >= u.min! && Number(v) <= u.max!))) bad.push(`range: ${u.real}`);
        // The two ranges of typical answers have to overlap, or the first answer ends the round.
        else if (Math.max(...real.map(Number)) < Math.min(...fake.map(Number)) || Math.max(...fake.map(Number)) < Math.min(...real.map(Number))) bad.push(`overlap: ${u.real}`);
      }
      if (u.kind === 'choice' && (!(u.options!.length >= 4 && u.options!.length <= 5) || repeats(u.options!).length > 0 || [...real, ...fake].some((v) => !u.options!.includes(v)) || !real.some((v) => fake.includes(v)))) bad.push(`options: ${u.real}`);
      if (u.kind === 'text' && !real.some((v) => fake.includes(v))) bad.push(`overlap: ${u.real}`);
    }
    none(bad);
  });

  it('phrases superlatives alike and spreads dial clues over the whole dial', () => {
    none(MOST_LIKELY.filter((m) => !m.text.startsWith('Most likely to ') || /\.$/.test(m.text)).map((m) => m.text));
    none(SPECTRUMS.filter((s) => s.samples.length !== 5 || s.samples.some((c) => !(c.at >= 0 && c.at <= 1))).map((s) => s.left));
    none(SPECTRUMS.filter((s) => { const at = s.samples.map((c) => c.at); return Math.min(...at) > 0.3 || Math.max(...at) < 0.7 || !at.some((v) => v > 0.25 && v < 0.75); }).map((s) => `${s.left} / ${s.right}`));
  });
});

describe('drawings', () => {
  const drawn = DRAW_WORDS.filter((w) => w.sketch);
  const inside = (all: number[][]) => all.every((s) => s.length >= 4 && s.length % 2 === 0 && s.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000));

  it('has words in three difficulties and sketches for the CPU players', () => {
    for (const d of [1, 2, 3]) expect(DRAW_WORDS.filter((w) => w.d === d).length).toBeGreaterThanOrEqual(60);
    expect(drawn.length).toBeGreaterThanOrEqual(70);
    none(drawn.filter((w) => !inside(w.sketch!)).map((w) => w.word));
    none(drawn.filter((w) => w.sketch!.length < 1 || w.sketch!.length > 14).map((w) => `${w.word} ${w.sketch!.length}`));
    expect(drawn.filter((w) => w.sketch!.length >= 3 && w.sketch!.length <= 10).length).toBeGreaterThanOrEqual(70);
  });

  it('wobbles a sketch without leaving the paper', () => {
    const cat = sketchOf('cat')!, a = roughen(cat, createRng(1), 1), b = roughen(cat, createRng(2), 1);
    expect(a).not.toEqual(b);
    for (let i = 0; i < 40; i++) none(drawn.filter((w) => !inside(roughen(w.sketch!, createRng(i), 1))).map((w) => w.word));
  });

  it('can draw every gallery prompt', () => {
    none(DRAW_PROMPTS.filter((p) => { const d = doodleFor(p, createRng(3)); return !d || d.length < 3 || d.length > 30 || !inside(d); }).map((p) => p.text));
    none(DRAW_PROMPTS.filter((p) => p.doodle.split(' ').some((t) => t !== '/' && !t.startsWith('+') && !sketchOf(t.replace(/_/g, ' ')))).map((p) => p.doodle));
    expect(doodleFor('something nobody wrote')).toBeNull();
  });

  it('judges guesses kindly but not blindly', () => {
    const word = (w: string) => DRAW_WORDS.find((x) => x.word === w)!;
    for (const [guess, target, want] of [
      ['Cat', 'cat', 'right'], [' the CAT! ', 'cat', 'right'], ['cats', 'cat', 'right'], ['dog', 'cat', 'wrong'], ['', 'cat', 'wrong'], ['elefant', 'elephant', 'close'], ['light house', 'lighthouse', 'right'],
    ] as const) expect([guess, judgeGuess(guess, word(target))]).toEqual([guess, want]);
    // No word may be accepted for another one that is on the list.
    const bad: string[] = [];
    for (const a of DRAW_WORDS) for (const b of DRAW_WORDS) if (a !== b && !b.also?.includes(a.word) && judgeGuess(a.word, b) === 'right') bad.push(`${a.word} for ${b.word}`);
    none(bad);
  });
});

describe('world map', () => {
  const onLand = (lat: number, lon: number) => {
    const { x, y } = lonLatToMap(lon, lat); let hit = false;
    for (const r of worldLand()) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > y !== r[j + 1]! > y && x < ((r[j]! - r[i]!) * (y - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!) hit = !hit;
    return hit;
  };

  it('is small, complete and in the right place', () => {
    expect(statSync('src/content/worldMap.ts').size).toBeLessThan(60_000);
    expect(worldLand().length).toBeGreaterThan(100);
    expect(worldBorderLines().length).toBeGreaterThan(80);
    for (const [name, lat, lon] of [['Paris', 48.85, 2.35], ['Nairobi', -1.29, 36.82], ['Brasilia', -15.8, -47.9], ['Alice Springs', -23.7, 133.9], ['Denver', 39.7, -105], ['Yakutsk', 62, 129.7], ['South Pole', -88, 10], ['Madagascar', -19, 46.8], ['Reykjavik', 64.6, -19]] as const) expect([name, onLand(lat, lon)]).toEqual([name, true]);
    for (const [name, lat, lon] of [['Atlantic', 30, -45], ['Pacific', 0, -150], ['Indian Ocean', -30, 80], ['Mediterranean', 34.5, 19], ['Hudson Bay', 60, -86], ['Tasman Sea', -38, 160]] as const) expect([name, onLand(lat, lon)]).toEqual([name, false]);
  });

  it('draws into any rectangle and converts back', () => {
    let l = 1e9, r = -1e9, t = 1e9, b = -1e9, n = 0;
    const see = (x: number, y: number) => { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); n++; };
    worldPath({ moveTo: see, lineTo: see, closePath() {} }, 100, 50, 800, 400);
    expect(n).toBeGreaterThan(2000);
    expect(l).toBeGreaterThanOrEqual(99.9); expect(r).toBeLessThanOrEqual(900.1); expect(r - l).toBeGreaterThan(780); expect(t).toBeGreaterThanOrEqual(50); expect(b).toBeLessThanOrEqual(450.1);
    const p = lonLatToMap(12.5, 41.9), q = mapToLonLat(p.x, p.y);
    expect(q.lon).toBeCloseTo(12.5, 6); expect(q.lat).toBeCloseTo(41.9, 6);
  });
});

describe('dictionary', () => {
  it('knows words and rejects noise', () => {
    none(['cat', 'Monday', 'café', 'running', 'quizzes', 'zebra', 'aardvark', 'selfie'].filter((w) => !isWord(w)));
    none(['', 'a', 'zzzz', 'qwerty1x', 'blorptastic', 'xq'].filter((w) => isWord(w)));
  });

  it('offers syllables that fit their difficulty', () => {
    const bad: string[] = [], least = { easy: 100, medium: 35, hard: 12 };
    for (const level of ['easy', 'medium', 'hard'] as const) {
      expect(SYLLABLES[level].length).toBeGreaterThanOrEqual(50);
      for (const s of SYLLABLES[level]) if (commonCount(s) < least[level] || !/^[a-z]{2,3}$/.test(s)) bad.push(`${level} ${s} ${commonCount(s)}`);
    }
    none(bad);
    none(repeats([...SYLLABLES.easy, ...SYLLABLES.medium, ...SYLLABLES.hard]));
  });

  it('finds everyday words around a fragment, without repeats', () => {
    const rng = createRng(5), used = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const s = pickSyllable(rng, i / 60), found = wordsWith(s, 3, rng, used);
      expect([s, found.length > 0]).toEqual([s, true]);
      for (const w of found) { expect(w).toContain(s); expect([w, isWord(w), used.has(w), isUnclean(w, true)]).toEqual([w, true, false, false]); used.add(w); }
    }
    expect(wordsWith('zzq', 3, rng)).toEqual([]);
  });
});

describe('family filter', () => {
  it('leaves innocent words alone', () => {
    none([
      'I live in Scunthorpe', 'classic bass guitar', 'pass the grass, assassin', 'Moby Dick', 'cock-a-doodle-doo', 'cocktail peacock', 'a Maine Coon', 'spic and span', 'magna cum laude', 'blue tits in the garden', 'shiitake mushrooms',
      'mustard custard', 'Essex and Sussex', 'analysis of the canal', 'Dickens wrote it', 'a hoarse horse', 'therapist', 'saturday title', 'Matsushita', 'hello there!!!', 'grape juice', 'the push-it button', 'niggle', 'raccoon',
    ].filter((t) => cleanText(t, true) !== t));
  });

  it('bleeps swearing in family mode only, however it is spelled', () => {
    for (const t of ['shit', 'f u c k', 'sh1t', 'fuuuuck this', 'a$$hole', 'bullshit!', 'FuCkInG']) { expect([t, cleanText(t, true).includes(BLEEP)]).toEqual([t, true]); expect([t, cleanText(t, false)]).toEqual([t, t]); }
    expect(cleanText('what the fuck is this', true)).toBe(`what the ${BLEEP} is this`);
  });

  it('tidies what would break a layout', () => {
    expect(cleanText('  a\u200b\u202eb \n\n c  ', true)).toBe('ab c');
    expect(len(cleanText('z\u0300\u0301\u0302\u0303\u0304\u0305\u0306\u0307\u0308\u0309', true))).toBeLessThanOrEqual(3);
    expect(cleanText('Zoë 🐸 été', true)).toBe('Zoë 🐸 été');
  });
});

describe('alibis', () => {
  const words = (s: string) => s.split(/\s+/).length;
  const questions = ALIBIS.flatMap((s) => s.questions.map((q) => ({ ...q, at: `${s.id}: ${q.ask}` })));
  const labels = questions.flatMap((q) => q.options.map((o) => o.label));

  it('has fifteen scenes with eight questions and four answers each', () => {
    expect(ALIBIS.length).toBe(15);
    expect(ALIBI_CLOSERS.length).toBe(8);
    none(ALIBIS.filter((s) => s.questions.length !== 8 || !/^[a-z]+(-[a-z]+)*$/.test(s.id)).map((s) => s.id));
    none(questions.filter((q) => q.options.length !== 4).map((q) => q.at));
    none(repeats(ALIBIS.map((s) => s.id))); none(repeats(ALIBIS.map((s) => s.place))); none(repeats(ALIBIS.map((s) => s.line)));
  });

  it('fits the cards and reads like an interrogation', () => {
    none(tooLong(labels, 14));
    none(tooLong(ALIBIS.map((s) => s.place), 16));
    none(tooLong([...questions.map((q) => q.ask), ...ALIBI_CLOSERS], 36));
    none(ALIBIS.filter((s) => words(s.line) > 9 || !/\byou\b.*\.$/i.test(s.line)).map((s) => s.line));
    none(questions.filter((q) => words(q.ask) > 7 || !/^(What|Which|Who|Whose|Where|How)\b[^?]*\?$/.test(q.ask)).map((q) => q.at));
    none(ALIBI_CLOSERS.filter((q) => words(q) > 7 || !/^Who [^?]*\?$/.test(q)));
    none([...labels, ...questions.map((q) => q.ask), ...ALIBIS.flatMap((s) => [s.line, s.place]), ...ALIBI_CLOSERS].filter((t) => /[—–'"]/.test(t)));
  });

  it('never asks the same thing twice', () => {
    none(repeats([...questions.map((q) => q.ask), ...ALIBI_CLOSERS]));
    // Within a scene no answer and no picture comes back, or one agreement would cover two questions.
    for (const s of ALIBIS) { const all = s.questions.flatMap((q) => q.options); none(repeats(all.map((o) => o.label)).map((l) => `${s.id}: ${l}`)); none(repeats(all.map((o) => o.pic)).map((l) => `${s.id}: ${l}`)); }
    // Across scenes two questions may share two pictures, not more: it would feel like the same question.
    const bad: string[] = [];
    questions.forEach((a, i) => questions.slice(i + 1).forEach((b) => { if (a.options.filter((o) => b.options.some((p) => p.pic === o.pic)).length > 2) bad.push(`${a.at} / ${b.at}`); }));
    none(bad);
  });

  it('lets no answer stand out by its form', () => {
    const little = /^(an?|the|one|two|six|nine|ten|forty|half|his|her|only|any|by|in|on|past|send)\b/i;
    none(questions.filter((q) => { const n = q.options.filter((o) => little.test(o.label)).length; return n !== 0 && n !== 4; }).map((q) => `${q.at} ${q.options.map((o) => o.label).join(', ')}`));
    none(questions.filter((q) => { const n = q.options.map((o) => len(o.label)); return Math.max(...n) - Math.min(...n) > 8; }).map((q) => `${q.at} ${q.options.map((o) => o.label).join(', ')}`));
    none(questions.filter((q) => { const n = q.options.filter((o) => /!$/.test(o.label)).length; return n !== 0 && n !== 4; }).map((q) => q.at));
    // The question must not give the answer away.
    none(questions.filter((q) => q.options.some((o) => norm(q.ask).split(' ').includes(o.pic))).map((q) => q.at));
  });

  it('asks for few drawings and uses each of them again', () => {
    expect(ALIBI_PICS.length).toBeLessThanOrEqual(90);
    none(repeats([...ALIBI_PICS]));
    const known = new Set<string>(ALIBI_PICS), pics = questions.flatMap((q) => q.options.map((o) => o.pic));
    none(pics.filter((p) => !known.has(p)));
    const uses = ALIBI_PICS.map((p) => ({ p, n: ALIBIS.filter((s) => s.questions.some((q) => q.options.some((o) => o.pic === p))).length }));
    none(uses.filter((u) => u.n < 2 || u.n > 9).map((u) => `${u.p} in ${u.n} scenes`));
  });

  it('is family-friendly by its own filter', () => {
    const all = [...ALIBIS.flatMap((s) => [s.place, s.line]), ...questions.map((q) => q.ask), ...labels, ...ALIBI_CLOSERS];
    none(all.filter((t) => isUnclean(t, true)));
    none(all.filter((t) => cleanText(t, true) !== t));
  });
});

describe('spelling words', () => {
  const answers = SPELLING.map((s) => s.word), clues = SPELLING.map((s) => s.clue);
  /** A clue word that sits inside the answer, contains it, or starts like it ("ear" and "ring" for earring, "magic" for magician). Two letters are chance. */
  const leak = (word: string, clue: string) => clue.toLowerCase().replace(/[’']s\b/g, '').split(/[^a-z]+/).flatMap((t) => [t, t.replace(/s$/, '')])
    .find((t) => t.length > 2 && (word.includes(t) || t.includes(word) || (t.length > 3 && word.startsWith(t.slice(0, 4)))));

  it('has enough of every length and difficulty', () => {
    expect(SPELLING.length).toBeGreaterThanOrEqual(220);
    for (const d of [1, 2, 3]) expect([d, SPELLING.filter((s) => s.d === d).length >= 60]).toEqual([d, true]);
    for (const [from, to, share] of [[4, 5, 0.3], [6, 6, 0.45], [7, 8, 0.25]] as const) {
      const n = answers.filter((a) => a.length >= from && a.length <= to).length / answers.length;
      expect([from, Math.abs(n - share) < 0.03]).toEqual([from, true]);
    }
  });

  it('uses real words of four to eight plain letters, each once', () => {
    none(answers.filter((a) => !/^[a-z]{4,8}$/.test(a) || !isWord(a)));
    none(repeats(answers));
    none(repeats(clues));
  });

  it('keeps clues to one short line that does not say the answer', () => {
    none(tooLong(clues, 54));
    none(clues.filter((c) => c.split(/\s+/).length > 9 || !/^[A-Z].*[.!?]$/.test(c) || /[—–'"]/.test(c)));
    for (const [word, clue] of [['earring', 'Hangs from your ear.'], ['magician', 'Does magical things.'], ['cook', 'Cooks.'], ['panda', 'Black and white.']] as const) expect([word, !!leak(word, clue)]).toEqual([word, true]);
    none(SPELLING.filter((s) => leak(s.word, s.clue)).map((s) => `${s.word}: ${s.clue}`));
  });

  it('has only one right order for the letters', () => {
    const sorted = (word: string) => [...word].sort().join(''), rng = createRng(1), others = new Map<string, Set<string>>();
    for (const word of [...answers, ...'aeiouy'].flatMap((a) => (a.length > 1 ? [a] : wordsWith(a, 1e5, rng)))) { const k = sorted(word); others.set(k, (others.get(k) ?? new Set()).add(word)); }
    expect(others.size).toBeGreaterThan(5000);
    expect(others.get(sorted('melon'))).toEqual(new Set(['lemon', 'melon']));
    none(answers.filter((a) => others.get(sorted(a))!.size > 1).map((a) => [...others.get(sorted(a))!].join(' ')));
  });

  it('is family-friendly by its own filter', () => {
    none([...answers, ...clues].filter((t) => isUnclean(t, true) || cleanText(t, true) !== t));
  });
});
