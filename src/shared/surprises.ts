/**
 * Surprises around the minigames: when they come, what they are worth, who earned them. Pure, so the server, the tests and
 * the screens agree. Ideas and ground rules: docs/SURPRISES.md.
 */
import type { Rng } from './rng';
import type { RoundPoints } from './scoring';
import type { GameMeta, Pid } from './types';

export type SurpriseLevel = 'off' | 'some' | 'lots';

/** Surprises that belong to one round. 'duel' (Split or Steal) is an act of its own before the vote. */
export const TWISTS = ['pirate', 'envelope', 'mission', 'allin', 'antenna'] as const;
export type TwistKind = (typeof TWISTS)[number];
export type SurpriseKind = TwistKind | 'duel';

/** What everybody may see of this round's surprise. Nothing secret in here: it goes to every device. */
export type Twist =
  /** The picture is hijacked: another game than the one voted for, no title, no instructions, double points. */
  | { k: 'pirate' }
  /** ×1, ×2 or ×3 for this round. `factor` is null until the results open the envelope. */
  | { k: 'envelope'; factor: number | null }
  /** Everyone has a side job; which one, only their own phone knows. */
  | { k: 'mission' }
  /** Play safe, or risk this round's points. `decided`: who has made up their mind (not how). */
  | { k: 'allin'; decided: Pid[] }
  /** A golden antenna crosses the screen once; the first to tap their phone gets it. `at` / `until`: server ms while it is there. */
  | { k: 'antenna'; state: 'waiting' | 'live' | 'taken' | 'gone'; by: Pid | null; at: number; until: number };

/** One line of extra (or lost) points on the results screen. */
export interface RoundBonus { pid: Pid; k: TwistKind; text: string; points: number }

export type DuelChoice = 'split' | 'steal';
/** Split or Steal: two players share a pot, if they can trust each other. */
export interface Duel {
  pids: [Pid, Pid];
  pot: number;
  /** Who has chosen (not what). */
  decided: Pid[];
  /** Null until both have chosen or time is up. */
  outcome: null | { choices: Record<Pid, DuelChoice>; points: Record<Pid, number> };
}

export interface Mission { id: MissionId; title: string; text: string; points: number; /** the other player it is about */ about?: Pid }
export type MissionId = 'third' | 'second' | 'middle' | 'beat' | 'king' | 'dive' | 'mvp' | 'win';

/** For one phone only. Null fields: not asked. */
export interface PrivateNote {
  mission: Mission | null;
  bet: 'safe' | 'all' | null;
  duel: DuelChoice | null;
}
export const NO_NOTE: PrivateNote = { mission: null, bet: null, duel: null };

export const WORTH = { mission: 4, antenna: 2, pot: 6, pirate: 2, envelope: [1, 2, 2, 3] } as const;

/* ------------------------------------------------------------------ when */

/**
 * The rounds that get a surprise, fixed when the party starts. Not at the start (people are still finding their thumbs), not in the
 * last round (it counts more already). With "some" about as many as there are kinds and never two rounds running, so each stays an event.
 */
export function schedule(rounds: number, level: SurpriseLevel, rng: Rng): Set<number> {
  const out = new Set<number>();
  if (level === 'off' || rounds < 3) return out;
  const want = level === 'some' ? Math.round(1 + rounds * 0.23) : Math.round(rounds * 0.6), from = rounds >= 8 ? 3 : 2;
  const open = Array.from({ length: rounds - from }, (_, i) => i + from);
  const first = rng.shuffle(open);
  for (const r of first) if (out.size < want && !out.has(r - 1) && !out.has(r + 1)) out.add(r);
  if (level === 'lots') for (const r of first) if (out.size < want) out.add(r);
  return out;
}

/** All kinds once in random order, then again; the same one never twice running. */
export function drawKind(queue: SurpriseKind[], fits: (k: SurpriseKind) => boolean, rng: Rng, last: SurpriseKind | null): SurpriseKind | null {
  for (let go = 0; go < 2; go++) {
    const i = queue.findIndex((k) => k !== last && fits(k));
    if (i >= 0) return queue.splice(i, 1)[0]!;
    queue.push(...rng.shuffle([...TWISTS, 'duel'] as SurpriseKind[]).filter((k) => !queue.includes(k)));
  }
  return null;
}

/** Without instructions only games you can work out with your thumbs are fun. */
export const canPirate = (m: Pick<GameMeta, 'category' | 'countdown' | 'mode'>) => ['action', 'race', 'sport', 'reflex'].includes(m.category) && m.countdown !== false && m.mode !== '1vAll';

/** Games with something to read on the TV while the clock runs. */
const READING = new Set<GameMeta['category']>(['trivia', 'words', 'social', 'puzzle', 'drawing']);

