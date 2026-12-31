/**
 * Runs a minigame in one page without a server: simulation, bots, snapshots and view.
 *   /dev/harness.html?game=<id>&players=6&seed=1            live, all bots (keyboard drives player 1 with &me=1)
 *   scripts/shot.mjs drives it step by step for fast, repeatable screenshots.
 */
import '@/styles/fonts.css';
import { ROSTER } from '@/characters/roster';
import { Stage } from '@/engine/stage';
import { gameMeta, GAMES } from '@/games/registry';
import { loadLogic } from '@/games/logics';
import { loadView } from '@/games/views';
import { DeltaEncoder } from '@/shared/pack';
import { PLAYER_COLORS } from '@/shared/protocol';
import { createRng } from '@/shared/rng';
import { GameRunner, STEP, type GameEvent } from '@/shared/runner';
import { makeTeams } from '@/shared/scoring';
import type { ControllerSpec, PlayerInfo } from '@/shared/types';

const q = new URLSearchParams(location.search);
const id = q.get('game') ?? GAMES[0]?.id ?? '';
const n = Number(q.get('players') ?? 6);
const seed = Number(q.get('seed') ?? 1);
const manual = q.has('manual');
const human = q.has('me');

const NAMES = ['Michael', 'Priya', 'Tomás', 'Jo', 'Aisha', 'Bartholomew', 'Kenji', 'Lu'];
const rng = createRng(seed);
const chars = rng.shuffle(ROSTER);
const players: PlayerInfo[] = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: NAMES[i]!, char: chars[i]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, bot: !(human && i === 0) }));

async function main() {
  const meta = gameMeta(id);
  if (!meta) throw new Error(`Unknown game "${id}". Known: ${GAMES.map((g) => g.id).join(', ')}`);
  const [logic, factory] = await Promise.all([loadLogic(id), loadView(id)]);
  const { teams, solo } = makeTeams(meta.mode, players.map((p) => p.id), rng);
  const hudEl = document.getElementById('hud')!;
  const log: string[] = [];
  const specs: Record<string, ControllerSpec> = {};
  let banner: { text: string; until: number; color?: string } | null = null;
  const errors: string[] = [];
  let events: { time: number; ev: GameEvent }[] = [];
  const runner: GameRunner = new GameRunner({
    meta, logic, players, teams, solo, seed,
    hooks: { control: (pid, s) => { specs[pid] = s; }, event: (ev) => { events.push({ time: runner?.time ?? 0, ev }); }, buzz() {} },
    onError: (err, where) => { errors.push(`${where}: ${(err as Error)?.stack ?? err}`); console.error(where, err); },
  });
  const stage = new Stage(document.getElementById('stage')!, {
    meta, players, teams, solo, factory, manual, calm: false,
    onBanner: (b) => { banner = { text: b.text, until: stage.buffer.time + b.sec, color: b.color }; },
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
    const s = (runner.snapshot()._hud ?? {}) as any;
    const plates = s.hidePlates ? '' : players.map((p) => `<span style="background:${p.color};opacity:${s.out?.includes(p.id) ? 0.35 : 1};border-radius:99px;padding:4px 12px;margin:0 4px">${p.name}${s.scores?.[p.id] !== undefined ? ` <b>${s.scores[p.id]}</b>` : ''}</span>`).join('');
    const teamScore = s.teamScores ? `<span style="margin:0 14px">${s.teamScores.join(' – ')}</span>` : '';
    const b = banner && banner.until > stage.buffer.time ? `<div style="position:absolute;left:0;right:0;top:42%;text-align:center;font:400 90px 'Bagel Fat One';color:${banner.color ?? '#fff'};-webkit-text-stroke:3px #17122b;paint-order:stroke fill">${banner.text}</div>` : '';
    // Roughly the footprint of the real HUD, so views can check that nothing important hides under it.
    hudEl.innerHTML = `<div style="position:absolute;top:14px;left:0;right:0;text-align:center;font:800 18px Gabarito;color:#17122b">${plates}${teamScore}${s.label ? `<span style="background:#fff;border-radius:99px;padding:4px 12px">${s.label}</span>` : ''}${typeof s.timer === 'number' ? `<span style="background:#17122b;color:#fff;border-radius:99px;padding:6px 14px;margin:0 8px">${Math.ceil(s.timer)}</span>` : ''}</div>${b}`;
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
      stage.tick(d);
      if (runner.phase === 'done') break;
    }
    drawHud();
  };
  (window as any).harness = {
    meta, runner, stage, specs, errors, log, teams, solo, advance,
    idle: (sec: number) => { for (let t = 0; t < sec; t += 1 / 30) stage.tick(1 / 30); drawHud(); },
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
