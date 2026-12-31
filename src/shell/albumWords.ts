/**
 * The album's eye and pen: which events of a game make a picture, and what is written under it. Pure, see tests/album.test.ts.
 * A caption only ever says what is known. Without a name it is about the game, not about a person.
 */
import type { GameMode, Pid } from '@/shared/types';
import { captionOf } from './albumPrint';

/**
 * end: the winner's pose. close: decided by a hair. out, fell, hit (who, by whom), ouch (hurt, nobody to blame), land (who, on whom),
 * meet (two bump), goal, own, first (there before the others), points, call (the show said something), scene (anything else worth a look).
 */
export type ShotKind = 'end' | 'close' | 'out' | 'fell' | 'hit' | 'ouch' | 'land' | 'meet' | 'goal' | 'own' | 'first' | 'points' | 'call' | 'scene';

export interface Moment {
  kind: ShotKind;
  /** Whom it happened to, then the other one. Empty when nobody can say. */
  who: Pid[];
  /** How much this frame is worth, about 0 to 100. */
  score: number;
  /** Seconds between the event and the best frame of it. */
  wait: number;
  /** Points gained at once, or players left after somebody went out. */
  n?: number;
  /** Words the game put on the screen itself. */
  said?: string;
}

/* ------------------------------------------------------------------ the eye */

/** What games call it when somebody goes down. The player is `id`. */
const FALL = new Set(['fall', 'fell', 'off', 'hole', 'plop']);
/** `id` (or `to`) got it from `by`. */
const HIT = new Set(['hit', 'smash', 'crash', 'freeze', 'knock', 'zap', 'stun', 'flat', 'steal', 'bonk']);
/** Happens to `id` even when nobody did it. "hit" is not in here: in golf it is the ball that gets hit, by `id`. */
const OUCH = new Set(['flat', 'zapped', 'zap', 'smash', 'freeze', 'bang']);
const MEET = new Set(['bump', 'bash', 'clash', 'bonk']);
const LAND = new Set(['stomp', 'boing', 'land']);
const FIRST = new Set(['arrive', 'done', 'top']);

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** A picture from something a game told its view, or null. Games name their events freely, so only what is unmistakable gets a name. */
export function momentOf(name: string, data: unknown, isPlayer: (id: unknown) => boolean): Moment | null {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const pid = (k: string): Pid | null => (isPlayer(d[k]) ? (d[k] as Pid) : null);
  const id = pid('id') ?? pid('to'), by = pid('by'), a = pid('a'), b = pid('b');
  if (name === 'goal') return by ? { kind: d.own === true ? 'own' : 'goal', who: [by], score: 52, wait: 0.3 } : { kind: 'scene', who: [], score: 46, wait: 0.3 };
  if (id && by && id !== by && HIT.has(name)) return { kind: 'hit', who: [id, by], score: 46, wait: 0.14 };
  if (name === 'knock' && a && b) return { kind: 'hit', who: [b, a], score: 30 + 16 * num(d.p), wait: 0.12 };
  if (id && pid('hit') && pid('hit') !== id) return { kind: 'hit', who: [pid('hit')!, id], score: 44, wait: 0.12 };
  if (id && pid('on') && pid('on') !== id && LAND.has(name)) return { kind: 'land', who: [id, pid('on')!], score: 45, wait: 0.1 };
  if (a && b && a !== b && MEET.has(name)) return { kind: 'meet', who: [a, b], score: 24 + 14 * num(d.p), wait: 0.1 };
  if (id && FALL.has(name)) return { kind: 'fell', who: [id], score: 42, wait: 0.34 };
  if (id && OUCH.has(name)) return { kind: 'ouch', who: [id], score: 40, wait: 0.2 };
  if (id && FIRST.has(name) && num(d.place) === 1) return { kind: 'first', who: [id], score: 40, wait: 0.3 };
  return null;
}

