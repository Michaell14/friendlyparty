import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'boom-boxes',
  channel: 31,
  title: 'Boom Boxes',
  tagline: 'Turn it up. Then run.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: '16-bit disco warehouse',
  charStyle: 'pixel',
  color: '#7b2fd0',
  color2: '#ffd23f',
  music: 'chiptune_a',
  duration: 80,
  does: 'Blast them with boomboxes',
  howTo: ['Catch the others in your boombox blasts.', 'Blasts go four ways, always on the beat.'],
  tips: ['Knocked out? Throw from the cart. Hit someone and you are back.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Drop a boombox' }],
  snapDist: 3,
});
