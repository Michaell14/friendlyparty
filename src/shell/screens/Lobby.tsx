/** Waiting room and front desk: how to get in, who is here, who starts. Everything else is one step away, under Settings. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { Tap } from '@/engine/device';
import { sit, ui, you } from '@/engine/net';
import { charById } from '@/characters/roster';
import { MAX_PLAYERS, MIN_PLAYERS, type RoomPlayer, type ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { route } from '@/route';
import { useBeside, useDesk } from '../beside';
import { canFull, isFull, joinHost, joinUrl, needsTap, toggleFull } from '../device';
import { boss, byId, listNames, minutes, nameOf } from '../lib';
import { line, type Line } from '../lines';
import { useReadCode } from '../readCode';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { Logo } from '../parts/Logo';
import { Qr } from '../parts/Qr';
import { muted } from '../parts/Sound';
import { lineUp, setHeight, type Spot } from '../sets/lineup';
import { LobbyStage } from '../sets/LobbyStage';
import { ChannelGuide } from './ChannelGuide';
import { SettingsPanel, type Page } from './SettingsBar';
import './lobby.css';

/** Cathy greets arrivals ("One more?" only after a party in this room), and fills the silence while people look for their glasses. */
function useGreeting(players: RoomPlayer[], first: boolean): Line {
  const here = players.filter((p) => p.entered && !p.bot).length, all = players.length;
  const [say, setSay] = useState<Line>(() => line(!here ? 'welcome' : !first ? 'again' : here < MIN_PLAYERS ? 'waiting' : 'idle', Date.now()));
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
  const [page, setPage] = useState<Page | null>(null), [listing, setListing] = useState(false);
  const desk = useRef<HTMLDivElement>(null);
  const greeting = useGreeting(s.players, s.phaseId < 2), reading = useReadCode(s.code, boss.value && !s.players.length);
  const n = s.players.length, choosing = s.players.filter((p) => !p.bot && !p.entered && p.connected).length;
  const missing = Math.max(0, MIN_PLAYERS - n);
  // The computer that shows the picture may play as well; its button takes the last empty set.
  // A tablet's remote brings settings and start along; a computer's keys have sound and full screen in their menu.
  const beside = useBeside(), runs = useDesk(), screen = !beside && (runs || route.value.page === 'tv');
  const canSit = route.value.page === 'tv' && !you.value && n < MAX_PLAYERS; // whoever is the host: this is only a seat
  // Somebody has become the host while the settings were open here: what is hidden now must not wait behind the next press of a key.
  useEffect(() => { if (!boss.value) { setPage((p) => (p === 'sound' ? p : null)); setListing(false); } }, [boss.value]);
  const row = lineUp(s.players.map((p) => p.slot), canSit ? 2 : 1);
  const free = row.spots.filter((x) => !s.players.some((p) => p.slot === x.slot)), sitAt = canSit ? free.at(-1)?.slot : undefined;

  // Announce arrivals once, with sound, whichever way the state got here.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(s.players.map((p) => p.id));
    if (known.current) {
      if ([...ids].some((id) => !known.current!.has(id))) audio.sfx('join');
      else if (ids.size < known.current.size) audio.sfx('leave');
    }
    known.current = ids;
  }, [n]);

  const vip = byId(s, s.vip), mine = !!vip && vip.id === you.value;
  const who = s.unhosted || !vip ? 'First one in is the host' : mine ? 'You are the host' : `${nameOf(vip)} is the host`, led = !s.unhosted && !mine ? '. The host starts the show' : '';
  const note = !n ? '4 to 8 players. Every phone is a remote.'
    : choosing ? (choosing === 1 && byId(s, you.value)?.entered === false ? 'Pick your character' : `${choosing === 1 ? 'Someone is' : `${choosing} people are`} picking a character`)
    : missing ? missing === 1 ? 'A CPU player will join in' : `${missing} CPU players will join in`
    : `${n >= MAX_PLAYERS ? 'Full house' : `Room for ${MAX_PLAYERS - n} more`}${led}`;
  const length = `${s.settings.rounds} games, ${minutes(s.settings)} min`;

  const toggle = (p: Page) => { audio.unlock(); audio.sfx(page ? 'ui_close' : 'ui_open'); setPage(page ? null : p); };
  const close = () => { setPage(null); desk.current?.querySelector<HTMLElement>('[aria-expanded=true]')?.focus(); };

  return (
    <section class={`lobby ${row.few ? 'lb-few' : 'lb-many'}`} aria-label="Lobby">
      <LobbyStage players={s.players} line={row} class="lb-stage" />

      <div class="lb-join card in" key={row.few ? 'few' : 'many'} style={{ '--i': 0 }}>
        <Qr text={joinUrl(s.code)} class="lb-qr" />
        <div class="lb-how">
          <h1 class="display">Scan to join</h1>
          <p>or open</p>
          <Fit text={joinHost.value} class="lb-url display" min={42} />
        </div>
        <p class="lb-code display" aria-label={`Room code ${s.code.split('').join(' ')}`}>{[...s.code].map((c, i) => <span key={i} class={i === reading ? 'is-said' : undefined}><i class={c === 'Q' ? 'is-q' : undefined}>{c}</i></span>)}</p>
      </div>

      <Logo class="lb-logo" animate />
      <Host line={greeting} speaking={reading >= 0} class="lb-host" face={-1} />

      <ul class="lb-spots" aria-label="Players">
        {row.spots.map((spot) => <Seat key={spot.slot} p={s.players.find((p) => p.slot === spot.slot)} spot={spot} gap={row.gap} vip={s.unhosted ? null : s.vip} sit={spot.slot === sitAt} />)}
      </ul>

      <div class="lb-desk" ref={desk} tabIndex={-1}>
        {runs || screen ? (
          <div class="lb-keys" role="toolbar" aria-label={runs ? 'Host controls' : 'Screen controls'}>
            {runs && <button type="button" class="lb-key" aria-expanded={!!page && page !== 'sound'} onClick={() => toggle('home')}><Icon name="gear" /><span><b>Settings</b><i>{length}</i></span></button>}
            {screen && <button type="button" class="lb-key lb-icon" aria-label="Sound" title="Sound" aria-expanded={page === 'sound'} onClick={() => toggle('sound')}><Icon name={muted.value ? 'mute' : 'sound'} />{needsTap.value && <b>{Tap()} for sound</b>}</button>}
            {screen && canFull && <button type="button" class="lb-key lb-icon" aria-label={isFull.value ? 'Exit full screen' : 'Full screen'} title="Full screen (F)" onClick={() => { audio.sfx('ui_tap'); toggleFull(); }}><Icon name={isFull.value ? 'exitfull' : 'full'} /></button>}
            {!runs && <p class="lb-length"><Icon name="clock" />{length}</p>}
          </div>
        ) : <p class="lb-length"><Icon name="clock" />{length}</p>}
        <div class="lb-who">
          <Fit as="p" text={who} class="display" min={40} />
          <p>{note}</p>
        </div>
        {runs && s.players.some((p) => !p.bot && p.entered) && <div class="lb-start in-pop"><Button size="l" color="yellow" wide sound="ui_confirm" onPress={() => ui({ a: 'start' })}>Start the show</Button></div>}
      </div>
      <p class="sr" aria-live="polite">{n ? `In the party: ${listNames(s.players.map(nameOf))}. ` : ''}{who}. {note}.</p>

      {page && (boss.value || page === 'sound') && <SettingsPanel s={s} page={page} go={setPage} onClose={close} onGuide={() => { setPage(null); setListing(true); }} />}
      {boss.value && listing && <ChannelGuide s={s} onClose={() => { audio.sfx('ui_close'); setListing(false); }} />}
    </section>
  );
}

