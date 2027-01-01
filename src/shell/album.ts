/**
 * Tonight's album on a device that draws the picture: which photos there are, a copy that survives a reload, and handing
 * them in so the phones can have them. Taking them is the job of albumShutter.ts, which comes with the first game.
 */
import { computed, effect, signal } from '@preact/signals';
import { handInPhoto, photos, shell, ui } from '@/engine/net';
import { route } from '@/route';
import { ALBUM_MAX } from '@/shared/protocol';
import { choose, type Rated } from './albumWords';

export interface Photo extends Rated {
  key: string;
  code: string;
  /** `game` is the round it was taken in. */
  gameId: string;
  at: number;
  caption: string;
  /** Which joke that was, so nobody has to hear it twice. */
  line: string;
  /** A JPEG as a data URL, small enough for one message. */
  data: string;
}

/** Photos worth keeping so far, oldest first. A few more than the album holds, so the choice at the end can be a good one. */
const roll = signal<Photo[]>([]);
const ROLL_MAX = ALBUM_MAX + 4;
/** Nobody in the room is in the picture: a computer player, or somebody who has gone home. */
const isBot = (id: string) => { const p = shell.peek()?.players.find((x) => x.id === id); return !!p && (p.bot || !p.connected); };

/** The ones that make it into the album. */
export const album = computed(() => choose(roll.value, ALBUM_MAX, isBot));
export const toldLines = () => new Set(roll.peek().map((p) => p.line));

/** Photos that are still being developed. */
let busy: Promise<unknown> = Promise.resolve();
export const developing = (work: Promise<unknown>) => { busy = Promise.allSettled([busy, work.catch((e) => console.warn('photo lost', e))]); };

export function addPhotos(list: Photo[]) {
  const all = [...roll.peek(), ...list], next = choose(all, ROLL_MAX, isBot);
  roll.value = next;
  for (const p of all) if (!next.includes(p)) drop(p.key);
  for (const p of list) if (next.includes(p)) try { sessionStorage.setItem(BOX + p.key, JSON.stringify(p)); } catch { /* full or forbidden: then a reload costs this photo */ }
}

/* ------------------------------------------------------------------ a reload in the middle of the evening */

/** Kept with the tab: closing it throws the photos away as well. */
const BOX = 'fp-photo-';
const drop = (key: string) => { try { sessionStorage.removeItem(BOX + key); } catch { /* nothing to drop */ } };
function stored(): Photo[] {
  try { return Object.keys(sessionStorage).filter((k) => k.startsWith(BOX)).map((k) => JSON.parse(sessionStorage.getItem(k)!) as Photo); } catch { return []; }
}

let party = '';
effect(() => {
  const s = shell.value;
  if (!s) return;
  if (!s.played.length) {
    // Nothing played yet: a new party, or back in the lobby. The old album is gone for good.
    if (party === `${s.code} new`) return;
    party = `${s.code} new`;
    roll.value = [];
    for (const p of stored()) drop(p.key);
  } else if (!party.startsWith(s.code)) {
    // The same code can host a second party, so a photo has to match what this one has played.
    const [ours, old] = [[] as Photo[], [] as Photo[]];
    for (const p of stored()) (p.code === s.code && s.played[p.game - 1] === p.gameId ? ours : old).push(p);
    for (const p of old) drop(p.key);
    party = s.code;
    roll.value = ours.sort((a, b) => a.at - b.at);
  } else party = s.code;
});

/* ------------------------------------------------------------------ handing in */

/** The server takes two or three of these in a row, then it wants a break. */
const EACH_MS = 1500, LAPTOP_WAITS_MS = 5000;

/** What one photo is on the wall. */
export type Print = Pick<Photo, 'key' | 'caption' | 'data'>;
const borrowed = signal<Print[] | null>(null);
/** The album this screen shows: its own, or on a laptop the one everybody else is looking at. */
export const shown = computed<Print[]>(() => borrowed.value ?? album.value);

/** Gives the album to the room for as long as the finale lasts. The server listens to one screen; what got lost is sent again. */
export function handIn(): () => void {
  let over = false;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), there = () => shell.peek()?.finale?.album ?? [];
  const give = async () => {
    await busy;
    // The TV goes first. A laptop steps in when there is none.
    if (route.value.page !== 'tv') for (let i = 0; i < LAPTOP_WAITS_MS / 250; i++) { if (over || there().length) return; await sleep(250); }
    for (let go = 0; go < 3; go++) {
      const list = album.peek();
      let open = 0;
      for (let i = 0; i < list.length; i++) {
        if (over || (there().length && there().length !== list.length)) return;
        if (typeof there()[i] === 'string') continue;
        open++;
        handInPhoto(i, list.length, list[i]!.caption, list[i]!.data);
        await sleep(EACH_MS);
      }
      if (!open) return;
    }
  };
  // Every screen took its own pictures. One evening has one album, so a laptop gets the one that was handed in, long before the first photo is shown.
  const borrow = async () => {
    const whole = (list: (string | null)[]): list is string[] => list.length > 0 && list.every((c) => typeof c === 'string');
    for (let i = 0; i < 80 && !over && !whole(there()); i++) await sleep(500);
    const list = there(), mine = album.peek();
    if (over || !whole(list) || (list.length === mine.length && list.every((c, i) => c === mine[i]!.caption))) return;
    const missing = () => list.findIndex((_, i) => !photos.peek()[i]);
    for (let i = 0, asked = -1; i < 200 && !over && missing() >= 0; i++) {
      if (missing() !== asked || i % 12 === 0) ui({ a: 'photo', i: (asked = missing()) });
      await sleep(150);
    }
    if (!over && missing() < 0) borrowed.value = list.map((caption, i) => ({ key: `room-${i}`, caption, data: photos.peek()[i]! }));
  };
  void give().then(() => (route.value.page === 'tv' ? undefined : borrow()));
  return () => { over = true; borrowed.value = null; };
}
