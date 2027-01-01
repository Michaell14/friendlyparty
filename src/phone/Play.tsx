/** During a game the whole remote belongs to the controller. Between inputs: eyes up. */
import type { ComponentChildren } from 'preact';
import { Suspense } from 'preact/compat';
import { useContext } from 'preact/hooks';
import { controller, me, shell } from '@/engine/net';
import { load } from '@/screen';
import { HasPicture, Motif, Reactions, Star, Strap, useReacting, useWatch } from './parts';

// Fetched while people pick a character, so joining itself stays light.
const loadController = () => import('@/controller');
const { Screen: Controller } = load('controller', () => loadController().then((m) => ({ default: m.Controller })));
export const preloadController = () => void loadController().catch(() => { /* asked for again when a game starts */ });

export function Play() {
  const c = controller.value, m = me.value!;
  const picture = useContext(HasPicture);
  if (!c.spec) return <EyesUp />;
  // The laptop's side panel is taller than any form needs; phones keep every pixel for the controls.
  return <div class="rm-play">{picture && <Reactions row />}<Suspense fallback={null}><Controller spec={c.spec} time={c.time} at={c.at} player={m} /></Suspense></div>;
}

export function EyesUp({ title, sub, children }: { title?: string; sub?: string; children?: ComponentChildren }) {
  const s = shell.value!, m = me.value!, react = useReacting(), watch = useWatch();
  const inGame = s.phase !== 'play' || s.game?.teams.some((t) => t.includes(m.id));
  return (
    <div class="rm-lobby">
      <Motif kind="rings" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react ? 'cheer' : 'idle'} mood={react ? 'love' : 'normal'} />
        <div class="rm-stage-strap" aria-live="polite"><Strap top={title ?? watch.eyes} bottom={sub ?? (inGame ? 'Nothing to press right now' : 'You are in from the next game')} /></div>
      </section>
      <Reactions />
      {children}
    </div>
  );
}
