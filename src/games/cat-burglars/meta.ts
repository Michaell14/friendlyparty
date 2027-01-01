import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'cat-burglars',
  channel: 34,
  title: 'Cat Burglars',
  tagline: 'Nobody owns a cat. Some people just have more of them.',
  mode: 'teams',
  category: 'action',
  view: '2d',
  look: 'Mid-century night street',
  charStyle: 'flat',
  color: '#f2b632',
  color2: '#ff6b57',
  music: 'sneaky',
  duration: 75,
  does: 'Steal the neighbours’ cats',
  howTo: ['Carry the most cats into your own garden.', 'Touch a cat and it comes along.'],
  tips: ['POUNCE on a rival and the cat jumps free.', 'A pounce in your own garden sends them home.', 'WHISTLE, and loose cats come running.'],
  controls: [{ icon: 'stick', label: 'Sneak' }, { icon: 'a', label: 'Pounce' }, { icon: 'b', label: 'Whistle' }],
});
