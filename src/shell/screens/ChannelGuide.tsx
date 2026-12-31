/** Browse every minigame, read the rules, play one right away without starting a party. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { PACKS, type PackId, type ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Button } from '@/ui/Button';
import { CATEGORY_NAMES, channelNo, MODE_NAMES, packOf } from '../lib';
import { Cover } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { ControlIcon, Icon, ModeIcon } from '../parts/icons';
import './channelguide.css';

export function ChannelGuide({ s, onClose }: { s: ShellState; onClose: () => void }) {
  const [pack, setPack] = useState<PackId | 'all'>('all');
  const list = useMemo(() => GAMES.filter((g) => pack === 'all' || packOf(g.category) === pack), [pack]);
  const [picked, setPicked] = useState<GameMeta | undefined>(list[0]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!list.includes(picked!)) setPicked(list[0]); box.current?.querySelector('.cg-list')?.scrollTo(0, 0); }, [list]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); before?.focus?.(); };
  }, []);
  return (
    <div class="cg" role="dialog" aria-modal="true" aria-label="Channel guide" tabIndex={-1} ref={box}>
      <header class="cg-head">
        <h2 class="display">Channel guide</h2>
        <div class="cg-tabs" role="tablist" aria-label="Packs">
          {(['all', ...Object.keys(PACKS)] as (PackId | 'all')[]).map((k) => (
            <button type="button" key={k} role="tab" aria-selected={pack === k} onClick={() => { audio.sfx('ui_move'); setPack(k); }}>{k === 'all' ? 'All' : PACKS[k].name}<i>{k === 'all' ? GAMES.length : GAMES.filter((g) => packOf(g.category) === k).length}</i></button>
          ))}
        </div>
        <button type="button" class="cg-close" aria-label="Close the channel guide" onClick={onClose}><Icon name="close" /></button>
      </header>
      <ul class="cg-list">
        {list.map((g) => (
          <li key={g.id}>
            <button type="button" class={`cg-card${g === picked ? ' is-on' : ''}`} aria-pressed={g === picked} onFocus={() => setPicked(g)} onClick={() => { audio.sfx('ui_tap'); setPicked(g); }}>
              <Cover meta={g} class="cg-cover" /><span><Fit text={g.title} /></span>
            </button>
          </li>
        ))}
      </ul>
      {picked && (
        <article class="cg-info card" key={picked.id}>
          <Cover meta={picked} class="cg-big" />
          <div class="cg-text">
            <p class="cg-tags"><span class="pill">CH {channelNo(picked.channel)}</span><span class="pill"><ModeIcon mode={picked.mode} />{MODE_NAMES[picked.mode]}</span></p>
            <Fit as="h3" text={picked.title} class="display cg-title" />
            <p class="cg-tag">{picked.tagline}</p>
            <ol class="cg-how">{picked.howTo.map((h) => <li key={h}>{h}</li>)}</ol>
            <ul class="cg-ctl" aria-label="Controls">{picked.controls.slice(0, 4).map((c) => <li key={c.icon + c.label}><ControlIcon icon={c.icon} />{c.label}</li>)}</ul>
            <p class="cg-look">{CATEGORY_NAMES[picked.category]}, about {Math.max(1, Math.round(picked.duration / 30) / 2)} min. {picked.look}.</p>
          </div>
          <Button size="l" wide class="cg-play" sound="ui_confirm" disabled={!s.players.length} onPress={() => ui({ a: 'playGame', id: picked.id })}><Icon name="play" />{s.players.length ? 'Play this one now' : 'Join first, then play'}</Button>
        </article>
      )}
    </div>
  );
}
