/** Where everything stands at the party. Shared by rules and picture, so nothing in here draws. */
export const ACTS = ['lamp', 'pond', 'hat', 'photo', 'bump', 'honk'] as const;
export type Act = (typeof ACTS)[number];
/** What people shout across the room. */
export const WORD: Record<Act, string> = { lamp: 'LAMPS', pond: 'POND', hat: 'HATS', photo: 'PHOTO', bump: 'BUMP', honk: 'HONK' };
export const FINE: Record<Act, string> = { lamp: 'LAMPS are fine!', pond: 'the POND is fine!', hat: 'HATS are fine!', photo: 'the PHOTO is fine!', bump: 'BUMP away!', honk: 'HONK away!' };
export const DONT: Record<Act, string> = { lamp: 'not the LAMPS!', pond: 'not the POND!', hat: 'not the HATS!', photo: 'not the PHOTO!', bump: 'do not BUMP!', honk: 'do not HONK!' };
export const ICON: Record<Act, string> = { lamp: '🏮', pond: '🦆', hat: '🎩', photo: '📸', bump: '💥', honk: '📯' };

/** The lawn people can walk on. */
export const LAWN = { x: 10.6, back: -4.6, front: 6.1 };
/** The picture narrows toward the front, and so does the lawn. */
export const lawnX = (z: number) => LAWN.x - (z - LAWN.back) * 0.13;
export const LAMPS = [{ x: -9.3, z: -2.7 }, { x: -7.5, z: -2.7 }, { x: -5.7, z: -2.7 }];
export const LAMP_REACH = 1.45;
export const POND = { x: 0, z: 2.1, rx: 3.1, rz: 1.85 };
export const CAKE_R = 0.95;
export const HATS = { x: -7.6, z: 3.1, r: 1.75 };
export const CARPET = { x: 7.6, z: -2.5, rx: 2.5, rz: 1.25 };
export const BAND = { x: 0, z: -4.4, r: 3.3 };
/** Things you cannot walk through: circles. */
export const SOLID = [{ x: HATS.x, z: HATS.z, r: 0.75 }, { x: 4.35, z: -0.55, r: 0.6 }];

export const inPond = (x: number, z: number, grow = 0) => ((x - POND.x) / (POND.rx + grow)) ** 2 + ((z - POND.z) / (POND.rz + grow)) ** 2 < 1;
export const onCarpet = (x: number, z: number) => Math.abs(x - CARPET.x) < CARPET.rx && Math.abs(z - CARPET.z) < CARPET.rz;
export const nearBand = (x: number, z: number) => Math.hypot(x - BAND.x, (z - BAND.z) * 1.15) < BAND.r;
/** Between two rounds everybody stands in one row at the front, in the order of the score strip. */
export const rowX = (i: number, n: number) => (i - (n - 1) / 2) * Math.min(3, 19 / n);
export const ROW_Z = 5;

/** Seconds: reading the gossip, the party, comparing notes. */
export const BRIEF = 6, /** the first time takes longer */ FIRST = 8, PARTY = 20, AFTER = 4.2, ROUNDS = 3;
export const GULP = 0.5, FUSE = 0.6, AWAY = 1.3;
export const BITES = 16;
/** The photographer's rhythm. */
export const FLASH_EVERY = 2.8;
