/** Fixing one letter of a room code without losing the other three. */
import { describe, expect, it } from 'vitest';
import { boxes, edit } from '@/ui/CodeField';

describe('the code field', () => {
  it('fills up letter by letter and ignores everything that is not one', () => {
    expect(edit('', 'k', 1)).toEqual({ code: 'K', at: 1 });
    expect(edit('K', 'K7', 2)).toEqual({ code: 'K', at: 1 });
    expect(edit('KRT', 'KRTx', 4)).toEqual({ code: 'KRTX', at: 4 });
    expect(edit('KRTX', 'KRTXy', 5)).toEqual({ code: 'KRTX', at: 4 }); // a fifth letter goes nowhere
  });
  it('types over a complete code, one letter at a time', () => {
    expect(edit('KRTX', 'KgTX', 2)).toEqual({ code: 'KGTX', at: 2 }); // the picked letter was selected
    expect(edit('KRTX', 'KgRTX', 2)).toEqual({ code: 'KGTX', at: 2 }); // only a cursor in front of it
    expect(edit('KRTX', 'gKRTX', 1)).toEqual({ code: 'GRTX', at: 1 });
    expect(edit('KRTX', 'KRTgX', 4)).toEqual({ code: 'KRTG', at: 4 });
  });
  it('leaves a gap where a letter was deleted, and fills it again', () => {
    const cut = edit('KRTX', 'KTX', 1);
    expect(cut).toEqual({ code: 'KTX', at: 1 });
    expect(boxes(cut.code, cut.at)).toEqual(['K', '', 'T', 'X']);
    expect(edit('KTX', 'KGTX', 2)).toEqual({ code: 'KGTX', at: 2 });
    expect(boxes('', 0)).toEqual(['', '', '', '']);
    expect(boxes('KR', 2)).toEqual(['K', 'R', '', '']);
    expect(boxes('KRTX', 1)).toEqual(['K', 'R', 'T', 'X']);
  });
});
