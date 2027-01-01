/** Icons for the big screen: chunky, readable from the sofa. */
import type { ControlHint, GameMode } from '@/shared/types';
import './icons.css';

const LINE = {
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  exitfull: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l13 8-13 8z',
  skip: 'M5 5l10 7-10 7zM19 5v14',
  stop: 'M5 5h14v14H5z',
  close: 'M5 5l14 14M19 5L5 19',
  check: 'M4 13l5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13zM15.500 15.500l5 5',
  minus: 'M4 12h16',
  crown: 'M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l4 3',
  vote: 'M4 11h16v9H4zM8 11V4h8v7M10 7l2 2 3-3',
  shuffle: 'M3 7h4l10 10h4M18 14l3 3-3 3M3 17h4l2.500-2.500M14.500 9.500L17 7h4M18 4l3 3-3 3',
  packs: 'M4 8h16v12H4zM8 8V4M16 8V4M9 14h6',
  robot: 'M5 9h14v10H5zM12 9V5M9 13v2M15 13v2',
  guide: 'M4 5h16v14H4zM4 10h16M10 10v9',
  laptop: 'M5 5h14v10H5zM2 19.500h20',
  up: 'M5 15l7-7 7 7',
  next: 'M9 4l8 8-8 8',
  back: 'M15 4l-8 8 8 8',
  gear: 'M4 7h9M19 7h1M4 17h2M12 17h8M16 4v6M9 14v6',
  gift: 'M4 9h16v4H4zM5.500 13v7h13v-7M12 9v11M12 9C9 3 5 5.500 7.500 9M12 9c3-6 7-3.500 4.500 0',
  trophy: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3 5M17 6h3c0 4-1 5-3 5M12 15v4M8 20h8',
} as const;
export type IconName = keyof typeof LINE;
export const Icon = ({ name, class: cls = '' }: { name: IconName; class?: string }) => <svg class={`tvi ${cls}`} viewBox="0 0 24 24" aria-hidden="true"><path d={LINE[name]} /></svg>;

/*
 * Controls, 64×64. Classes: k = body, m = the part you move or press, l = ink line, s = solid ink.
 * The moving part does the gesture twice when it is its turn (.is-live, icons.css), because one look beats a sentence. Otherwise it rests.
 */
