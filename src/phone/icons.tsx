/** Line icons for the remote, and the glyphs that explain a control ("wiggle the stick", "mash this"). */
import type { ControlHint } from '@/shared/types';

const ICONS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M5 5l14 14M19 5L5 19',
  left: 'M15 4l-8 8 8 8',
  right: 'M9 4l8 8-8 8',
  up: 'M12 20V5M5 11l7-7 7 7',
  check: 'M4 13l5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  tv: 'M3 8h18v12H3zM8 3l4 5 4-5',
  shuffle: 'M3 7h4l10 10h4M18 14l3 3-3 3M3 17h4l2.500-2.500M14.500 9.500L17 7h4M18 4l3 3-3 3',
  edit: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
  crown: 'M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z',
  share: 'M12 15V4M7 8l5-5 5 5M5 13v7h14v-7',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5',
  buzz: 'M8 4h8v16H8zM4 8v8M20 8v8',
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  leave: 'M10 4H4v16h6M9 12h11M16 7l5 5-5 5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l13 8-13 8z',
  skip: 'M5 5l10 7-10 7zM19 5v14',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  comfort: 'M6 11V7.500A2.500 2.500 0 0 1 8.500 5h7A2.500 2.500 0 0 1 18 7.500V11M3 11h3v4h12v-4h3v7H3zM6 18v2.500M18 18v2.500',
  gear: 'M4 7h9M19 7h1M4 17h2M12 17h8M16 4v6M9 14v6',
  end: 'M5 5h14v14H5z',
  antenna: 'M12 14.500L5.500 5M12 14.500L18.500 5M5.500 5h.01M18.500 5h.01M6.500 20a5.500 5.500 0 0 1 11 0z',
  envelope: 'M3 6h18v13H3zM3 7l9 7 9-7',
  mask: 'M3 8c6-2.500 12-2.500 18 0 1 6-1.500 9-4.500 9-2 0-3-1.500-4.500-3-1.500 1.500-2.500 3-4.500 3C4.500 17 2 14 3 8zM8 11.700h.01M16 11.700h.01',
  dice: 'M4 4h16v16H4zM9 9h.01M15 15h.01M9 15h.01M15 9h.01',
  photos: 'M3 8h14v12H3zM8 4h13v12M3 17l4-4 3 3 2-2 5 4',
  skull: 'M5 11a7 7 0 0 1 14 0v4l-3 2v3H8v-3l-3-2zM9.500 12h.01M14.500 12h.01',
} as const;
export type IconName = keyof typeof ICONS;

export const Icon = ({ name }: { name: IconName }) => <svg class="rm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

/* 48×48. Class k = key (phosphor), m = moving part in the player colour, l = ink line. */
const HINTS: Record<ControlHint['icon'], preact.JSX.Element> = {
  stick: <><circle class="k" cx="24" cy="24" r="19" /><path class="l" d="M24 9v3M24 36v3M9 24h3M36 24h3" /><circle class="m" cx="28" cy="21" r="9" /></>,
  'stick-x': <><rect class="k" x="4" y="14" width="40" height="20" rx="10" /><path class="l" d="M12 21l-3 3 3 3M36 21l3 3-3 3" /><circle class="m" cx="25" cy="24" r="7" /></>,
  'stick-y': <><rect class="k" x="14" y="4" width="20" height="40" rx="10" /><path class="l" d="M21 12l3-3 3 3M21 36l3 3 3-3" /><circle class="m" cx="24" cy="23" r="7" /></>,
  // The silhouettes of the first two keys: KEY_SHAPES in controller/look.tsx.
  a: <><circle class="k" cx="24" cy="26" r="18" /><circle class="m" cx="24" cy="22" r="15" /></>,
  b: <><rect class="k" x="6" y="8" width="36" height="36" rx="11" /><rect class="m2" x="9" y="7" width="30" height="30" rx="9" /></>,
  tap: <><rect class="k" x="6" y="22" width="36" height="20" rx="8" /><rect class="m" x="9" y="18" width="30" height="16" rx="7" /><path class="l" d="M24 4v7M14 6l3 5M34 6l-3 5" /></>,
  mash: <><rect class="k" x="6" y="26" width="36" height="17" rx="8" /><rect class="m" x="9" y="22" width="30" height="14" rx="7" /><path class="l" d="M10 5v11M19 3v13M29 3v13M38 5v11" /></>,
  hold: <><circle class="k" cx="24" cy="24" r="19" /><circle class="m" cx="24" cy="24" r="10" /><path class="l" d="M24 5a19 19 0 0 1 19 19" /></>,
  swipe: <><rect class="k" x="4" y="13" width="40" height="22" rx="11" /><path class="l" d="M12 24h22M28 18l7 6-7 6" /></>,
  tilt: <><rect class="m" x="13" y="6" width="22" height="36" rx="5" transform="rotate(24 24 24)" /><path class="l" d="M5 30a20 20 0 0 0 8 11M43 18a20 20 0 0 0-8-11" /></>,
  shake: <><rect class="m" x="14" y="6" width="20" height="36" rx="5" /><path class="l" d="M8 14v20M3 18v12M40 14v20M45 18v12" /></>,
  draw: <><rect class="k" x="5" y="7" width="38" height="34" rx="6" /><path class="l" d="M12 32c4-14 8 4 12-8" /><path class="m" d="M24 26l12-15 5 4-12 15-6 2z" /></>,
  type: <><rect class="k" x="3" y="11" width="42" height="26" rx="6" /><path class="l" d="M11 19h2M19 19h2M27 19h2M35 19h2M14 29h20" /></>,
  choose: <><rect class="k" x="5" y="6" width="38" height="15" rx="6" /><rect class="m" x="5" y="27" width="38" height="15" rx="6" /><path class="l" d="M18 34l4 4 8-8" /></>,
  slide: <><rect class="k" x="3" y="19" width="42" height="10" rx="5" /><circle class="m" cx="30" cy="24" r="10" /></>,
  sling: <><path class="l" d="M10 6v12M38 6v12M10 14l14 20 14-20" /><circle class="m" cx="24" cy="35" r="9" /></>,
  cut: <><path class="k" d="M8 12l30-4 4 26-28 8z" /><path class="l" d="M6 40L42 8" stroke-dasharray="6 5" /></>,
  pin: <><rect class="k" x="4" y="22" width="40" height="22" rx="6" /><path class="m" d="M24 35c-9-10-11-14-11-18a11 11 0 0 1 22 0c0 4-2 8-11 18z" /></>,
  look: <><rect class="k" x="4" y="13" width="40" height="28" rx="7" /><path class="l" d="M16 4l8 9 8-9" /><circle class="m" cx="24" cy="27" r="7" /></>,
};
export const HintGlyph = ({ icon }: { icon: ControlHint['icon'] }) => <svg class="rm-hint-g" viewBox="0 0 48 48" aria-hidden="true">{HINTS[icon]}</svg>;
