/** Awards night on the phone: your prizes, your place and something good about your evening, each when the TV gets there. Then another party, or home. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { isVip, me, shell, ui, vibrate } from '@/engine/net';
import { cues, DEAF, leftEarly, placeOf, winnersOf } from '@/shared/night';
import { anotherSeason } from '@/shell/season';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { useHold, useSettled } from '@/ui/hold';
import { AlbumKey } from './AlbumKey';
import { Icon } from './icons';
import { AFTER_TV, closeSheet, Motif, press, Reactions, Star, Strap, useMoments, useReacting, useWatch } from './parts';
import { listNames, ordinal, plural } from './words';
import './finale.css';

/** One press goes one moment further on every screen in the room, a second of holding goes to the final table. */
function Skip() {
  const go = (all: boolean) => press(() => ui({ a: 'skip', all }), all ? 'whoosh' : 'ui_tap')();
  const { held, on } = useHold(() => go(false), () => go(true));
  return <button type="button" class={`rm-next rm-skip${held ? ' is-held' : ''}`} {...on}><span>Next<Icon name="skip" /></span><small>Hold: final table</small></button>;
}

/** The two ways out, equally big, and the same words as on the TV. After the goodbye only the way back in is left. */
function Ways({ bye }: { bye: boolean }) {
  const s = shell.value!, sure = useSettled(), vip = s.players.find((p) => p.id === s.vip);
  if (!isVip.value) return <p class="rm-left">{vip ? `${vip.name} can start another party.` : 'Thanks for watching.'}</p>;
  return <div class="rm-ways">
    <Button wide size="m" color={bye ? 'phosphor' : 'yellow'} sound="ui_confirm" onPress={sure(anotherSeason)}>Another party</Button>
    {!bye && <Button wide size="m" color="phosphor" onPress={sure(() => ui({ a: 'goodnight' }))}>That’s it for tonight</Button>}
  </div>;
}

export function Finale() {
  const s = shell.value!, m = me.value!, f = s.finale!, react = useReacting(), watch = useWatch();
  const place = placeOf(f, m.id), early = leftEarly(f, m.id), top = winnersOf(f), bye = f.bye !== null, q = cues(f);
  const givenAt = f.awards.map((a, i) => ({ a, at: q.awards + i * q.each + q.reveal + AFTER_TV })).filter((x) => x.a.pid === m.id);
  const at = { place: ([0, q.first, q.second, q.third][place] ?? q.podium + 1.2) + AFTER_TV, winner: q.first + AFTER_TV + 0.4, over: q.table + AFTER_TV };
  const moments = [...givenAt.map((x) => x.at), ...Object.values(at)].sort((a, b) => a - b), passed = useMoments(moments), since = passed ? moments[passed - 1]! : -1;
  const mine = givenAt.filter((x) => x.at <= since).map((x) => x.a), placed = place > 0 && at.place <= since, told = at.winner <= since, over = at.over <= since || bye;
  const awake = useMoments([DEAF.start]) > 0, kind = placed || (early && told);

  // Drawn ahead of the tap: browsers only open the share sheet straight from a touch.
  const card = useRef<Promise<File> | null>(null), [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  useEffect(() => closeSheet(), [s.phaseId]);
  useEffect(() => {
    if (!place || !over) return;
    const id = setTimeout(() => { card.current = import('./share').then((x) => x.drawCard(shell.peek()!, m.id)); card.current.catch(() => {}); }, 300);
    return () => clearTimeout(id);
  }, [s.phaseId, over]);
  const share = async () => {
    setState('busy');
    try {
      const kit = await import('./share'), file = await (card.current ??= kit.drawCard(s, m.id));
      setState((await kit.shareCard(file, `${ordinal(place)} at Friendly Party. It was friendly when we started.`)) === 'saved' ? 'saved' : 'idle');
    } catch { card.current = null; setState('error'); }
  };
  // A nudge for news that is about you, not when the page opens on it.
  const news = mine.length + Number(placed), before = useRef(news);
  useEffect(() => { if (news > before.current) vibrate(placed && place <= 3 ? 'win' : 'tick'); before.current = news; }, [news]);

  const nameOf = (id: string) => s.players.find((p) => p.id === id)?.name ?? 'Somebody', points = plural(m.score, 'point'), first = placed && place === 1, all = top.length > 2 && top.length === f.order.length;
  const others = top.filter((id) => id !== m.id).map(nameOf), some = (l: string[]) => (l.length > 3 ? `${l.length} others` : listNames(l));
  const ahead = !told ? 'And the winner is…'
    // Level at the top looks like a mistake until somebody says what decided it.
    : !early && s.players.find((p) => p.id === top[0])?.score === m.score ? `As many as ${some(others)}, but fewer wins`
    : `${some(others)} ${others.length > 1 ? 'win' : 'wins'} the season`;
  const strap = bye ? <Strap top="Thanks for playing" bottom="See you next time" />
    : !place ? <Strap top={early && told ? `${points}, then you had to go` : 'Awards night'} bottom={told ? ahead : watch.eyes} />
    : !placed ? <Strap top="Awards night" bottom={mine.length ? 'That one is yours' : watch.eyes} />
    : first ? <Strap top={all ? 'Everybody wins the season' : `You${others.length ? ` and ${some(others)}` : ''} win the season`} bottom={others.length ? `${points} each. One trophy. Good luck` : `${points}. Unbearable, isn’t it`} />
    : <Strap top={points} bottom={ahead} />;
  return (
    <div class={`rm-finale${first ? ' is-good' : ''}${over ? ' is-over' : ''}`}>
      <h1 class="sr">Finale</h1>
      <Motif kind="fan" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react || bye || placed || mine.length ? 'cheer' : 'idle'} mood={first ? 'love' : placed || mine.length || bye ? 'happy' : 'focus'} />
        {placed && <p class={`rm-place display${first ? ' is-first' : ''}`}>{ordinal(place)}</p>}
        <div class="rm-stage-strap" role="status">{strap}</div>
      </section>
      {(mine.length > 0 || (kind && f.praise[m.id])) && <ul class="rm-awards">
        {mine.map((a) => <li key={a.id} class="rm-card"><Icon name="crown" /><span><b class="display">{a.title}</b><small>{a.blurb}</small></span><i>+{a.points}</i></li>)}
        {kind && f.praise[m.id] && <li key="praise" class="rm-card is-praise"><Shape shape={m.shape} color={m.color} /><span><small>Your evening</small><b>{f.praise[m.id]!.replace(/-/g, '-\u2060')}</b></span></li>}
      </ul>}
      <Reactions row />
      <div class="rm-finale-end">
        {over && <div class="rm-keep">
          <AlbumKey now={bye} short />
          {place > 0 && <button type="button" class="rm-share" aria-disabled={state === 'busy'} onClick={press(() => { if (state !== 'busy') void share(); })}><Icon name="share" /><b>Share your result</b></button>}
        </div>}
        <p class="rm-note" role="status">{state === 'saved' ? 'Saved to your downloads.' : state === 'error' ? 'Could not make the picture. Try once more.' : ''}</p>
        {over ? <Ways key={String(bye)} bye={bye} /> : isVip.value && awake && !told && !s.paused && <Skip />}
      </div>
    </div>
  );
}
