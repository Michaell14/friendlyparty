/** The front door: a television with the cast on it. Switch it on, or type a code and join. Sized in px, from 320 up. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { netError, status, stop, watchParty } from '@/engine/net';
import { GAMES } from '@/games/registry';
import { lastParty, navigate } from '@/route';
import { Bars } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { channelNo, MODE_NAMES } from './lib';
import { Cover } from './parts/Cover';
import { Logo, LogoMark } from './parts/Logo';
import { Motif } from './parts/Motif';
import { Host } from './parts/Host';
import { HomeStage, useWide } from './sets/HomeStage';
import './home.css';

const HELLO = { id: 'home', text: 'Four to eight players. One big screen. Your phones are the remotes.' };

export default function Home() {
  const wide = useWide();
  useEffect(() => { document.documentElement.classList.add('is-home'); return () => document.documentElement.classList.remove('is-home'); }, []);
  return (
    <main class="home">
      <section class="hs" aria-label="Friendly Party">
        <div class="hs-screen">
          <Motif kind="rings" color="#1fc4cd" x={960} y={900} class="hs-motif" />
          <h1 class="sr">Friendly Party</h1>
          <Logo animate class="hs-logo" />
          <HomeStage class="hs-stage" />
          {wide && <Host line={HELLO} silent delay={900} pose="present" side="top" class="hs-host" face={-1} />}
          <p class="hs-badge display">No app<br />No account</p>
          <i class="hs-glass" />
        </div>
        <div class="hs-panel">
          {!wide && <p class="hs-say">Four to eight players, one big screen, phones for remotes. No app, no account.</p>}
          <div class="hs-start">
            <Button size="l" color="green" wide sound="ui_confirm" onPress={() => navigate('/tv')}><Power />Start a party</Button>
            <p>This screen becomes the TV.</p>
          </div>
          <i class="hs-or" aria-hidden="true">or</i>
          <JoinForm />
          <div class="hs-knobs" aria-hidden="true"><i /><i /><u /></div>
        </div>
      </section>

      <p class="hf"><b>4 to 8 players.</b> <span>One shared screen.</span> <span>Your phones are the remotes.</span> <span>No app, no account.</span></p>

      <Tonight />

      <section class="hw" aria-labelledby="hw-title">
        <h2 id="hw-title" class="display">It was friendly when we started</h2>
        <ol>
          <li><Scene n={0} /><b class="display">1</b><h3 class="display">Put it on the big screen</h3><p>A laptop or a TV with a browser. Everyone looks at that one.</p></li>
          <li><Scene n={1} /><b class="display">2</b><h3 class="display">Point your phones at it</h3><p>Scan the code or type four letters. Pick a star, steal a name.</p></li>
          <li><Scene n={2} /><b class="display">3</b><h3 class="display">Play whatever is on</h3><p>Vote for a show, win it, gloat. The season ends with awards and a podium.</p></li>
        </ol>
        <dl>
          <div><dt>Fewer than four people?</dt><dd>CPU players take the empty seats. They do not mind losing.</dd></div>
          <div><dt>Playing on a laptop?</dt><dd>Join with the code. You get the picture and the controls on one screen.</dd></div>
          <div><dt>How long does it take?</dt><dd>About ten minutes for a pilot, an hour for a marathon. You choose.</dd></div>
        </dl>
      </section>

      <footer class="hz">
        <Bars />
        <LogoMark class="hz-mark" />
        <p>The Friendly Party Network. Broadcasting live from your living room.</p>
        <Button color="green" sound="ui_confirm" onPress={() => navigate('/tv')}>Start a party</Button>
      </footer>
    </main>
  );
}

const Power = () => <svg class="hs-power" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9M6.500 7a8 8 0 1 0 11 0" /></svg>;

/* ------------------------------------------------------------------- join */

