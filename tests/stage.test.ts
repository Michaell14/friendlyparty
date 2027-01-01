/** What a view is told, and when: a screen may come on in the middle of the last scene. */
import { afterEach, expect, it, vi } from 'vitest';
import { SnapshotBuffer } from '@/engine/snapshots';
import { Stage } from '@/engine/stage';
import type { GameEvent } from '@/shared/runner';
import { tinyMeta } from './serverKit';

afterEach(() => { vi.unstubAllGlobals(); });

/** A canvas that takes everything and shows nothing. */
function page() {
  const paint: any = new Proxy(() => paint, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : paint), set: () => true, apply: () => paint });
  const element = () => ({ style: {}, clientWidth: 960, clientHeight: 540, width: 960, height: 540, appendChild() {}, remove() {}, getContext: () => paint, getBoundingClientRect: () => ({ width: 960, height: 540 }) });
  vi.stubGlobal('document', { createElement: element, fonts: { load: async () => [] } });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('window', { devicePixelRatio: 1 });
  return element() as unknown as HTMLElement;
}

it('the winner is announced once, and not before there is a scene to announce them in', async () => {
  const told: string[] = [], finish: GameEvent = { e: 'fx', name: 'finish', data: { winners: ['a'] } };
  const stage = new Stage(page(), {
    meta: tinyMeta('ffa', 'ffa'), players: [], teams: [], solo: null, calm: true, manual: true,
    factory: { kind: '2d', create: () => ({ frame: () => { told.push('frame'); }, event: (name: string) => { told.push(name); } }) },
  });
  await stage.start();
  // Just switched on: the server sends the whole picture and says again how it ended.
  stage.buffer.push(20, { level: 'static' }, true);
  stage.buffer.pushEvent(18, finish); stage.buffer.pushEvent(20, { e: 'fx', name: 'confetti' });
  for (let i = 0; i < 60 && told.length < 8; i++) stage.tick(1 / 60);
  expect(told.filter((x) => x === 'finish')).toHaveLength(1);
  expect(told.indexOf('finish')).toBeGreaterThan(told.indexOf('frame'));
  expect(told[0], 'the scene is set up before anything happens in it').toBe('frame');
  expect(told).toContain('confetti');
  // And the same again when the whole picture comes once more, after the phone was in a pocket.
  stage.buffer.push(21, { level: 'static' }, true); stage.buffer.pushEvent(18, finish);
  for (let i = 0; i < 60; i++) stage.tick(1 / 60);
  expect(told.filter((x) => x === 'finish')).toHaveLength(1);
});

it('an event never speaks of something the state on screen does not know yet', async () => {
  for (const snapHz of [15, 30, 60]) {
    const buffer = new SnapshotBuffer({ ...tinyMeta('ffa', 'ffa'), snapHz });
    buffer.push(0, { score: 0 }, true);
    let score = 0, snapAt = 0, fx = 0, late = 0, sounds = 0;
    for (let tick = 1; tick <= 600; tick++) {
      const time = tick / 60;
      if (tick % 7 === 0) { score++; buffer.pushEvent(time, { e: 'fx', name: 'point', data: { score, time } }); buffer.pushEvent(time, { e: 'sfx', name: 'coin' }); }
      snapAt += 1 / 60;
      if (snapAt >= 1 / snapHz - 1e-6) { snapAt = 0; buffer.push(Math.round(time * 1000) / 1000, { score }, false); }
      const due = buffer.advance(1 / 60), state = buffer.sample();
      for (const ev of due) {
        if (ev.e === 'sfx') { sounds++; continue; }
        const d = (ev as { data: { score: number; time: number } }).data; fx++; late = Math.max(late, buffer.time - d.time);
        expect(state.score, `${snapHz} snapshots a second, at ${d.time}`).toBeGreaterThanOrEqual(d.score);
      }
    }
    expect(fx).toBeGreaterThan(80); expect(sounds).toBeGreaterThanOrEqual(fx);
    expect(late, 'and it does not dawdle either').toBeLessThan(1 / snapHz + 1 / 60);
  }
});