export function fitsGame(k: TwistKind, m: GameMeta): boolean {
  switch (k) {
    case 'pirate': return canPirate(m);
    // A second secret would drown the first.
    case 'mission': return !m.secretRoles && !m.secretCards;
    // It flies over the top of the picture, and that is where a quiz writes its question.
    case 'antenna': return m.duration >= 40 && !READING.has(m.category);
    default: return true;
  }
}

/* ------------------------------------------------------------------ secret missions */

export interface Standing { id: Pid; name: string; score: number }

/** A side job for everyone, as different as the mode allows. */
export function dealMissions(meta: Pick<GameMeta, 'mode'>, teams: Pid[][], solo: Pid | null, players: Standing[], rng: Rng): Record<Pid, Mission> {
  const out: Record<Pid, Mission> = {}, n = players.length;
  const job = (id: MissionId, title: string, text: string, about?: Pid): Mission => ({ id, title, text, points: WORTH.mission, ...(about ? { about } : {}) });
  const used: Partial<Record<MissionId, number>> = {};
  for (const p of rng.shuffle(players)) {
    const others = players.filter((o) => o.id !== p.id);
    const near = others.slice().sort((a, b) => Math.abs(a.score - p.score) - Math.abs(b.score - p.score))[0]!, any = rng.pick(others);
    let pool: Mission[];
    if (meta.mode === 'ffa' || meta.mode === 'coop') {
      pool = [
        job('beat', 'Personal business', `Finish ahead of ${near.name}.`, near.id),
        job('second', 'Always the bridesmaid', 'Finish exactly 2nd.'),
        job('third', 'Bronze age', 'Finish exactly 3rd.'),
        job('middle', 'Nothing to see here', 'Finish neither first nor last.'),
        ...(meta.mode === 'ffa' ? [job('king', 'The kingmaker', `Make sure ${any.name} wins. Tell nobody.`, any.id), job('dive', 'Take a dive', 'Finish last. Make it look real.')] : []),
      ];
    } else {
      const side = teams.find((t) => t.includes(p.id)) ?? [];
      pool = [job('win', 'Company policy', p.id === solo ? 'Beat them all.' : 'Win this one with your side.'), ...(side.length > 1 ? [job('mvp', 'Employee of the round', 'Be the best on your side.')] : [])];
    }
    // The least used job first, so eight players do not all chase bronze.
    const least = Math.min(...pool.map((m) => used[m.id] ?? 0)), m = rng.pick(pool.filter((x) => (used[x.id] ?? 0) === least));
    used[m.id] = (used[m.id] ?? 0) + 1;
    out[p.id] = n > 2 ? m : pool[0]!;
  }
  return out;
}

export function missionDone(m: Mission, pid: Pid, r: Pick<RoundPoints, 'place' | 'winners'>, teams: Pid[][], scores: Record<Pid, number>): boolean {
  const ids = Object.keys(r.place), place = r.place[pid]!, last = Math.max(...ids.map((id) => r.place[id]!));
  switch (m.id) {
    case 'second': return place === 2;
    case 'third': return place === 3;
    case 'middle': return place > 1 && place < last;
    case 'dive': return place === last && last > 1;
    case 'beat': return r.place[m.about!] !== undefined && place < r.place[m.about!]!;
    case 'king': return r.winners.length === 1 && r.winners[0] === m.about;
    case 'win': return r.winners.includes(pid);
    case 'mvp': {
      const mates = (teams.find((t) => t.includes(pid)) ?? []).filter((id) => id !== pid && id in r.place);
      return mates.length > 0 && mates.every((id) => (scores[pid] ?? 0) > (scores[id] ?? 0));
    }
  }
}

/* ------------------------------------------------------------------ points */

/** All in: the better half doubles what the round paid, the others keep half. A draw changes nothing. */
export function allInChange(pid: Pid, r: RoundPoints): number {
  const ids = Object.keys(r.place), got = r.points[pid] ?? 0;
  if (!r.winners.length) return 0;
  const good = r.winners.includes(pid) || (new Set(Object.values(r.place)).size > 2 && r.place[pid]! <= ids.length / 2);
  return good ? got : -Math.floor(got / 2);
}

export function duelPoints(pids: [Pid, Pid], choices: Record<Pid, DuelChoice>, pot: number): Record<Pid, number> {
  const [a, b] = pids, sa = choices[a] === 'steal', sb = choices[b] === 'steal';
  if (sa && sb) return { [a]: 0, [b]: 0 };
  if (sa || sb) return { [a]: sa ? pot : 0, [b]: sb ? pot : 0 };
  return { [a]: pot / 2, [b]: pot / 2 };
}
