/**
 * The photographer. Stands next to the stage, hears every event, and copies a finished frame when one is worth it.
 * Rules: at most one picture a second, never while the machine is struggling with a game that is still on, and nothing that
 * waits for the graphics card in the same frame. Captions are written with the results, when it is known how the game ended.
 */
import type { Shutter } from '@/engine/stage';
import { shell } from '@/engine/net';
import { PHOTO_CHARS, type ShellState } from '@/shared/protocol';
import type { GameEvent } from '@/shared/runner';
import { castOf } from '@/shared/scoring';
import type { GameMeta, HudState, Pid } from '@/shared/types';
import { addPhotos, developing, toldLines, type Photo } from './album';
import { callMoment, captionFor, choose, momentOf, soundMoment, type Facts, type Moment } from './albumWords';
import { nameOf } from './lib';

const PHOTO_W = 960, PHOTO_H = 540;
/** Seconds: the least between two pictures, and after how long a picture of the same thing is welcome again. */
const GAP = 1, REST = 14;
const KEEP = 3, PER_GAME = 2;
/** A frame is no use when it comes this much after its moment. */
const LATE = 0.35;
/** Games of words and thoughts end with a page of text: nice, but not as nice. */
const QUIET = new Set(['trivia', 'words', 'puzzle', 'social']);

interface Shot { m: Moment; at: number; blob: Promise<Blob | null> }

export interface Camera extends Shutter { close(): void }

