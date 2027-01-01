import type { Pid } from '@/shared/types';

/**
 * The song and who plays when. 120 beats a minute; everything is counted in eighths ("steps") from GO.
 * The notes people tap ARE the song: the view plays exactly what is written here, and only while a player keeps up.
 */
export const STEP = 0.25, BAR = 8;
export const timeOf = (s: number) => s * STEP;

/** `who`: the first band, the second band, or both. `gain`: fans a flawless band wins here. */
interface Stretch { at: number; bars: number; who: 0 | 1 | 2; solo?: true; gain: number; level: 0 | 1 | 2 | 3 }
export const SET: Stretch[] = [
  { at: 2, bars: 4, who: 0, gain: 16, level: 0 },
  { at: 6, bars: 4, who: 1, gain: 16, level: 0 },
  { at: 10, bars: 2, who: 0, gain: 8, level: 1 },
  { at: 12, bars: 2, who: 0, solo: true, gain: 12, level: 1 },
  { at: 14, bars: 2, who: 1, gain: 8, level: 1 },
  { at: 16, bars: 2, who: 1, solo: true, gain: 12, level: 1 },
  { at: 20, bars: 4, who: 2, gain: 16, level: 2 },
  // The other way round this time: whoever is behind gains more easily, so the last word must not always be the same band's (and weighs a touch more).
  { at: 24, bars: 2, who: 1, solo: true, gain: 12, level: 2 },
  { at: 26, bars: 2, who: 0, solo: true, gain: 13, level: 2 },
  { at: 28, bars: 4, who: 2, gain: 32, level: 3 },
];
/** Everybody holds their breath, then both bands at once. */
export const BREAK = 18, DUEL = 20, FINALE = 28, END = 32;
export const stretchAt = (bar: number) => SET.find((s) => bar >= s.at && bar < s.at + s.bars);

export type Role = 'drums' | 'bass' | 'keys' | 'lead';
/** What is played by whom in bands of two, three and four; the rest comes off a tape. From the outside in. */
export const LINEUP: Record<number, Role[]> = { 2: ['drums', 'lead'], 3: ['drums', 'bass', 'lead'], 4: ['drums', 'bass', 'keys', 'lead'] };
export const ROLES: Role[] = ['drums', 'bass', 'keys', 'lead'];

/** 0 = a note, 1 = a clap from the side, 2 = a solo note. */
type Kind = 0 | 1 | 2;
export interface Note { s: number; l: 0 | 1; k: Kind }
export const pack = (n: Note) => n.s * 6 + n.k * 2 + n.l;
export const unpack = (c: number): Note => ({ s: Math.floor(c / 6), k: ((c % 6) >> 1) as Kind, l: (c & 1) as 0 | 1 });

/* ------------------------------------------------------------------ harmony */

/** Semitones above the root of A minor's relatives; bass notes and three chord tones each, as MIDI. */
const CHORDS = {
  Am: { bass: 45, tones: [57, 60, 64] }, F: { bass: 41, tones: [57, 60, 65] }, C: { bass: 48, tones: [55, 60, 64] },
  G: { bass: 43, tones: [55, 59, 62] }, Dm: { bass: 50, tones: [57, 62, 65] }, E: { bass: 40, tones: [56, 59, 64] },
} as const;
type Chord = keyof typeof CHORDS;
const PROGRESSION: Chord[] = [
  'Am', 'Am',
  'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G',
  'Am', 'F', 'Dm', 'E', 'Am', 'F', 'Dm', 'E',
  'E', 'E',
  'Am', 'F', 'C', 'G', 'Am', 'G', 'F', 'E',
  'Am', 'C', 'F', 'E', 'Am',
];
export const chordAt = (bar: number) => CHORDS[PROGRESSION[Math.min(bar, END)]!];

/** Chord tones counted upwards from the lowest one: 0, 1, 2, then an octave higher. */
const tone = (bar: number, i: number) => { const t = chordAt(bar).tones; return t[i % 3]! + 12 * Math.floor(i / 3); };

/* ------------------------------------------------------------------ parts */

// One bar a string, one character an eighth.
// Drums: k(ick) left, s(nare) right. Bass: 0 root left, 5 fifth and 8 octave right. Keys: a low chord left, b high chord right.
const DRUMS = [['k.s.k.s.', 'k.s.k.ss'], ['k.s.kks.', 'k.skk.s.'], ['k.sk.ks.', 'k.s.kkss'], ['kks.kksk', 'ksk.skks']];
const BASS = [['0...0.8.', '0...8.5.'], ['0..08.5.', '0.0.85..'], ['0.00.8.5', '0..0858.'], ['00.08.58', '08.0858.']];
const KEYS = [['a..b..a.', 'a...b.a.'], ['a..b.ab.', 'a.b..ab.'], ['a.ab..ba', 'a..ba.b.'], ['ab.ab.ab', 'aab.b.ab']];

