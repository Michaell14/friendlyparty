import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'sheep-census',
  channel: 49,
  title: 'Sheep Census',
  tagline: 'Count them. Try to stay awake.',
  mode: 'ffa',
  category: 'puzzle',
  view: '2d',
  look: 'Embroidered prairie',
  charStyle: 'stitch',
  color: '#c2476b',
  color2: '#ffd166',
  music: 'western',
  duration: 65,
  maxTime: 150,
  snapHz: 20,
  does: 'Count the sheep',
  howTo: ['Count what jumps the fence.', 'Then set the number on your phone.'],
  tips: ['Exact pays 5, close pays less. The last round counts double.', 'Sneak in wearing a wool suit: rivals who count too many pay you.', 'Wool suits never count. Look for two legs.'],
  controls: [{ icon: 'look', label: 'Count' }, { icon: 'tap', label: 'Sneak in' }, { icon: 'slide', label: 'Answer' }],
});