const namesOf = (l: ShellState['players']) => Object.fromEntries(l.map((p) => [p.id, nameOf(p)]));
/** For one game. Undefined when there will be no finale to show photos in. */
export function openShutter(s: ShellState, meta: GameMeta): Camera | undefined {
  if (s.rounds < 2) return undefined;
  const run = s.game?.run, round = s.round, cast = castOf(s.players, s.game?.teams ?? []), names = namesOf(cast);
  const isPlayer = (id: unknown) => typeof id === 'string' && Object.hasOwn(names, id);
  let shots: Shot[] = [], next: { m: Moment; at: number } | null = null, last = -Infinity, over = false, busy = false;
  let hud: HudState = {}, gains = 0, gainN = 0;
  /** Who was ahead lately, by the numbers on the plates. */
  let trail: { t: number; id: Pid | null }[] = [], robbedBy: Pid | null = null;
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_W; canvas.height = PHOTO_H;
  const g = canvas.getContext('2d', { alpha: false })!;

  /** The stage's own clock, as of the last frame. */
  let t = 0, began = Infinity;
  const plan = (m: Moment) => { next = { m, at: t + m.wait }; };
  function offer(m: Moment | null) {
    if (!m || over) return;
    // The end of a game is where things are decided.
    let score = m.score + (typeof hud.timer === 'number' && hud.timer > 0 && hud.timer <= 10 ? 6 : 0);
    const twin = shots.find((x) => x.m.kind === m.kind && x.m.who.join() === m.who.join());
    if (twin && twin.m.score >= score - 4) return;
    // The first bump of a game is nothing special yet, and neither is the fourth fall in a row.
    const rested = t - last > REST;
    score -= (t - began < 5 ? 10 : 0) + (rested ? 2 : 6) * shots.filter((x) => x.m.kind === m.kind).length;
    // With a full set only something clearly better is worth another picture; after a while something as good will do, because it is later in the story.
    if (score < (shots.length < KEEP ? 22 : Math.min(...shots.map((x) => x.m.score)) + (rested ? 0 : 5))) return;
    if (next && next.m.score >= score) return;
    plan({ ...m, score });
  }

  const numbers = (h: HudState) => { const all = Object.entries(h.scores ?? {}); return all.length > 1 && all.every(([, v]) => typeof v === 'number') ? (all as [Pid, number][]).sort((x, y) => y[1] - x[1]) : null; };

  function shoot(base: HTMLCanvasElement, top: HTMLCanvasElement | null, m: Moment) {
    if (!base.width || !base.height) return;
    // Up to twice the size the cheap filter does it; only from a 4K picture it would leave crumbs.
    g.imageSmoothingQuality = base.width > PHOTO_W * 2 ? 'medium' : 'low';
    const t0 = performance.now();
    g.drawImage(base, 0, 0, PHOTO_W, PHOTO_H);
    if (top) g.drawImage(top, 0, 0, PHOTO_W, PHOTO_H);
    const t1 = performance.now();
    last = t; busy = true; stats.shot++; stats.log.push(`${t.toFixed(1)} ${m.kind} ${Math.round(m.score)}`);
    // Reading a picture back makes the processor wait for the graphics card. A few frames later the card is long done with it.
    const blob = new Promise<Blob | null>((done) => setTimeout(() => { const t2 = performance.now(); jpeg(canvas).then(done, () => done(null)); note(t1 - t0, performance.now() - t2); }, 90)).finally(() => { busy = false; });
    shots.push({ m, at: Date.now(), blob });
    if (!over && shots.length > KEEP) { const worst = Math.min(...shots.map((x) => x.m.score)); shots.splice(shots.findIndex((x) => x.m.score === worst), 1); }
  }

  return {
    event(ev: GameEvent) {
      if (ev.e === 'fx') {
        if (ev.name === 'finish' && !over) {
          over = true;
          robbedBy = trail.findLast((x) => x.t < t - 4)?.id ?? null;
          // The closing banner comes right before this; it is no moment of its own.
          plan({ kind: 'close', who: [], score: 60, wait: 0.05 });
        } else offer(momentOf(ev.name, ev.data, isPlayer));
      } else if (ev.e === 'sfx') offer(soundMoment(ev.name));
      else if (ev.text && ev.kind !== 'finish') offer(callMoment(ev.text, ev.sub, names));
    },
    hud(h: HudState) {
      const before = hud, list = numbers(h);
      hud = h;
      if (over) return;
      if (list) { const id = list[0]![1] > list[1]![1] ? list[0]![0] : null; if (trail.at(-1)?.id !== id) { trail.push({ t, id }); if (trail.length > 40) trail = trail.slice(-20); } }
      if (!before.scores && !before.out) return; // the first one is a starting position, not news
      const gone = (h.out ?? []).filter((id) => isPlayer(id) && !before.out?.includes(id)), left = cast.length - (h.out?.length ?? 0);
      if (gone.length) offer({ kind: 'out', who: gone.slice(0, 1), score: gone.length > 1 ? 40 : left === 1 ? 58 : left === 2 ? 52 : 46, wait: 0.3, n: gone.length > 1 ? undefined : left });
      for (const [id, v] of Object.entries(h.scores ?? {})) {
        const was = before.scores?.[id];
        if (typeof v !== 'number' || typeof was !== 'number' || v <= was || !isPlayer(id)) continue;
        const gain = v - was, usual = gains / Math.max(1, gainN);
        gains += gain; gainN++;
        if (gainN > 6 && gain >= 3 && gain >= usual * 2.5) offer({ kind: 'points', who: [id], score: 32 + Math.min(16, (3 * gain) / usual), wait: 0.2, n: Math.round(gain * 10) / 10 });
      }
    },
    frame(base, top, clock, struggling) {
      t = clock; began = Math.min(began, t);
      if (!next || busy || t < next.at) return;
      const { m, at } = next;
      if (over) {
        // Nobody is steering any more: this one may cost a frame. First the instant itself, then the winner's pose.
        if (t - last < GAP) return;
        next = null;
        shoot(base, top, m);
        if (m.kind === 'close') plan({ kind: 'end', who: [], score: 58, wait: 1.5 });
        return;
      }
      if (t - last < GAP && t - at < LATE) return;
      next = null;
      if ((struggling && !always()) || t - at >= LATE) { stats.missed++; return; }
      shoot(base, top, m);
    },
    close() {
      const st = shell.peek(), r = st?.results, mine = shots;
      shots = []; next = null;
      if (!r || st.phase !== 'results' || r.gameId !== meta.id || !mine.length) return;
      const { winners, place } = r.points, list = numbers(hud), score = r.result.success;
      const teams = (hud.teamScores ?? []).map(Number), win = r.result.winner ?? -1;
      const lead = list && winners.length === 1 && list[0]![0] === winners[0] ? Math.round((list[0]![1] - list[1]![1]) * 10) / 10 : 0;
      const facts: Facts = {
        title: meta.title, mode: meta.mode, names: namesOf(st.players), place, winners, solo: r.solo, success: score,
        margin: lead > 0 && lead <= Math.max(1, list![0]![1] * 0.06) ? lead : null,
        robbed: robbedBy && !winners.includes(robbedBy) && winners.length === 1 && list?.[0]![0] === winners[0] ? robbedBy : null,
        sides: win >= 0 && teams.length === 2 && teams.every(Number.isFinite) && teams[win]! > teams[1 - win]! ? [teams[win]!, teams[1 - win]!] : null,
        titles: r.titles,
      };
      void developing(develop(mine, facts, { code: st.code, gameId: meta.id, game: round, run: run ?? 0 }, QUIET.has(meta.category)));
    },
  };
}

