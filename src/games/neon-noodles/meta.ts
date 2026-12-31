import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'neon-noodles',
  channel: 29,
  title: 'Neon Noodles',
  tagline: 'Grow long. Bite nobody.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Rainy night ramen sign',
  charStyle: 'neon',
  color: '#ff3d8b',
  color2: '#37e6ff',
  music: 'neon',
  duration: 58,
  does: 'Grow without crashing',
  howTo: ['Do not touch a noodle or the frame.', 'You only steer. Your noodle keeps growing.'],
  tips: ['A point for everyone you outlast and every gap you slip through.', 'One more if they crash into your noodle.', 'Only lit noodles bite. Dark ones fall off the wall.'],
  controls: [{ icon: 'stick-x', label: 'Steer' }],
});
