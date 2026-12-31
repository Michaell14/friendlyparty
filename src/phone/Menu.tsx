/** Sheets that can cover any screen: menu, leave, end the party, a player's card, party settings. */
import { useState } from 'preact/hooks';
import { isVip, leaveParty, me, setView, shell, ui, you } from '@/engine/net';
import { navigate, route, showPicture } from '@/route';
import { PACKS, type PackId, type PartySettings } from '@/shared/protocol';
import { LENGTHS, minutes } from '@/shell/season';
import { Button } from '@/ui/Button';
import { buzzOn, canBuzz, canFull, isFull, setBuzz, setFull, setPicture, setSound, soundOn } from './device';
import { Icon, type IconName } from './icons';
import { closeSheet, openSheet, press, Sheet, sheet, Who } from './parts';
import { plural } from './words';

const Row = ({ icon, label, sub, onPress, danger }: { icon: IconName; label: string; sub?: string; onPress: () => void; danger?: boolean }) => (
  <button type="button" class={`rm-row${danger ? ' is-danger' : ''}`} onClick={press(onPress)}><Icon name={icon} /><span><b>{label}</b>{sub && <small>{sub}</small>}</span></button>
);

export const Switch = ({ icon, label, sub, on, set }: { icon?: IconName; label: string; sub?: string; on: boolean; set: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} class="rm-row" onClick={press(() => set(!on), 'ui_toggle')}>
    {icon && <Icon name={icon} />}<span><b>{label}</b>{sub && <small>{sub}</small>}</span><i class={`rm-switch${on ? ' is-on' : ''}`} aria-hidden="true"><i /></i>
  </button>
);

/** One choice out of a few, as a row of keys. */
export function Pick<T extends string | number>({ label, value, options, set }: { label: string; value: T; options: { v: T; name: string; sub?: string }[]; set: (v: T) => void }) {
  return (
    <div class="rm-pick" role="radiogroup" aria-label={label}>
      <p>{label}</p>
      <div>{options.map((o) => <button type="button" role="radio" aria-checked={o.v === value} key={o.v} onClick={press(() => set(o.v), 'ui_toggle')}><b>{o.name}</b>{o.sub && <small>{o.sub}</small>}</button>)}</div>
    </div>
  );
}

/** Whether giving up the seat keeps this screen in the party (the computer that hosts it). */
const isHostScreen = () => route.value.page === 'tv';
export function leave() {
  sheet.value = null;
  if (isHostScreen()) { ui({ a: 'leave' }); you.value = null; setView(true); return; }
  leaveParty();
  navigate('/', true);
}

