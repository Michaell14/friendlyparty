/** Decides what the remote shows. Everything comes from the room state, so a reload lands on the same screen. */
import type { ComponentChildren } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isVip, me, shell, status, ui, you } from '@/engine/net';
import { PLAYER_COLORS } from '@/shared/protocol';
import { Button } from '@/ui/Button';
import { backPressed, setPicture } from './device';
import { Break } from './Break';
import { Guide, preloadPictures } from './Guide';
import { Intro } from './Intro';
import { Join } from './Join';
import { Lobby } from './Lobby';
import { Lost } from './Lost';
import { Sheets } from './Menu';
import { DuelScreen, GoldenKey, preloadSurprises } from './late';
import { Flip, openSheet, sheet, TopBar } from './parts';
import { EyesUp, Play, preloadController } from './Play';
import { Profile } from './Profile';
import { Finale, Results, Standings } from './Results';

function Paused() {
  const p = shell.value!.paused!, lost = p.reason === 'noscreen';
  return (
    <div class="rm-paused" role="status">
      <div class="rm-card">
        <h2 class="display">{lost ? 'The TV went dark' : 'Paused'}</h2>
        <p>{lost ? <>Open <b>{location.host}/tv/{shell.value!.code}</b> on the big screen, or show the picture here.</> : p.by === me.value?.name ? 'You stopped the show.' : `${p.by} stopped the show.`}</p>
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
    case 'intro': return <Intro />;
    case 'play': return <Play />;
    case 'results': return <Results />;
    case 'standings': return <Standings />;
    case 'break': return <Break />;
    case 'duel': return <Suspense fallback={null}><DuelScreen /></Suspense>;
    case 'finale': return <Finale />;
    default: return <EyesUp />;
  }
}

/** The whole remote. Fills its parent; `tools` are extra keys in the name bar (the laptop's sound key). */
export function Remote({ tools }: { tools?: ComponentChildren }) {
  const s = shell.value, m = me.value, st = status.value;
  const [editing, setEditing] = useState(false);
  const back = useRef(backPressed.value);
  useEffect(() => { if (backPressed.value !== back.current) { back.current = backPressed.value; if (you.value) openSheet('leave'); } }, [backPressed.value]);
  // Being kicked back to the lobby or into a game closes whatever was open for the old phase.
  useEffect(() => { setEditing(false); if (sheet.peek() !== 'menu' && sheet.peek() !== 'leave') sheet.value = null; }, [s?.phase]);

  useEffect(() => { if (you.value) { const id = setTimeout(() => { preloadController(); preloadSurprises(); preloadPictures(); }, 400); return () => clearTimeout(id); } }, [you.value]);

  const seated = !!s && !!m && st !== 'failed';
  const look = m ? PLAYER_COLORS[m.slot] : null;
  const screen = !seated ? 'join' : !m.entered || (editing && s.phase === 'lobby') ? 'profile' : s.phase;
  return (
    <div class={`rm rm-is-${screen}`} style={look ? { '--me': look.color, '--me-dark': look.dark } : { '--me': 'var(--cyan)', '--me-dark': '#0a8792' }} data-screen={screen}>
      <div class="rm-in" inert={!!sheet.value}>
        {seated && <TopBar slim={screen === 'play'} tools={tools} />}
        <main class="rm-main" key={seated ? `${screen}${s.phaseId}` : 'join'}>
          {seated ? <Screen editing={editing} edit={setEditing} /> : <Join full={st === 'online' && !!s && !m} />}
        </main>
      </div>
      {seated && <GoldenKey />}
      {seated && screen !== 'profile' && <Flip id={s.phaseId} />}
      {seated && s.paused && m.entered && <Paused />}
      {seated && <Lost />}
      <Sheets />
    </div>
  );
}

