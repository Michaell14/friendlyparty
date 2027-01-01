/** The score strip: what its numbers mean, and who wears the crown. */
import { describe, expect, it } from 'vitest';
import { leaders, show, worth } from '@/shell/overlay/scores';

describe('the score strip', () => {
  it('compares what can be compared', () => {
    expect([worth(7), worth('$1,200'), worth('♥♥♡'), worth('1st')! > worth('2nd')!]).toEqual([7, 1200, 2, true]);
    expect([worth('12.4 s'), worth('850 m'), worth(''), worth(undefined)], 'could go either way').toEqual([null, null, null, null]);
    expect([show(3), show(2.25), show('77%')]).toEqual(['3', '2.3', '77%']);
  });
  it('crowns the one who leads, or two, but not a crowd and nobody at zero', () => {
    expect(leaders({ scores: { a: 3, b: 5, c: 1 } }, 'ffa')).toBe('b');
    expect(leaders({ scores: { a: 5, b: 5, c: 1 } }, 'ffa')).toBe('a b');
    expect(leaders({ scores: { a: 5, b: 5, c: 5, d: 1 } }, 'ffa')).toBe('');
    expect(leaders({ scores: { a: 0, b: 0, c: 0 } }, 'ffa')).toBe('');
    expect(leaders({ scores: { a: 5, b: 1 }, teamScores: [5, 1] }, 'teams')).toBe('');
  });
  it('never crowns across the sides when one plays against all', () => {
    const h = { scores: { solo: 90, b: 2, c: 7, d: 1 } };
    expect(leaders(h, '1vAll', 'solo')).toBe('c');
    expect(leaders({ scores: { solo: 1, b: 2, c: 2, d: 2 } }, '1vAll', 'solo')).toBe('');
    expect(leaders(h, '1vAll', null), 'while it is a secret who plays alone').toBe('');
  });
});