/** Four big letters that submit themselves. The code is checked here, so a typo never leaves the page. */
function JoinForm() {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'offline'>('idle');
  const [back] = useState(lastParty);

  const check = (c: string) => { audio.unlock(); setState('checking'); watchParty(c); };
  const read = (raw: string) => {
    const link = /\/([a-z]{4})\/?(?:[?#].*)?$/i.exec(raw.trim());
    const next = (link ? link[1]! : raw.replace(/[^a-z]/gi, '')).toUpperCase().slice(0, 4);
    if (input.current) input.current.value = next;
    if (next === code) return;
    audio.sfx('ui_type');
    setCode(next);
    if (next.length === 4) check(next); else if (state !== 'idle') { if (state === 'checking') stop(); setState('idle'); }
  };

  // The connection is only a question here; the join page asks for the seat.
  const st = status.value, err = netError.value;
  useEffect(() => {
    if (state !== 'checking') return;
    if (st === 'online') { audio.sfx('ui_confirm'); navigate(`/${code}`); } else if (st === 'failed' && err) { audio.sfx('ui_error'); setState('wrong'); input.current?.focus(); input.current?.select(); } else if (st === 'retrying') { stop(); setState('offline'); }
  }, [st, err, state]);

  const message = state === 'checking' ? `Looking for ${code}` : state === 'wrong' ? `No party called ${code}. Check the letters on the TV.` : state === 'offline' ? 'No connection. Check your internet, then' : 'Four letters, shown on the TV.';
  return (
    <form class={`hj is-${state}`} onSubmit={(e) => { e.preventDefault(); if (code.length === 4) check(code); else input.current?.focus(); }}>
      <label for="home-code"><b>Join with a code</b></label>
      <span class="hj-box">
        {[0, 1, 2, 3].map((i) => <i key={i} class={`display${i === Math.min(code.length, 3) ? ' is-next' : ''}${code[i] === 'Q' ? ' is-q' : ''}`} aria-hidden="true">{code[i] ?? ''}</i>)}
        <input id="home-code" ref={input} value={code} onInput={(e) => read(e.currentTarget.value)} onFocus={(e) => e.currentTarget.select()} autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} inputMode="text" enterkeyhint="go" aria-describedby="home-code-help" aria-invalid={state === 'wrong'} />
      </span>
      <p id="home-code-help" role="status">{message}{state === 'offline' && <button type="submit">try again</button>}</p>
      {back && state !== 'wrong' && <button type="button" class="hj-back" onClick={() => navigate(`/${back}`)}>Back to party {back}</button>}
    </form>
  );
}

/* ------------------------------------------------------------- programmes */

/** What is on tonight: title cards drifting past, stopping under a finger, a pointer or the focus. */
function Tonight() {
  const [list] = useState(() => GAMES.map((g) => ({ g, k: Math.random() })).sort((a, b) => a.k - b.k).slice(0, 18).map((x) => x.g));
  if (GAMES.length < 6) return null;
  const cards = (copy: boolean) => (
    <ul aria-hidden={copy || undefined}>
      {list.map((g) => <li key={g.id}><Cover meta={g} class="ht-cover" /><span class="ht-ch">CH {channelNo(g.channel)}</span><b>{g.title}</b><i>{MODE_NAMES[g.mode]}</i></li>)}
    </ul>
  );
  return (
    <section class="ht" aria-labelledby="ht-title">
      <h2 id="ht-title" class="display">On tonight <em>{GAMES.length} channels of it</em></h2>
      <div class="ht-reel" tabIndex={0} role="group" aria-label="Some of the games"><div class="ht-run" style={{ '--n': list.length }}>{cards(false)}{cards(true)}</div></div>
    </section>
  );
}

/* ----------------------------------------------------------- how it works */

const PHONE = 'M0 0h52q8 0 8 8v92q0 8-8 8H0q-8 0-8-8V8q0-8 8-8z';
/** Three small pictures: the set, the scan, the scramble. */
function Scene({ n }: { n: number }) {
  return (
    <svg class="hw-pic" viewBox="0 0 320 180" aria-hidden="true">
      {n === 0 && <>
        <path d="M150 34l-26-26M168 34l30-28" /><rect class="y" x="68" y="34" width="184" height="118" rx="26" />
        <rect class="t" x="84" y="48" width="122" height="88" rx="16" /><circle class="k" cx="229" cy="68" r="9" /><circle class="k" cx="229" cy="96" r="9" />
        <path class="k" d="M96 152h22v14H96zM202 152h22v14h-22z" />
        <g class="tile" transform="translate(99 74)">{['K', 'R', 'T', 'X'].map((c, i) => <g key={c} transform={`translate(${i * 24} 0)`}><rect class="k" width="20" height="36" rx="5" /><text x="10" y="26" class="yt">{c}</text></g>)}</g>
      </>}
      {n === 1 && <>
        <rect class="w" x="26" y="26" width="124" height="124" rx="16" />
        <path class="k n" d="M44 44h28v28H44zM104 44h28v28h-28zM44 104h28v28H44zM84 46h10v10H84zM84 66h10v18H84zM50 82h18v10H50zM104 84h12v12h-12zM122 100h10v10h-10zM88 98h10v20H88zM104 118h12v14h-12zM124 122h8v10h-8z" /><path class="w n" d="M52 52h12v12H52zM112 52h12v12h-12zM52 112h12v12H52z" />
        <g transform="translate(206 34) rotate(12 26 54)"><path class="m" d={PHONE} /><rect class="t" x="0" y="12" width="52" height="78" rx="4" /><path class="wl" d="M10 34V24h10M42 34V24H32M10 66v10h10M42 66v10H32" /></g>
        <path class="dash" d="M158 60l34-10M158 118l30 12" />
      </>}
      {n === 2 && <>
        <g transform="translate(40 40) rotate(-14 26 54)"><path class="r" d={PHONE} /><rect class="k" x="0" y="12" width="52" height="78" rx="4" /><circle class="w" cx="26" cy="51" r="19" /><circle class="r" cx="32" cy="45" r="10" /></g>
        <g transform="translate(134 24)"><path class="g" d={PHONE} /><rect class="k" x="0" y="12" width="52" height="78" rx="4" /><circle class="y" cx="26" cy="51" r="19" /><path d="M18 60l8-19 8 19M21 54h10" /></g>
        <g transform="translate(228 40) rotate(14 26 54)"><path class="b" d={PHONE} /><rect class="k" x="0" y="12" width="52" height="78" rx="4" /><path class="g n" d="M6 20h40v14H6z" /><path class="m n" d="M6 40h40v14H6z" /><path class="y n" d="M6 60h40v14H6z" /></g>
        <path d="M112 26l-8-12M208 26l8-12M160 14V2" />
      </>}
    </svg>
  );
}
