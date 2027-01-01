/** The instructions: when the demonstration moves, who is reminded when, and what stands under a key. */
import { describe, expect, it } from 'vitest';
import { beyond, caption, DEMO, demoAt, demoTimes, nudges, unready } from '@/shared/intro';
import type { RoomPlayer } from '@/shared/protocol';

describe('the demonstration', () => {
  it('shows one control after the other, rests in between, and stops for good', () => {
    for (const n of [1, 2, 3, 5]) {
      const at = demoTimes(n), live = at.map((_, i) => demoAt(i + 1, n));
      expect(demoAt(0, n)).toBe(-1);
      expect(live.slice(0, n + 1)).toEqual([...Array.from({ length: n }, (_, i) => i), -1]);
      expect(live.at(-1)).toBe(-1);
      expect(live.filter((x) => x === 0)).toHaveLength(DEMO.rounds);
      for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]!);
      // Nobody reads next to something that never stands still.
      live.forEach((x, i) => { if (x < 0 && i < at.length - 1) expect(at[i + 1]! - at[i]!).toBeGreaterThanOrEqual(2); });
    }
  });
  it('stays quiet in a game without controls', () => { expect(demoTimes(0)).toEqual([]); expect(demoAt(0, 0)).toBe(-1); });
});

describe('waiting for somebody', () => {
  it('lets the phone ask before the TV names anybody', () => {
    for (const sec of [45, 20, 15, 22.5, 12, 6]) { const n = nudges({ startedAt: 1000, endsAt: 1000 + sec * 1000 }); expect(n.phone).toBeLessThan(n.tv); expect(n.phone).toBeGreaterThanOrEqual(4); }
    expect(nudges({ startedAt: 0, endsAt: null })).toEqual({ phone: Infinity, tv: Infinity });
  });
  it('comes earlier as soon as most people are ready and the server cuts the time', () => {
    expect(nudges({ startedAt: 0, endsAt: 45_000 }).phone).toBe(33);
    expect(nudges({ startedAt: 0, endsAt: 25_000 }).phone).toBe(13);
  });
  it('does not wait for bots, lost phones or newcomers in the wardrobe', () => {
    const p = (id: string, more: Partial<RoomPlayer> = {}) => ({ id, bot: false, connected: true, entered: true, ready: false, ...more }) as RoomPlayer;
    expect(unready({ players: [p('a'), p('b', { ready: true }), p('c', { bot: true }), p('d', { connected: false }), p('e', { entered: false })] }).map((x) => x.id)).toEqual(['a']);
  });
});

describe('the word under a key', () => {
  it('is only there if it says more than the key', () => {
    expect(caption('Jump', [{ label: 'JUMP' }])).toBe('');
    expect(caption('Boo!', [{ label: 'BOO!' }])).toBe('');
    expect(caption('Fan, spiral, wall, laser', [{ label: 'FAN' }, { label: 'SPIRAL' }, { label: 'WALL' }, { label: 'LASER' }])).toBe('');
    expect(caption('Jump, twice', [{ label: 'JUMP' }])).toBe('Jump, twice');
    expect(caption('Jump', [{ label: '' }])).toBe('Jump');
    expect(caption('Run', [])).toBe('Run');
  });
});

describe('the second line of the rules', () => {
  const pull = [{ label: 'Pull back, let go' }];
  it('leaves out what stands under a control', () => {
    expect(beyond('Pull back, let go. Everyone plays at once.', pull)).toBe('Everyone plays at once.');
    expect(beyond('Pull back, let go.', pull)).toBe('');
    expect(beyond('Touch a cat to grab it. POUNCE rivals.', [{ label: 'Pounce' }])).toBe('Touch a cat to grab it. POUNCE rivals.');
  });
  it('keeps what the next sentence talks about', () => {
    expect(beyond('Type guesses. Early ones pay more.', [{ label: 'Type guesses' }])).toBe('Type guesses. Early ones pay more.');
  });
});
