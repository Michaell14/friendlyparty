import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'tall-order',
  channel: 98,
  title: 'Tall Order',
  tagline: 'One adult, please. Do not count the feet.',
  mode: 'teams',
  category: 'action',
  view: '2d',
  look: 'Art deco picture palace',
  charStyle: 'toon',
  color: '#e9ad4f',
  color2: '#6fcdb0',
  music: 'sneaky',
  duration: 62,
  maxTime: 150,
  does: 'Balance in one coat',
  howTo: ['Reach the ticket window before the other coat.', 'Arrow at you? Lean away. Others keep balance.'],
  tips: ['Standing straight together makes the coat walk faster.', 'A fall costs two places, and everybody gets a new one in the coat.', 'When the hats meet, keep your balance. Whoever pushes usually goes down.'],
  controls: [{ icon: 'tilt', label: 'Lean left and right' }],
});
