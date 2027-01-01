/** The channel guide for whoever runs the show: find a game, read how it goes, play just that one. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ui } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { PACKS, type PackId } from '@/shared/protocol';
import { Emblem } from '@/shell/parts/Cover';
import { findGames } from '@/shell/season';
import { Button } from '@/ui/Button';
import { Icon } from './icons';
import { Pick } from './Menu';
import { closeSheet, press, Sheet } from './parts';
import { MODE_NAME } from './words';
import './games.css';

const KINDS = [{ v: 'all' as PackId | 'all', name: 'All' }, ...(Object.keys(PACKS) as PackId[]).map((v) => ({ v, name: PACKS[v].name }))];

export function Games() {
  const [pack, setPack] = useState<PackId | 'all'>('all'), [typed, type] = useState(''), [open, setOpen] = useState('');
  const list = useMemo(() => findGames(typed, pack), [typed, pack]), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) box.current?.querySelector('.is-open')?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return (
    <Sheet title="Just one game">
      <label class="gd-find"><Icon name="search" /><input type="text" value={typed} placeholder={`Search ${GAMES.length} games`} aria-label="Search games" maxLength={24} autocomplete="off" spellcheck={false} enterkeyhint="search" onInput={(e) => type(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      <Pick label="Kinds of games" value={pack} options={KINDS} set={setPack} />
      <div class="rm-rows gd-list" ref={box}>
        {list.map((g) => (
          <div key={g.id} class={g.id === open ? 'is-open' : undefined}>
            <button type="button" class="rm-row" aria-expanded={g.id === open} onClick={press(() => setOpen(g.id === open ? '' : g.id))}>
              <i class="gd-pic" style={{ background: g.color }}><Emblem meta={g} /></i><span><b>{g.title}</b><small>{g.does}</small></span>
            </button>
            {g.id === open && <div class="gd-more"><p>{g.howTo.join(' ')}</p><p>{MODE_NAME[g.mode]}, {Math.max(1, Math.round(g.duration / 30) / 2)} min</p>
              <Button wide color="yellow" sound="ui_confirm" onPress={() => { closeSheet(); ui({ a: 'playGame', id: g.id }); }}>Play this one now</Button></div>}
          </div>
        ))}
        {!list.length && <p class="gd-none">Nothing by that name tonight.</p>}
      </div>
    </Sheet>
  );
}
