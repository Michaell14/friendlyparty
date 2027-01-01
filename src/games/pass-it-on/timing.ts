/** Numbers the server and the TV share. */
import type { Pid } from '@/shared/types';

/** Seconds for: first drawing, first guess, second drawing, last guess. A step ends as soon as everybody is done. */
export const STEP = [36, 24, 29, 22] as const;
/** Seconds to add one thing to the picture, for those who have guessed. Never more than the step has left. */
export const ADD = 9;
/** What is left once everybody waits for the last one (two, at a full table). */
export const HURRY = [12, 9, 11, 8] as const;
/** Everybody hands the envelope on at the same moment. */
export const PASS = 1.5;
/** One letter in the show: page, sentence, picture, guess, picture, drum roll, last guess, postmark, next page. */
export const SHOW = { start: 0.7, pic1: 2.3, say1: 4.9, pic2: 6.8, drum: 9, say2: 9.9, mark: 11.3, end: 14.2 } as const;
/** How long a drawing takes to draw itself again. */
export const REPLAY = 1.3;
export const WALL = 9.5;

/** Stamps people can put on their envelope while others are still busy. */
export const STAMPS = ['FRAGILE', 'URGENT-ISH', 'THIS WAY UP', 'DO NOT BEND', 'CONTAINS CHEESE', 'SMELLS OF SOUP', 'BY SNAIL', 'OPEN TWICE', 'NOT A BOMB', 'PLEASE SMILE', 'MOSTLY TRUE', 'RETURN SPOON'];

export interface Link { by: Pid; /** who sent one, in that order */ hearts: Pid[]; /** a guess; a drawing has none */ t?: string }
export interface Trip { no: number; from: Pid; text: string; /** where the key word stands in the sentence */ key: [number, number]; links: Link[]; drum: boolean; ok: boolean | null }
export interface Card { from: Pid; a: string; b: string; ok: boolean; hearts: number; crew: Pid[] }
