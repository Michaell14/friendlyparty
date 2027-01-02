/** Everything the shared screen shows between switching it on and the credits. */
import { Suspense } from 'preact/compat';
import { useEffect } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { Tap } from '@/engine/device';
import { shell, status } from '@/engine/net';
import { remember, route } from '@/route';
import { load, part } from '@/screen';
import type { RoomPhase, ShellState } from '@/shared/protocol';
import type { TrackName } from '@/shared/sounds';
import { useBeside, useDesk } from './beside';
import { needsTap, useTvDevice } from './device';
import { boss, byId, metaOf, tone } from './lib';
import { Back } from './parts/Back';
import { CodePlate, showsCode } from './parts/CodePlate';
import { CoverBack } from './parts/Cover';
import { Flip } from './parts/Flip';
import { HostMenu } from './parts/HostMenu';
import { Motif, type MotifKind } from './parts/Motif';
import { Paused } from './parts/Paused';
import { Signal } from './parts/Signal';
import { Icon } from './parts/icons';
import { Guide } from './screens/Guide';
import { Intro } from './screens/Intro';
import { Lobby } from './screens/Lobby';
import { Results } from './screens/Results';
import { Standings } from './screens/Standings';
import './tv.css';

// The drawing engine arrives while people are still joining, not before the lobby can show its code.
const game = () => import('@/ui/GameScreen');
const { Screen: GameScreen } = load('game', () => game().then((m) => ({ default: m.GameScreen })));
// Not every party gets these. They are fetched while people still choose a character, together with the drawing engine.
const pirate = () => import('./screens/Pirate'), duel = () => import('./screens/Duel');
const { Screen: Pirate } = load('pirate', () => pirate().then((m) => ({ default: m.Pirate })));
const { Screen: Duel } = load('duel', () => duel().then((m) => ({ default: m.Duel })));
// Once per evening, at the very end.
const finale = () => import('./screens/Finale');
const { Screen: Finale } = load('finale', () => finale().then((m) => ({ default: m.Finale })));
// Only long parties have a break.
const { Screen: Break } = load('break', () => import('./screens/Break').then((m) => ({ default: m.Break })));
const Reactions = part(() => import('@/shell/overlay').then((m) => ({ default: m.Reactions })));

const MUSIC: Partial<Record<RoomPhase, TrackName>> = { lobby: 'lobby', guide: 'guide', results: 'results', standings: 'results', break: 'cozy', finale: 'finale', duel: 'quiz' };
const hijacked = (s: ShellState) => s.phase === 'intro' && s.twist?.k === 'pirate';
/** Undefined leaves it to the screen, null is silence: when both cards of the duel are on the table, nobody plays. */
function tune(s: ShellState): TrackName | null | undefined {
  if (hijacked(s)) return 'sneaky';
  if (s.phase === 'intro') return undefined; // the game brings its own, and until then the last one plays on
  if (s.duel && s.phase === 'duel' && (s.duel.outcome || s.duel.decided.length > 1)) return null;
  return MUSIC[s.phase];
}

let mounted = 0;

/** One flat colour and one test-card shape per screen. */
function field(s: ShellState): { color: string; motif?: MotifKind; x?: number; y?: number } {
  switch (s.phase) {
    case 'lobby': return { color: '#3d5bff', motif: 'rings', x: 960, y: 760 };
    case 'guide': return { color: '#ffd60a', motif: 'fan', x: 960, y: 1240 };
    // Nothing about a hijacked game may show, its colour least of all.
    case 'intro': return hijacked(s) ? { color: '#17122b' } : { color: metaOf(s.game!.id).color };
    case 'results': return { color: metaOf(s.results!.gameId).color, motif: 'fan', x: 960, y: 1010 };
    case 'standings': return { color: '#35d07f', motif: 'quarters' };
    case 'break': return { color: '#137a73', motif: 'card' };
    case 'duel': return { color: '#4a1a5e' };
    case 'finale': return { color: '#d42a3c' };
    default: return { color: '#17122b' };
  }
}