// The lead guitars, as MIDI by name. In the duels the second band plays the same rhythm a third or so higher.
const LEAD: Record<number, string>[] = [
  {
    2: 'A4 . C5 . E5 . D5 .', 3: 'C5 . A4 . C5 . . .', 4: 'E5 . G5 . E5 . C5 .', 5: 'D5 . B4 . D5 . . .',
    10: 'A4 . C5 D5 E5 . D5 .', 11: 'C5 . C5 D5 C5 . A4 .', 12: 'D5 . F5 . A5 . F5 .', 13: 'E5 . B4 . E5 . . .',
    20: 'A4 C5 . D5 E5 . D5 .', 21: 'C5 . A4 C5 . F5 . .', 22: 'E5 . G5 E5 . C5 E5 .', 23: 'D5 . B4 D5 . G5 . .',
    28: 'A4 C5 E5 . A5 . G5 E5', 29: 'G5 . E5 G5 . C5 E5 G5', 30: 'A5 . F5 A5 . F5 C5 .', 31: 'B4 . E5 G#5 . B5 G#5 E5',
  },
  {
    6: 'E5 . C5 . A4 . C5 .', 7: 'A4 . C5 . F5 . . .', 8: 'G5 . E5 . C5 . E5 .', 9: 'B4 . D5 . G5 . . .',
    14: 'E5 . D5 C5 D5 . E5 .', 15: 'F5 . E5 C5 A4 . C5 .', 16: 'A5 . F5 . D5 . F5 .', 17: 'B5 . G#5 . E5 . . .',
    20: 'C5 E5 . F5 G5 . F5 .', 21: 'F5 . C5 F5 . A5 . .', 22: 'G5 . C6 G5 . E5 G5 .', 23: 'G5 . D5 G5 . B5 . .',
    28: 'C5 E5 A5 . C6 . B5 A5', 29: 'C6 . G5 C6 . E5 G5 C6', 30: 'C6 . A5 C6 . A5 F5 .', 31: 'E5 . G#5 B5 . E6 B5 G#5',
  },
];
// Solos: two bars each. Lead and keys climb chord tones by number, bass slaps, drums go round the toms.
const SOLO: Record<Role, string[]> = { drums: ['ks.kk.sk', 'kss.kssk'], bass: ['08.05.80', '058.085.'], keys: ['02.13.42', '4321.02.'], lead: ['013.54.3', '3456.43.'] };
const CLAPS = ['..l...r.', '..r...l.'];

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => 12 * (Number(n.at(-1)) + 1) + SEMI[n[0]!]! + (n.includes('#') ? 1 : 0);

/** What one instrument sounds like in one bar: for every note its step, its lane and its pitches (drums: 0 kick, 1 snare; in solos 2 and 3 for toms). */
interface Sound { s: number; l: 0 | 1; pitch: number[] }
export function barOf(role: Role, band: 0 | 1, bar: number, solo = false): Sound[] {
  const out: Sound[] = [], at = bar * BAR, st = stretchAt(bar);
  if (!st) return out;
  const i = (bar - st.at) % 2, put = (e: number, l: number, ...pitch: number[]) => out.push({ s: at + e, l: l ? 1 : 0, pitch });
  if (solo) {
    [...SOLO[role][i]!].forEach((c, e) => {
      if (c === '.') return;
      if (role === 'drums') put(e, +(c === 's'), c === 's' ? 3 : 2);
      else if (role === 'bass') put(e, +(c !== '0'), chordAt(bar).bass + (c === '0' ? 0 : c === '5' ? 7 : 12));
      else put(e, +(Number(c) > 2), tone(bar, Number(c) + 3));
    });
    return out;
  }
  if (role === 'lead') {
    const line = LEAD[band]![bar]?.split(' ') ?? [], notes = line.map((n) => (n === '.' ? 0 : midi(n))), real = notes.filter(Boolean);
    const mid = (Math.min(...real) + Math.max(...real)) / 2;
    notes.forEach((p, e) => { if (p) put(e, +(p > mid), p); });
    return out;
  }
  [...(role === 'drums' ? DRUMS : role === 'bass' ? BASS : KEYS)[st.level]![i]!].forEach((c, e) => {
    if (c === '.') return;
    if (role === 'drums') put(e, +(c === 's'), c === 's' ? 1 : 0);
    else if (role === 'bass') put(e, +(c !== '0'), chordAt(bar).bass + (c === '0' ? 0 : c === '5' ? 7 : 12));
    else { const up = +(c === 'b'); put(e, up, ...[0, 1, 2].map((t) => tone(bar, t + up))); }
  });
  return out;
}

/** Everything one player has to do tonight. `solos`: the bars in which their solos begin. */
export function chartFor(role: Role, band: 0 | 1, solos: number[]): Note[] {
  const out: Note[] = [];
  const job = (bar: number): Kind | null => {
    const st = stretchAt(bar);
    if (!st) return null;
    return st.who !== 2 && st.who !== band ? 1 : !st.solo ? 0 : solos.includes(st.at) ? 2 : 1;
  };
  for (let bar = 0; bar < END; bar++) {
    const k = job(bar), next = job(bar + 1);
    if (k === null) continue;
    if (k !== 1) { for (const n of barOf(role, band, bar, k === 2)) out.push({ s: n.s, l: n.l, k }); continue; }
    // Hands free for the last two beats before a turn of their own.
    [...CLAPS[bar % 2]!].forEach((c, e) => { if (c !== '.' && !(e > 4 && (next === 0 || next === 2))) out.push({ s: bar * BAR + e, l: c === 'r' ? 1 : 0, k }); });
  }
  // The last chord takes both hands.
  out.push({ s: END * BAR, l: 0, k: 0 }, { s: END * BAR, l: 1, k: 0 });
  return out;
}

export interface Member { id: Pid; role: Role }
