/** The live minigame on a TV or laptop: connects the network stream to a Stage and overlays the house HUD. */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, preloadMusic } from '@/engine/audio';
import { onStream, serverNow, setView, shell } from '@/engine/net';
import { reloadOnce, settled } from '@/engine/reload';
import { Stage } from '@/engine/stage';
import { gameMeta } from '@/games/registry';
import { loadView } from '@/games/views';
import { castOf } from '@/shared/scoring';
import { nameOf } from '@/shared/text';
import type { HudState } from '@/shared/types';
import type { GameEvent } from '@/shared/runner';
import { openShutter } from '@/shell/albumShutter';
import { Antenna, Banner, Countdown, GameHud } from '@/shell/overlay';

/** Starts downloading a game's code and then its music while the instructions are on screen, so play begins without a wait. */
export function preloadGame(id: string) {
  const meta = gameMeta(id);
  if (!meta) return;
  void loadView(id).catch(() => {}).then(() => { if (meta.music !== 'none') preloadMusic(meta.music); });
  if (meta.view === '3d') import('@/engine/stage3d').catch(() => { /* asked for again right after the game itself */ });
}

export function GameScreen() {
  const box = useRef<HTMLDivElement>(null), live = useRef<Stage | null>(null);
  const s = shell.value!;
  const game = s.game!;
  const meta = gameMeta(game.id)!, cast = castOf(s.players, game.teams);
  const [failed, setFailed] = useState(false);
  // Until somebody is in, their character goes by its own name.
  const rename = () => live.current?.rename((shell.peek()?.players ?? []).filter((p) => p.entered));
  const [hud] = useState(() => signal<HudState>({}));
  const [banner] = useState(() => signal<(Extract<GameEvent, { e: 'banner' }> & { key: number }) | null>(null));

  useEffect(() => {
    let stage: Stage | null = null, dead = false, bannerKey = 0;
    const camera = openShutter(s, meta);
    // Messages can arrive before the view's code has: keep them so nothing is lost.
    const early: Parameters<Parameters<typeof onStream>[0]>[0][] = [];
    const feed = (m: (typeof early)[number]) => {
      if (m.t === 'snap' && m.g === game.run) stage!.buffer.push(m.time, m.d, !!m.full);
      else if (m.t === 'ev' && m.g === game.run) stage!.buffer.pushEvent(m.time, m.ev);
    };
    const off = onStream((m) => { if (stage) feed(m); else if (m.t === 'snap' || m.t === 'ev') early.push(m); });
    if (meta.music === 'none') audio.music(null, { fade: 0.5 }); else audio.music(meta.music);
    loadView(game.id).then(async (factory) => {
      if (dead) return;
      const st = new Stage(box.current!, {
        meta, factory, players: cast.map((p) => ({ ...p, name: nameOf(p) })), teams: game.teams, solo: game.solo, shutter: camera,
        onHud: (h) => { hud.value = h ?? {}; },
        onBanner: (b) => { banner.value = { ...b, key: ++bannerKey }; },
      });
      await st.start();
      if (dead) { st.dispose(); return; }
      stage = live.current = st;
      settled('picture');
      rename(); // somebody may have typed their name while the stage was going up
      if (import.meta.env.DEV) (window as any).stage = st;
      if (!early.some((m) => m.t === 'snap' && m.full)) setView(true); // ask for a complete snapshot
      for (const m of early.splice(0)) feed(m);
    }).catch((err) => {
      console.error(err);
      if (dead) return;
      setFailed(true);
      void reloadOnce('picture', () => !dead); // mostly a download that broke off, and the game has just begun
    });
    return () => { dead = true; off(); stage?.dispose(); stage = live.current = null; camera?.close(); };
  }, [game.run]);
  useEffect(rename, [cast.map((p) => p.entered && p.name).join()]);

  return (
    <div class="gamescreen" style={{ position: 'absolute', inset: 0, background: 'var(--ink)' }}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      <GameHud hud={hud} players={cast} teams={game.teams} solo={game.solo} meta={meta} />
      {s.twist?.k === 'antenna' && <Antenna twist={s.twist} players={s.players} paused={!!s.paused} n={s.phaseId} />}
      <Banner banner={banner} />
      {meta.countdown !== false && <Countdown goAt={s.paused ? null : game.goAt} now={serverNow} />}
      {failed && <p class="display" role="alert" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--phosphor)', fontSize: 'calc(var(--u) * 60)' }}>Lost the picture. Hang on…</p>}
    </div>
  );
}
