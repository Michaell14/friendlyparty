import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { audio } from '@/engine/audio';

/** Muting keeps the sliders where they are. */
export const muted = signal(false);
let before = 1;
export function toggleMute() {
  muted.value = !muted.value;
  if (muted.value) { before = audio.levels.master || 1; audio.volume({ master: 0 }); } else audio.volume({ master: before });
}

const CHANNELS = [['music', 'Music'], ['sfx', 'Effects'], ['voice', 'Cathy']] as const;
export function SoundPanel() {
  const [levels, set] = useState(() => ({ ...audio.levels }));
  return (
    <div class="snd">
      {CHANNELS.map(([k, name]) => (
        <label key={k}>
          <span>{name}</span>
          <input type="range" min="0" max="1" step="0.05" value={levels[k]} style={{ '--v': levels[k] }}
            onInput={(e) => {
              const v = Number(e.currentTarget.value);
              if (muted.value) toggleMute();
              audio.unlock(); audio.volume({ [k]: v }); set((l) => ({ ...l, [k]: v }));
            }}
            onChange={() => { if (k === 'sfx') audio.sfx('coin'); else if (k === 'voice') audio.babble(260, 'metal'); }} />
        </label>
      ))}
    </div>
  );
}
