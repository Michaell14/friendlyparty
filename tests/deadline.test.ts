/** When a phone believes the time is up. Too late, and a half-typed answer is never handed in. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { whenIs } from '@/controller/core';
import { shell } from '@/engine/net';
import type { ShellState } from '@/shared/protocol';

const play = (goAt: number, paused = false) => { shell.value = { phase: 'play', game: { goAt }, paused: paused ? { by: '', reason: 'vip', at: Date.now() } : null } as unknown as ShellState; };
const left = (endsAt: number, time: number, at: number) => Math.round(whenIs(endsAt, time, at) - performance.now());
/** A pause of this length; the server moves the start of the game along with it. */
const pause = (goAt: number, ms: number) => { play(goAt, true); expect(whenIs(10, 0, 0)).toBe(Infinity); vi.advanceTimersByTime(ms); play(goAt + ms); return goAt + ms; };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); });
afterEach(() => { shell.value = null; vi.useRealTimers(); });

it('counts pauses once, whether the controller came before the start or in the middle of the game', () => {
  let go = Date.now() + 3000;
  play(go);
  const early = performance.now(); // sent during the 3-2-1, for an answer after 10 seconds of play
  expect(left(10, 0, early)).toBe(13_000);
  vi.advanceTimersByTime(1000);
  go = pause(go, 5000); // still in the countdown
  expect(left(10, 0, early)).toBe(12_000);
  vi.advanceTimersByTime(6000); // four seconds into the game
  const late = performance.now();
  expect(left(10, 0, early)).toBe(6000);
  expect(left(10, 4, late)).toBe(6000);
  go = pause(go, 7000);
  expect(left(10, 0, early)).toBe(6000);
  expect(left(10, 4, late)).toBe(6000);
  pause(go, 2000);
  expect(left(10, 0, early)).toBe(6000);
  expect(left(10, 4, late)).toBe(6000);
});