/** Sounds that promise something to look at, for games whose events say nothing we understand. */
const LOUD: Record<string, number> = { explosion: 32, explosion_small: 26, glass_break: 24, crumble: 22, cheer_big: 28, cheer: 22, gasp: 24, monster_big: 26, fanfare_small: 24, splash: 22, fall_scream: 26, laugh: 22 };
export const soundMoment = (sfx: string): Moment | null => (LOUD[sfx] ? { kind: 'scene', who: [], score: LOUD[sfx], wait: 0.28 } : null);

/** What the show shouts is a caption already. Better when it names somebody. */
export function callMoment(text: string, sub: string | undefined, names: Record<Pid, string>): Moment {
  const who = Object.keys(names).filter((id) => new RegExp(`(^|\\P{L})${names[id]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\P{L})`, 'u').test(`${text} ${sub ?? ''}`));
  // Shouting is for the TV; on paper it reads better in a normal voice.
  const calm = /[a-z]/.test(text) ? text : text[0] + text.slice(1).toLowerCase();
  const bare = (t: string) => t.trim().replace(/[.!]+$/, ''), more = sub && bare(sub);
  // "Hole in one, Zoe." but "Own goal. Zoe says it still counts."
  // Without a name it is usually a rule or a warning: only the headline, and marked as something the show said.
  const said = who.length ? `${bare(calm)}${more ? (Object.values(names).includes(more) ? `, ${more}` : `. ${more}`) : ''}.`.replace(/\?\./g, '?') : bare(calm);
  return { kind: 'call', who: who.slice(0, 1), score: who.length ? 50 : 26, wait: 0.5, said };
}

/* ------------------------------------------------------------------ the pen */

export interface Facts {
  title: string;
  mode: GameMode;
  names: Record<Pid, string>;
  /** From the results. */
  place: Record<Pid, number>;
  winners: Pid[];
  solo: Pid | null;
  /** The winning side, when sides played. */
  success?: boolean;
  /** What the winner was ahead by in the numbers everybody saw, if they were numbers and it was close. */
  margin: number | null;
  /** Was ahead a few seconds before the end, and did not win. */
  robbed: Pid | null;
  /** Points of the two sides, winner first. */
  sides: [number, number] | null;
  /** Tonight's titles, given with the results of this game. */
  titles: Record<Pid, string>;
}

export const CAPTION_MAX = 90;
export const list = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

type Lines = [id: string, text: string][];

