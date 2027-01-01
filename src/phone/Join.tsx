/** Everything that can happen before you have a seat: connecting, wrong code, full, removed, over. */
import { useEffect, useState } from 'preact/hooks';
import { joinParty, netError, shell, sit, status } from '@/engine/net';
import { isLaptop, navigate, route, showPicture } from '@/route';
import { Bars } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { CodeField } from '@/ui/CodeField';
import { Again } from './Lost';
import { Motif } from './parts';
import { ADVICE, useWaited } from '@/ui/waited';
import { lostSeats, WereYou } from './WereYou';

/** Four big letters. Accepts a pasted code or a whole link. A wrong code stays, so only the wrong letter has to be typed again. */
function CodeForm({ start = '', label = 'Join' }: { start?: string; label?: string }) {
  const [code, setCode] = useState(start), whole = code.length === 4;
  const go = () => {
    if (!whole) return;
    // Same address again: the route does not change, so ask for the connection directly.
    if (route.value.page === 'join' && route.value.code === code) joinParty(code, showPicture.value);
    else navigate(`/${code}`, true);
  };
  return (
    <form class="rm-code" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <CodeField class="rm-code-box" code={code} onCode={setCode} again={start && isLaptop() ? 1 : 0} label="Party code, four letters" wrong={!!start && code === start} />
      <Button wide size="l" color="green" sound="ui_confirm" onPress={go} disabled={!whole}>{label}</Button>
    </form>
  );
}

export function Join({ full }: { full?: boolean }) {
  const err = netError.value, st = status.value;
  const code = route.value.page === 'home' ? '' : route.value.code ?? '';
  // Two seconds of nothing deserve a word, five a button.
  const late = useWaited(2, 5);
  const lost = lostSeats(shell.value), [stranger, setStranger] = useState(false);
  useEffect(() => { if (!full) setStranger(false); }, [full]);
  // All seats are taken, and one of them may be yours.
  if (full && lost.length && !stranger) return <WereYou lost={lost} fresh={() => { setStranger(true); sit(); }} />;

  const again = (label: string, force = false) => <Button wide size="l" color="green" onPress={() => joinParty(shell.value?.code ?? code, showPicture.value, force)}>{label}</Button>;
  const home = <Button wide color="phosphor" onPress={() => navigate('/', true)}>Home</Button>;
  let title = 'Tuning in', text = code ? `Looking for party ${code}.` : 'One moment.', body: preact.ComponentChildren = null, off = false;
  if (full) {
    title = 'Full house';
    text = lost.length ? 'All eight seats are taken. An empty one is kept for two minutes.' : 'All eight seats are taken. You can watch, or try again when someone leaves.';
    body = <><Button wide size="l" color="yellow" onPress={() => navigate(`/tv/${shell.value?.code ?? code}`)}>Watch the party</Button><Button wide color="phosphor" onPress={() => (lost.length ? sit() : joinParty(shell.value?.code ?? code, showPicture.value))}>Try again</Button></>;
  } else if (st === 'failed' && err) {
    off = true;
    switch (err.code) {
      case 'no-room': title = 'Wrong channel'; text = `There is no party called ${code}. It may be over, or a letter is wrong.`; body = <><CodeForm key={code} start={code} />{home}</>; break;
      case 'kicked': title = 'Written out'; text = 'The host removed you from the party. If that was an accident, you can go back in.'; body = <>{again('Join again')}{home}</>; break;
      case 'tab': title = 'Playing elsewhere'; text = 'You opened this party in another tab. Use that one, or carry on here.'; body = again('Play here', true); break;
      case 'moved': title = 'Playing elsewhere'; text = `${err.text} Close the party there, then you can join here.`; body = <>{again('Join here')}{home}</>; break;
      case 'full': title = 'Full house'; text = err.text; body = <>{again('Try again')}{home}</>; break;
      default: title = 'That’s a wrap'; text = 'This party is over. Got a new code?'; body = <CodeForm />;
    }
  } else if (late) {
    title = 'Still looking'; text = ADVICE;
    if (late > 1) body = <><Again />{home}</>;
  }

  return (
    <div class="rm-join">
      <Motif kind="grid" />
      <div class={`rm-set${off ? ' is-off' : ''}`} aria-hidden="true"><Bars /><span class="display">{full ? 'FULL' : off ? 'OFF AIR' : code || '····'}</span></div>
      <div class="rm-join-text" role="status"><h1 class="display">{title}</h1><p>{text}</p></div>
      <div class="rm-join-body">{body}</div>
    </div>
  );
}