/** What lies over one television and its player: the invitation while it is dark, the name once somebody stands there. */
function Seat({ p, spot, gap, vip, sit: canSit }: { p: RoomPlayer | undefined; spot: Spot; gap: number; vip: string | null; sit: boolean }) {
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

  const at = { left: `calc(var(--u) * ${spot.x})`, '--w': gap, '--h': setHeight(spot.w) };
  if (!p) return (
    <li class="lb-spot lb-open" style={at}>
      {canSit
        ? <button type="button" onClick={() => { audio.unlock(); audio.sfx('ui_confirm'); sit(); }}><Icon name="laptop" />Play on this computer</button>
        : <span>Your spot</span>}
    </li>
  );
  const c = charById(p.char), may = boss.value && p.id !== you.value, name = p.entered || p.bot ? nameOf(p) : 'Choosing…', gone = !p.connected && !p.bot;
  return (
    <li data-plate={p.id} class={`lb-spot${gone ? ' lb-away' : ''}`} style={{ ...at, '--me': p.color }}>
      {card && <div class="lb-show" aria-hidden="true"><span>starring in</span><Fit text={c.show} lines={2} class="display" /></div>}
      <span class="lb-badge in-pop" aria-hidden="true"><Shape shape={p.shape} /></span>
      {gone ? <span class="lb-tag">Lost connection</span> : (p.id === vip || p.bot) && <span class="lb-badge lb-role in-pop" key={p.id === vip ? 'vip' : 'cpu'} aria-hidden="true"><Icon name={p.bot ? 'robot' : 'crown'} /></span>}
      <button type="button" class="lb-plate in-pop" style={{ '--wait': '420ms' }} disabled={!may} title={may ? p.bot ? `Remove ${name}` : `Remove ${name}, or make them the host` : undefined} onClick={() => { audio.sfx('ui_tap'); setAsking(!asking); }}>
        <Fit text={name} class="lb-name" />
      </button>
      <span class="sr">{p.id === vip ? 'Host. ' : ''}{p.bot ? 'CPU player.' : ''}</span>
      {asking && may && (
        <div class="lb-kick" role="dialog" aria-label={name}>
          <button type="button" onClick={() => { audio.sfx('leave'); ui({ a: 'kick', pid: p.id }); setAsking(false); }}>Remove</button>
          {!p.bot && p.entered && p.connected && p.id !== vip && <button type="button" onClick={() => { audio.sfx('ui_confirm'); ui({ a: 'host', pid: p.id }); setAsking(false); }}>Make host</button>}
          <button type="button" onClick={() => setAsking(false)}>Keep</button>
        </div>
      )}
    </li>
  );
}
