/**
 * Runs a minigame in one page without a server: simulation, bots, snapshots and view.
 *   /dev/harness.html?game=<id>&players=6&seed=1            live, all bots (keyboard drives player 1 with &me=1)
 *   scripts/shot.mjs drives it step by step for fast, repeatable screenshots.
 *   &from=20   the screen is switched on 20 s into the game, like a page that was reloaded (scripts/late.mjs)
 *   &tie=3     the three best end level on points, to see the winner scene with more than one winner (scripts/ties.mjs)
 */
import '@/styles/fonts.css';
import '@/styles/base.css';
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { GameHud } from '@/shell/overlay';
import { bakeFreely } from '@/characters/paint';
import { ROSTER } from '@/characters/roster';
import { Stage } from '@/engine/stage';
import { gameMeta, GAMES } from '@/games/registry';
import { loadLogic } from '@/games/logics';
import { loadView } from '@/games/views';
import { DeltaEncoder } from '@/shared/pack';
import { PLAYER_COLORS } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { GameRunner, STEP, type GameEvent } from '@/shared/runner';
import { makeTeams, publicSides } from '@/shared/scoring';
import type { ControllerSpec, HudState, PlayerInfo } from '@/shared/types';

const q = new URLSearchParams(location.search);
const id = q.get('game') ?? GAMES[0]?.id ?? '';
const n = Number(q.get('players') ?? 6);
const seed = Number(q.get('seed') ?? 1);
const manual = q.has('manual');
const human = q.has('me');
const from = Number(q.get('from') ?? 0), tie = Number(q.get('tie') ?? 0);
// Steps of game time without display frames in between: no drawing may wait for the next one.
if (manual) bakeFreely(true);

/** &names=long: the worst case for tags and plates; or a list of your own, separated by commas. */
const NAMES = q.get('names') === 'long' ? ['Maximiliane', 'Bartholomew', 'Wilhelmina M', 'MMMMMMMMMMMM', 'Jo', 'Anastasija W', 'Christopher', 'Guggenheimer'] : q.get('names')?.split(',') ?? ['Michael', 'Priya', 'Tomás', 'Jo', 'Aisha', 'Bartholomew', 'Kenji', 'Lu'];
const rng = createRng(seed);
const chars = rng.shuffle(ROSTER);
const players: PlayerInfo[] = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: NAMES[i] ?? `Player ${i + 1}`, char: chars[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: !(human && i === 0) }));

