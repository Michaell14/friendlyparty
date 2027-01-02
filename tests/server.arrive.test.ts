/** Getting in and getting back in: names without typing, seats taken back on another phone, codes that can be said aloud. Real WebSockets. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client, eventually, host, nobodyDozes, sleep, type Host } from './serverKit';
import { roomCode, type PartyOptions } from '../server/app';
import { charById } from '@/characters/roster';
import script from '../scripts/audio/lines.json';

let h: Host;
const clients: Client[] = [];
const start = async (opts: Partial<PartyOptions> & { sec?: number } = {}) => { h = await host(opts); };
const tv = async (code?: string, token?: string) => { const c = await Client.tv(h.port, code, token); clients.push(c); return c; };
const player = async (code: string, name = '', token?: string) => { const c = await Client.player(h.port, code, name, token); clients.push(c); return c; };
async function gather(n: number) {
  const screen = await tv(), people: Client[] = [];
  for (let i = 0; i < n; i++) people.push(await player(screen.code, `Ann ${'ABCDEFGH'[i]}`));
  await screen.until(() => screen.shell!.players.filter((p) => p.entered).length === n, 'everyone in');
  return { screen, people };
}
/** Somebody's battery dies: no goodbye, and the TV notices. */
async function lose(screen: Client, who: Client) {
  who.vanish();
  await screen.until(() => !screen.player(who.you)!.connected, 'drop noticed');
  await sleep(70);
}
const claim = (c: Client, pid: string | null) => c.send({ t: 'claim', pid: pid! });
afterEach(async () => { for (const c of clients.splice(0)) c.vanish(); await h?.stop(); });

