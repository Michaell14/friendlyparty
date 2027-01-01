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
import { line, said } from '@/shell/lines';
import { LogoMark } from '@/shell/parts/Logo';
import { Antenna, Banner, Countdown, GameHud } from '@/shell/overlay';

/** Starts downloading a game's code and then its music while the instructions are on screen, so play begins without a wait. */
export function preloadGame(id: string) {
  const meta = gameMeta(id);
  if (!meta) return;
  void loadView(id).catch(() => {}).then(() => { if (meta.music !== 'none') preloadMusic(meta.music); });
  if (meta.view === '3d') import('@/engine/stage3d').catch(() => { /* asked for again right after the game itself */ });
}

/** The run that was tried out on this screen. When it comes on for real somebody has to say so: Cathy does in the first game of a party, and always where no 3-2-1 does. */
let tried = 0;

/** `practice`: the run beside the rules. Nothing of it is kept, nobody counts it in, and its music keeps in the background. */
export function GameScreen({ practice }: { practice?: boolean }) {
  const box = useRef<HTMLDivElement>(null), live = useRef<Stage | null>(null);
  const s = shell.value!;
  const game = practice ? { ...s.game!, ...s.practice! } : s.game!;
  const meta = gameMeta(game.id)!, cast = castOf(s.players, game.teams);
  const [failed, setFailed] = useState(false);
  // Until somebody is in, their character goes by its own name.
  const counted = meta.countdown !== false;
  const [now, setNow] = useState(() => (!practice && tried === game.run && (s.round <= 1 || !counted) && !((game.goAt ?? Infinity) <= serverNow()) ? line(meta.secretRoles ? 'redeal' : 'forreal', s.phaseId) : null));
  useEffect(() => {
    if (practice) { tried = s.game!.run; audio.usual = 0.55; return () => { audio.usual = 1; }; }
    tried = 0; // said once, also if this screen has to start over
    const id = now && window.setTimeout(() => void audio.say(now.id), 250);
    return () => { if (id) clearTimeout(id); };
  }, []);
  const rename = () => live.current?.rename((shell.peek()?.players ?? []).filter((p) => p.entered));
  const [hud] = useState(() => signal<HudState>({}));
  const [banner] = useState(() => signal<(Extract<GameEvent, { e: 'banner' }> & { key: number }) | null>(now && !counted ? { e: 'banner', text: 'Now it counts!', sub: meta.secretRoles ? 'And the secrets are new' : undefined, sec: 2.2, key: 0 } : null));

  useEffect(() => {
    let stage: Stage | null = null, dead = false, bannerKey = 0;
    const camera = practice ? undefined : openShutter(s, meta);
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
    <div class="gamescreen" style={{ position: 'absolute', inset: 0, background: practice ? undefined : 'var(--ink)' }}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      <GameHud hud={hud} players={cast} teams={game.teams} solo={game.solo} meta={meta} />
      {!practice && s.twist?.k === 'antenna' && <Antenna twist={s.twist} players={s.players} paused={!!s.paused} n={s.phaseId} />}
      <Banner banner={banner} />
      {now && counted && <p class="gs-now in-pop"><LogoMark class="gs-mark" />{said(now)}</p>}
      {!practice && counted && <Countdown goAt={s.paused ? null : game.goAt} now={serverNow} onBeat={(n) => { if (!n) setNow(null); }} />}
      {failed && <p class="display" role="alert" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--phosphor)', fontSize: 'calc(var(--u) * 60)' }}>Lost the picture. Hang on…</p>}
    </div>
  );
}
