/** Decides what the remote shows. Everything comes from the room state, so a reload lands on the same screen. */
import type { ComponentChildren } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isVip, me, shell, status, ui, you } from '@/engine/net';
import { followBox } from '@/engine/older';
import { practising } from '@/shared/intro';
import { PLAYER_COLORS } from '@/shared/protocol';
import { Button } from '@/ui/Button';
import { loadCast } from '@/ui/Portrait';
import { load } from '@/screen';
import { backPressed, setPicture } from './device';
import { Join } from './Join';
import { Lobby } from './Lobby';
import { Lost } from './Lost';
import { DuelScreen, Finale, GoldenKey, preloadSurprises } from './late';
import { Flip, openSheet, sheet, TopBar } from './parts';
import { EyesUp, Play, preloadController } from './Play';
import { Profile } from './Profile';

const show = () => import('./Show');
type Show = Awaited<ReturnType<typeof show>>;
const late = (part: 'Break' | 'Guide' | 'Intro' | 'Results' | 'Sheets' | 'Standings') => load('show', () => show().then((m: Show) => ({ default: m[part] }))).Screen;
const Break = late('Break'), Guide = late('Guide'), Intro = late('Intro'), Results = late('Results'), Sheets = late('Sheets'), Standings = late('Standings');

/**
 * What the phone will need later, most urgent first, so that nobody waits for it: the cast is what they are looking at, the show and the
 * controls are next, and surprises come up rarely. If something fails here it is simply asked for again when it is time.
 */
async function preload() {
  await loadCast();
  preloadController();
  const later = await show().catch(() => null);
  later?.preloadLesson(); later?.preloadPictures(); preloadSurprises();
}
/** For the rare phone that gets here before its download: nothing for a moment, then the usual face. */
function Soon() {
  const [on, set] = useState(false);
  useEffect(() => { const id = setTimeout(set, 300, true); return () => clearTimeout(id); }, []);
  return on ? <EyesUp sub="One moment" /> : null;
}

function Paused() {
  const p = shell.value!.paused!, lost = p.reason === 'noscreen';
  return (
    <div class="rm-paused" role="status">
      <div class="rm-card">
        <h2 class="display">{lost ? 'The TV went dark' : 'Paused'}</h2>
        <p>{lost ? <>Open <b>{location.host}/tv/{shell.value!.code}</b> on the big screen, or show the picture here.</> : p.by === me.value?.name ? 'You stopped the show.' : `${p.by === 'the TV' ? 'Somebody at the TV' : p.by} stopped the show.`}</p>
        {lost ? <Button wide color="yellow" onPress={() => setPicture(true)}>Show it here</Button> : isVip.value ? <Button wide color="yellow" sound="ui_confirm" onPress={() => ui({ a: 'resume' })}>Carry on</Button> : null}
      </div>
    </div>
  );
}

function Screen({ editing, edit }: { editing: boolean; edit: (on: boolean) => void }) {
  const s = shell.value!, m = me.value!;
  if (!m.entered) return <Profile key={m.id} />;
  switch (s.phase) {
    case 'lobby': return editing ? <Profile key="edit" done={() => edit(false)} /> : <Lobby edit={() => edit(true)} />;
    case 'guide': return <Guide />;
    case 'intro': return practising(s, m.id) ? <Play /> : <Intro />;
    case 'play': return <Play />;
    case 'results': return <Results />;
    case 'standings': return <Standings />;
    case 'break': return <Break />;
    case 'duel': return <Suspense fallback={null}><DuelScreen /></Suspense>;
    case 'finale': return s.finale ? <Suspense fallback={null}><Finale /></Suspense> : null;
    default: return <EyesUp />;
  }
}

type Editing = [boolean, (on: boolean) => void];

const TITLE = document.title;
/**
 * A new screen names the tab and takes the focus, or a screen reader would stay behind on keys that are gone. What it says first is the
 * headline and whatever that screen reports. Nobody who is already doing something is interrupted.
 */
function useArrival(key: string) {
  useEffect(() => {
    const id = setTimeout(() => {
      const main = document.querySelector<HTMLElement>('.rm-main'), name = (main ?? document).querySelector('h1')?.textContent ?? 'On air';
      document.title = `${name} · Friendly Party`;
      if (!main || document.activeElement !== document.body) return;
      const told = main.querySelector<HTMLElement>('[role=status], [aria-live]')?.innerText ?? '';
      main.setAttribute('aria-label', told.startsWith(name) ? told : `${name}. ${told}`);
      main.focus({ preventScroll: true });
    }, 400);
    return () => { clearTimeout(id); document.title = TITLE; };
  }, [key]);
}

/** What every remote does on the side, whatever it looks like. */
export function useRemote(setEditing: (on: boolean) => void, editing = false) {
  useArrival(`${shell.value?.phaseId}${!!shell.value && practising(shell.value, me.value?.id)}${me.value?.entered}${editing}${status.value === 'failed'}`);
  const phase = shell.value?.phase, back = useRef(backPressed.value), was = useRef(phase);
  useEffect(() => { if (backPressed.value !== back.current) { back.current = backPressed.value; if (you.value) openSheet('leave'); } }, [backPressed.value]);
  // Being kicked back to the lobby or into a game closes whatever was open for the old phase.
  useEffect(() => { if (was.current === phase) return; was.current = phase; setEditing(false); if (!['menu', 'comfort', 'leave'].includes(sheet.peek() as string)) sheet.value = null; }, [phase]);

  useEffect(() => { if (you.value) { const id = setTimeout(() => { void preload(); }, 400); return () => clearTimeout(id); } }, [you.value]);
}

/** The whole remote. Fills its parent; `tools` are extra keys in the name bar (the laptop's sound key). */
export function Remote({ tools, mirror }: { tools?: ComponentChildren; /** the laptop decides itself whether somebody is changing their character */ mirror?: Editing }) {
  const s = shell.value, m = me.value, st = status.value;
  const own = useState(false), [editing, setEditing] = mirror ?? (own as Editing);
  useRemote(setEditing, editing);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => followBox(box.current!), []);

  const seated = !!s && !!m && st !== 'failed';
  const look = m ? PLAYER_COLORS[m.slot] : null;
  const screen = !seated ? 'join' : !m.entered || (editing && s.phase === 'lobby') ? 'profile' : practising(s, m.id) ? 'play' : s.phase; // in practice it is the remote of the game, as it will be
  return (
    <div class={`rm rm-is-${screen}`} ref={box} style={look ? { '--me': look.color, '--me-dark': look.dark } : { '--me': 'var(--cyan)', '--me-dark': '#0a8792' }} data-screen={screen}>
      <div class="rm-in" inert={!!sheet.value}>
        {seated && <TopBar slim={screen === 'play'} tools={tools} />}
        <main class="rm-main" tabIndex={-1} key={seated ? `${screen}${s.phaseId}` : 'join'}>
          {seated ? <Suspense fallback={<Soon />}><Screen editing={editing} edit={setEditing} /></Suspense> : <Join full={st === 'online' && !!s && !m} />}
        </main>
      </div>
      {seated && <GoldenKey />}
      {seated && screen !== 'profile' && <Flip id={s.phaseId} />}
      {seated && s.paused && m.entered && <Paused />}
      {seated && <Lost />}
      {sheet.value && <Suspense fallback={null}><Sheets /></Suspense>}
    </div>
  );
}

