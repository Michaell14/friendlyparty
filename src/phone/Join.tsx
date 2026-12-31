/** Everything that can happen before you have a seat: connecting, wrong code, full, removed, over. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { joinParty, netError, shell, status } from '@/engine/net';
import { navigate, route, showPicture } from '@/route';
import { Bars } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Motif } from './parts';

/** Four big letters. Accepts a pasted code or a whole link. */
function CodeForm({ start = '', label = 'Join' }: { start?: string; label?: string }) {
  const [code, setCode] = useState(start);
  const input = useRef<HTMLInputElement>(null);
  const read = (raw: string) => {
    const link = /\/([a-z]{4})\/?(?:[?#].*)?$/i.exec(raw.trim());
    const next = (link ? link[1]! : raw.replace(/[^a-z]/gi, '')).toUpperCase().slice(0, 4);
    setCode(next);
    if (input.current) input.current.value = next;
  };
  const go = () => {
    if (code.length < 4) { input.current?.focus(); return; }
    // Same address again: the route does not change, so ask for the connection directly.
    if (route.value.page === 'join' && route.value.code === code) joinParty(code, showPicture.value);
    else navigate(`/${code}`, true);
  };
  return (
    <form class="rm-code" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label><span>Party code</span>
        <span class="rm-code-box">
          {[0, 1, 2, 3].map((i) => <i key={i} class={i === Math.min(code.length, 3) ? 'is-next' : ''} aria-hidden="true">{code[i] ?? ''}</i>)}
          <input ref={input} value={code} onInput={(e) => read(e.currentTarget.value)} onFocus={(e) => e.currentTarget.select()} autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} inputMode="text" enterkeyhint="go" aria-label="Party code, four letters" />
        </span>
      </label>
      <Button wide size="l" color="green" sound="ui_confirm" onPress={go} disabled={code.length < 4}>{label}</Button>
    </form>
  );
}

/** Set by the full-party screen so a rejected player can try for a seat again. */
export function Join({ full }: { full?: boolean }) {
  const err = netError.value, st = status.value;
  const code = route.value.page === 'home' ? '' : route.value.code ?? '';
  const [slow, setSlow] = useState(false);
  useEffect(() => { setSlow(false); const id = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(id); }, [st]);

  let title = 'Tuning in', text = code ? `Looking for party ${code}.` : 'One moment.', body: preact.ComponentChildren = null, off = false;
  if (full) {
    title = 'Full house';
    text = 'All eight seats are taken. You can watch, or try again when someone leaves.';
    body = <><Button wide size="l" color="yellow" onPress={() => navigate(`/tv/${shell.value?.code ?? code}`)}>Watch the party</Button><Button wide color="phosphor" onPress={() => joinParty(shell.value?.code ?? code, showPicture.value)}>Try again</Button></>;
  } else if (st === 'failed' && err) {
    off = true;
    if (err.code === 'no-room') { title = 'Wrong channel'; text = `There is no party called ${code}. Check the letters on the TV.`; body = <CodeForm label="Try this one" />; }
    else if (err.code === 'kicked') { title = 'Written out'; text = 'The host removed you from the party. If that was an accident, you can go back in.'; body = <><Button wide size="l" color="green" onPress={() => joinParty(code, showPicture.value)}>Join again</Button><Button wide color="phosphor" onPress={() => navigate('/', true)}>Home</Button></>; }
    // The server closes a seat both when the party ends and when the same player opens a second tab.
    else if (/tab/.test(err.text)) { title = 'Playing elsewhere'; text = 'You opened this party in another tab. Use that one, or carry on here.'; body = <Button wide size="l" color="green" onPress={() => joinParty(code, showPicture.value)}>Play here</Button>; }
    else { title = 'That’s a wrap'; text = 'This party is over. Got a new code?'; body = <CodeForm />; }
  } else if (slow) { title = 'Weak signal'; text = 'Still trying. Check that this device is online and on the right Wi-Fi.'; body = <Button wide color="phosphor" onPress={() => navigate('/', true)}>Home</Button>; }

  return (
    <div class="rm-join">
      <Motif kind="grid" />
      <div class={`rm-set${off ? ' is-off' : ''}`} aria-hidden="true"><Bars /><span class="display">{full ? 'FULL' : off ? 'OFF AIR' : code || '····'}</span></div>
      <div class="rm-join-text" role="status"><h1 class="display">{title}</h1><p>{text}</p></div>
      <div class="rm-join-body">{body}</div>
    </div>
  );
}