async function main() {
  const meta = gameMeta(id);
  if (!meta) throw new Error(`Unknown game "${id}". Known: ${GAMES.map((g) => g.id).join(', ')}`);
  const [rules, factory] = await Promise.all([loadLogic(id), loadView(id)]);
  const logic: typeof rules = tie < 2 ? rules : { ...rules, create(ctx) {
    const finish = ctx.finish.bind(ctx);
    ctx.finish = (r, o) => { const best = Object.entries(r.scores).sort((a, b) => b[1] - a[1]); for (const [pid] of best.slice(0, tie)) r.scores[pid] = best[0]![1]; finish(r, o); };
    return rules.create(ctx);
  } };
  const { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), rng);
  // The real HUD, so views are judged with what players will see on top of them. Banners follow game time instead of the clock.
  const hud = signal<HudState>({});
  render(h(GameHud, { hud, players, ...publicSides(meta, teams, solo), meta, sounds: false }), document.getElementById('hud')!);
  const bannerEl = document.getElementById('banner')!;
  const log: string[] = [];
  const specs: Record<string, ControllerSpec> = {};
  let banner: { text: string; sub?: string; until: number; color?: string; kind?: string } | null = null;
  const errors: string[] = [];
  let events: { time: number; ev: GameEvent }[] = [];
  // Games may emit while they are being created, before there is a runner.
  let runner!: GameRunner;
  runner = new GameRunner({
    meta, logic, players, teams, solo, seed,
    hooks: { control: (pid, s) => { specs[pid] = s; }, event: (ev) => { events.push({ time: runner?.time ?? 0, ev }); }, buzz() {} },
    onError: (err, where) => { errors.push(`${where}: ${(err as Error)?.stack ?? err}`); console.error(where, err); },
  });
  // What has happened by now a late screen has missed, as in real life.
  if (from > 0) { runner.begin(); for (let i = 0; i < Math.round(from / STEP); i++) runner.step(); events = []; }
  const stage = new Stage(document.getElementById('stage')!, {
    meta, players, ...publicSides(meta, teams, solo), factory, manual, calm: q.has('calm'),
    onBanner: (b) => { banner = { text: b.text, sub: b.sub, until: stage.buffer.time + b.sec, color: b.color, kind: b.kind }; },
    onError: (err) => errors.push(`view: ${(err as Error)?.stack ?? err}`),
  });
  await document.fonts.ready;
  await stage.start();
  const enc = new DeltaEncoder();
  const bytes: number[] = [];
  let snapAt = 0;
  const every = 1 / (meta.snapHz ?? 30);
  const snap = (first = false) => {
    const text = enc.encode(runner.snapshot());
    bytes.push(text.length);
    for (const e of events) stage.buffer.pushEvent(e.time, e.ev);
    events = [];
    stage.buffer.push(runner.time, JSON.parse(text), first);
  };
  const drawHud = () => {
    // A copy: the runner keeps changing the same object, and a signal only reports new ones.
    hud.value = structuredClone(runner.snapshot()._hud ?? {}) as HudState;
    const b = banner && banner.until > stage.buffer.time ? banner : null;
    bannerEl.textContent = b?.text ?? '';
    bannerEl.style.color = b?.color ?? '#fff';
    bannerEl.className = b?.kind ?? '';
    if (b?.sub) bannerEl.append(Object.assign(document.createElement('div'), { className: 'sub', textContent: b.sub }));
  };

  const keys = new Set<string>();
  if (human) { addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); }
  const pollKeys = () => {
    if (!human) return;
    const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    runner.input('p1', x, y, (keys.has('Space') || keys.has('KeyJ') ? 1 : 0) | (keys.has('KeyK') ? 2 : 0) | (keys.has('KeyL') ? 4 : 0));
  };

  snap(true);
  stage.tick(1 / 60);
  /** Advance `sec` of game time, drawing every `frame` seconds. */
  const advance = (sec: number, frame = 1 / 30) => {
    if (runner.phase === 'ready') runner.begin();
    let left = sec;
    while (left > 1e-6) {
      const d = Math.min(frame, left);
      left -= d;
      const steps = Math.max(1, Math.round(d / STEP));
      for (let i = 0; i < steps; i++) { runner.step(); snapAt += STEP; if (snapAt >= every - 1e-6) { snapAt = 0; snap(); } }
      stage.blind = left > 1e-6 && runner.phase !== 'done';
      stage.tick(d);
      if (runner.phase === 'done') break;
    }
    stage.blind = false;
    drawHud();
  };
  (window as any).harness = {
    meta, runner, stage, specs, errors, log, teams, solo, advance,
    /** Seconds until this very game is decided, found out by playing it in secret. */
    length: () => { const twin = new GameRunner({ meta, logic, players, teams, solo, seed, hooks: { control() {}, event() {}, buzz() {} } }); twin.begin(); while (!twin.result && twin.phase !== 'done') twin.step(); return twin.time; },
    idle: (sec: number) => { for (let t = 0; t < sec; t += 1 / 30) { stage.blind = t + 1 / 30 < sec; stage.tick(1 / 30); } stage.blind = false; drawHud(); },
    info: () => ({ phase: runner.phase, time: runner.time, result: runner.result, errors, specs, bytesAvg: Math.round(bytes.slice(1).reduce((a, b) => a + b, 0) / Math.max(1, bytes.length - 1)), bytesMax: Math.max(0, ...bytes.slice(1)), bytesFull: bytes[0], stats: stage.stats }),
  };
  document.body.dataset.ready = '1';
  if (!manual) {
    let last = performance.now(), acc = 0, wait = 1;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if ((wait -= dt) <= 0) {
        if (runner.phase === 'ready') runner.begin();
        pollKeys();
        acc += dt;
        while (acc >= STEP) { runner.step(); acc -= STEP; snapAt += STEP; if (snapAt >= every - 1e-6) { snapAt = 0; snap(); } }
      }
      drawHud();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
main().catch((err) => { console.error(err); document.body.dataset.ready = 'error'; document.body.dataset.error = String(err?.stack ?? err); });
