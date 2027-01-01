import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'but-wait',
  channel: 89,
  title: 'But Wait, There’s More!',
  tagline: 'One frying pan. Eleven free gifts. A goose.',
  mode: 'ffa',
  category: 'luck',
  view: '2d',
  look: 'Late-night shopping channel',
  charStyle: 'flat',
  color: '#e8794f',
  color2: '#ffc64a',
  music: 'results',
  duration: 70,
  does: 'Buy the right moment',
  howTo: ['BUY the heap when it is worth most.', 'One heap too few. The gong ends it.'],
  tips: ['Goose: minus 4. Subscription: minus 6. Everything else is good.', 'From the fifth thing on, the gong strikes one time in four.', 'No heap? You get a goose. Buy next time, then throw it.'],
  controls: [{ icon: 'a', label: 'Buy the heap' }],
});
