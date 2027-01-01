/** Line icons for the remote. */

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