async function develop(shots: Shot[], f: Facts, id: { code: string; gameId: string; game: number; run: number }, quiet: boolean) {
  const tight = f.robbed ? 24 : f.margin !== null || (f.sides && f.sides[0] - f.sides[1] === 1) ? 16 : 0;
  const rated: (Photo & { m: Moment })[] = [];
  // A picture that never gets ready must not hold up the others, or the finale.
  const blobs = await Promise.all(shots.map((s) => Promise.race([s.blob, new Promise<null>((done) => setTimeout(done, 6000, null))])));
  const sizes = blobs.map((b) => b?.size ?? 0).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] ?? 0;
  for (const [i, s] of shots.entries()) {
    const blob = blobs[i];
    // A frame of next to nothing makes a very small file: a black screen, a fade.
    if (!blob || blob.size < 9000) continue;
    const m = { ...s.m };
    // Much less to see than in the others of this game: the camera was on its way somewhere.
    if (blob.size < usual * 0.72) m.score -= 30;
    if (m.kind === 'close' || m.kind === 'end') { m.who = f.winners.length <= 2 ? f.winners : []; m.score += (m.kind === 'close' ? (tight || -30) : 0) - (quiet ? 14 : 0); } else if (f.winners.includes(m.who[0] ?? '')) m.score += 5; // falling and winning anyway is a story
    rated.push({ m, key: `${id.code}-${id.run}-${i}-${s.at}`, code: id.code, gameId: id.gameId, game: id.game, at: s.at, kind: m.kind, who: m.who, score: m.score, caption: '', line: '', data: await asText(blob) });
  }
  // One picture of the ending is enough.
  const ends = rated.filter((p) => p.kind === 'close' || p.kind === 'end').sort((a, b) => b.score - a.score);
  let list = choose(rated.filter((p) => !ends.includes(p) || p === ends[0]), PER_GAME);
  // Two calls in a quiz are the same desk twice: the better one will do.
  if (quiet && list.length > 1 && list.every((p) => p.kind === list[0]!.kind)) list = [list.reduce((a, b) => (b.score > a.score ? b : a))];
  const told = toldLines();
  addPhotos(list.map(({ m, ...p }) => { const c = captionFor(m, f, told); return { ...p, caption: c.text, line: c.line }; }));
}

/** The largest file that still fits into one message once it is written as text. */
const PHOTO_BYTES = Math.floor((PHOTO_CHARS - 30) * 0.75);
const asText = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); });

/** JPEG that fits into one message. Cartoons usually do at the first try. */
async function jpeg(c: HTMLCanvasElement): Promise<Blob | null> {
  const at = (from: HTMLCanvasElement, q: number) => new Promise<Blob | null>((ok) => from.toBlob(ok, 'image/jpeg', q));
  let b = await at(c, 0.85);
  for (const q of [0.72, 0.58]) if (b && b.size > PHOTO_BYTES) b = await at(c, q);
  if (!b || b.size <= PHOTO_BYTES) return b;
  const small = document.createElement('canvas');
  small.width = 720; small.height = 405;
  small.getContext('2d')!.drawImage(c, 0, 0, 720, 405);
  b = await at(small, 0.55);
  return b && b.size <= PHOTO_BYTES ? b : null;
}

/** What it costs, in ms: copying the frame, and starting to turn it into a file. Read by hand in development. */
const stats = { shot: 0, taken: 0, missed: 0, log: [] as string[], copy: [] as number[], read: [] as number[] };
function note(copy: number, read: number) { stats.taken++; stats.copy.push(Math.round(copy * 100) / 100); stats.read.push(Math.round(read * 100) / 100); }
/** Test machines without a graphics card always struggle. */
const always = () => import.meta.env.DEV && !!(window as any).albumAlways;
if (import.meta.env.DEV) (window as any).albumStats = stats;
