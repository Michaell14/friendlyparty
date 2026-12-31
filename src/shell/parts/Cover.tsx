/** A minigame's title card, like the programme pictures in a listings magazine: channel number, colours, emblem. */
import type { GameCategory, GameMeta } from '@/shared/types';
import { channelNo, mix, textOn, tone } from '../lib';
import { EMBLEMS } from './emblems';
import './cover.css';

/** One backdrop per category, so a glance tells quizzes from races before anyone reads a word. 480×320. */
const BACKDROPS: Record<GameCategory, string> = {
  action: 'M240 160L560-60V20zM240 160L560 90V170zM240 160L560 240V330zM240 160L420 420H300zM240 160L180 420H60zM240 160L-80 400V300zM240 160L-80 220V140zM240 160L-80 70V-20zM240 160L60-90H180zM240 160L300-90H420z',
  race: 'M-20 40H500V76H-20zM-20 112H500V148H-20zM-20 184H500V220H-20zM-20 256H500V292H-20z',
  sport: 'M240 20a140 140 0 1 0 .1 0zM240 52a108 108 0 1 1-.1 0zM232-10h16v340h-16zM-20 60H70V260H-20V240H50V80H-20zM500 60H410V260H500V240H430V80H500z',
  reflex: 'M240-120a280 280 0 1 0 .1 0zM240-70a230 230 0 1 1-.1 0zM240-20a180 180 0 1 0 .1 0zM240 30a130 130 0 1 1-.1 0zM240 80a80 80 0 1 0 .1 0z',
  rhythm: 'M0 200h40v120H0zM60 120h40v200H60zM120 170h40v150h-40zM180 70h40v250h-40zM240 140h40v180h-40zM300 40h40v280h-40zM360 150h40v170h-40zM420 90h40v230h-40z',
  luck: 'M60 0l60 60-60 60L0 60zM180 0l60 60-60 60-60-60zM300 0l60 60-60 60-60-60zM420 0l60 60-60 60-60-60zM60 200l60 60-60 60-60-60zM180 200l60 60-60 60-60-60zM300 200l60 60-60 60-60-60zM420 200l60 60-60 60-60-60zM120 100l60 60-60 60-60-60zM240 100l60 60-60 60-60-60zM360 100l60 60-60 60-60-60z',
  trivia: 'M0 0h240v160H0zM240 160h240v160H240z',
  puzzle: 'M0 0h96v80H0zM192 0h96v80h-96zM384 0h96v80h-96zM96 80h96v80H96zM288 80h96v80h-96zM0 160h96v80H0zM192 160h96v80h-96zM384 160h96v80h-96zM96 240h96v80H96zM288 240h96v80h-96z',
  words: 'M30 40h420v18H30zM30 92h300v18H30zM30 144h380v18H30zM30 196h240v18H30zM30 248h400v18H30zM30 300h200v18H30z',
  drawing: 'M-20 250C60 60 120 330 200 170S330 20 380 170s80 60 130-60v36C470 230 420 290 372 210S280 110 230 220 70 330-20 300z',
  social: 'M0 0a160 160 0 0 0 160 160V0zM320 0a160 160 0 0 1-160 160V0zM320 0a160 160 0 0 0 160 160V0zM0 320a160 160 0 0 1 160-160v160zM320 320a160 160 0 0 0-160-160v160zM320 320a160 160 0 0 1 160-160v160z',
};
/** Used until a game has its own emblem. */
const STAND_IN = '<circle class="a" cx="50" cy="50" r="38"/><path class="k" d="M41 32l26 18-26 18z"/>';

export function Emblem({ meta, class: cls = '' }: { meta: GameMeta; class?: string }) {
  // The second colour would vanish on a field of nearly the same shade.
  const a = Math.abs(lum(meta.color) - lum(meta.color2)) < 0.03 ? mix(meta.color2, '#f6f7ff', 0.5) : meta.color2;
  return <svg class={`emb ${cls}`} viewBox="0 0 100 100" aria-hidden="true" style={{ '--a': a, '--c': meta.color }} dangerouslySetInnerHTML={{ __html: EMBLEMS[meta.id] ?? STAND_IN }} />;
}
const lum = (hex: string) => [1, 3, 5].reduce((s, i, n) => s + (parseInt(hex.slice(i, i + 2), 16) / 255) * [0.3, 0.59, 0.11][n]!, 0);

/** Pattern and cropped channel number. Fills its box; also the backdrop of the intro, so a picked card can grow into it. */
export const CoverBack = ({ meta, number = true }: { meta: GameMeta; number?: boolean }) => (
  <>
    <svg class="cover-back" viewBox="0 0 480 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={BACKDROPS[meta.category]} fill={tone(meta.color, 0.1)} fill-rule="evenodd" /></svg>
    {number && <b class="cover-no display" aria-hidden="true" style={{ color: tone(meta.color, 0.26) }}>{channelNo(meta.channel)}</b>}
  </>
);

export const Cover = ({ meta, class: cls = '', number = true }: { meta: GameMeta; class?: string; number?: boolean }) => (
  <div class={`cover ${cls}`} style={{ background: meta.color, color: textOn(meta.color) }}>
    <CoverBack meta={meta} number={number} />
    <Emblem meta={meta} class="cover-emb" />
  </div>
);
