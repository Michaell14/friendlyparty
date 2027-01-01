import { describe, expect, it } from 'vitest';
import { TIMINGS } from '../server/room';
import { ahead, clockText, drawn, freeSeats, factorLabel, factorWord, lead, PICK_CUES, rivals, tally, undecided } from '@/shared/between';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { lastGameFactor } from '@/shared/scoring';
import script from '../scripts/audio/lines.json';

const people = (scores: number[], bots: number[] = []): RoomPlayer[] => scores.map((score, i) => ({
  id: `p${i}`, name: 'ABCDEFGH'[i]!, char: 'honk', color: '#fff', shape: 'circle', slot: i, bot: bots.includes(i), connected: true, entered: true, ready: false, score, wins: 0, rank: 1, prevRank: 1, gained: 0,
}));
const guide = (votes: Record<string, string>, chooser: string | null = null) => ({ options: ['x', 'y', 'z'], votes, picked: null, chooser });

describe('between the games', () => {
  it('says what the last game counts, for every length of a party', () => {
    expect([5, 8, 14, 22].map((n) => factorLabel(lastGameFactor(n)))).toEqual(['Double points', 'Double points', 'Triple points', 'Four times the points']);
    expect([1, 2, 3, 4].map(factorWord)).toEqual(['', 'double', 'triple', 'four times']); expect(factorLabel(1)).toBe('');
  });

  it('the host never says "double" when it is not', () => {
    const lines = script as { id: string; text: string }[], of = (key: string) => lines.filter((l) => l.id.replace(/_\d+$/, '') === key).map((l) => l.text);
    const said = { lastdouble: /double/i, lasttriple: /triple|three times/i, lastfour: /four/i };
    for (const [key, word] of Object.entries(said)) { expect(of(key).length, key).toBeGreaterThan(1); for (const t of of(key)) expect(t).toMatch(word); }
    // These are for every length.
    for (const t of of('lastround')) expect(t).not.toMatch(/double|triple|three times|four times/i);
  });

  it('the break says what is still to come and who still fits in', () => {
    expect(ahead({ round: 7, rounds: 14, finaleFactor: 3 })).toBe('7 games to go. The last one counts triple.');
    expect(ahead({ round: 15, rounds: 22, finaleFactor: 4 })).toBe('7 games to go. The last one counts four times.');
    expect(ahead({ round: 4, rounds: 5, finaleFactor: 2 })).toBe('One game to go. It counts double.');
    expect([freeSeats({ players: people([0, 0, 0]) }), freeSeats({ players: people([0, 0, 0, 0, 0, 0, 0, 0], [6, 7]) }), freeSeats({ players: people([0, 0, 0, 0, 0, 0, 0, 0]) })]).toEqual([5, 2, 0]);
    expect([90, 61, 9, 0].map(clockText)).toEqual(['1:30', '1:01', '0:09', '0:00']);
  });

  it('a majority is no draw, a tie is, and so is a vote nobody took part in', () => {
    expect(tally(guide({ a: 'x', b: 'x', c: 'y' }))).toEqual({ top: ['x'], most: 2, cast: 3 }); expect(drawn(guide({ a: 'x', b: 'x', c: 'y' }))).toBe(false);
    expect(tally(guide({ a: 'x', b: 'z' })).top).toEqual(['x', 'z']); expect(drawn(guide({ a: 'x', b: 'z' }))).toBe(true);
    expect(tally(guide({})).top).toEqual(['x', 'y', 'z']); expect(drawn(guide({}, 'p1'))).toBe(false);
    expect(PICK_CUES.total).toBe(TIMINGS.reveal);
  });

  it('waits for people, not for computers, empty chairs or somebody still picking a hat', () => {
    const players = people([0, 0, 0, 0, 0], [1]);
    players[2]!.connected = false; players[3]!.entered = false;
    expect(undecided({ players, guide: guide({ p0: 'x' }) } as Pick<ShellState, 'players' | 'guide'>).map((p) => p.id)).toEqual(['p4']);
  });

  it('finds the closest race, and prefers the top', () => {
    expect(rivals(people([20, 15, 10, 9]))).toEqual({ text: 'D is 1 point behind C', who: ['p2', 'p3'], gap: 1 });
    expect(rivals(people([20, 18, 10, 9])).text).toBe('B is 2 points behind A');
    expect(rivals(people([12, 12, 5, 1])).text).toBe('A and B share the lead');
    expect(rivals(people([12, 12, 12, 1])).text).toBe('3 people share the lead');
    expect(rivals(people([30, 20, 8, 8])).text).toBe('C and D are level');
    expect(rivals(people([4, 4, 4, 4])).text).toBe('Everybody is level');
    // Nothing is close: it is about the leader, not about the last one.
    expect(rivals(people([60, 40, 25, 10])).text).toBe('A leads by 20 points');
    // Two computers in a photo finish are not news.
    expect(rivals(people([20, 17, 5, 5], [2, 3])).text).toBe('B is 3 points behind A');
    // Two people and two computers share the lead: that is the news, not who is level at the bottom.
    expect(rivals(people([8, 8, 8, 8, 3, 2, 2, 2], [2, 3])).text).toBe('4 people share the lead');
    expect(lead(people([12, 11, 11, 1])).text).toBe('A leads by 1 point'); expect(lead(people([9, 9, 1])).text).toBe('A and B share the lead');
  });
});