describe('coming back on another phone', () => {
  it('in the middle of a game gives back name, points and controls, and voids the old key', async () => {
    await start({ sec: 1.2 });
    const { screen, people } = await gather(5);
    people.forEach((p) => p.eager());
    screen.run({ a: 'settings', patch: { rounds: 3 } });
    screen.run({ a: 'start' });
    await screen.inPhase('standings', 8000);
    await screen.until(() => screen.phase === 'play' && screen.state?.t > 0 && screen.state.t < 0.4, 'second game', 8000);
    const zoe = people[2]!, before = screen.player(zoe.you)!, ids = screen.shell!.players.map((p) => p.id);
    expect(before.score).toBeGreaterThan(0);
    await lose(screen, zoe);
    const borrowed = await player(screen.code); // no key: a stranger at first
    expect(borrowed.you).not.toBe(zoe.you);
    expect(borrowed.shell!.players).toHaveLength(6);
    claim(borrowed, zoe.you);
    await borrowed.until(() => borrowed.you === zoe.you, 'the seat');
    await borrowed.until(() => borrowed.me?.connected, 'seated');
    expect(borrowed.me).toMatchObject({ name: before.name, char: before.char, color: before.color, score: before.score, entered: true });
    await borrowed.until(() => borrowed.ctl?.kind === 'pad', 'the controls');
    await screen.until(() => screen.shell!.players.length === 5, 'the place at the door is gone');
    expect(screen.shell!.players.map((p) => p.id)).toEqual(ids);
    borrowed.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state.xs[zoe.you!] === 1, 'the character listens to the new phone');

    // Her own phone wakes up on the charger. It must not come back as a stranger, nor push the new one out.
    const old = await Client.open(h.port); clients.push(old);
    old.send({ t: 'hello', as: 'player', code: screen.code, token: zoe.token!, view: false });
    await old.closed();
    expect(old.errors[0]).toMatchObject({ code: 'moved' });
    expect(old.errors[0]!.text).toContain('Ann C');
    expect(old.shell).toBeNull();
    expect(screen.shell!.players).toHaveLength(5);
    // The new key works like any other.
    await lose(screen, borrowed);
    expect((await player(screen.code, '', borrowed.token!)).you).toBe(zoe.you);
  }, 25_000);

  it('gives the computer player its place back', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(3);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('play');
    const bot = screen.shell!.players.find((p) => p.bot)!;
    await lose(screen, people[1]!);
    const borrowed = await player(screen.code);
    expect(borrowed.you).toBe(bot.id);
    borrowed.ui({ a: 'profile', name: 'Oops' });
    claim(borrowed, people[1]!.you);
    await borrowed.until(() => borrowed.you === people[1]!.you, 'the seat');
    await screen.until(() => screen.player(bot.id)!.bot, 'bot again');
    expect(screen.player(bot.id)).toMatchObject({ name: bot.name, char: bot.char, entered: true, connected: true });
    await screen.until(() => screen.state.bots.includes(bot.id) && !screen.state.bots.includes(borrowed.you), 'the right one is played by the computer');
  });

  it('works in a full party, where there is no other place', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(8);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    await lose(screen, people[4]!);
    const borrowed = await player(screen.code);
    expect(borrowed.you).toBeNull();
    expect(borrowed.errors[0]!.code).toBe('full');
    claim(borrowed, people[4]!.you);
    await borrowed.until(() => borrowed.you === people[4]!.you, 'the seat');
    expect(screen.shell!.players).toHaveLength(8);
  });

  it('is refused for seats in use, computer players, nonsense, and whoever has already gone in', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(3);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const guest = await player(screen.code), mine = guest.you;
    const bot = screen.shell!.players.find((p) => p.bot);
    for (const pid of [people[0]!.you!, bot?.id ?? 'x', 'nonsense', '__proto__', mine!]) claim(guest, pid);
    await guest.until(() => guest.errors.length === 5, 'five refusals');
    expect(guest.errors.every((e) => e.code === 'taken')).toBe(true);
    expect(guest.errors[0]!.text).toContain('Ann A');
    expect(guest.you).toBe(mine);
    // A player with a seat of their own cannot swap it for a better one whose owner has just locked the phone.
    await lose(screen, people[0]!);
    claim(people[1]!, people[0]!.you);
    claim(screen, people[0]!.you); // a TV without a seat may: that is a laptop somebody sits down at
    await screen.until(() => screen.you === people[0]!.you, 'the laptop takes over');
    expect(people[1]!.you).not.toBe(people[0]!.you);
  });

  it('lets only one of two people have the seat, whoever is first', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(4);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    await lose(screen, people[3]!);
    const a = await player(screen.code), b = await player(screen.code);
    claim(a, people[3]!.you); claim(b, people[3]!.you);
    await Promise.all([a, b].map((c) => c.until(() => c.you === people[3]!.you || c.errors.length, 'an answer')));
    const winner = [a, b].filter((c) => c.you === people[3]!.you), loser = [a, b].find((c) => c.you !== people[3]!.you)!;
    expect(winner).toHaveLength(1);
    expect(loser.errors[0]!.code).toBe('taken');
    expect(loser.me).toMatchObject({ entered: false, connected: true }); // still at the door, free to join as somebody new
    await screen.until(() => screen.shell!.players.length === 5, 'four and a newcomer');
  });

  it('works for a phone that is asleep but still on the line, and tells it when it wakes up', async () => {
    await start({ sec: 5, timings: { quiet: 0.3 } });
    const { screen, people } = await gather(4);
    const alive = [screen, people[1]!, people[2]!, people[3]!].map((c) => setInterval(() => c.send({ t: 'ping', c: 1 }), 80));
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    await screen.until(() => !screen.player(people[0]!.you)!.connected, 'locked phone noticed');
    alive.forEach(clearInterval);
    nobodyDozes(h, screen.code); // only hanging up can take a seat away from here on
    const other = await player(screen.code);
    claim(other, people[0]!.you);
    await other.until(() => other.you === people[0]!.you, 'the seat');
    await people[0]!.closed();
    expect(people[0]!.errors.map((e) => e.code)).toEqual(['moved']);
    await eventually(() => h.party.stats().connections === 5, 'the server has seen the old phone hang up');
    people[1]!.vanish(); // whatever the server made of that reaches the TV before this does
    await screen.until(() => !screen.player(people[1]!.you)!.connected, 'somebody who does leave');
    expect(screen.player(other.you)!.connected).toBe(true); // the old phone hanging up does not count as leaving
  });

  it('waits a moment, so a page that is only reloading keeps its seat', async () => {
    await start({ sec: 3, timings: { reclaim: 0.4 } });
    const { screen, people } = await gather(4);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const guest = await player(screen.code);
    people[0]!.vanish();
    await screen.until(() => !screen.player(people[0]!.you)!.connected, 'drop');
    claim(guest, people[0]!.you);
    await guest.until(() => guest.errors.length, 'too early');
    expect((await player(screen.code, '', people[0]!.token!)).you).toBe(people[0]!.you);
  });
});

