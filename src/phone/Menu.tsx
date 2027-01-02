/** Sheets that can cover any screen: menu, leave, end the party, a player's card, party settings. */
import { Suspense } from 'preact/compat';
import { useContext, useEffect, useState } from 'preact/hooks';
import { easy, leftHanded, setEasy, setLeftHanded } from '@/controller/comfort';
import { isVip, leaveParty, me, note, setView, shell, ui, you } from '@/engine/net';
import { navigate, route, showPicture } from '@/route';
import { load } from '@/screen';
import { PACKS, type PackId, type PartySettings } from '@/shared/protocol';
import { boss } from '@/shell/boss';
import { LENGTHS, minutes } from '@/shell/season';
import { Button } from '@/ui/Button';
import { AlbumSheet } from './AlbumKey';
import { GAMES } from '@/games/registry';
import { buzzOn, canBuzz, canFull, isFull, setBuzz, setFull, setPicture, setSound, soundOn } from './device';
import { Icon, type IconName } from './icons';
import { closeSheet, MenuExtra, openSheet, press, Sheet, sheet, Who } from './parts';
import { PICKS } from './words';

const Row = ({ icon, label, sub, onPress, danger }: { icon: IconName; label: string; sub?: string; onPress: () => void; danger?: boolean }) => (
  <button type="button" class={`rm-row${danger ? ' is-danger' : ''}`} onClick={press(onPress)}><Icon name={icon} /><span><b>{label}</b>{sub && <small>{sub}</small>}</span></button>
);

