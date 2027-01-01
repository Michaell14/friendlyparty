/**
 * The controls of a game as a row of pictures: the very keys people are about to get, with the word that is on them, and under each what
 * else there is to say. On the TV and, fetched later, on the phones. Sizes: --art is the height of the pictures, the words follow the font size.
 */
import type { Taught as Lesson } from '@/controller/teach';
import { Caps, KeyArt, StickArt } from '@/controller/look';
import { fits } from '@/controller/words';
import { caption } from '@/shared/intro';
import { ControlIcon } from '@/shell/parts/icons';
import './taught.css';

/** W A S D and the arrow keys as they lie on the keyboard: one on top, three below. */
const cross = (keys: string[]) => { const top = keys.findIndex((k) => k === 'W' || k === '↑'); return keys.length === 4 && top >= 0 ? [keys[top]!, ...keys.filter((_, i) => i !== top)] : null; };

function Keyboard({ t }: { t: Lesson }) {
  const four = cross(t.caps);
  if (four) return <span class="te-four"><Caps keys={four.slice(0, 1)} /><Caps keys={four.slice(1)} /></span>;
  if (!t.caps.length || t.caps[0] === 'Mouse') return <ControlIcon icon={t.icon} />;
  return <Caps keys={t.caps} />;
}

function Art({ t, dot, size, each }: { t: Lesson; dot?: string; size: number; each: boolean }) {
  if (t.stick) return <StickArt axis={t.stick} dot={dot} knob={`te-knob is-${t.stick}`} />;
  if (!t.keys.length) return <ControlIcon icon={t.icon} />;
  const keys = t.keys.map((k, i) => <KeyArt key={k.shape + i} {...k} size={size} face={`te-face is-${t.icon}`} />);
  return <>{each ? keys.map((k, i) => <span key={i} class="te-key">{k}{t.keys[i]!.label}</span>) : keys}</>;
}

const spoken = (t: Lesson, caps: boolean) => {
  const by = caps ? t.caps.join(' ') : t.stick ? 'Stick' : t.keys.map((k) => k.label).filter(Boolean).join(', ');
  return by && by.toLowerCase() !== t.label.toLowerCase() ? `${by}: ${t.label}` : t.label;
};

/** `caps`: for somebody at a keyboard. `say`: the keys are drawn so small that their words have to stand beside them. `live`: the one that shows how it is used right now. `size`: how wide a key is on screen, in px; its word stays readable. */
export function Taught({ list: said, caps = false, say = false, live = -1, dot, size = 100, class: cls = '' }: { list: Lesson[]; caps?: boolean; say?: boolean; live?: number; dot?: string; size?: number; class?: string }) {
  // "Tap a lane" is for a thumb. Somebody at a keyboard presses it.
  const list = caps ? said.map((t) => ({ ...t, label: fits(t.label, { keys: true, picture: false }, t.icon !== 'choose') })) : said;
  return (
    <ul class={`te ${cls}`} aria-label="Controls" style={{ '--m': list.find((t) => t.keys.length)?.keys[0]!.color }}>
      {list.map((t, i) => {
        // Several keys that say it all between them: each small one has its own word below, not a list of them on the side.
        const short = caption(t.label, t.keys), each = say && !caps && !short && t.keys.length > 1;
        const many = !caps && t.keys.length > 2;
        const word = caps || (say && !each) || (size < 80 && t.keys.some((k) => k.label.length > 6)) ? t.label : short;
        return (
          <li key={t.icon + t.label} class={`${live === i ? 'is-live' : ''}${many ? ' is-wide' : ''}`}>
            <span class={`te-art${many ? ' is-many' : ''}`} aria-hidden="true">{caps ? <Keyboard t={t} /> : <Art t={t} dot={dot} size={size} each={each} />}</span>
            {word && <span class="te-word" aria-hidden="true">{word}</span>}
            <span class="sr">{spoken(t, caps)}</span>
          </li>
        );
      })}
    </ul>
  );
}
