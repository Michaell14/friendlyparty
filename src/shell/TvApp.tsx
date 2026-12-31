/** Everything the shared screen shows between switching it on and the credits. */
import { lazy, Suspense } from 'preact/compat';
import { useEffect } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { shell, status } from '@/engine/net';
import { route } from '@/route';
import type { RoomPhase, ShellState } from '@/shared/protocol';
import type { TrackName } from '@/shared/sounds';
import { needsTap, useTvDevice } from './device';
import { boss, metaOf, tone } from './lib';
import { CoverBack } from './parts/Cover';
import { Flip } from './parts/Flip';
import { HostMenu } from './parts/HostMenu';
import { Motif, type MotifKind } from './parts/Motif';
import { Paused } from './parts/Paused';
import { Signal } from './parts/Signal';
import { Icon } from './parts/icons';
import { Finale } from './screens/Finale';
import { Guide } from './screens/Guide';
import { Intro } from './screens/Intro';
import { Lobby } from './screens/Lobby';
import { Results } from './screens/Results';
import { Standings } from './screens/Standings';
import './tv.css';

// The drawing engine arrives while people are still joining, not before the lobby can show its code.
const GameScreen = lazy(() => import('@/ui/GameScreen').then((m) => ({ default: m.GameScreen })));
const Reactions = lazy(() => import('@/shell/overlay').then((m) => ({ default: m.Reactions })));

const MUSIC: Partial<Record<RoomPhase, TrackName>> = { lobby: 'lobby', guide: 'guide', intro: 'guide', results: 'results', standings: 'results', finale: 'finale' };

let mounted = 0;

/** One flat colour and one test-card shape per screen. */
function field(s: ShellState): { color: string; motif?: MotifKind; x?: number; y?: number } {
  switch (s.phase) {
    case 'lobby': return { color: '#3d5bff', motif: 'rings', x: 960, y: 760 };
    case 'guide': return { color: '#ffd60a', motif: 'fan', x: 960, y: 1240 };
    case 'intro': return { color: metaOf(s.game!.id).color };
    case 'results': return { color: metaOf(s.results!.gameId).color, motif: 'fan', x: 960, y: 1010 };
    case 'standings': return { color: '#35d07f', motif: 'quarters' };
    case 'finale': return { color: '#d42a3c' };
    default: return { color: '#17122b' };
  }
}

function Screen({ s }: { s: ShellState }) {
  switch (s.phase) {
    case 'lobby': return <Lobby s={s} />;
    case 'guide': return <Guide s={s} />;
    case 'intro': return <Intro s={s} />;
    case 'play': return <GameScreen key={s.game!.run} />;
    case 'results': return <Results s={s} />;
    case 'standings': return <Standings s={s} />;
    case 'finale': return <Finale s={s} />;
    default: return null;
  }
}

export default function TvApp() {
  const s = shell.value;
  useTvDevice();

  const track = s ? MUSIC[s.phase] : undefined;
  useEffect(() => { if (track) audio.music(track); }, [track, needsTap.value]);
  // Sitting down at the TV swaps this whole tree for the laptop's, with the same tune: only go quiet if nothing took over.
  useEffect(() => { mounted++; return () => { mounted--; setTimeout(() => { if (!mounted) audio.music(null); }, 100); }; }, []);

  // Refreshing the TV must come back to the same party, so its code goes into the address.
  useEffect(() => { if (s?.code && route.value.page === 'tv') history.replaceState(null, '', `/tv/${s.code}`); }, [s?.code]);

  // Fetch what the first game will need while everyone is still choosing a character.
  useEffect(() => { const id = window.setTimeout(() => { void import('@/ui/GameScreen'); }, 2500); return () => clearTimeout(id); }, []);

  const f = s ? field(s) : { color: '#17122b' as string };
  return (
    <main class="tv" style={{ background: f.color }} data-phase={s?.phase ?? 'off'}>
      {'motif' in f && f.motif && <Motif key={s!.phase} kind={f.motif} color={tone(f.color, 0.09)} x={f.x} y={f.y} />}
      {s?.phase === 'intro' && <div class="cover tv-cover"><CoverBack meta={metaOf(s.game!.id)} /></div>}
      <div class={`tv-frame ${s?.phase === 'play' ? '' : 'tv-open'}`}>
        {s && <Suspense fallback={null}><div class="tv-screen" key={s.phaseId}><Screen s={s} /></div></Suspense>}
        <Suspense fallback={null}>{s && <Reactions />}</Suspense>
        {s?.paused && <Paused s={s} />}
        {s && boss.value && s.phase !== 'lobby' && <HostMenu s={s} />}
        {s && needsTap.value && <p class="tv-tap"><Icon name="sound" />Tap anywhere for sound</p>}
        <Signal s={s} status={status.value} />
      </div>
      {s && <Flip phase={s.phase} id={s.phaseId} />}
    </main>
  );
}
