import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pivot',
  channel: 71,
  title: 'Pivot!',
  tagline: 'One sofa. Too many stairs. Everybody has a plan.',
  mode: 'teams',
  category: 'race',
  view: '3d',
  look: 'Cardboard dolls’ house',
  charStyle: 'cardboard',
  color: '#f2603c',
  color2: '#1fb09c',
  music: 'cartoon',
  duration: 55,
  maxTime: 125,
  does: 'Carry a sofa together',
  howTo: ['Get your sofa home before the others.', 'You push one corner. Hold HEAVE in corners.'],
  tips: ['Arrows on the floor show who is pushing where.', 'Every broken vase costs a second.', 'LET GO and run into a box: it lands next door.'],
  controls: [{ icon: 'stick', label: 'Push your corner' }, { icon: 'hold', label: 'Heave the sofa up' }, { icon: 'b', label: 'Let go, grab again' }],
});
