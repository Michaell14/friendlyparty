import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'perfect-toast',
  channel: 48,
  title: 'Perfect Toast',
  tagline: 'Let go at the right second. The clock will not help you.',
  mode: 'ffa',
  category: 'reflex',
  view: '2d',
  look: 'Chrome and gingham diner',
  charStyle: 'toon',
  color: '#1fa7a0',
  color2: '#ffb52e',
  music: 'kitchen',
  duration: 67,
  snapHz: 20,
  does: 'Time your toast',
  howTo: ['Hold for the time on the menu board.', 'Too long burns it. The clock soon vanishes.'],
  tips: ['Closest that is not too dark gets three extra points.', 'Toast out early? DING scrambles the clocks of the others.', 'The last order counts double.'],
  controls: [{ icon: 'hold', label: 'Hold PUSH, let go in time' }],
});
