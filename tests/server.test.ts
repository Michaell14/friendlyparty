/** Whole parties over real WebSockets: phases, votes, seats, dropping out and coming back, who runs the menus. */
import { afterEach, describe, expect, it } from 'vitest';
import { Client, host, sleep, tinyMeta, type Host } from './serverKit';
import type { PartyOptions } from '../server/app';
import { charById } from '@/characters/roster';
import { defineLogic } from '@/shared/types';

let h: Host;
const clients: Client[] = [];
const start = async (opts: Partial<PartyOptions> & { sec?: number } = {}) => { h = await host(opts); };
const tv = async (code?: string, token?: string) => { const c = await Client.tv(h.port, code, token); clients.push(c); return c; };
const player = async (code: string, name = '', token?: string, view = false) => { const c = await Client.player(h.port, code, name, token, view); clients.push(c); return c; };
/** A TV and `n` named players in the lobby. */
async function gather(n: number) {
  const screen = await tv(), people: Client[] = [];
  for (let i = 0; i < n; i++) people.push(await player(screen.code, `Ann ${'ABCDEFGH'[i]}`));
  await screen.until(() => screen.shell!.players.filter((p) => p.entered).length === n, 'everyone in');
  return { screen, people };
}
afterEach(async () => { for (const c of clients.splice(0)) c.vanish(); await h.stop(); });

describe('the instructions', () => {
  it('show the keys people are about to get, also to somebody who comes in the middle', async () => {
    await start({ timings: { intro: 30 } });
    const { screen, people } = await gather(4);
    people[0]!.ui({ a: 'start' });
    await screen.inPhase('intro');
    await screen.until(() => !!screen.shell!.game?.keys, 'keys');
    expect(screen.shell!.game!.keys!.crew).toEqual({ kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'GO' }] });
    expect(!!screen.shell!.game!.keys!.solo).toBe(!!screen.shell!.game!.solo);
    const late = await tv(screen.code);
    expect(late.shell!.game!.keys).toEqual(screen.shell!.game!.keys);
  });
});

