/** Waiting for the show to start. The host gets the producer's desk, everybody else a seat with a view. */
import { signal } from '@preact/signals';
import { isVip, me, shell, ui } from '@/engine/net';
import { MAX_PLAYERS, MIN_PLAYERS, type RoomPlayer } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { sleepy } from './device';
import { Icon } from './icons';
import { Faces, IconKey, Motif, openSheet, press, Reactions, Star, Strap, useReacting, useWatch } from './parts';
import { playersLine, plural, settingsLine } from './words';

export function Lobby({ edit }: { edit: () => void }) { return isVip.value ? <Desk edit={edit} /> : <Seat edit={edit} />; }

/** Easy controls, the side of the stick, a calmer picture, more time: one key in every lobby, because nobody looks for these in a menu. */
const Ease = () => <button type="button" class="rm-setup rm-ease" aria-haspopup="dialog" onClick={() => openSheet('comfort')}><Icon name="comfort" /><small>Comfort</small></button>;

/** A phone set to less motion keeps still by itself (engine/calm.ts). The picture belongs to everybody, so there it is an offer, made once. */
const declined = signal(false);
const still = () => !declined.value && matchMedia('(prefers-reduced-motion: reduce)').matches && !shell.value!.settings.calm;
const StillTv = () => <div class="rm-card rm-still-tv"><p>Less motion on the TV, too?</p><Button size="s" color="green" onPress={() => ui({ a: 'settings', patch: { calm: true } })}>Yes</Button><Button size="s" color="phosphor" onPress={() => { declined.value = true; }}>No</Button></div>;

function Seat({ edit }: { edit: () => void }) {
  const s = shell.value!, m = me.value!, react = useReacting(), watch = useWatch();
  const vip = s.players.find((p) => p.id === s.vip);
  const others = s.players.filter((p) => p.id !== m.id);
  return (
    <div class="rm-lobby rm-seat">
      <Motif kind="rings" />
      <h1 class="sr">Lobby</h1>
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react ? 'cheer' : 'idle'} mood={react ? 'love' : 'happy'} />
        <IconKey icon="edit" label="Change name or character" class="rm-stage-x" onPress={edit} />
        <Ease />
        <div class="rm-stage-strap"><Strap top="You’re in" bottom={watch.eyes} /></div>
      </section>
      <section class="rm-card rm-here">
        {others.length > 0 && <Faces list={others} />}
        <p aria-live="polite">{others.length ? <><b>{plural(others.length, 'other')}</b> here. </> : 'You are the first one here. '}{vip?.entered ? <><b>{vip.name}</b> is the host and starts the show.</> : 'Waiting for a host.'}<Sleepy /></p>
      </section>
      {still() ? <StillTv /> : <Reactions />}
    </div>
  );
}

/** Says beforehand what a dark screen means, on phones that cannot be kept awake. */
const Sleepy = () => (sleepy.value ? <small class="rm-sleepy">If this screen falls asleep, just wake it up. Your seat is safe.</small> : null);

/** One of the eight chairs on the producer's desk. */
function Chair({ p, open }: { p?: RoomPlayer; open?: boolean }) {
  if (!p) return open
    ? <button type="button" class="rm-chair is-add" onClick={press(() => ui({ a: 'addBot' }), 'join')}><Icon name="plus" /><b>CPU</b></button>
    : <span class="rm-chair is-empty" aria-hidden="true" />;
  const mine = p.id === me.value!.id;
  const label = `${p.name || 'Choosing'}${mine ? ', you' : ''}${p.bot ? ', computer player' : ''}${p.connected ? '' : ', disconnected'}`;
  const inside = <><span class="rm-chair-face"><Bust char={p.char} color={p.color} /></span><b>{p.name || 'Choosing'}</b><Shape shape={p.shape} class="rm-chair-shape" />{p.bot && <i class="rm-chair-tag">CPU</i>}{!p.connected && <i class="rm-chair-tag is-gone">Away</i>}</>;
  const cls = `rm-chair${p.entered ? '' : ' is-choosing'}${p.connected ? '' : ' is-away'}`;
  return mine
    ? <span class={cls} style={{ '--p': p.color }}>{inside}</span>
    : <button type="button" class={cls} style={{ '--p': p.color }} aria-label={`${label}. ${p.bot ? 'Remove' : 'Remove or make host'}`} onClick={() => openSheet({ player: p.id })}>{inside}</button>;
}

function Desk({ edit }: { edit: () => void }) {
  const s = shell.value!, list = s.players;
  const humans = list.filter((p) => !p.bot), bots = list.length - humans.length;
  const slow = humans.filter((p) => !p.entered), fill = Math.max(0, MIN_PLAYERS - list.length);
  const hint = slow.length ? slow.length === 1 ? `${slow[0]!.name || 'Someone'} is still choosing` : `${slow.length} players are still choosing` : fill ? `${plural(fill, 'CPU player')} will join in` : playersLine(humans.length, bots);
  return (
    <div class="rm-desk">
      <Motif kind="quarters" />
      <div class="rm-desk-head"><h1 class="display">You are the host</h1><IconKey icon="edit" label="Change name or character" onPress={edit} /></div>
      <div class="rm-chairs" role="group" aria-label={`Players, ${list.length} of ${MAX_PLAYERS}`}>
        {Array.from({ length: MAX_PLAYERS }, (_, i) => <Chair key={list[i]?.id ?? `empty${i}`} p={list[i]} open={i === list.length} />)}
      </div>
      <div class="rm-setups"><button type="button" class="rm-setup" onClick={() => openSheet('settings')}><Icon name="gear" /><span><small>Tonight’s schedule</small><b>{settingsLine(s.settings)}</b></span></button><Ease /></div>
      {still() ? <StillTv /> : <Reactions row />}
      <div class="rm-start"><Button wide size="l" color="yellow" sound="ui_confirm" onPress={() => ui({ a: 'start' })}><span class="rm-start-in">Start the show<small>{hint}</small></span></Button></div>
      <Sleepy />
    </div>
  );
}
