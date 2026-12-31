import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'splat-squad',
  channel: 17,
  title: 'Splat Squad',
  tagline: 'Modern art. No supervision.',
  mode: 'teams',
  category: 'action',
  view: '3d',
  look: 'White gallery, wet paint',
  charStyle: 'jelly',
  color: '#ffb30f',
  color2: '#6a35f2',
  music: 'action_a',
  duration: 70,
  does: 'Paint the gallery',
  howTo: ['Cover more floor than the other team.', 'Fast on your paint, slow on theirs.'],
  tips: ['Bombs stun. Statues and balloons count big.'],
  controls: [{ icon: 'stick', label: 'Run and paint' }, { icon: 'a', label: 'Splat bomb' }, { icon: 'b', label: 'Belly slide' }],
});
