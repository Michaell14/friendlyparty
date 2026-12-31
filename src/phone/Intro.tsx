/** How to play, from where you are standing: your side, your job, your buttons. */
import { useContext } from 'preact/hooks';
import { useKeys } from '@/controller/core';
import { audio } from '@/engine/audio';
import { me, shell, ui, vibrate } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Button } from '@/ui/Button';
import { Figure } from '@/ui/Portrait';
import { HintGlyph, Icon } from './icons';
import { Clock, Faces, HasPicture, Motif } from './parts';
import { channel, HIDES_ROLES, listNames, MODE_NAME, plural } from './words';

export function Intro() {
  const game = shell.value!.game, meta = game && gameMeta(game.id);
  return meta ? <Brief game={game} meta={meta} /> : null;
}

function Brief({ game, meta }: { game: NonNullable<ShellState['game']>; meta: GameMeta }) {
  const s = shell.value!, m = me.value!, picture = useContext(HasPicture);
  const secret = HIDES_ROLES.has(meta.id);
  const side = game.teams.findIndex((t) => t.includes(m.id));
  const pick = (ids: string[] = []) => ids.map((id) => s.players.find((p) => p.id === id)).filter((p): p is RoomPlayer => !!p);
  const mates = pick(game.teams[side]).filter((p) => p.id !== m.id), rivals = pick(game.teams.filter((_, i) => i !== side).flat());
  const role = !secret && meta.roles ? (game.solo === m.id ? meta.roles.solo : meta.roles.crew) : null;
  const how = role ? [role.howTo, ...(meta.howTo.length && !role.howTo ? meta.howTo : [])] : meta.howTo;
  const controls = role?.controls ?? meta.controls;
  const waiting = s.players.filter((p) => !p.bot && p.connected && !p.ready);

  const ready = () => { audio.sfx('ready'); vibrate('tick'); ui({ a: 'ready' }); };
  useKeys((code) => { if (code !== 'Enter' || m.ready || side < 0 || !picture) return false; ready(); return true; });

  const sides = secret ? <p>One of you is not like the others.</p>
    : meta.mode === 'coop' ? <p><b>Everyone together.</b> Best helper gets the most points.</p>
    : meta.mode === 'ffa' ? <p><b>Free-for-all.</b> Trust nobody.</p>
    : meta.mode === '1vAll' && game.solo === m.id ? <><p><b>Just you</b> against {plural(rivals.length, 'player')}</p><Faces list={rivals} /></>
    : <><p>With <b>{listNames(mates.map((p) => p.name))}</b><br />against {rivals.length > 2 ? plural(rivals.length, 'player') : listNames(rivals.map((p) => p.name))}</p><Faces list={mates} /></>;

  return (
    <div class="rm-intro" style={{ '--c': meta.color }}>
      <Motif kind="quarters" />
      <div class="rm-head">
        <span class="rm-chip-ch display" aria-hidden="true">{channel(meta)}</span>
        <div><h1 class="display">{meta.title}</h1><p>{MODE_NAME[meta.mode]}{s.finaleRound ? ', double points' : ''}</p></div>
        {waiting.length < 1 ? null : <Clock endsAt={s.endsAt} />}
      </div>
      {side < 0
        ? <section class="rm-card rm-brief"><p class="rm-goal">This one was cast without you. You are in from the next game.</p></section>
        : <>
          <section class="rm-card rm-brief" aria-label="How to play">
            {role && <p class="rm-role display">{game.solo === m.id ? 'You are' : 'You’re with'} {role.name}</p>}
            {how.map((h, i) => <p key={i} class={i ? '' : 'rm-goal'}>{h}</p>)}
          </section>
          <ul class="rm-hints" aria-label="Your controls">{controls.map((c, i) => <li key={i}><HintGlyph icon={c.icon} /><b>{c.label}</b></li>)}</ul>
          <div class="rm-sides">{sides}</div>
        </>}
      <div class="rm-wait"><Figure char={m.char} color={m.color} pose={m.ready ? 'cheer' : 'idle'} mood={m.ready ? 'happy' : 'focus'} /></div>
      <div class="rm-ready">
        {side < 0 ? null : m.ready
          ? <p class="rm-ready-ok" role="status"><Icon name="check" /><span><b class="display">Ready</b>{waiting.length ? `Waiting for ${waiting.length > 3 ? plural(waiting.length, 'player') : listNames(waiting.map((p) => p.name))}` : 'Here we go.'}</span></p>
          : <Button wide size="l" color="yellow" sound={null} onPress={ready}>Ready</Button>}
      </div>
    </div>
  );
}
