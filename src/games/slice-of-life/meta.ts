import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'slice-of-life',
  channel: 47,
  title: 'Slice of Life',
  tagline: 'One knife, one cut, two perfectly equal halves. In theory.',
  mode: 'ffa',
  category: 'puzzle',
  view: '2d',
  look: 'Late-night counter kitchen',
  charStyle: 'toon',
  color: '#d8382c',
  color2: '#f2c879',
  music: 'kitchen',
  duration: 66,
  snapHz: 15,
  words: 1,
  does: 'Cut it in half',
  howTo: ['Cut each dish exactly in half.', 'Some tickets want a third instead.'],
  tips: ['Drag the ends of your line before you press Cut.', 'Worst cut? You get the cat. Send it to steal half a plate.', 'Less than one percent off earns a bonus. The last dish counts double.'],
  controls: [{ icon: 'cut', label: 'Draw a line, then Cut' }],
});
