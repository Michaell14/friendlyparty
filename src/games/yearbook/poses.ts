import type { Pose } from '@/characters/paint';

/** What a class photo can do while its owner waits for the others: pose, word on the phone, icon. */
export const STUNTS = [
  ['dance', 'Dance', 'music'], ['fly', 'Superhero', 'rocket'], ['cheer', 'Ta-da', 'star'], ['punch', 'Karate', 'punch'],
  ['sleep', 'Nap', 'home'], ['swim', 'Swim', 'drop'], ['dizzy', 'Spin', 'undo'], ['shrug', 'Shrug', 'question'],
] as const satisfies readonly (readonly [Pose, string, string])[];
export type Stunt = (typeof STUNTS)[number][0];
