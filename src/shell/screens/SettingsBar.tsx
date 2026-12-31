/** Tonight's programme: the party settings, one chip each. The person with the crown can do the same on their phone. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { MAX_PLAYERS, MIN_PLAYERS, PACKS, type PackId, type PartySettings, type ShellState } from '@/shared/protocol';
import { canFull, isFull, toggleFull } from '../device';
import { LENGTHS, minutes, packOf } from '../lib';
import { Icon, type IconName } from '../parts/icons';
import { SoundPanel, muted } from '../parts/Sound';
import './settings.css';

const PICKS = [
  { id: 'vote', name: 'Everyone votes', blurb: 'Three channels, one vote each' },
  { id: 'shuffle', name: 'Shuffle', blurb: 'The TV picks, nobody argues' },
  { id: 'vip', name: 'Last place picks', blurb: 'A small comfort for a hard night' },
] as const;
const SKILLS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] as const;
const set = (patch: Partial<PartySettings>) => { audio.unlock(); audio.sfx('ui_toggle'); ui({ a: 'settings', patch }); };

type Key = 'length' | 'pick' | 'packs' | 'cpu' | 'sound';

export function SettingsBar({ s, onGuide }: { s: ShellState; onGuide: () => void }) {
  const [open, setOpen] = useState<Key | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const g = s.settings, bots = s.players.filter((p) => p.bot).length, packs = (Object.keys(PACKS) as PackId[]).filter((k) => g.packs[k]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); box.current?.querySelector<HTMLElement>(`[data-k=${open}]`)?.focus(); } };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  }, [open]);

  const length = LENGTHS.find((l) => l.rounds === g.rounds);
  const chip = (k: Key, icon: IconName, label: string, value: string, panel: ComponentChildren) => (
    <div class="sb-item">
      <button type="button" class={`sb-chip${open === k ? ' is-open' : ''}`} data-k={k} aria-expanded={open === k} onClick={() => { audio.unlock(); audio.sfx(open === k ? 'ui_close' : 'ui_open'); setOpen(open === k ? null : k); }}>
        <Icon name={icon} /><span><i>{label}</i><b>{value}</b></span>
      </button>
      {open === k && <div class="sb-panel card" role="group" aria-label={label}>{panel}</div>}
    </div>
  );
  const option = (on: boolean, name: string, blurb: string, fn: () => void, extra?: ComponentChildren) => (
    <button type="button" key={name} role="radio" aria-checked={on} class={`sb-opt${on ? ' is-on' : ''}`} onClick={fn}><u aria-hidden="true">{on && <Icon name="check" />}</u><span><b>{name}</b><i>{blurb}</i></span>{extra}</button>
  );

  return (
    <div class="sb in" style={{ '--i': 7 }} ref={box} role="toolbar" aria-label="Party settings">
      {chip('length', 'clock', length ? `${g.rounds} games` : 'Length', `${length?.name ?? `${g.rounds} games`}`, <>
        <h3 class="display">How long?</h3>
        <div role="radiogroup" aria-label="Party length">
          {LENGTHS.map((l) => option(g.rounds === l.rounds, l.name, `${l.rounds} games, about ${minutes(g, l.rounds)} minutes`, () => set({ rounds: l.rounds })))}
        </div>
      </>)}
      {chip('pick', g.pick === 'shuffle' ? 'shuffle' : g.pick === 'vip' ? 'up' : 'vote', 'Channels', g.pick === 'vote' ? 'By vote' : g.pick === 'shuffle' ? 'Shuffled' : 'Last picks', <>
        <h3 class="display">Who picks the channel?</h3>
        <div role="radiogroup" aria-label="How channels are picked">{PICKS.map((p) => option(g.pick === p.id, p.name, p.blurb, () => set({ pick: p.id })))}</div>
      </>)}
      {chip('packs', 'packs', 'Packs', packs.length === 4 ? 'All on' : packs.length === 1 ? PACKS[packs[0]!].name : `${packs.length} of 4`, <>
        <h3 class="display">What is on tonight?</h3>
        {(Object.keys(PACKS) as PackId[]).map((k) => {
          const n = GAMES.filter((x) => packOf(x.category) === k).length, on = g.packs[k];
          return <Toggle key={k} on={on} disabled={on && packs.length === 1} name={PACKS[k].name} blurb={`${PACKS[k].blurb}${n ? `. ${n} channels` : ''}`} onPress={() => set({ packs: { ...g.packs, [k]: !on } })} />;
        })}
        <hr />
        <Toggle on={g.family} name="Family filter" blurb="Bleeps rude words in names and answers" onPress={() => set({ family: !g.family })} />
      </>)}
      {chip('cpu', 'robot', bots ? `${bots} CPU` : 'CPU', g.bots[0]!.toUpperCase() + g.bots.slice(1), <>
        <h3 class="display">CPU players</h3>
        <div class="sb-step">
          <button type="button" aria-label="Remove a CPU player" disabled={!bots} onClick={() => { audio.sfx('ui_tap'); ui({ a: 'removeBot' }); }}><Icon name="minus" /></button>
          <b class="display" aria-live="polite">{bots}</b>
          <button type="button" aria-label="Add a CPU player" disabled={s.players.length >= MAX_PLAYERS} onClick={() => { audio.unlock(); audio.sfx('ui_tap'); ui({ a: 'addBot' }); }}><Icon name="plus" /></button>
        </div>
        <div class="sb-seg" role="radiogroup" aria-label="CPU skill">{SKILLS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={g.bots === id} onClick={() => set({ bots: id })}>{name}</button>)}</div>
        <p class="sb-note">Every game needs {MIN_PLAYERS} players. Empty seats up to {MIN_PLAYERS} are filled with CPU players when you start.</p>
      </>)}
      <button type="button" class="sb-chip" onClick={() => { setOpen(null); onGuide(); }}><Icon name="guide" /><span><i>{GAMES.length} games</i><b>Channel guide</b></span></button>
      <div class="sb-item">
        <button type="button" class={`sb-chip sb-icon${open === 'sound' ? ' is-open' : ''}`} data-k="sound" aria-label="Sound" aria-expanded={open === 'sound'} onClick={() => { audio.unlock(); audio.sfx('ui_open'); setOpen(open === 'sound' ? null : 'sound'); }}><Icon name={muted.value ? 'mute' : 'sound'} /></button>
        {open === 'sound' && <div class="sb-panel sb-sound card" role="group" aria-label="Sound"><h3 class="display">Sound</h3><SoundPanel /></div>}
      </div>
      {canFull && <button type="button" class="sb-chip sb-icon" aria-label={isFull.value ? 'Exit full screen' : 'Full screen'} title="Full screen (F)" onClick={() => { audio.sfx('ui_tap'); toggleFull(); }}><Icon name={isFull.value ? 'exitfull' : 'full'} /></button>}
    </div>
  );
}

function Toggle({ on, name, blurb, onPress, disabled }: { on: boolean; name: string; blurb: string; onPress: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} class={`sb-opt${on ? ' is-on' : ''}`} disabled={disabled} title={disabled ? 'At least one pack has to stay on' : undefined} onClick={onPress}>
      <span><b>{name}</b><i>{blurb}</i></span><em class="sb-switch" aria-hidden="true"><i /></em>
    </button>
  );
}