function MenuSheet() {
  const s = shell.value, vip = isVip.value;
  const code = s?.code ?? '';
  const [shared, setShared] = useState(false);
  const invite = async () => {
    const url = `${location.origin}/${code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Friendly Party', text: `Join my party. The code is ${code}.`, url });
      else { await navigator.clipboard.writeText(url); setShared(true); }
    } catch { /* closed the share sheet, or no clipboard: the code is on screen anyway */ }
  };
  const skip = s?.phase === 'intro' ? 'Skip instructions' : s?.phase === 'guide' ? 'Stop voting now' : 'Skip ahead';
  const then = (fn: () => void) => () => { closeSheet(); fn(); };
  return (
    <Sheet title="Menu">
      {vip && s && s.phase !== 'lobby' && s.phase !== 'finale' && (
        <div class="rm-rows">
          {s.paused ? <Row icon="play" label="Carry on" onPress={then(() => ui({ a: 'resume' }))} /> : <Row icon="pause" label="Pause the party" onPress={then(() => ui({ a: 'pause' }))} />}
          {s.phase !== 'play' && !s.paused && <Row icon="skip" label={skip} onPress={then(() => ui({ a: 'skip' }))} />}
          {s.phase === 'play' && <Row icon="swap" label="Drop this game" sub="No points. Back to the guide." onPress={then(() => ui({ a: 'quitGame' }))} />}
          <Row icon="end" label="End the party" sub="Straight to the final scores." onPress={() => openSheet('end')} />
        </div>
      )}
      {vip && s?.phase === 'finale' && <div class="rm-rows"><Row icon="swap" label="Back to the lobby" sub="Change characters or the schedule." onPress={then(() => ui({ a: 'again' }))} /></div>}
      <div class="rm-rows">
        <Switch icon={soundOn.value ? 'sound' : 'mute'} label="Sound" on={soundOn.value} set={setSound} />
        {canBuzz && <Switch icon="buzz" label="Vibration" on={buzzOn.value} set={setBuzz} />}
        {!isHostScreen() && <Switch icon="tv" label="TV picture here" sub="For playing without the big screen." on={showPicture.value} set={(on) => { closeSheet(); setPicture(on); }} />}
        {canFull && <Switch icon="full" label="Full screen" on={isFull.value} set={setFull} />}
      </div>
      <div class="rm-rows">
        {code && <Row icon="share" label={`Invite with ${code}`} sub={shared ? 'Link copied.' : 'Send the link to a friend.'} onPress={() => void invite()} />}
        <Row icon="leave" label={isHostScreen() ? 'Give up my seat' : 'Leave the party'} danger onPress={() => openSheet('leave')} />
      </div>
    </Sheet>
  );
}

function LeaveSheet() {
  const s = shell.value, host = isHostScreen();
  return (
    <Sheet title={host ? 'Give up your seat?' : 'Leave the party?'}>
      <p class="rm-sheet-text">{s?.phase === 'lobby' || !s ? 'You can come back with the code.' : 'The computer plays on for you until you come back.'}</p>
      <div class="rm-two"><Button color="phosphor" sound="ui_back" onPress={closeSheet}>Stay</Button><Button color="red" sound="ui_back" onPress={leave}>{host ? 'Give it up' : 'Leave'}</Button></div>
    </Sheet>
  );
}

const EndSheet = () => (
  <Sheet title="End the party?">
    <p class="rm-sheet-text">Everyone goes to the final scores as they stand now.</p>
    <div class="rm-two"><Button color="phosphor" sound="ui_back" onPress={closeSheet}>Keep going</Button><Button color="red" onPress={() => { closeSheet(); ui({ a: 'endParty' }); }}>End it</Button></div>
  </Sheet>
);

function PlayerSheet({ pid }: { pid: string }) {
  const p = shell.value?.players.find((x) => x.id === pid);
  if (!p || pid === me.value?.id) return null;
  return (
    <Sheet title={`Remove ${p.name || 'this player'}?`}>
      <div class="rm-sheet-who"><Who p={p} /></div>
      <p class="rm-sheet-text">{p.bot ? 'A computer player. It will not take it personally.' : 'They can join again with the code.'}</p>
      <div class="rm-two"><Button color="phosphor" sound="ui_back" onPress={closeSheet}>Keep</Button><Button color="red" sound="ui_back" onPress={() => { closeSheet(); ui({ a: 'kick', pid }); }}>Remove</Button></div>
    </Sheet>
  );
}

const PICKS: { v: PartySettings['pick']; name: string }[] = [{ v: 'vote', name: 'Everyone votes' }, { v: 'shuffle', name: 'Surprise us' }, { v: 'vip', name: 'Last place picks' }];
export const settingsLine = (s: PartySettings) => `${s.rounds} games, ${PICKS.find((p) => p.v === s.pick)!.name.toLowerCase()}`;

function SettingsSheet() {
  const set = shell.value!.settings;
  const patch = (p: Partial<PartySettings>) => ui({ a: 'settings', patch: p });
  const lengths = LENGTHS.some((l) => l.rounds === set.rounds) ? [...LENGTHS] : [...LENGTHS, { rounds: set.rounds, name: 'Custom' }].sort((a, b) => a.rounds - b.rounds);
  const packs = Object.keys(PACKS) as PackId[], only = packs.filter((p) => set.packs[p]).length === 1;
  return (
    <Sheet title="Tonight’s schedule">
      <Pick label={`Length, about ${minutes(set)} minutes`} value={set.rounds} options={lengths.map((l) => ({ v: l.rounds, name: String(l.rounds), sub: l.name }))} set={(rounds) => patch({ rounds })} />
      <Pick label="Who picks the games" value={set.pick} options={PICKS} set={(pick) => patch({ pick })} />
      <div class="rm-pick rm-packs" role="group" aria-label="Kinds of games">
        <p>Kinds of games</p>
        <div>{packs.map((p) => (
          <button type="button" role="checkbox" key={p} aria-checked={set.packs[p]} disabled={only && set.packs[p]} onClick={press(() => patch({ packs: { ...set.packs, [p]: !set.packs[p] } }), 'ui_toggle')}>
            <span><b>{PACKS[p].name}</b><small>{PACKS[p].blurb}</small></span>{set.packs[p] && <Icon name="check" />}
          </button>
        ))}</div>
      </div>
      <Pick label="Computer players" value={set.bots} options={[{ v: 'easy', name: 'Gentle' }, { v: 'normal', name: 'Fair' }, { v: 'hard', name: 'Ruthless' }]} set={(bots) => patch({ bots })} />
      <div class="rm-rows"><Switch label="Family filter" sub="Keeps rude words off the TV." on={set.family} set={(family) => patch({ family })} /></div>
      <Button wide color="green" sound="ui_confirm" onPress={closeSheet}>Looks good</Button>
    </Sheet>
  );
}

export function Sheets() {
  const which = sheet.value;
  if (!which) return null;
  if (typeof which === 'object') return isVip.value ? <PlayerSheet pid={which.player} key={which.player} /> : null;
  if (which === 'settings') return isVip.value && shell.value?.phase === 'lobby' ? <SettingsSheet /> : null;
  if (which === 'leave') return <LeaveSheet key="leave" />;
  if (which === 'end') return <EndSheet key="end" />;
  return <MenuSheet key="menu" />;
}
export const playersLine = (humans: number, bots: number) => `${plural(humans, 'player')}${bots ? ` and ${bots} CPU` : ''}`;
