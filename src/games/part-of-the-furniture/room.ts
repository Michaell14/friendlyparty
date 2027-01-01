/** The showroom: three floors of the shop, numbered like the items in its catalogue. Shared by the rules and the picture. */
import type { Pid } from '@/shared/types';

export const KINDS = ['sofa', 'armchair', 'lamp', 'tv', 'clock', 'plant', 'wardrobe', 'bookcase', 'hifi', 'beanbag', 'mirror', 'coats'] as const;
export type Kind = (typeof KINDS)[number];
/** What the phone calls them, and what sort of evening each one promises. */
export const NAMES: Record<Kind, [string, string]> = {
  sofa: ['SOFA', 'Wide and lazy'], armchair: ['ARMCHAIR', 'Sit and wait'], lamp: ['LAMP', 'Tall and thin'], tv: ['TV SET', 'Being watched'], clock: ['CLOCK', 'Hands off'], plant: ['PLANT', 'Leaf me alone'],
  wardrobe: ['WARDROBE', 'Big secrets'], bookcase: ['BOOKCASE', 'Well read'], hifi: ['HI-FI', 'On the record'], beanbag: ['BEANBAG', 'Low and soft'], mirror: ['MIRROR', 'Looks like you'], coats: ['COAT STAND', 'Hang around'],
};

/** Left of this the inspector has his post. */
export const ROOM_X = 322, ROOM_W = 1584;
/** Height of the floorboards of each storey, and of the slab with the numbers below them. */
export const BASE = [352, 672, 992] as const, SLAB = 58;
/** Seven places a storey for small parties, eight for big ones. */
export const colsFor = (crew: number) => (crew < 5 ? 7 : 8);
export function placeOf(cols: number, i: number) { const w = ROOM_W / cols; return { x: ROOM_X + w * ((i % cols) + 0.5), y: BASE[Math.floor(i / cols)]!, w }; }
export const FLOORS = ['Top floor', 'Middle floor', 'Ground floor'] as const;

export interface Piece {
  /** Place, counted from 0. The number on the slab is one higher. */
  i: number;
  k: number;
  /** Whose colour is somewhere on it. The real ones have borrowed theirs from the same people. */
  c: number;
  /** 0 = as still as wood, 1 = breathing, 2 = gasping for air */
  b: 0 | 1 | 2;
  /** Stamped by mistake and proud of it. */
  m?: 1;
}

/** bow = everybody shows themselves and the lorry delivers, dark = hiding, light = looking */
export type Stage = 'bow' | 'dark' | 'light';
export interface State {
  /** `at` is the game time the stage began, `sec` how long it lasts at most. */
  now: { st: Stage; at: number; sec: number; night: number; torch: boolean; /** what one find counts */ worth: number; /** when everything began to slide one place along */ slide: number };
  /** Everything there is to see, from left to right and top to bottom. While it is dark only what everybody has seen already. */
  floor: Piece[];
  /** Who stands where, only while they take their bow. */
  bows: { id: Pid; i: number }[];
  aim: { x: number; y: number };
  /** The place under the lens, or -1. */
  on: number;
  stamps: number;
  crew: { id: Pid; out: boolean; nights: number }[];
  found: number;
  need: number;
  /** How many have found a place in the dark. */
  hidden: number;
}

export const NIGHTS = 5, BOW = 3.8, FIRST_BOW = 4.4;
/** When the characters leave the picture during a bow, and when the new pieces land. */
export const LEAVE = 1.35, DELIVER = 1.55;
/** Before this night everything in the shop moves one place to the right, which takes so many seconds. */
export const MOVING = 3, SLIDE = 1.1;
/** From the press to the thump. */
export const THUMP = 0.2;
export const LENS = 118, TORCH = 330;
