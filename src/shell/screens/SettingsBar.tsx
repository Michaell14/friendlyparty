/** Tonight's programme: a list of settings with what they stand at, one page behind each. The person with the crown can do the same on their phone. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { MAX_PLAYERS, MIN_PLAYERS, PACKS, type PackId, type PartySettings, type ShellState } from '@/shared/protocol';
import { LENGTHS, minutes, packOf } from '../lib';
import { Icon, type IconName } from '../parts/icons';
import { SoundPanel } from '../parts/Sound';
import './settings.css';

const PICKS = [
  { id: 'vote', name: 'Everyone votes', blurb: 'Three channels, one vote each' },
  { id: 'shuffle', name: 'Shuffle', blurb: 'The TV picks, nobody argues' },
  { id: 'vip', name: 'Fewest points', blurb: 'Whoever is behind holds the remote' },
] as const;
const SURPRISES = [
  { id: 'off', name: 'Off', blurb: 'Just the games, thank you' },
  { id: 'some', name: 'Some', blurb: 'About every third round' },
  { id: 'lots', name: 'Lots', blurb: 'More rounds with one than without' },
] as const;
const SKILLS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] as const;
const TITLES = { home: 'Settings', length: 'How long?', pick: 'Who picks the channel?', packs: 'What is on tonight?', extra: 'Surprises', cpu: 'CPU players', sound: 'Sound' };
export type Page = keyof typeof TITLES;
const set = (patch: Partial<PartySettings>) => { audio.unlock(); audio.sfx('ui_toggle'); ui({ a: 'settings', patch }); };

export function SettingsPanel({ s, page, go, onClose, onGuide }: { s: ShellState; page: Page; go: (p: Page) => void; onClose: () => void; onGuide: () => void }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<Page>(page);
  const g = s.settings, bots = s.players.filter((p) => p.bot).length, packs = (Object.keys(PACKS) as PackId[]).filter((k) => g.packs[k]);
  const deep = page !== 'home' && page !== 'sound';
  const back = () => { audio.sfx('ui_back'); go('home'); }, close = () => { audio.sfx('ui_close'); onClose(); };

  // Coming back, the focus is on the row one came from.
  useEffect(() => {
    const to = page === 'home' ? box.current?.querySelector<HTMLElement>(`[data-k=${from.current}]`) : null;
    (to ?? box.current?.querySelector<HTMLElement>('.sb-body button, .sb-body input'))?.focus({ preventScroll: true });
    from.current = page;
  }, [page]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.sb-panel, .lb-key')) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (deep) back(); else close(); } };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  }, [deep]);

  const row = (k: Exclude<Page, 'home' | 'sound'> | 'guide', icon: IconName, name: string, value: string) => (
    <button type="button" class="sb-row" data-k={k} onClick={() => { audio.unlock(); audio.sfx('ui_open'); if (k === 'guide') onGuide(); else go(k); }}><Icon name={icon} /><b>{name}</b><i>{value}</i><Icon name="next" class="sb-more" /></button>
  );
  const option = (on: boolean, name: string, blurb: string, fn: () => void) => (
    <button type="button" key={name} role="radio" aria-checked={on} class={`sb-opt${on ? ' is-on' : ''}`} onClick={fn}><u aria-hidden="true">{on && <Icon name="check" />}</u><span><b>{name}</b><i>{blurb}</i></span></button>
  );
  const group = (label: string, options: ComponentChildren) => <div role="radiogroup" aria-label={label}>{options}</div>;

  const body = () => {
    switch (page) {
      case 'home': return <>
        {row('length', 'clock', 'Length', `${g.rounds} games, ${minutes(g)} min`)}
        {row('pick', g.pick === 'shuffle' ? 'shuffle' : g.pick === 'vip' ? 'up' : 'vote', 'Who picks', PICKS.find((p) => p.id === g.pick)!.name)}
        {row('packs', 'packs', 'Games', packs.length === 4 ? 'All kinds' : packs.length === 1 ? `Only ${PACKS[packs[0]!].name}` : packs.map((p) => PACKS[p].name).join(', '))}
        {row('extra', 'gift', 'Surprises', SURPRISES.find((x) => x.id === g.surprises)?.name ?? 'Some')}
        {row('cpu', 'robot', 'CPU players', bots ? `${bots}, ${g.bots}` : s.players.length < MIN_PLAYERS ? `Up to ${MIN_PLAYERS}, ${g.bots}` : 'None')}
        {row('guide', 'guide', 'Channel guide', `All ${GAMES.length} games`)}
        <hr />
        <Toggle on={g.calm} name="Calmer picture" blurb="No shaking, no flashing" onPress={() => set({ calm: !g.calm })} />
        <Toggle on={g.moreTime} name="More time" blurb="For voting, reading and writing" onPress={() => set({ moreTime: !g.moreTime })} />
      </>;
      case 'length': return group('Party length', LENGTHS.map((l) => option(g.rounds === l.rounds, l.name, `${l.rounds} games, about ${minutes(g, l.rounds)} minutes`, () => set({ rounds: l.rounds }))));
      case 'pick': return group('How channels are picked', PICKS.map((p) => option(g.pick === p.id, p.name, p.blurb, () => set({ pick: p.id }))));
      case 'packs': return <>
        {(Object.keys(PACKS) as PackId[]).map((k) => {
          const n = GAMES.filter((x) => packOf(x.category) === k).length, on = g.packs[k];
          return <Toggle key={k} on={on} disabled={on && packs.length === 1} name={PACKS[k].name} blurb={`${PACKS[k].blurb}${n ? `. ${n} games` : ''}`} onPress={() => set({ packs: { ...g.packs, [k]: !on } })} />;
        })}
        <hr />
        <Toggle on={g.family} name="Family filter" blurb="Bleeps rude words in names and answers" onPress={() => set({ family: !g.family })} />
      </>;
      case 'extra': return <>
        {group('Surprises', SURPRISES.map((x) => option(g.surprises === x.id, x.name, x.blurb, () => set({ surprises: x.id }))))}
        <p class="sb-note">Sealed envelopes, secret missions, the odd pirate. They change the points, not the games.</p>
      </>;
      case 'cpu': return <>
        <div class="sb-step">
          <button type="button" aria-label="Remove a CPU player" disabled={!bots} onClick={() => { audio.sfx('ui_tap'); ui({ a: 'removeBot' }); }}><Icon name="minus" /></button>
          <b class="display" aria-live="polite">{bots}</b>
          <button type="button" aria-label="Add a CPU player" disabled={s.players.length >= MAX_PLAYERS} onClick={() => { audio.unlock(); audio.sfx('ui_tap'); ui({ a: 'addBot' }); }}><Icon name="plus" /></button>
        </div>
        <div class="sb-seg" role="radiogroup" aria-label="CPU skill">{SKILLS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={g.bots === id} onClick={() => set({ bots: id })}>{name}</button>)}</div>
        <p class="sb-note">Every game needs {MIN_PLAYERS} players. CPU players take the empty seats up to {MIN_PLAYERS} when you start.</p>
      </>;
      case 'sound': return <div class="sb-sound"><SoundPanel /></div>;
    }
  };
  return (
    <div class="sb-panel card" ref={box} role="dialog" aria-label={TITLES[page]}>
      <header>
        {deep && <button type="button" class="sb-nav" aria-label="Back to all settings" onClick={back}><Icon name="back" /></button>}
        <h2 class="display">{TITLES[page]}</h2>
        <button type="button" class="sb-nav" aria-label="Close" onClick={close}><Icon name="close" /></button>
      </header>
      <div class="sb-body" key={page}>{body()}</div>
    </div>
  );
}

function Toggle({ on, name, blurb, onPress, disabled }: { on: boolean; name: string; blurb: string; onPress: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} class={`sb-opt${on ? ' is-on' : ''}`} disabled={disabled} title={disabled ? 'At least one kind has to stay on' : undefined} onClick={onPress}>
      <span><b>{name}</b><i>{blurb}</i></span><em class="sb-switch" aria-hidden="true"><i /></em>
    </button>
  );
}
