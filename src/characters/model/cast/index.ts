import type { Sculpt } from '../sculpt';
import { axl } from './axl';
import { betty } from './betty';
import { crabonara } from './crabonara';
import { finn } from './finn';
import { honk } from './honk';
import { morel } from './morel';
import { nori } from './nori';
import { prickles } from './prickles';
import { snackula } from './snackula';
import { tina } from './tina';
import { toastmaster } from './toastmaster';
import { zorp } from './zorp';

/** Builders by character id; the look texts in roster.ts are the brief. */
export const CAST: Record<string, (S: Sculpt) => void> = { axl, finn, prickles, crabonara, toastmaster, snackula, betty, honk, morel, tina, zorp, nori };
