/** The TV guide: three listings, tap the one you want. */
import { useContext } from 'preact/hooks';
import { useKeys } from '@/controller/core';
import { me, shell, ui } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import type { ShellState } from '@/shared/protocol';
import { TimeBar } from '@/ui/bits';
import { Icon } from './icons';
import { Clock, Faces, HasPicture, Motif, press } from './parts';
import { channel, MODE_NAME } from './words';

export function Guide() {
  const g = shell.value!.guide;
  return g ? <Listings g={g} /> : null;
}

function Listings({ g }: { g: NonNullable<ShellState['guide']> }) {
  const s = shell.value!, m = me.value!, picture = useContext(HasPicture);
  const chooser = s.players.find((p) => p.id === g.chooser);
  const shuffled = s.settings.pick === 'shuffle', mine = g.votes[m.id];
  const open = !g.picked && !s.paused && !shuffled && (!g.chooser || g.chooser === m.id);
  const vote = (id: string) => ui({ a: 'vote', id });
  useKeys((code, e) => {
    const id = /^(Digit|Numpad)[1-9]$/.test(code) ? g.options[Number(code.at(-1)) - 1] : undefined;
    if (!id || !open || !picture) return false;
    if (!e.repeat) press(() => vote(id), 'vote')();
    return true;
  });
  const [title, sub] = g.picked ? ['Up next', 'Get your thumbs ready.']
    : shuffled ? ['Surprise coming', 'The network picks tonight.']
    : g.chooser === m.id ? ['Your pick', 'Last place holds the remote.']
    : chooser ? [`${chooser.name} picks`, 'Last place holds the remote.']
    : mine ? ['Vote is in', 'You can still change it.'] : ['What’s on next?', 'Tap the game you want.'];
  return (
    <div class={`rm-guide${g.picked ? ' has-pick' : ''}`}>
      <Motif kind="grid" />
      <div class="rm-head"><div aria-live="polite"><h1 class="display">{title}</h1><p>{sub}</p></div>{!g.picked && <Clock endsAt={s.endsAt} />}</div>
      <div class="rm-listings" role={open ? 'radiogroup' : 'group'} aria-label="Games to choose from">
        {g.options.map((id, i) => {
          const meta = gameMeta(id);
          if (!meta) return null;
          const voters = s.players.filter((p) => p.id !== m.id && g.votes[p.id] === id), on = g.picked ? g.picked === id : mine === id;
          return (
            <button type="button" role={open ? 'radio' : undefined} aria-checked={open ? on : undefined} key={id} disabled={!open} class={`rm-listing${on ? ' is-on' : ''}${g.picked && !on ? ' is-out' : ''}`} style={{ '--c': meta.color, '--c2': meta.color2 }} onClick={press(() => vote(id), 'vote')}>
              <span class="rm-ch display" aria-hidden="true"><small>CH</small>{channel(meta)}<kbd>{i + 1}</kbd></span>
              <span class="rm-listing-text"><b class="display">{meta.title}</b><span>{meta.tagline}</span><small>{MODE_NAME[meta.mode]}{voters.length > 0 && <Faces list={voters} />}</small></span>
              {on && <span class="rm-stamp">{!g.picked && <Icon name="check" />}{g.picked ? 'On air' : g.chooser ? 'Picked' : 'Your vote'}</span>}
            </button>
          );
        })}
      </div>
      {!g.picked && <TimeBar startedAt={s.startedAt} endsAt={s.endsAt} paused={!!s.paused} class="rm-time" />}
    </div>
  );
}