/** Everything that could honestly be said about this picture, best first. */
function lines(m: Moment, f: Facts): { best: Lines; rest: Lines } {
  const name = (id: Pid | undefined | null) => (id ? f.names[id] ?? '' : ''), A = name(m.who[0]), B = name(m.who[1]);
  const total = Object.keys(f.place).length, won = (id?: Pid) => !!id && f.mode === 'ffa' && f.winners.length === 1 && f.winners[0] === id;
  const best: Lines = [], rest: Lines = [];
  const say = (to: Lines, id: string, text: string) => to.push([`${m.kind}:${id}`, text]);
  const title = m.who[0] && f.titles[m.who[0]];
  const nobody = () => {
    say(rest, 'live', 'Live television, everybody.'); say(rest, 'script', 'This was not in the script.'); say(rest, 'rehearsal', 'It looked safer in rehearsal.');
    say(rest, 'camera', 'The camera did not know where to look.'); say(rest, 'plan', 'Everything is going to plan. Nobody has seen the plan.'); say(rest, 'sofa', 'Easy, said somebody on the sofa.');
  };
  if (!A && !['end', 'close', 'call', 'scene'].includes(m.kind)) { nobody(); return { best, rest }; }
  switch (m.kind) {
    case 'end': case 'close': {
      const W = f.winners.map(name).filter(Boolean), one = W.length === 1 ? W[0]! : '', L = name(f.robbed);
      if (f.mode === 'coop') {
        if (f.success === false) { say(rest, 'colost', 'Everybody together. It was not enough.'); say(rest, 'colost2', 'Teamwork, right up to the end. The end came early.'); } else { say(rest, 'cowon', 'Everybody together, for once.'); say(rest, 'cowon2', 'Proof that you can work together.'); }
        break;
      }
      if (!W.length) { say(rest, 'draw', 'Nobody won. Nobody knows where to look.'); break; }
      if (f.mode === '1vAll') {
        const S = name(f.solo), alone = !!f.solo && f.winners.includes(f.solo);
        if (S) { say(best, 'solo', alone ? `${S} against everybody. Everybody lost.` : `${S} against everybody. Everybody won.`); }
        say(rest, 'solo2', alone ? 'One against all, and one was enough.' : 'All against one. It took all of them.');
        break;
      }
      if (f.mode === 'teams') {
        if (f.sides && f.sides[0] - f.sides[1] === 1) say(best, 'hair', `${f.sides[0]} to ${f.sides[1]}. The other side wants a recount.`);
        say(best, 'team', `${list(W)}. Somebody carried, nobody says who.`); say(rest, 'team2', `${list(W)}, the winning side.`); say(rest, 'team3', 'The winning side, being modest about it.'); say(rest, 'team4', `${list(W)}. The bus home will be loud.`); say(rest, 'team5', `${list(W)} win. The others had a very nice time.`);
        break;
      }
      if (L && one && L !== one) { say(best, 'robbed', `${L} was ahead until the last seconds. ${one} had other plans.`); say(best, 'robbed2', `${L} had it. Then ${one} had it.`); }
      if (one && f.margin !== null && f.margin > 0 && m.kind === 'close') { say(best, 'by', `${one} wins by ${f.margin}. We counted twice.`); say(best, 'by2', `${one} wins by ${f.margin}. That is less than it sounds.`); }
      if (!one) { say(rest, 'share', `${list(W)} share it. Reluctantly.`); break; }
      if (title && m.who[0] === f.winners[0]) say(best, 'title', `${one}, tonight’s “${title}”.`);
      say(rest, 'act', `${one} wins. Act surprised.`); say(rest, 'also', `${one} wins. The others were also on television.`); say(rest, 'press', `${one}, moments before the interviews.`);
      say(rest, 'fuss', `${one} wins, and will not mention it more than twice a day.`); say(rest, 'frame', `${one} wins. Somebody frame this.`);
      break;
    }
    case 'out':
      if (won(m.who[0])) say(best, 'won', `${A} is out. ${A} won anyway.`);
      if (m.n === 1) say(best, 'last', `And then there was one. It was not ${A}.`);
      if (m.n === total - 1 && total > 2) say(best, 'first', `${A} is out first. Somebody had to test it.`);
      say(rest, 'traffic', `${A} leaves early to beat the traffic.`); say(rest, 'expert', `${A} is out, and now knows exactly how to play this.`); say(rest, 'sofa', `${A} is out. The sofa is very comfortable.`);
      break;
    case 'fell':
      if (won(m.who[0])) say(best, 'won', `${A} goes down. ${A} won anyway.`);
      if (title && /gravity|fall|stunt|down|drop|floor/i.test(title)) say(best, 'title', `${A}, tonight’s “${title}”.`);
      say(rest, 'quick', `${A} takes the quick way down.`); say(rest, 'exit', `${A} leaves the picture.`); say(rest, 'gravity', `Gravity had been looking for ${A}.`); say(rest, 'fly', `${A} can fly, for a moment.`); say(rest, 'deep', `${A} checks how deep it is.`);
      break;
    case 'hit':
      if (won(m.who[0])) say(best, 'won', `${B} gets ${A}. ${A} won anyway.`);
      else if (won(m.who[1])) say(best, 'both', `${B} gets ${A}, and later the win.`);
      say(rest, 'allegedly', `${B} gets ${A}. Good friends, allegedly.`); say(rest, 'hello', `${B} says hello to ${A}.`); say(rest, 'slow', `${B} gets ${A}. It was even better in slow motion.`); say(rest, 'personal', `${B} gets ${A}. Nothing personal, probably.`); say(rest, 'friendly', `${B} and ${A}, at a friendly party.`);
      break;
    case 'ouch':
      if (won(m.who[0])) say(best, 'won', `Not ${A}’s best second. ${A} won anyway.`);
      say(rest, 'best', `Not ${A}’s best second of the evening.`); say(rest, 'plan', `${A} had a plan. This was not it.`); say(rest, 'fine', `${A} is fine. We asked.`); say(rest, 'job', `${A} does all the stunts personally.`);
      break;
    case 'land': say(rest, 'floor', `${A} takes ${B} for the floor.`); say(rest, 'soft', `${A} lands softly. ${B} is the soft part.`); say(rest, 'stairs', `${A} finds stairs. The stairs are ${B}.`); break;
    case 'meet': say(rest, 'meet', `${A} and ${B} want the same spot.`); say(rest, 'speed', `${A} meets ${B}. At speed.`); say(rest, 'share', `${A} and ${B}, bad at sharing.`); say(rest, 'dance', `${A} and ${B}. Not a dance.`); break;
    case 'goal': say(rest, 'goal', `${A} scores. The net had it coming.`); say(rest, 'goal2', `${A} scores. The goalposts did nothing to help.`); say(rest, 'goal3', `${A} scores. Remember it exactly like this.`); break;
    case 'own': say(rest, 'own', `${A} scores. For the other side.`); say(rest, 'own2', `${A} scores. The other side says thank you.`); break;
    case 'first': say(rest, 'first', `${A} gets there first. The others took the scenic route.`); say(rest, 'first2', `${A} gets there first and has time to wave.`); break;
    case 'points': say(rest, 'go', `Plus ${m.n} for ${A}, all in one go.`); say(rest, 'easy', `${A} makes ${m.n} points look easy.`); break;
    case 'call':
      if (m.said) { if (A) say(best, `said ${m.said.replaceAll(A, '')}`, m.said); else if (m.said.length <= 26) { say(rest, 'quote', `“${m.said}”, said the show. Then this happened.`); say(rest, 'quote2', `“${m.said}”. Easy for them to say.`); } }
      nobody();
      break;
    case 'scene': nobody(); break;
  }
  return { best, rest };
}

