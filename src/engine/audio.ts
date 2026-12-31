/** Sound engine. PLACEHOLDER implementation; the interface is final. */
import type { SfxName, TrackName } from '@/shared/sounds';

export interface AudioEngine {
  /** Must be called from a user gesture once. Safe to call repeatedly. */
  unlock(): void;
  readonly unlocked: boolean;
  /** Preload what a game needs (small devices only load on demand). */
  sfx(name: SfxName, o?: { vol?: number; rate?: number; pan?: number }): void;
  /** Crossfades. null fades out. Restarting the playing track is a no-op. */
  music(track: TrackName | null, o?: { fade?: number; vol?: number }): void;
  /** Speed the music up slightly for the last seconds. 1 = normal. */
  musicRate(rate: number): void;
  /** Announcer line by id (public/audio/voice/<id>.mp3); music ducks while it plays. Resolves when finished; unknown ids resolve at once. */
  say(line: string): Promise<void>;
  /** Short gibberish syllable for speech bubbles. */
  babble(hz: number, tone: 'round' | 'buzzy' | 'airy' | 'metal'): void;
  volume(v: Partial<{ master: number; music: number; sfx: number; voice: number }>): void;
  readonly levels: { master: number; music: number; sfx: number; voice: number };
  /** Seconds into the current track, corrected for output latency, or null when silent. */
  position(): number | null;
}

export const audio: AudioEngine = {
  unlock() {}, unlocked: false, sfx() {}, music() {}, musicRate() {}, say: async () => {}, babble() {}, volume() {},
  levels: { master: 1, music: 0.6, sfx: 1, voice: 1 }, position: () => null,
};
