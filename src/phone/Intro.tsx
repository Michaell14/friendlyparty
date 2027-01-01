/**
 * While the rules are on the TV, the phone already is the remote of the coming game: everybody tries it out until all are ready (the bar with
 * Ready is in parts.tsx). Here is what it shows when there is nothing to press: what this is about, in words.
 */
import { Suspense } from 'preact/compat';
import { useContext, useLayoutEffect } from 'preact/hooks';
import { fits } from '@/controller/words';
import { hasKeys } from '@/engine/device';
import { controller, me, shell } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { practising, roleOf } from '@/shared/intro';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Pirate } from './late';
import { Faces, HasPicture, trying } from './parts';
import { EyesUp, Play } from './Play';
import { listNames, plural } from './words';

export function Intro() {
  const s = shell.value!, m = me.value!, game = s.game, meta = game && gameMeta(game.id), picture = useContext(HasPicture);
  const mine = !!meta && practising(s, m.id), part = mine ? roleOf(meta, game!, m.id)?.name : undefined;
  useLayoutEffect(() => { if (mine) trying.value = { run: game!.run, role: part, secret: meta.secretRoles }; }, [mine, game?.run, part]);
  if (!meta) return null;
  // Pirates tell you whose side you are on and nothing else. Whatever game it is stays off this phone, and so does the news that somebody has a secret.
  if (s.twist?.k === 'pirate') return <Suspense fallback={null}><Pirate>{!meta.secretRoles && <div class="rm-sides"><Sides game={game} meta={meta} /></div>}</Pirate></Suspense>;
  if (!mine) return <EyesUp title={meta.title} sub="You are in from the next game" />;
  const role = roleOf(meta, game, m.id), rule = fits(role?.howTo ?? meta.howTo[0] ?? '', { keys: hasKeys(), picture }, (role?.controls ?? meta.controls).every((c) => c.icon !== 'choose'));
  if (controller.value.spec) return <><h1 class="sr">Practice: {meta.title}. {rule}</h1><Play /></>;
  return <EyesUp title={meta.title} sub={rule} />;
}

/** Who is with whom, seen from here. Somebody who came after the casting is on no side. */
function Sides({ game, meta }: { game: NonNullable<ShellState['game']>; meta: GameMeta }) {
  const s = shell.value!, m = me.value!, side = game.teams.findIndex((t) => t.includes(m.id));
  const pick = (ids: string[] = []) => ids.map((id) => s.players.find((p) => p.id === id)).filter((p): p is RoomPlayer => !!p);
  const mates = pick(game.teams[side]).filter((p) => p.id !== m.id), rivals = pick(game.teams.filter((_, i) => i !== side).flat());
  return side < 0 ? <p>This one was cast without you. You are in from the next game.</p>
    : meta.mode === 'coop' ? <p><b>Everyone together.</b> Best helper gets the most points.</p>
    : meta.mode === 'ffa' ? <p><b>Free-for-all.</b> Trust nobody.</p>
    : !mates.length ? <><p><b>Just you</b> against {plural(rivals.length, 'player')}</p><Faces list={rivals} /></>
    : <><p>With <b>{mates.length > 3 ? plural(mates.length, 'other') : listNames(mates.map((p) => p.name))}</b><br />against {rivals.length > 2 ? plural(rivals.length, 'player') : listNames(rivals.map((p) => p.name))}</p><Faces list={mates} /></>;
}