/** "Hot Spud · Zoe leaves early to beat the traffic." Never longer than a caption may be, and no line twice in a night while there are others. */
export function captionFor(m: Moment, f: Facts, used: Set<string>, pick: (n: number) => number = (n) => Math.floor(Math.random() * n)): { text: string; line: string } {
  const room = CAPTION_MAX - captionOf(f.title, '').length, { best, rest } = lines(m, f);
  const fits = (l: Lines) => l.filter(([, t]) => t.length <= room), fresh = (l: Lines) => l.filter(([id]) => !used.has(id));
  const good = fresh(fits(best)), more = fresh(fits(rest)), any = fits([...rest, ...best]);
  const [line, text] = good[0] ?? more[pick(more.length)] ?? any[pick(any.length)] ?? ['none', 'Live television, everybody.'.slice(0, room)];
  used.add(line);
  return { text: captionOf(f.title, text), line };
}

/* ------------------------------------------------------------------ the choice */

export interface Rated { game: number; kind: ShotKind; who: Pid[]; score: number }

/** The best `max`, spread over games, players and kinds of trouble, in the order they happened. */
export function choose<T extends Rated>(shots: T[], max: number, isBot: (id: Pid) => boolean = () => false): T[] {
  const left = shots.slice(), out: T[] = [];
  while (left.length && out.length < max) {
    const worth = (s: T) => s.score + (s.who.some((id) => !isBot(id)) ? 8 : 0)
      - 26 * out.filter((o) => o.game === s.game).length - 9 * out.filter((o) => o.kind === s.kind).length
      - 7 * out.reduce((n, o) => n + o.who.filter((id) => s.who.includes(id)).length, 0);
    let top = 0;
    for (let i = 1; i < left.length; i++) if (worth(left[i]!) > worth(left[top]!)) top = i;
    out.push(...left.splice(top, 1));
  }
  return shots.filter((s) => out.includes(s));
}
