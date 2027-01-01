/** Plays a minigame start to finish with bots, no graphics. Used by tests and `npm run sim`. */
import { ROSTER } from '@/characters/roster';
import { gameMeta } from '@/games/registry';
import { loadLogic } from '@/games/logics';
import { DeltaEncoder } from '@/shared/pack';
import { PLAYER_COLORS } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { COUNTDOWN_SEC, GameRunner, STEP } from '@/shared/runner';
import { SFX } from '@/shared/sounds';
import { makeTeams } from '@/shared/scoring';
import type { ControllerSpec, GameResult, Pid, PlayerInfo } from '@/shared/types';

export interface SimReport {
  id: string; players: number; seed: number;
  finishedAt: number; timedOut: boolean;
  result: GameResult; teams: Pid[][];
  errors: string[];
  bytesFull: number; bytesAvg: number; bytesMax: number;
  tickMs: number;
  /** Controller messages per player per second. */
  controlRate: number;
  specsSeen: Set<ControllerSpec['kind']>;
  noController: Pid[];
  events: Record<string, number>;
  sfx: Record<string, number>;
}

/** Walks the state the way JSON would and reports anything that cannot survive the trip. */
function findBad(v: unknown, path: string, out: string[]) {
  if (out.length > 5) return;
  if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(`${path} is ${v}`); } else if (typeof v === 'function') out.push(`${path} is a function`);
  else if (v instanceof Map || v instanceof Set) out.push(`${path} is a ${v.constructor.name}`);
  else if (Array.isArray(v)) v.forEach((x, i) => findBad(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const k in v) findBad((v as any)[k], `${path}.${k}`, out);
}

/**
 * `idle`: these slots are humans who never touch anything – games must still finish.
 * `restless`: no computer players at first, but every few seconds somebody leaves and the computer plays on for them, or somebody is back.
 */
export async function simulate(id: string, n: number, seed: number, idle: number[] = [], restless = false, stock?: ConstructorParameters<typeof GameRunner>[0]['stock']): Promise<SimReport> {
  const meta = gameMeta(id)!;
  const logic = await loadLogic(id);
  const rng = createRng(seed);
  const chars = rng.shuffle(ROSTER);
  const players: PlayerInfo[] = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Player${i + 1}`, char: chars[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: !restless && !idle.includes(i) }));
  const { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), rng);
  const errors: string[] = [], events: Record<string, number> = {}, sfx: Record<string, number> = {};
  const specsSeen = new Set<ControllerSpec['kind']>();
  let controls = 0;
  const known = new Set<string>(SFX);
  const runner = new GameRunner({
    meta, logic, players, teams, solo, seed, stock,
    hooks: {
      control: (_pid, s) => { controls++; specsSeen.add(s.kind); },
      event: (ev) => {
        if (ev.e === 'sfx') { sfx[ev.name] = (sfx[ev.name] ?? 0) + 1; if (!known.has(ev.name)) errors.push(`unknown sfx "${ev.name}"`); } else events[ev.e === 'fx' ? ev.name : ev.e] = (events[ev.e === 'fx' ? ev.name : ev.e] ?? 0) + 1;
        if (ev.e === 'fx') { const bad: string[] = []; findBad(ev.data, `event ${ev.name}`, bad); errors.push(...bad); }
      },
      buzz() {},
    },
    onError: (err, where) => { if (errors.length < 10) errors.push(`${where}: ${(err as Error)?.stack ?? err}`); },
  });
  const enc = new DeltaEncoder();
  const bytes: number[] = [enc.encode(runner.snapshot()).length];
  const noController = players.filter((p) => !runner.specs.has(p.id)).map((p) => p.id);
  runner.begin();
  const every = 1 / (meta.snapHz ?? 30), cap = (meta.maxTime ?? meta.duration * 2 + 20) + 10;
  let wait = every, spent = 0, ticks = 0, finishedAt = 0;
  const doors = createRng(seed + 1), away = new Set<Pid>();
  let door = restless ? doors.range(1, 5) : Infinity;
  while (runner.phase !== 'done' && runner.time < cap) {
    if (runner.time >= door) {
      const { id: pid } = doors.pick(players), back = away.delete(pid);
      if (!back) away.add(pid);
      runner.setAuto(pid, !back); door += doors.range(0.5, 6);
    }
    const t0 = performance.now();
    runner.step();
    spent += performance.now() - t0; ticks++;
    if (!finishedAt && runner.result) finishedAt = runner.time;
    wait -= STEP;
    if (wait <= 0) {
      wait += every;
      const s = runner.snapshot();
      if (ticks % 97 === 0) { const bad: string[] = []; findBad(s, 'state', bad); errors.push(...bad); }
      bytes.push(enc.encode(s).length);
    }
  }
  const rest = bytes.slice(1);
  return {
    id, players: n, seed, finishedAt, timedOut: finishedAt >= cap - 10.05, result: runner.result ?? { scores: {} }, teams, errors: [...new Set(errors)],
    bytesFull: bytes[0]!, bytesAvg: rest.reduce((a, b) => a + b, 0) / Math.max(1, rest.length), bytesMax: Math.max(0, ...rest),
    tickMs: spent / Math.max(1, ticks), controlRate: controls / n / Math.max(1, runner.time + COUNTDOWN_SEC), specsSeen, noController, events, sfx,
  };
}
