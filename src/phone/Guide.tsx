/** The TV guide: three listings, tap the one you want. */
import { Suspense } from 'preact/compat';
import { useContext, useEffect, useRef } from 'preact/hooks';
import { listen, type KeyUser } from '@/controller/keyboard';
import { me, shell, ui } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { part } from '@/screen';
import { drawn, PICK_CUES, pickedAt, tally, undecided } from '@/shared/between';
import type { ShellState } from '@/shared/protocol';
import { Icon } from './icons';
import { AFTER_TV, Clock, Faces, HasPicture, Motif, press, useMoments } from './parts';
import { MODE_NAME } from './words';

// The pictures of all games are a good part of a first load, so they come while people choose a character.
const pictures = () => import('@/shell/parts/Cover');
const Emblem = part(() => pictures().then((m) => ({ default: m.Emblem })));
export const preloadPictures = () => void pictures().catch(() => { /* asked for again by the vote */ });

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
  // Number keys for a laptop, straight from the keyboard: the controllers themselves are not needed to vote.
  const keys = useRef<KeyUser>({ down: () => false });
  keys.current = { down: (code, e) => {
    const id = /^(Digit|Numpad)[1-9]$/.test(code) ? g.options[Number(code.at(-1)) - 1] : undefined;
    if (!id || !open || !picture) return false;
    if (!e.repeat) press(() => vote(id), 'vote')();
    return true;
  } };
  useEffect(() => listen(keys), []);
  // The TV tells who won; in a tie it takes its time.
  const chance = !!g.picked && !shuffled && drawn(g), at = (pickedAt(s) - s.startedAt) / 1000 + PICK_CUES[chance ? 'tie' : 'clear'].win + AFTER_TV;
  const told = useMoments([g.picked ? at : Infinity]) > 0, done = !g.chooser && !undecided(s).length;
  const [title, sub] = told ? ['Up next', 'Get your thumbs ready.']
    : chance ? [tally(g).cast ? 'It’s a tie!' : 'No votes?', 'The TV decides.']
    : shuffled ? ['Surprise coming', 'The TV picks tonight.']
    : g.chooser === m.id ? ['Your pick', 'You hold the remote.']
    : chooser ? [`${chooser.name} picks`, `${chooser.name} holds the remote.`]
    : mine ? ['Vote is in', done ? 'All votes are in.' : 'You can still change it.'] : ['What’s on next?', picture ? 'Click the game you want.' : 'Tap the game you want.'];
  return (
    <div class={`rm-guide${told ? ' has-pick' : ''}`}>
      <Motif kind="grid" />
      <div class="rm-head"><div aria-live="polite"><h1 class="display">{title}</h1><p>{sub}</p></div>{/* One clock in the room: the picture has it when it is on this screen. */}
        {!g.picked && !picture && !done && !shuffled && <Clock endsAt={s.endsAt} />}</div>
      <div class="rm-listings" role={open ? 'radiogroup' : 'group'} aria-label="Games to choose from">
        {g.options.map((id, i) => {
          const meta = gameMeta(id);
          if (!meta) return null;
          const voters = s.players.filter((p) => p.id !== m.id && g.votes[p.id] === id), on = told ? g.picked === id : mine === id;
          return (
            <button type="button" role={open ? 'radio' : undefined} aria-checked={open ? on : undefined} key={id} disabled={!open} class={`rm-listing${on ? ' is-on' : ''}${told && !on ? ' is-out' : ''}`} style={{ '--c': meta.color, '--c2': meta.color2 }} onClick={press(() => vote(id), 'vote')}>
              <span class="rm-ch" aria-hidden="true"><Suspense fallback={null}><Emblem meta={meta} /></Suspense><kbd>{i + 1}</kbd></span>
              <span class="rm-listing-text"><b class="display">{meta.title}</b><span>{meta.does}</span><small>{MODE_NAME[meta.mode]}{voters.length > 0 && <Faces list={voters} />}</small></span>
              {on && <span class="rm-stamp">{!told && <Icon name="check" />}{told ? 'On air' : g.chooser ? 'Picked' : 'Your vote'}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
