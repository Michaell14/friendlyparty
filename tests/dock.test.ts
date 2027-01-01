/** Which shape the remote has next to the picture on a computer. */
import { describe, expect, it } from 'vitest';
import { dockFor, roomy, type DockState } from '@/phone/dock';
import type { RoomPhase } from '@/shared/protocol';
import type { ControllerKind, ControlHint } from '@/shared/types';

const at = (more: Partial<DockState> = {}) => dockFor({ phase: 'play', keys: true, entered: true, editing: false, ...more });
const hint = (icon: ControlHint['icon']) => ({ icon });

describe('the remote next to the picture', () => {
  it('is a strip in every phase between the games', () => {
    for (const phase of ['lobby', 'guide', 'intro', 'results', 'standings', 'break', 'duel', 'finale'] as RoomPhase[]) expect(at({ phase }), phase).toBe('strip');
  });
  it('is a panel until a player has a face, and again at the mirror', () => {
    expect(at({ phase: 'lobby', entered: false })).toBe('panel');
    expect(at({ phase: 'guide', entered: false })).toBe('panel');
    expect(at({ phase: 'lobby', editing: true })).toBe('panel');
    // The show has begun meanwhile: the mirror closes.
    expect(at({ phase: 'guide', editing: true })).toBe('strip');
  });
  it('is a strip for games played with keys, a panel for those with something to read, write or point at', () => {
    for (const kind of ['pad', 'tap', 'alternate', 'swipe', 'lanes', 'tilt', 'shake', 'info'] as ControllerKind[]) expect(at({ kind }), kind).toBe('strip');
    for (const kind of ['choice', 'text', 'draw', 'pin', 'cut', 'sling', 'slider', 'order'] as ControllerKind[]) expect(at({ kind }), kind).toBe('panel');
  });
  it('is there from the first second when the instructions promise something to write', () => {
    expect(at({ hints: [hint('type')] })).toBe('panel');
    expect(at({ kind: 'info', hints: [hint('choose')] })).toBe('panel');
    expect(at({ kind: 'pad', hints: [hint('stick'), hint('a')] })).toBe('strip');
  });
  it('does not make the picture jump in the middle of a game', () => {
    expect(at({ kind: 'info', stay: true })).toBe('panel');
    expect(at({ phase: 'results', stay: true })).toBe('strip');
  });
  it('is always a panel for fingers', () => {
    for (const phase of ['lobby', 'guide', 'play', 'standings'] as RoomPhase[]) expect(at({ phase, keys: false, kind: 'pad' }), phase).toBe('panel');
  });
  it('gets more room for drawing and aiming only', () => {
    expect(roomy({ kind: 'draw' })).toBe(true);
    expect(roomy({ hints: [hint('pin')] })).toBe(true);
    expect(roomy({ kind: 'choice', hints: [hint('choose'), hint('type')] })).toBe(false);
  });
});