describe('a newcomer who turns round at the door', () => {
  it('during the instructions leaves the teams as they were', async () => {
    await start({ timings: { intro: 30 } });
    const { screen, people } = await gather(4);
    screen.run({ a: 'playGame', id: 'duo' });
    await screen.inPhase('intro');
    const teams = screen.shell!.game!.teams;
    await lose(screen, people[0]!);
    const back = await player(screen.code);
    await screen.until(() => screen.shell!.game!.teams.flat().length === 5, 'put in a team');
    claim(back, people[0]!.you);
    await screen.until(() => screen.shell!.players.length === 4, 'four again');
    expect(screen.shell!.game!.teams).toEqual(teams);
  });

  it('during the vote and is still there when the instructions come leaves no trace either', async () => {
    await start({ timings: { guide: 0.4, intro: 30 } });
    const { screen, people } = await gather(4);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const back = await player(screen.code), extra = back.you!;
    await lose(screen, people[0]!);
    await screen.inPhase('intro');
    expect(screen.shell!.game!.teams.flat()).toContain(extra);
    claim(back, people[0]!.you);
    await screen.until(() => screen.shell!.players.length === 4, 'four again');
    expect(screen.shell!.game!.teams.flat()).not.toContain(extra);
    expect(screen.shell!.game!.teams.flat()).toHaveLength(4);
  });

  it('during a game is played by the computer to its end, and then gone', async () => {
    await start({ sec: 0.8, timings: { guide: 0.4, standings: 0.4 } });
    const { screen, people } = await gather(4);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const back = await player(screen.code), extra = back.you!;
    await screen.until(() => screen.phase === 'play' && screen.state?.bots.includes(extra), 'the computer plays while they choose');
    await lose(screen, people[0]!);
    claim(back, people[0]!.you);
    await back.until(() => back.you === people[0]!.you, 'the seat');
    await screen.until(() => screen.player(extra)?.bot, 'a computer player for now');
    await screen.inPhase('results');
    expect(screen.player(extra)).toBeTruthy();
    await screen.inPhase('standings');
    expect(screen.shell!.players).toHaveLength(4);
    expect(Math.max(...screen.shell!.players.map((p) => p.rank))).toBeLessThanOrEqual(4);
  }, 15_000);

  it('or falls asleep there is hung up on, so the phone asks again when it wakes up', async () => {
    await start({ sec: 5, timings: { quiet: 0.3 } });
    const { screen, people } = await gather(4);
    const alive = [screen, ...people].map((c) => setInterval(() => c.send({ t: 'ping', c: 1 }), 80));
    try {
      screen.run({ a: 'start' });
      await screen.inPhase('guide');
      const curious = await player(screen.code), laptop = await tv(screen.code);
      laptop.send({ t: 'sit' });
      await laptop.until(() => laptop.you, 'the laptop has a seat');
      await curious.closed();
      // A screen does not lose the picture over it, only the seat.
      await laptop.until(() => laptop.you === null, 'the laptop watches again');
      await screen.until(() => screen.shell!.players.length === 4, 'four again');
      expect(laptop.ws.readyState).toBe(laptop.ws.OPEN);
    } finally { alive.forEach(clearInterval); }
  });

  it('or is sent away from there leaves no computer player behind', async () => {
    await start({ sec: 3, timings: { guide: 5 } });
    const { screen, people } = await gather(5);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const guest = await player(screen.code);
    await screen.until(() => screen.shell!.players.length === 6, 'a sixth');
    people[0]!.ui({ a: 'kick', pid: guest.you! });
    await guest.closed();
    expect(guest.errors.at(-1)!.code).toBe('kicked');
    await screen.until(() => screen.shell!.players.length === 5, 'five again');
    expect(screen.shell!.players.some((p) => p.bot)).toBe(false);
  });

  it('or just closes the page leaves no trace', async () => {
    await start({ sec: 3 });
    const { screen } = await gather(4);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const curious = await player(screen.code);
    await screen.until(() => screen.shell!.players.length === 5, 'a fifth');
    curious.vanish();
    await screen.until(() => screen.shell!.players.length === 4, 'four again');
  });
});

