/** Browse every minigame, read the rules, play one right away without starting a party. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import { PACKS, type PackId, type ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Button } from '@/ui/Button';
import { CATEGORY_NAMES, channelNo, MODE_NAMES } from '../lib';
import { findGames } from '../season';
import { Cover } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { ControlIcon, Icon, ModeIcon } from '../parts/icons';
import './channelguide.css';

export function ChannelGuide({ s, onClose }: { s: ShellState; onClose: () => void }) {
  const [pack, setPack] = useState<PackId | 'all'>('all'), [typed, type] = useState('');
  const list = useMemo(() => findGames(typed, pack), [typed, pack]);
  const [picked, setPicked] = useState<GameMeta | undefined>(list[0]);
  const box = useRef<HTMLDivElement>(null), find = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!list.includes(picked!)) setPicked(list[0]); box.current?.querySelector('.cg-list')?.scrollTo(0, 0); }, [list]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      // Whoever starts typing is looking for something. The letter itself lands in the field.
      else if (/^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && e.target !== find.current) { e.stopPropagation(); find.current?.focus(); }
    };
    addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); before?.focus?.(); };
  }, []);
  return (
    <div class="cg" role="dialog" aria-modal="true" aria-label="Channel guide" tabIndex={-1} ref={box}>
      <header class="cg-head">
        <h2 class="display">Channel guide</h2>
        <div class="cg-tabs" role="tablist" aria-label="Packs">
          {(['all', ...Object.keys(PACKS)] as (PackId | 'all')[]).map((k) => (
            <button type="button" key={k} role="tab" aria-selected={pack === k} onClick={() => { audio.sfx('ui_move'); setPack(k); }}>{k === 'all' ? 'All' : PACKS[k].name}<i>{findGames('', k).length}</i></button>
          ))}
        </div>
        <label class="cg-find"><Icon name="search" /><input ref={find} type="text" value={typed} placeholder="Search" aria-label="Search games" maxLength={24} autocomplete="off" spellcheck={false} onInput={(e) => type(e.currentTarget.value)} onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); /* or the same press would start the game */ box.current?.querySelector<HTMLElement>('.cg-play')?.focus(); }} /></label>
        <button type="button" class="cg-close" aria-label="Close the channel guide" onClick={onClose}><Icon name="close" /></button>
      </header>
      <ul class="cg-list">
        {list.map((g) => (
          <li key={g.id}>
            <button type="button" class={`cg-card${g === picked ? ' is-on' : ''}`} aria-pressed={g === picked} onFocus={() => setPicked(g)} onClick={() => { audio.sfx('ui_tap'); setPicked(g); }}>
              <Cover meta={g} class="cg-cover" /><span><Fit text={g.title} lines={2} /></span>
            </button>
          </li>
        ))}
        {!list.length && <li class="cg-none">Nothing by that name tonight.</li>}
      </ul>
      {picked && (
        <article class="cg-info card" key={picked.id}>
          <div class="cg-top">
            <Cover meta={picked} class="cg-big" />
            <div>
              <p class="cg-no">Channel {channelNo(picked.channel)}, {CATEGORY_NAMES[picked.category].toLowerCase()}</p>
              <Fit as="h3" text={picked.title} lines={2} class="display cg-title" />
              <p class="cg-tags"><span class="pill"><ModeIcon mode={picked.mode} />{MODE_NAMES[picked.mode]}</span><span class="pill"><Icon name="clock" />{Math.max(1, Math.round(picked.duration / 30) / 2)} min</span></p>
            </div>
          </div>
          <div class="cg-text">
            <p class="cg-does">{picked.does}</p>
            <ol class="cg-how">{picked.howTo.map((h) => <li key={h}>{h}</li>)}</ol>
            <ul class="cg-ctl" aria-label="Controls">{picked.controls.slice(0, 4).map((c) => <li key={c.icon + c.label}><ControlIcon icon={c.icon} />{c.label}</li>)}</ul>
            {!!picked.tips?.length && <><h4 class="display">Good to know</h4><ul class="cg-tips">{picked.tips.slice(0, 3).map((t) => <li key={t}>{t}</li>)}</ul></>}
          </div>
          <Button size="l" wide class="cg-play" sound="ui_confirm" disabled={!s.players.length} onPress={() => ui({ a: 'playGame', id: picked.id })}><Icon name="play" />{s.players.length ? 'Play this one now' : 'Join first, then play'}</Button>
        </article>
      )}
    </div>
  );
}