const duelist = (s: ShellState, i: 0 | 1) => byId(s, s.duel!.pids[i])?.color ?? '#17122b';

function Screen({ s }: { s: ShellState }) {
  switch (s.phase) {
    case 'lobby': return <Lobby s={s} />;
    case 'guide': return <Guide s={s} />;
    case 'intro': return hijacked(s) ? <Pirate s={s} /> : <Intro s={s} picture={s.practice && <GameScreen key={s.practice.run} practice />} />;
    case 'play': return <GameScreen key={s.game!.run} />;
    case 'results': return <Results s={s} />;
    case 'standings': return <Standings s={s} />;
    case 'break': return <Break s={s} />;
    case 'duel': return s.duel ? <Duel s={s} /> : null;
    case 'finale': return <Finale s={s} />;
    default: return null;
  }
}

export default function TvApp() {
  const s = shell.value;
  useTvDevice();

  const track = s ? tune(s) : undefined;
  useEffect(() => { if (track !== undefined) audio.music(track, track ? { vol: track === 'cozy' ? 0.5 : 1 } : { fade: 0.5 }); }, [track, needsTap.value]);
  // Sitting down at the TV swaps this whole tree for the laptop's, with the same tune: only go quiet if nothing took over.
  useEffect(() => { mounted++; return () => { mounted--; setTimeout(() => { if (!mounted) audio.music(null); }, 100); }; }, []);

  // Refreshing the TV must come back to the same party, so its code goes into the address. The front page knows it too, for a closed tab.
  useEffect(() => { if (s?.code && route.value.page === 'tv') { history.replaceState(null, '', `/tv/${s.code}`); remember(`tv/${s.code}`); document.title = `Party ${s.code} · Friendly Party`; } }, [s?.code]);

  // Fetch what the first game will need while everyone is still choosing a character.
  useEffect(() => { const id = window.setTimeout(() => { for (const f of [game, pirate, duel, finale]) f().catch(() => { /* asked for again when it is time */ }); }, 2500); return () => clearTimeout(id); }, []);

  const beside = useBeside(), desk = useDesk() || (!beside && route.value.page === 'tv'); // in the lobby its sound key says it
  const hint = s && needsTap.value && !(s.phase === 'lobby' && desk);
  const f = s ? field(s) : { color: '#17122b' as string };
  return (
    <main class="tv" style={{ background: f.color }} data-phase={s?.phase ?? 'off'}>
      {'motif' in f && f.motif && <Motif key={s!.phase} kind={f.motif} color={tone(f.color, 0.09)} x={f.x} y={f.y} />}
      {s?.phase === 'intro' && !hijacked(s) && <div class="cover tv-cover"><CoverBack meta={metaOf(s.game!.id)} /></div>}
      <div class={`tv-frame${s?.phase === 'play' ? '' : ' tv-open'}${s?.phase === 'intro' && !hijacked(s) ? ' is-practice' : ''}${hint ? ' has-tap' : ''}`}>
        {s && <Suspense fallback={null}><div class="tv-screen" key={s.phaseId}><Screen s={s} /></div></Suspense>}
        {s && !s.paused && showsCode(s) && <CodePlate code={s.code} />}
        <Suspense fallback={null}>{s && <Reactions />}</Suspense>
        {s?.paused && <Paused s={s} />}
        {s && (boss.value || route.value.page === 'tv') && s.phase !== 'lobby' && <HostMenu s={s} />}
        {hint && <p class="tv-tap"><Icon name="sound" />{Tap()} anywhere for sound</p>}
        {s && <Back s={s} />}
        <Signal s={s} status={status.value} />
      </div>
      {s && <Flip phase={s.phase} id={s.phaseId} sides={s.duel ? [duelist(s, 0), duelist(s, 1)] : undefined} />}
    </main>
  );
}