describe('somebody who came too late for the running game', () => {
  /** Four people in a game that lasts, and a fifth who can only watch it. */
  async function spectator(name: string) {
    await start({ sec: 2.5 });
    const { screen, people } = await gather(4);
    people.forEach((p) => p.eager());
    screen.run({ a: 'playGame', id: 'ffa' });
    await screen.until(() => screen.phase === 'play' && screen.state?.t > 0, 'running');
    const guest = await player(screen.code, name);
    expect(screen.shell!.game!.teams.flat()).not.toContain(guest.you);
    return { screen, people, guest, run: screen.shell!.game!.run };
  }
  it.each([
    ['locks the phone', (_h: Client, g: Client) => g.vanish()],
    ['leaves', (_h: Client, g: Client) => g.ui({ a: 'leave' })],
    ['is sent away', (host: Client, g: Client) => host.ui({ a: 'kick', pid: g.you! })],
  ])('and %s does not end it for the others', async (_what, go) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { screen, people, guest, run } = await spectator('Zoe');
    go(people[0]!, guest);
    await screen.until(() => { const p = screen.player(guest.you); return !p?.connected || p.bot; }, 'gone');
    const t = screen.state.t;
    await screen.until(() => screen.phase !== 'play' || screen.state.t > t + 0.5, 'the game goes on');
    expect(screen.phase).toBe('play');
    await screen.inPhase('results');
    expect(screen.shell!.results!.teams.flat()).toHaveLength(4);
    expect(screen.shell!.game!.run).toBe(run);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  it('and never gets past the door does not either', async () => {
    const { screen, guest } = await spectator('');
    guest.vanish();
    await screen.until(() => !screen.player(guest.you), 'no trace');
    await screen.inPhase('results');
    expect(screen.shell!.results!.teams.flat()).toHaveLength(4);
  });
});

describe('an empty seat in a full party', () => {
  it('is kept from pages that are merely opened, and given to somebody who asks after a while', async () => {
    await start({ sec: 3, timings: { abandoned: 0.3 } });
    const { screen, people } = await gather(8);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    await lose(screen, people[7]!);
    const guest = await player(screen.code);
    guest.send({ t: 'sit' }); // too early: Ann H may be back any second
    await guest.until(() => guest.errors.length === 2, 'full, twice');
    await sleep(300);
    expect((await player(screen.code)).you).toBeNull();
    guest.send({ t: 'sit' });
    await guest.until(() => guest.me?.entered === false, 'a seat');
    expect(guest.you).toBe(people[7]!.you);
    // Ann H did come back in the end, and the guest pointed at the wrong face: everything as it was.
    guest.ui({ a: 'leave' });
    await screen.until(() => screen.player(people[7]!.you)!.name === 'Ann H', 'her seat again');
    expect((await player(screen.code, '', people[7]!.token!)).you).toBe(people[7]!.you);
  });

  it('comes without the keys to the menus, even if it was the host’s', async () => {
    await start({ sec: 3, timings: { guide: 10 } });
    const { screen, people } = await gather(8);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    people[0]!.ui({ a: 'leave' });
    await screen.until(() => screen.shell!.vip === people[1]!.you, 'somebody else runs the menus');
    const guest = await player(screen.code);
    expect(guest.you).toBe(people[0]!.you);
    await guest.until(() => guest.me, 'seated');
    expect(guest.shell!.vip).toBe(people[1]!.you);
    guest.ui({ a: 'profile', name: 'Zoe', done: true });
    await guest.until(() => guest.me?.entered, 'in');
    guest.ui({ a: 'kick', pid: people[2]!.you! });
    guest.ui({ a: 'endParty' });
    await guest.until(() => guest.me?.name === 'Zoe', 'the last word');
    await sleep(50);
    expect(guest.shell!.vip).toBe(people[1]!.you);
    expect(screen.phase).toBe('guide');
  });

  it('gives the menus to the first stranger who comes in, if everybody else has gone', async () => {
    await start({ sec: 3, timings: { guide: 10 } });
    const { screen, people } = await gather(1);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    people[0]!.ui({ a: 'leave' });
    await screen.until(() => !screen.player(people[0]!.you)!.connected, 'gone');
    const shy = await player(screen.code);
    await shy.until(() => shy.shell!.vip === shy.you, 'better somebody at the door than nobody');
    const quick = await player(screen.code, 'Zoe');
    await quick.until(() => quick.shell!.vip === quick.you, 'the one who is in');
    shy.ui({ a: 'profile', name: 'Ben', done: true });
    await shy.until(() => shy.me?.entered, 'in as well');
    await sleep(50);
    expect(shy.shell!.vip).toBe(quick.you);
  });

  it('kept warm by the computer until the game is over stays that way, whoever looks in meanwhile', async () => {
    await start({ sec: 1.5, timings: { guide: 0.4, standings: 0.4 } });
    const { screen, people } = await gather(7);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const first = await player(screen.code), extra = first.you!;
    await screen.until(() => screen.phase === 'play' && screen.state?.bots.includes(extra), 'playing');
    first.ui({ a: 'leave' });
    await screen.until(() => screen.player(extra)?.bot, 'a computer player for now');
    const second = await player(screen.code);
    expect(second.you).toBe(extra);
    second.ui({ a: 'leave' });
    await screen.until(() => screen.player(extra)?.bot, 'and again');
    await screen.inPhase('standings');
    expect(screen.shell!.players).toHaveLength(7);
  }, 15_000);
});

describe('names', () => {
  it('are never asked for twice: an empty one becomes the character’s', async () => {
    await start();
    const screen = await tv(), a = await player(screen.code), b = await player(screen.code);
    a.ui({ a: 'profile', name: '', done: true });
    b.ui({ a: 'profile', name: '🎉🎉', done: true });
    await screen.until(() => screen.shell!.players.every((p) => p.entered), 'both in');
    for (const p of screen.shell!.players) { expect(p.name.length).toBeGreaterThan(1); expect(charById(p.char).name).toContain(p.name); }
  });
});

describe('room codes', () => {
  it('also if the party starts while somebody has just emptied the field to type another one', async () => {
    await start();
    const { screen, people } = await gather(2);
    people[1]!.ui({ a: 'profile', name: '' });
    await screen.until(() => screen.player(people[1]!.you)!.name !== 'Ann B', 'the empty field');
    people[0]!.ui({ a: 'start' });
    await screen.inPhase('guide');
    const { name, char } = screen.player(people[1]!.you)!;
    expect(name.length).toBeGreaterThan(1); expect(charById(char).name).toContain(name);
  });
  it('have at most one letter that rhymes with others, and never M next to N', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      const code = roomCode();
      seen.add(code);
      expect(code).toMatch(/^[CDFGHJKLMNPQRTVWXZ]{4}$/);
      expect(code.replace(/[^CDGPTVZ]/g, '').length, code).toBeLessThan(2);
      expect(/M/.test(code) && /N/.test(code), code).toBe(false);
    }
    expect(seen.size).toBeGreaterThan(14_000); // of 49,027
  });
  it('can be read aloud by the host, letter by letter', () => {
    const ids = new Set((script as { id: string }[]).map((l) => l.id));
    expect(ids.has('code_1')).toBe(true);
    for (const c of 'cdfghjklmnpqrtvwxz') expect(ids.has(`letter_${c}`), c).toBe(true);
  });
});
