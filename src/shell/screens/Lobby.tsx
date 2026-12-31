/** Waiting room and front desk: how to get in, who is here, what tonight's party will be. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { sit, ui, you } from '@/engine/net';
import { charById } from '@/characters/roster';
import { MAX_PLAYERS, MIN_PLAYERS, type RoomPlayer, type ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { joinHost, joinUrl } from '../device';
import { boss, listNames, nameOf } from '../lib';
import { line, type Line } from '../lines';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { Logo } from '../parts/Logo';
import { Qr } from '../parts/Qr';
import { LobbyStage, SPOTS } from '../sets/LobbyStage';
import { ChannelGuide } from './ChannelGuide';
import { SettingsBar } from './SettingsBar';
import './lobby.css';

const STAGE_TOP = 334;

/** Cathy greets arrivals, and fills the silence while people look for their glasses. */
function useGreeting(players: RoomPlayer[]): Line {
  const here = players.filter((p) => p.entered && !p.bot).length, all = players.length;
  const [say, setSay] = useState<Line>(() => (here ? line('again', Date.now()) : line('welcome', Date.now())));
  const before = useRef(here), quiet = useRef(0);
  useEffect(() => {
    const was = before.current;
    before.current = here;
    quiet.current = 0;
    if (here !== was) setSay(line(here < was ? 'leave' : all >= MAX_PLAYERS ? 'full' : here >= MIN_PLAYERS && here === players.filter((p) => !p.bot).length ? 'ready' : 'join', Date.now()));
  }, [here]);
  useEffect(() => {
    const id = setInterval(() => { quiet.current++; setSay(line(here < MIN_PLAYERS && quiet.current % 3 ? 'waiting' : 'idle', Date.now())); }, 17_000);
    return () => clearInterval(id);
  }, [here]);
  return say;
}

export function Lobby({ s }: { s: ShellState }) {
  const [listing, setListing] = useState(false);
  const greeting = useGreeting(s.players);
  const humans = s.players.filter((p) => !p.bot), choosing = humans.filter((p) => !p.entered && p.connected);
  const missing = Math.max(0, MIN_PLAYERS - s.players.length);

  // Announce arrivals once, with sound, whichever way the state got here.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(s.players.map((p) => p.id));
    if (known.current) {
      if ([...ids].some((id) => !known.current!.has(id))) audio.sfx('join');
      else if (ids.size < known.current.size) audio.sfx('leave');
    }
    known.current = ids;
  }, [s.players.length]);

  const note = !s.players.length ? 'Waiting for the first player'
    : choosing.length ? `${choosing.length === 1 ? 'Someone is' : `${choosing.length} people are`} still picking a character`
    : missing ? missing === 1 ? 'A CPU player takes the last seat' : `CPU players take ${missing} empty seats`
    : `${s.players.length} players, ready to go`;

  return (
    <section class="lobby" aria-label="Lobby">
      <LobbyStage players={s.players} class="lb-stage" />

      <div class="lb-join card in" style={{ '--i': 0 }}>
        <Qr text={joinUrl(s.code)} class="lb-qr" />
        <div class="lb-how">
          <p class="lb-step">Scan this. Or open the address and type the code.</p>
          <Fit text={joinHost.value} class="lb-url display" />
        </div>
        <p class="lb-code display" aria-label={`Room code ${s.code.split('').join(' ')}`}>{[...s.code].map((c, i) => <span key={i} class="in-pop" style={{ '--i': i + 3 }}><i class={c === 'Q' ? 'is-q' : undefined}>{c}</i></span>)}</p>
      </div>

      <Logo class="lb-logo" animate />
      <Host line={greeting} class="lb-host" face={-1} />

      <ul class="lb-plates" aria-label="Players">
        {SPOTS.map((spot, slot) => <Plate key={slot} p={s.players.find((p) => p.slot === slot)} slot={slot} vip={s.vip} x={spot.x} y={STAGE_TOP + spot.y} />)}
      </ul>

      {boss.value && (
        <>
          <SettingsBar s={s} onGuide={() => { audio.sfx('ui_open'); setListing(true); }} />
          <div class="lb-start in" style={{ '--i': 8 }}>
            <Button size="l" color="yellow" wide disabled={!s.players.length} sound="ui_confirm" onPress={() => ui({ a: 'start' })}>Start the show</Button>
            <p>{note}</p>
          </div>
          {!you.value && s.players.length < MAX_PLAYERS && (
            <button type="button" class="lb-sit in" style={{ '--i': 6 }} onClick={() => { audio.unlock(); audio.sfx('ui_confirm'); sit(); }}><Icon name="seat" />Play on this computer too</button>
          )}
        </>
      )}
      <p class="sr" aria-live="polite">{s.players.length ? `In the party: ${listNames(s.players.map(nameOf))}. ${note}.` : note}</p>
      {listing && <ChannelGuide s={s} onClose={() => { audio.sfx('ui_close'); setListing(false); }} />}
    </section>
  );
}

function Plate({ p, slot, vip, x, y }: { p: RoomPlayer | undefined; slot: number; vip: string | null; x: number; y: number }) {
  const [asking, setAsking] = useState(false);
  const [card, setCard] = useState(false);
  const entered = !!p?.entered;
  // The title card of "their" show pops up for a moment once somebody has settled on a character.
  const seen = useRef(entered);
  useEffect(() => {
    if (!entered) { seen.current = false; setCard(false); return; }
    if (seen.current) return;
    seen.current = true;
    const a = setTimeout(() => { setCard(true); audio.sfx('reveal', { vol: 0.6 }); }, 300), b = setTimeout(() => setCard(false), 5200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [entered, p?.id]);
  useEffect(() => setAsking(false), [p?.id]);

  const at = { left: `calc(var(--u) * ${x})`, top: `calc(var(--u) * ${y})` };
  if (!p) return <li class="lb-spot lb-open" style={at}><span>Your spot</span></li>;
  const c = charById(p.char), name = p.entered || p.bot ? nameOf(p) : 'Choosing…';
  return (
    <li data-plate={p.id} class={`lb-spot${p.connected ? '' : ' lb-away'}`} style={{ ...at, '--me': p.color }}>
      {card && <div class="lb-show" aria-hidden="true"><span>starring in</span><b class="display">{c.show}</b></div>}
      <button type="button" class="lb-plate in-pop" style={{ '--wait': '420ms' }} disabled={!boss.value || p.id === you.value} title={boss.value ? `Remove ${name}` : undefined} onClick={() => { audio.sfx('ui_tap'); setAsking(!asking); }}>
        <Shape shape={p.shape} /><Fit text={name} class="lb-name" />
      </button>
      <span class="lb-role">{p.bot ? 'CPU player' : !p.connected ? 'Lost connection' : p.id === vip ? <><Icon name="crown" />Runs the show</> : p.entered ? c.name : ''}</span>
      {asking && (
        <div class="lb-kick" role="dialog" aria-label={`Remove ${name}?`}>
          <button type="button" onClick={() => { audio.sfx('leave'); ui({ a: 'kick', pid: p.id }); setAsking(false); }}>Remove</button>
          <button type="button" onClick={() => setAsking(false)}>Keep</button>
        </div>
      )}
    </li>
  );
}
