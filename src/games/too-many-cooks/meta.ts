import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'too-many-cooks',
  channel: 72,
  title: 'Too Many Cooks',
  tagline: 'Two kitchens, one conveyor belt, no recipe for peace.',
  mode: 'teams',
  category: 'action',
  view: '3d',
  look: 'Clay kitchen in a pot',
  charStyle: 'clay',
  color: '#f4b324',
  color2: '#a45bd6',
  music: 'kitchen',
  duration: 90,
  maxTime: 130,
  does: 'Cook together',
  howTo: ['Chop, fry or wash food. Then plate it.', 'The orders hang above the plates.'],
  tips: ['Serve the order with the ribbon first: combos pay more.', 'Pans cook alone, but they burn alone, too.', 'Press THROW with something in your hands. It finds its place.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Grab, put down, hand over' }, { icon: 'hold', label: 'Work, or throw' }],
});
