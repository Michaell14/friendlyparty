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
  duration: 85,
  does: 'Race cardboard karts',
  howTo: ['Be first over the line.', 'Hold DRIFT in corners, let go to boost.'],
  tips: ['Tape boxes hold glue, planes and fans. Mind the cat.'],
  controls: [{ icon: 'stick', label: 'Steer' }, { icon: 'hold', label: 'Drift, let go to boost' }, { icon: 'b', label: 'Use item' }],
});
