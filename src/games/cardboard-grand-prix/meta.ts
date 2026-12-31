import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'cardboard-grand-prix',
  channel: 6,
  title: 'Cardboard Grand Prix',
  tagline: 'Fast cars. Recycled engines.',
  mode: 'ffa',
  category: 'race',
  view: '3d',
  look: 'Cardboard on a kid’s desk',
  charStyle: 'cardboard',
  color: '#e8543f',
  color2: '#ffd23f',
  music: 'race',
  duration: 68,
  does: 'Race cardboard karts',
  howTo: ['Be first over the line.', 'Hold DRIFT in corners, let go to boost.'],
  tips: ['Tape rolls hold glue, planes and fans.', 'A tap on DRIFT hops over glue and paper planes.', 'Tap DRIFT in mid-air for a trick and a boost.'],
  controls: [{ icon: 'stick', label: 'Steer' }, { icon: 'hold', label: 'Drift, let go to boost' }, { icon: 'b', label: 'Use item' }],
});
