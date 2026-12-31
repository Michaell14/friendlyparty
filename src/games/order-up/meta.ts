import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'order-up',
  channel: 52,
  title: 'Order Up!',
  tagline: 'Served hot. Occasionally on a plate.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Greasy spoon',
  charStyle: 'toon',
  color: '#1f8a86',
  color2: '#ffc93c',
  music: 'kitchen',
  duration: 65,
  snapHz: 30,
  does: 'Catch your order',
  howTo: ['Catch your ticket from the bottom up.', 'A bun on top finishes the burger.'],
  tips: ['Taller burgers pay far more. A bun too early sells it short.', 'Caught the wrong thing? FLING it. SHOVE a tall burger to topple it.', 'Last orders: anything goes. The tallest tower gets $10 extra.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Shove or fling' }],
});