describe('a party', () => {
  it('runs a full tour with people and bots, and starts over', async () => {
    await start();
    const { screen, people } = await gather(3);
    people.forEach((p) => p.eager());
    screen.run({ a: 'settings', patch: { rounds: 3 } });
    people[0]!.ui({ a: 'start' });
    await screen.inPhase('play');
    expect(screen.shell!.players).toHaveLength(4); // topped up to four
    expect(screen.shell!.players.filter((p) => p.bot)).toHaveLength(1);
    await screen.until(() => screen.state?._hud, 'a picture');
    expect(screen.state.level).toBe('static');
    expect(people[0]!.ctl).toMatchObject({ kind: 'pad' });
    expect(people[0]!.snaps).toBe(0); // phones do not get the picture

    const seen: Record<string, number>[] = [];
    let last = 0;
    screen.onShell = (s) => { if (s.phase === 'results' && s.phaseId !== last) { last = s.phaseId; seen.push(s.results!.points.points); expect(s.results!.multiplier).toBe(s.round === 3 ? 2 : 1); expect(s.finaleRound).toBe(s.round === 3); } };
    await screen.inPhase('finale', 15_000);
    expect(screen.phases.join(' ')).toBe('lobby ' + 'guide intro play results standings '.repeat(3) + 'finale');
    expect(new Set(screen.shell!.played).size).toBe(3);
    const { order, awards } = screen.shell!.finale!;
    expect(order).toHaveLength(4);
    for (const p of screen.shell!.players) {
      const won = seen.reduce((n, r) => n + (r[p.id] ?? 0), 0) + awards.filter((a) => a.pid === p.id).reduce((n, a) => n + a.points, 0);
      expect(p.score, p.name).toBe(won);
    }
    expect(people[0]!.ctl).toBeNull();

    people[1]!.ui({ a: 'again' }); // not the VIP
    await sleep(40);
    expect(screen.phase).toBe('finale');
    people[0]!.ui({ a: 'again' });
    await screen.inPhase('lobby');
    expect(screen.shell!.players.map((p) => [p.name, p.score])).toEqual([['Ann A', 0], ['Ann B', 0], ['Ann C', 0]]);
  }, 25_000);

  it('plays any single game without a party', async () => {
    await start();
    const { screen, people } = await gather(1);
    people[0]!.eager();
    people[0]!.ui({ a: 'playGame', id: 'nonsense' });
    people[0]!.ui({ a: 'playGame', id: 'boss' });
    await screen.inPhase('play');
    expect(screen.shell!.game!.teams[0]).toEqual([screen.shell!.game!.solo]);
    expect(screen.shell!.game!.teams[1]).toHaveLength(3);
    await screen.inPhase('results');
    await screen.inPhase('lobby');
    expect(screen.shell!.players).toHaveLength(1);
  });

  it('counts a win for the best helper only if the crew made it', async () => {
    const crew = (success: boolean) => defineLogic({ create: (ctx) => ({ state: {}, tick() { if (ctx.time > 0.1) ctx.finish({ scores: Object.fromEntries(ctx.ids.map((id, i) => [id, i])), success }, { outro: 0.05 }); } }) });
    await start({ games: [tinyMeta('safe', 'coop'), tinyMeta('sunk', 'coop')], loadLogic: async (id) => crew(id === 'safe') });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    for (const [id, wins] of [['safe', 1], ['sunk', 0]] as const) {
      screen.run({ a: 'playGame', id });
      await screen.until(() => screen.phase === 'results' && screen.shell!.results!.gameId === id, `results of ${id}`);
      expect(screen.shell!.results!.points.winners, 'there is a best helper either way').toHaveLength(1);
      expect(screen.shell!.players.reduce((n, p) => n + p.wins, 0), id).toBe(wins);
      await screen.inPhase('lobby');
    }
  });

  it('fits the number of bots to what the game needs', async () => {
    await start({ games: [tinyMeta('six', 'ffa', { minPlayers: 6 }), tinyMeta('five', 'ffa', { maxPlayers: 5 })] });
    const { screen, people } = await gather(1);
    people[0]!.eager();
    people[0]!.ui({ a: 'playGame', id: 'six' });
    await screen.inPhase('play');
    expect(screen.shell!.players).toHaveLength(6);
    await screen.inPhase('lobby');
    for (let i = 0; i < 6; i++) screen.run({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === 7, 'six bots');
    screen.run({ a: 'playGame', id: 'five' });
    await people[0]!.until(() => people[0]!.errors.length, 'a reason');
    expect(people[0]!.errors[0]!.text).toContain('up to 5');
    expect(screen.phase).toBe('lobby');
  });

  it('decides votes by majority, lets people change their mind, and does not wait once all have voted', async () => {
    await start({ timings: { guide: 30, oneMissing: 5 } });
    const { screen, people } = await gather(3);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const [a, b] = screen.shell!.guide!.options as [string, string];
    expect(new Set(screen.shell!.guide!.options).size).toBe(3);
    people[0]!.ui({ a: 'vote', id: b });
    people[0]!.ui({ a: 'vote', id: a });
    people[1]!.ui({ a: 'vote', id: '__proto__' });
    people[1]!.ui({ a: 'vote', id: b });
    await screen.until(() => Object.keys(screen.shell!.guide!.votes).length === 2, 'two votes');
    // Only one is missing: a little patience, not the whole clock.
    expect(screen.shell!.endsAt! - Date.now()).toBeGreaterThan(3000); expect(screen.shell!.endsAt! - Date.now()).toBeLessThan(5100);
    people[2]!.ui({ a: 'vote', id: b });
    await screen.until(() => screen.shell!.guide!.picked, 'a winner', 1000);
    expect(screen.shell!.guide!.picked).toBe(b);
    await screen.inPhase('intro');
    expect(screen.shell!.game!.id).toBe(b);
  });

  it('stops waiting for somebody who drops out', async () => {
    await start({ timings: { guide: 30, intro: 30 } });
    const { screen, people } = await gather(2);
    people[0]!.eager();
    screen.run({ a: 'start' });
    await screen.until(() => Object.keys(screen.shell!.guide?.votes ?? {}).length === 1, 'one vote');
    people[1]!.vanish();
    await screen.inPhase('play');
  });

  it('gives the last-placed player the choice in "vip" mode, and to everyone when they leave', async () => {
    await start({ timings: { guide: 30 } });
    const { screen, people } = await gather(2);
    screen.run({ a: 'settings', patch: { pick: 'vip' } });
    screen.run({ a: 'start' });
    await screen.until(() => screen.shell!.guide?.chooser, 'a chooser');
    const chooser = people.find((p) => p.you === screen.shell!.guide!.chooser)!, other = people.find((p) => p !== chooser)!;
    other.ui({ a: 'vote', id: screen.shell!.guide!.options[0]! });
    await sleep(40);
    expect(screen.shell!.guide!.picked).toBeNull();
    chooser.vanish();
    await screen.until(() => screen.shell!.guide!.chooser === null, 'open vote');
    other.ui({ a: 'vote', id: screen.shell!.guide!.options[1]! });
    await screen.until(() => screen.shell!.guide!.picked === screen.shell!.guide!.options[1], 'pick');
  });

  it('can be quit during the instructions, during the game, and ended early', async () => {
    await start({ sec: 5, timings: { intro: 30 } });
    const { screen, people } = await gather(1);
    const vip = people[0]!;
    vip.ui({ a: 'start' });
    await screen.inPhase('guide');
    vip.ui({ a: 'skip' });
    await screen.inPhase('intro');
    const first = screen.shell!.game!.id;
    vip.ui({ a: 'quitGame' });
    await screen.inPhase('guide');
    expect(screen.shell!.round).toBe(1);
    expect(screen.shell!.guide!.options).not.toContain(first);
    vip.eager();
    await screen.inPhase('play');
    vip.ui({ a: 'quitGame' });
    await screen.until(() => screen.phase === 'guide', 'another channel');
    expect(screen.shell!.round).toBe(1);
    expect(screen.shell!.played).toEqual([]);
    vip.ui({ a: 'endParty' });
    await screen.inPhase('lobby');
  });

  it('ends early with a finale once there is something to celebrate, and pays the awards once', async () => {
    await start();
    const { screen, people } = await gather(2);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('standings');
    screen.run({ a: 'endParty' });
    await screen.inPhase('finale');
    const scores = screen.shell!.players.map((p) => p.score);
    expect(scores.some((s) => s > 0)).toBe(true);
    screen.run({ a: 'endParty' });
    await screen.inPhase('lobby');
    expect(screen.shell!.players.every((p) => p.score === 0)).toBe(true);
  });
});

describe('seats', () => {
  it('come back with the token in every phase', async () => {
    // While Ann is away the other one is "everybody", so the short waits for that must outlast her way back.
    await start({ sec: 0.6, timings: { guide: 3, intro: 3, allVoted: 3, allReady: 3, results: 0.6, standings: 0.6 } });
    const { screen, people } = await gather(2);
    people[1]!.eager();
    let a = people[0]!;
    const { you, token } = a;
    for (const phase of ['lobby', 'guide', 'intro', 'play', 'results', 'standings'] as const) {
      await screen.inPhase(phase, 8000);
      a.vanish();
      await screen.until(() => screen.player(you)?.connected === false, `drop noticed in ${phase}`);
      a = await player(screen.code.toLowerCase(), '', token!);
      expect(a.you, phase).toBe(you);
      expect(a.me!.name).toBe('Ann A');
      expect(a.phase).toBe(phase);
      if (phase === 'play') await a.until(() => a.ctl, 'the controller is back');
      await screen.until(() => screen.player(you)?.connected, `return noticed in ${phase}`);
      if (phase === 'lobby') screen.run({ a: 'start' });
      if (phase === 'guide' || phase === 'intro') screen.run({ a: 'skip' });
    }
    expect(screen.shell!.players.filter((p) => !p.bot)).toHaveLength(2);
  }, 20_000);

  it('are played by a bot while empty', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(1);
    const a = people[0]!;
    a.eager();
    a.ui({ a: 'start' });
    await screen.until(() => screen.state?.xs?.[a.you!] !== undefined, 'running');
    a.send({ t: 'p', x: 1, y: 0, b: 0, at: Date.now() });
    await screen.until(() => screen.state.xs[a.you!] === 1, 'the stick moves the player');
    expect(screen.state.bots).not.toContain(a.you);
    a.vanish();
    await screen.until(() => screen.state.bots.includes(a.you), 'bot at the controls');
    expect(screen.state.xs[a.you!]).toBe(0);
    const back = await player(screen.code, '', a.token!);
    await screen.until(() => !screen.state.bots.includes(back.you), 'player at the controls');
  });

  it('count a silent phone as gone, and as back at its first word', async () => {
    await start({ sec: 5, timings: { quiet: 0.3 } });
    const { screen, people } = await gather(2);
    const alive = [screen, people[1]!].map((c) => setInterval(() => c.send({ t: 'ping', c: 1 }), 80));
    await screen.until(() => screen.player(people[0]!.you)!.connected === false, 'locked phone noticed');
    people[0]!.send({ t: 'ping', c: 1 });
    await screen.until(() => screen.player(people[0]!.you)!.connected, 'awake again');
    alive.forEach(clearInterval);
  });

  it('in the lobby are freed after a while, but the phone gets its character back', async () => {
    await start();
    const { screen, people } = await gather(2);
    const a = people[0]!, before = a.me!;
    a.vanish();
    await screen.until(() => screen.shell!.players.length === 1, 'seat freed');
    const back = await player(screen.code, '', a.token!);
    expect(back.me).toMatchObject({ name: 'Ann A', char: before.char, slot: before.slot, color: before.color, entered: true });
  });

  it('are limited to eight; a person replaces a bot, a ninth person watches', async () => {
    await start();
    const { screen, people } = await gather(2);
    for (let i = 0; i < 9; i++) screen.run({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === 8, 'eight');
    expect(new Set(screen.shell!.players.map((p) => p.char)).size).toBe(8);
    expect(new Set(screen.shell!.players.map((p) => p.color)).size).toBe(8);
    for (let i = 2; i < 8; i++) people.push(await player(screen.code, `Bob ${'ABCDEFGH'[i]}`));
    await screen.until(() => !screen.shell!.players.some((p) => p.bot), 'people instead of bots');
    const ninth = await player(screen.code);
    await ninth.until(() => ninth.errors.length, 'told why');
    expect(ninth.you).toBeNull();
    expect(ninth.errors[0]!.code).toBe('full');
    expect(ninth.shell!.players).toHaveLength(8); // still sees the party
  });

  it('newcomers take over a bot in the middle of a game, with its points', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(2);
    people[0]!.eager(); people[1]!.eager();
    screen.run({ a: 'start' });
    await screen.inPhase('play');
    const late = await player(screen.code);
    expect(late.shell!.players).toHaveLength(4);
    expect(late.me).toMatchObject({ bot: false, entered: false });
    const { name, char } = late.me!;
    expect(charById(char).name).toContain(name); // the character's own name, until they type one
    await late.until(() => late.ctl, 'the controller is there');
    await screen.until(() => screen.state?.bots.includes(late.you), 'the bot plays on while they choose');
    late.ui({ a: 'profile', name: 'Late Larry', done: true });
    await screen.until(() => screen.player(late.you)!.name === 'Late Larry', 'renamed');
    await screen.until(() => !screen.state.bots.includes(late.you), 'no bot any more');
  });

  it('newcomers without a bot to replace join the running instructions, or the next round', async () => {
    await start({ sec: 0.5, timings: { intro: 30 } });
    const { screen, people } = await gather(4);
    screen.run({ a: 'playGame', id: 'duo' });
    await screen.inPhase('intro');
    const fifth = await player(screen.code);
    await screen.until(() => screen.shell!.game!.teams.flat().includes(fifth.you!), 'on a team');
    expect(screen.shell!.game!.teams.map((t) => t.length).sort()).toEqual([2, 3]);
    people.forEach((p) => p.ui({ a: 'ready' })); // the newcomer is still choosing a name and holds nobody up
    await screen.inPhase('play');
    const sixth = await player(screen.code);
    expect(sixth.shell!.game!.teams.flat()).not.toContain(sixth.you);
    expect(sixth.ctl).toBeNull();
    await screen.inPhase('results');
    expect(screen.player(sixth.you)!.gained).toBe(0);
    expect(screen.player(fifth.you)!.gained).toBeGreaterThan(0);
  });

  it('newcomers start with the points and the place of whoever is last', async () => {
    await start({ sec: 0.3, timings: { results: 30 } });
    const { screen, people } = await gather(4);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('results');
    const last = Math.min(...screen.shell!.players.map((p) => p.score)), place = Math.max(...screen.shell!.players.map((p) => p.rank));
    expect(place).toBeGreaterThan(1);
    const late = await player(screen.code);
    expect(late.me).toMatchObject({ score: last, rank: place, prevRank: place });
  });

  it('newcomers who only watched a game do not drop a place by it', async () => {
    await start({ sec: 1.5 });
    const { screen, people } = await gather(4);
    people.forEach((p) => p.eager());
    screen.run({ a: 'start' });
    await screen.inPhase('play');
    const late = await player(screen.code);
    await late.inPhase('results');
    expect(late.me!.rank).toBeGreaterThan(1);
    expect(late.me!.prevRank).toBe(late.me!.rank);
  });

  it('can be left for good: the bot plays on, and the seat opens up in a full party', async () => {
    await start({ sec: 3 });
    const { screen, people } = await gather(8);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    const refused = await player(screen.code);
    expect(refused.you).toBeNull();
    people[7]!.ui({ a: 'leave' });
    await screen.until(() => !screen.player(people[7]!.you)!.connected, 'gone');
    const next = await player(screen.code);
    expect(next.you).toBe(people[7]!.you);
    expect((await player(screen.code, '', people[7]!.token!)).you).toBeNull(); // the old key no longer fits
  });

  it('can be taken by the TV itself, which stays a TV when it loses the seat', async () => {
    await start();
    const { screen, people } = await gather(1);
    screen.send({ t: 'sit' });
    await screen.until(() => screen.you, 'seated');
    const { you, token } = screen;
    people[0]!.ui({ a: 'kick', pid: you! });
    await screen.until(() => screen.you === null, 'unseated');
    expect(screen.errors).toEqual([]);
    expect(token).toBeTruthy();
    screen.run({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === 2, 'still in charge');
  });

  it('are not taken away by a shared screen in the same browser', async () => {
    await start();
    const { screen, people } = await gather(1);
    screen.vanish();
    const back = await tv(screen.code, people[0]!.token!); // tabs of one browser share the stored key
    expect(back.you).toBeNull();
    expect(people[0]!.errors).toEqual([]);
    const tab = await player(screen.code, '', people[0]!.token!); // a second player tab does take over
    expect(tab.you).toBe(people[0]!.you);
    await people[0]!.closed();
    expect(people[0]!.errors[0]!.code).toBe('tab');
    await sleep(30);
    expect(back.player(tab.you)!.connected).toBe(true); // the old tab closing does not count as leaving
  });
});

describe('the VIP', () => {
  it('is the first to join, alone runs the menus, and keeps the job over a page reload', async () => {
    await start();
    const { screen, people } = await gather(3);
    const [a, b] = people as [Client, Client];
    expect(screen.shell!.vip).toBe(a.you);
    b.ui({ a: 'start' }); b.ui({ a: 'addBot' }); b.ui({ a: 'kick', pid: a.you! }); b.ui({ a: 'settings', patch: { rounds: 20 } });
    await sleep(50);
    expect(screen.shell).toMatchObject({ phase: 'lobby', settings: { rounds: 8 } });
    expect(screen.shell!.players).toHaveLength(3);
    a.vanish();
    await screen.until(() => !screen.player(a.you)!.connected, 'drop');
    expect(screen.shell!.vip).toBe(a.you);
    const again = await player(screen.code, '', a.token!);
    await sleep(300);
    expect(screen.shell!.vip).toBe(again.you);
    again.vanish();
    await screen.until(() => screen.shell!.vip === b.you, 'handed over');
    b.ui({ a: 'leave' });
    await screen.until(() => screen.shell!.vip === people[2]!.you, 'handed over at once');
  });

  it('leaves nothing to the shared screen, except while nobody is there', async () => {
    await start({ timings: { lobbyDrop: 60 } });
    const screen = await tv();
    expect(screen.shell).toMatchObject({ vip: null, unhosted: true });
    screen.ui({ a: 'settings', patch: { rounds: 14 } });
    await screen.until(() => screen.shell!.settings.rounds === 14, 'set up before anybody came');
    const a = await player(screen.code), second = await tv(screen.code);
    expect(screen.shell!.unhosted).toBe(true); // still choosing a hat
    a.ui({ a: 'profile', name: 'Ann', done: true });
    await screen.until(() => !screen.shell!.unhosted, 'a host');
    expect(screen.shell!.vip).toBe(a.you);
    for (const c of [screen, second]) { c.ui({ a: 'settings', patch: { rounds: 5, moreTime: true } }); c.ui({ a: 'addBot' }); c.ui({ a: 'kick', pid: a.you! }); c.ui({ a: 'playGame', id: 'ffa' }); c.ui({ a: 'start' }); c.ui({ a: 'host', pid: a.you! }); }
    await sleep(80);
    expect(screen.shell).toMatchObject({ phase: 'lobby', settings: { rounds: 14, moreTime: false } });
    expect(screen.shell!.players).toHaveLength(1);
    second.ui({ a: 'settings', patch: { calm: true } }); // whoever needs it
    await screen.until(() => screen.shell!.settings.calm, 'a calmer picture');
    a.vanish();
    await screen.until(() => screen.shell!.unhosted, 'nobody left');
    screen.ui({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === 2, 'the screen stands in');
    const again = await player(screen.code, '', a.token!);
    await screen.until(() => !screen.shell!.unhosted, 'back');
    expect(screen.shell!.vip).toBe(again.you);
  });

  it('is whoever came in first, not whoever takes longest over a hat', async () => {
    await start();
    const screen = await tv(), slow = await player(screen.code), quick = await player(screen.code, 'Zoe');
    await screen.until(() => screen.shell!.vip === quick.you && !screen.shell!.unhosted, 'the first one in');
    slow.ui({ a: 'start' });
    slow.ui({ a: 'profile', name: 'Ben', done: true });
    await slow.until(() => slow.me?.entered, 'in as well');
    await sleep(40);
    expect(screen.shell).toMatchObject({ vip: quick.you, phase: 'lobby' });
  });

  it('can make somebody else the host, for good', async () => {
    await start({ timings: { lobbyDrop: 60 } });
    const { screen, people } = await gather(3);
    const [a, b, c] = people as [Client, Client, Client];
    b.ui({ a: 'host', pid: b.you! }); a.ui({ a: 'addBot' });
    await screen.until(() => screen.shell!.players.length === 4, 'a CPU player');
    a.ui({ a: 'host', pid: screen.shell!.players[3]!.id });
    await sleep(40);
    expect(screen.shell!.vip).toBe(a.you);
    a.ui({ a: 'host', pid: c.you! });
    await screen.until(() => screen.shell!.vip === c.you, 'handed on');
    a.ui({ a: 'start' });
    await sleep(40);
    expect(screen.phase).toBe('lobby');
    c.vanish();
    await screen.until(() => screen.shell!.vip !== c.you, 'a stand-in');
    const again = await player(screen.code, '', c.token!);
    await screen.until(() => screen.shell!.vip === again.you, 'back in charge');
    again.ui({ a: 'start' });
    await screen.inPhase('guide');
  });

  it('goes back to the first player when their phone wakes up again', async () => {
    await start({ timings: { lobbyDrop: 60 } });
    const { screen, people } = await gather(3);
    const [a, b, c] = people as [Client, Client, Client];
    a.vanish();
    await screen.until(() => screen.shell!.vip === b.you, 'stand-in');
    const again = await player(screen.code, '', a.token!);
    await screen.until(() => screen.shell!.vip === again.you, 'back in charge', 500);
    again.vanish();
    await screen.until(() => screen.shell!.vip === b.you, 'stand-in again');
    b.vanish();
    await screen.until(() => screen.shell!.vip === c.you, 'next stand-in');
  });

  it('is still the host after sleeping so long that the seat in the lobby was given up', async () => {
    await start();
    const { screen, people } = await gather(3), [a, b, c] = people as [Client, Client, Client];
    a.vanish();
    await screen.until(() => screen.shell!.players.length === 2, 'the first seat is free');
    b.vanish();
    await screen.until(() => screen.shell!.players.length === 1, 'so is the one of the stand-in');
    expect(screen.shell!.vip).toBe(c.you);
    const b2 = await player(screen.code, '', b.token!);
    await screen.until(() => screen.shell!.players.length === 2, 'awake');
    expect(screen.shell!.vip).toBe(c.you);
    const a2 = await player(screen.code, '', a.token!);
    await screen.until(() => screen.shell!.vip === a2.you, 'back in charge');
    // Handed on is handed on, asleep or not.
    a2.vanish();
    await screen.until(() => screen.shell!.players.length === 2, 'asleep again');
    await screen.until(() => screen.shell!.vip === b2.you, 'a stand-in');
    b2.ui({ a: 'host', pid: c.you! });
    await screen.until(() => screen.shell!.vip === c.you, 'handed on');
    await player(screen.code, '', a.token!);
    await screen.until(() => screen.shell!.players.length === 3, 'awake again');
    await sleep(40);
    expect(screen.shell!.vip).toBe(c.you);
  });

  it('hands over at once when leaving in the middle of a party, and can send somebody away', async () => {
    await start({ sec: 3, timings: { vipGrace: 60 } });
    const { screen, people } = await gather(3);
    screen.run({ a: 'start' });
    await screen.inPhase('guide');
    people[0]!.ui({ a: 'leave' });
    await screen.until(() => screen.shell!.vip === people[1]!.you, 'next in line', 500);
    people[1]!.ui({ a: 'kick', pid: people[2]!.you! });
    await people[2]!.closed();
    expect(people[2]!.errors[0]!.code).toBe('kicked');
    await screen.until(() => screen.player(people[2]!.you)!.bot, 'a computer player instead');
    const kicked = screen.player(people[2]!.you)!;
    expect(kicked.bot).toBe(true);
    expect(kicked.name).not.toContain('Ann'); // the name may have been the reason
    const retry = await player(screen.code, '', people[2]!.token!);
    expect(retry.token).not.toBe(people[2]!.token);
  });
});