const finger = 'M30 44V27a5 5 0 0 1 10 0v9l9 2a6 6 0 0 1 5 7l-2 13H33l-9-11c-3-5 2-8 6-3z';
const HINTS: Record<ControlHint['icon'], preact.JSX.Element> = {
  stick: <><circle class="k" cx="32" cy="32" r="27" /><path class="s" d="M32 8l5 6H27zM32 56l5-6H27zM8 32l6-5v10zM56 32l-6-5v10z" /><g class="go-round"><circle class="m" cx="32" cy="32" r="14" /></g></>,
  'stick-x': <><rect class="k" x="3" y="18" width="58" height="28" rx="14" /><path class="s" d="M8 32l7-6v12zM56 32l-7-6v12z" /><g class="go-x"><circle class="m" cx="32" cy="32" r="11" /></g></>,
  'stick-y': <><rect class="k" x="18" y="3" width="28" height="58" rx="14" /><path class="s" d="M32 8l6 7H26zM32 56l6-7H26z" /><g class="go-y"><circle class="m" cx="32" cy="32" r="11" /></g></>,
  a: <><circle class="s" cx="32" cy="36" r="24" /><g class="go-press"><circle class="m" cx="32" cy="29" r="24" /></g></>,
  b: <><rect class="s" x="8" y="13" width="48" height="48" rx="14" /><g class="go-press"><rect class="m2" x="8" y="5" width="48" height="48" rx="14" /></g></>,
  tap: <><rect class="s" x="6" y="18" width="52" height="30" rx="14" /><g class="go-press"><rect class="m" x="6" y="11" width="52" height="30" rx="14" /></g><path class="f" d={finger} /></>,
  mash: <><path class="l" d="M8 20L3 14M56 20l5-6M32 8V2M18 10l-3-6M46 10l3-6" /><rect class="s" x="8" y="24" width="48" height="28" rx="13" /><g class="go-mash"><rect class="m" x="8" y="18" width="48" height="28" rx="13" /></g></>,
  hold: <><circle class="k" cx="32" cy="32" r="27" /><circle class="go-ring" cx="32" cy="32" r="22" pathLength="100" /><circle class="m" cx="32" cy="32" r="12" /></>,
  swipe: <><rect class="k" x="3" y="12" width="58" height="30" rx="12" /><path class="l" d="M12 27h34M39 19l8 8-8 8" /><g class="go-x"><path class="f" d={finger} transform="translate(-4 6) scale(.9)" /></g></>,
  tilt: <><path class="l" d="M7 42a30 30 0 0 0 9 13M57 22A30 30 0 0 0 48 9M7 42l-3 6M7 42l6 3M57 22l3-6M57 22l-6-3" /><g class="go-tilt"><rect class="m" x="19" y="8" width="26" height="48" rx="7" /><path class="l" d="M29 49h6" /></g></>,
  shake: <><path class="l" d="M9 18l-4 7 4 7-4 7 4 7M55 18l4 7-4 7 4 7-4 7" /><g class="go-shake"><rect class="m" x="19" y="7" width="26" height="50" rx="7" /><path class="l" d="M29 50h6" /></g></>,
  draw: <><rect class="k" x="4" y="8" width="56" height="48" rx="8" /><path class="l" d="M13 45c5-22 12 6 17-9s7-5 9 1" /><g class="go-x"><path class="m" d="M30 36l17-23 9 7-17 22-11 4z" /></g></>,
  type: <><rect class="k" x="3" y="14" width="58" height="38" rx="8" /><path class="s" d="M10 21h8v8h-8zM22 21h8v8h-8zM46 21h8v8h-8zM16 40h32v6H16z" /><g class="go-press"><rect class="m" x="33" y="19" width="11" height="11" rx="3" /></g></>,
  choose: <><rect class="k" x="5" y="5" width="54" height="16" rx="7" /><rect class="k" x="5" y="43" width="54" height="16" rx="7" /><g class="go-press"><rect class="m" x="5" y="24" width="54" height="16" rx="7" /><path class="l" d="M25 32l5 5 9-10" /></g></>,
  slide: <><rect class="k" x="3" y="25" width="58" height="14" rx="7" /><path class="l" d="M12 50v5M32 50v5M52 50v5" /><g class="go-x"><circle class="m" cx="32" cy="32" r="13" /></g></>,
  sling: <><path class="l" d="M32 6v20M25 12l7-8 7 8" stroke-dasharray="none" /><path class="l" d="M12 30l20 20 20-20" /><circle class="s" cx="12" cy="29" r="5" /><circle class="s" cx="52" cy="29" r="5" /><g class="go-pull"><circle class="m" cx="32" cy="46" r="11" /></g></>,
  cut: <><path class="k" d="M10 16l42-6 5 38-40 8z" /><path class="l go-cut" d="M6 56L58 8" pathLength="100" /><path class="m" d="M41 14L55 3l6 8-13 9z" /></>,
  pin: <><path class="k" d="M4 38l16-6 24 6 16-6v24l-16 5-24-5-16 5z" /><g class="go-hop"><path class="m" d="M32 47C20 34 17 28 17 21a15 15 0 0 1 30 0c0 7-3 13-15 26z" /><circle class="s" cx="32" cy="21" r="5" /></g></>,
  look: <><path class="l" d="M22 4l10 11L42 4" /><rect class="k" x="4" y="15" width="56" height="42" rx="10" /><g class="go-x small"><circle class="m" cx="32" cy="36" r="13" /><circle class="s" cx="32" cy="36" r="5" /></g></>,
};
export const ControlIcon = ({ icon, class: cls = '' }: { icon: ControlHint['icon']; class?: string }) => <svg class={`ctli ${cls}`} viewBox="0 0 64 64" aria-hidden="true">{HINTS[icon]}</svg>;

/** Who plays against whom, as little people. */
const HEADS: Record<GameMode, [x: number, y: number, side: 0 | 1, size: number][]> = {
  ffa: [[14, 20, 0, 1], [38, 20, 1, 1], [62, 20, 0, 1], [86, 20, 1, 1]],
  teams: [[12, 20, 0, 1], [34, 20, 0, 1], [66, 20, 1, 1], [88, 20, 1, 1]],
  '1vAll': [[18, 17, 0, 1.5], [54, 22, 1, 0.8], [73, 22, 1, 0.8], [92, 22, 1, 0.8]],
  coop: [[17, 20, 1, 1], [39, 20, 1, 1], [61, 20, 1, 1], [83, 20, 1, 1]],
};
export const ModeIcon = ({ mode, class: cls = '' }: { mode: GameMode; class?: string }) => (
  <svg class={`modei ${cls}`} viewBox="0 0 100 48" aria-hidden="true">
    {HEADS[mode].map(([x, y, side, k], i) => <path key={i} class={side ? 'y' : 'x'} transform={`translate(${x} ${y}) scale(${k})`} d="M0-14a7 7 0 1 0 .1 0zM-9 17V9a9 8 0 0 1 18 0v8z" />)}
    {mode === 'teams' && <path class="v" d="M50 6v36" />}
    {mode === '1vAll' && <path class="v" d="M39 6v36" />}
  </svg>
);