const Switch = ({ icon, label, sub, on, set }: { icon?: IconName; label: string; sub?: string; on: boolean; set: (on: boolean) => void }) => (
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

/** For whoever needs a quieter picture or a slower clock. Allowed at any time, because people notice in the middle of a game. */
function PartyComfort() {
  const set = shell.value!.settings, patch = (p: Partial<PartySettings>) => ui({ a: 'settings', patch: p });
  return <>
    <Switch label="Calmer picture" sub="No shaking, no flashing. For everybody." on={set.calm} set={(calm) => patch({ calm })} />
    <Switch label="More time" sub="For voting, reading and writing." on={set.moreTime} set={(moreTime) => patch({ moreTime })} />
  </>;
}

/** A phone held sideways: where the stick is, and where the keys. */
const Sides = ({ left }: { left: boolean }) => {
  const go = (x: number) => ({ transform: `translateX(${left ? x : 0}px)`, transition: 'transform 220ms var(--out)' });
  return (
    <svg viewBox="0 0 200 92" width="200" height="92" style={{ display: 'block', margin: '0 auto', maxWidth: '70%' }} stroke="var(--ink)" stroke-width="4" aria-hidden="true">
      <rect x="2" y="2" width="196" height="88" rx="16" fill="var(--blue)" />
      <g style={go(100)}><circle cx="50" cy="46" r="25" fill="none" /><circle cx="50" cy="46" r="11" fill="var(--phosphor)" /></g>
      <g style={go(-100)}><circle cx="150" cy="46" r="25" fill="var(--yellow)" /></g>
    </svg>
  );
};
/** How this player likes to hold things. Remembered on this device, and nobody else is told. */
function ComfortSheet() {
  const touch = matchMedia('(pointer: coarse)').matches, s = shell.value, vip = s?.players.find((p) => p.id === s.vip);
  return (
    <Sheet title="Comfort">
      {touch && <Sides left={leftHanded.value} />}
      <div class="rm-rows">
        {touch && <Switch label="Stick on the right" sub="Your keys move to the left." on={leftHanded.value} set={setLeftHanded} />}
        <Switch label="Easy controls" sub="Press once. No holding, hammering, dragging or shaking." on={easy.value} set={setEasy} />
      </div>
      {s && (boss.value ? <div class="rm-rows"><PartyComfort /></div>
        : <>
          {!s.settings.calm && <div class="rm-rows"><Switch label="Calmer picture" sub="No shaking, no flashing. For everybody." on={false} set={() => ui({ a: 'settings', patch: { calm: true } })} /></div>}
          <p class="rm-sheet-text">{s.settings.calm && 'The picture is calmer for everybody now. '}{vip?.name || 'The host'} can also give everybody more time{s.settings.moreTime && ' (on)'}{s.settings.calm && ', or switch both off again'}.</p>
        </>)}
      <Button wide color="green" sound="ui_confirm" onPress={closeSheet}>Done</Button>
    </Sheet>
  );
}

/** Whether giving up the seat keeps this screen in the party (the computer that hosts it). */
const isHostScreen = () => route.value.page === 'tv';
function leave() {
  sheet.value = null;
  if (isHostScreen()) { ui({ a: 'leave' }); you.value = null; setView(true); return; }
  leaveParty();
  navigate('/', true);
}

function MenuSheet() {
  const s = shell.value, vip = boss.value, extra = useContext(MenuExtra);
  const code = s?.code ?? '';
  const [shared, setShared] = useState(false);
  const invite = async () => {
    const url = `${location.origin}/${code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Friendly Party', text: `Join my party. The code is ${code}.`, url });
      else { await navigator.clipboard.writeText(url); setShared(true); }
    } catch { /* closed the share sheet, or no clipboard: the code is on screen anyway */ }
  };
  const skip = s?.phase === 'intro' && s.twist?.k !== 'pirate' ? (s.practice ? 'Start the game now' : 'Skip ahead') : s?.phase === 'guide' ? 'Stop voting now' : 'Skip ahead';
  const then = (fn: () => void) => () => { closeSheet(); fn(); };
  return (
    <Sheet title="Menu" key="menu">
      {vip && s && s.phase !== 'lobby' && s.phase !== 'finale' && (
        <div class="rm-rows">
          {s.paused ? <Row icon="play" label="Carry on" onPress={then(() => ui({ a: 'resume' }))} /> : <Row icon="pause" label="Pause the party" onPress={then(() => ui({ a: 'pause' }))} />}
          {s.phase !== 'play' && !s.paused && <Row icon="skip" label={skip} onPress={then(() => ui({ a: 'skip' }))} />}
          {s.phase === 'play' && <Row icon="swap" label={s.rounds <= 1 ? 'Stop this game' : 'Skip this game'} sub={s.rounds <= 1 ? 'Back to the lobby.' : 'Nobody gets points.'} onPress={then(() => ui({ a: 'quitGame' }))} />}
          <Row icon="end" label="End the party" sub="Straight to the final scores." onPress={() => openSheet('end')} />
        </div>
      )}
      {vip && s?.phase === 'finale' && <div class="rm-rows"><Row icon="swap" label="Back to the lobby" sub="Change characters or the schedule." onPress={then(() => ui({ a: 'again' }))} /></div>}
      <div class="rm-rows">
        <Row icon="comfort" label="Comfort" sub={vip && s ? 'Easy controls, more time, calmer picture.' : matchMedia('(pointer: coarse)').matches ? 'Easy controls, stick on the right.' : 'Easy controls.'} onPress={() => { sheet.value = 'comfort'; }} />
        <Switch icon={soundOn.value ? 'sound' : 'mute'} label="Sound" on={soundOn.value} set={setSound} />
        {extra}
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
  const p = shell.value?.players.find((x) => x.id === pid), next = !!p && !p.bot && p.entered && p.connected;
  if (!p || pid === me.value?.id) return <Gone />;
  return (
    <Sheet title={p.name || 'New player'}>
      <div class="rm-sheet-who"><Who p={p} /></div>
      {next && <div class="rm-rows"><Row icon="crown" label="Make host" sub="They run the party instead of you." onPress={() => { closeSheet(); ui({ a: 'host', pid }); }} /></div>}
      <p class="rm-sheet-text">{p.bot ? 'A CPU player. It will not take it personally.' : 'Take them out of the party? They can join again with the code.'}</p>
      <div class="rm-two"><Button color="phosphor" sound="ui_back" onPress={closeSheet}>Keep</Button><Button color="red" sound="ui_back" onPress={() => { closeSheet(); ui({ a: 'kick', pid }); }}>Remove</Button></div>
    </Sheet>
  );
}

// With the pictures of all games, so it comes when somebody asks for it.
const games = () => import('./Games');
const { Screen: GamesSheet } = load('games', () => games().then((m) => ({ default: m.Games })));
const SURPRISES = { off: 'none at all', some: 'about every third game', lots: 'more often than not' } as const;

function SettingsSheet() {
  const set = shell.value!.settings, [failed, setFailed] = useState(false);
  const patch = (p: Partial<PartySettings>) => ui({ a: 'settings', patch: p });
  const browse = () => { setFailed(false); games().then(() => { if (sheet.peek() === 'settings') openSheet('games'); }, () => setFailed(true)); };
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
      <div class="rm-rows"><Row icon="guide" label="Just one game" sub={failed ? 'That did not load. Try again.' : `Any of the ${GAMES.length}, right away.`} onPress={browse} /></div>
      <Pick label={`Surprises, ${SURPRISES[set.surprises]}`} value={set.surprises} options={[{ v: 'off', name: 'Off' }, { v: 'some', name: 'Some' }, { v: 'lots', name: 'Lots' }]} set={(surprises) => patch({ surprises })} />
      <Pick label="CPU players" value={set.bots} options={[{ v: 'easy', name: 'Easy' }, { v: 'normal', name: 'Normal' }, { v: 'hard', name: 'Hard' }]} set={(bots) => patch({ bots })} />
      <div class="rm-rows"><Switch label="Family filter" sub="Keeps rude words off the TV." on={set.family} set={(family) => patch({ family })} /><PartyComfort /></div>
      <Button wide color="green" sound="ui_confirm" onPress={closeSheet}>Looks good</Button>
    </Sheet>
  );
}

/** Read once behind your hand, and closed again. */
function MissionSheet() {
  const job = note.value.mission, hide = () => { if (document.hidden) closeSheet(); };
  // A phone that is put away or handed round shows nothing.
  useEffect(() => { document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, []);
  if (!job) return <Gone />;
  return (
    <Sheet title="Secret mission">
      <div class="rm-job"><p><b class="display">{job.title}</b>{job.text}</p><i class="display">+{job.points}</i></div>
      <Button wide color="yellow" onPress={closeSheet}>Got it</Button>
    </Sheet>
  );
}

/** What was open has lost its reason: that player has left, or somebody else runs the menus now. An open sheet locks the remote below it, so one that shows nothing has to close. */
function Gone() {
  useEffect(() => { sheet.value = null; });
  return null;
}

export function Sheets() {
  const which = sheet.value, desk = isVip.value && shell.value?.phase === 'lobby';
  if (!which) return null;
  if (typeof which === 'object') return isVip.value ? <PlayerSheet pid={which.player} key={which.player} /> : <Gone />;
  if (which === 'settings') return desk ? <SettingsSheet /> : <Gone />;
  if (which === 'games') return desk ? <Suspense fallback={null}><GamesSheet key="games" /></Suspense> : <Gone />;
  if (which === 'album') return shell.value?.phase === 'finale' ? <Suspense fallback={null}><AlbumSheet key="album" /></Suspense> : <Gone />;
  if (which === 'mission') return <MissionSheet key="mission" />;
  if (which === 'comfort') return <ComfortSheet key="comfort" />;
  if (which === 'leave') return <LeaveSheet key="leave" />;
  if (which === 'end') return boss.value ? <EndSheet key="end" /> : <Gone />;
  return <MenuSheet key="menu" />;
}
