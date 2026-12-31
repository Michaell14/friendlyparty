import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'head-hunters',
  channel: 40,
  title: 'Lost in Transmission',
  tagline: 'One face. A hundred suspects. Bad reception.',
  mode: 'ffa',
  category: 'puzzle',
  view: '2d',
  look: 'Seven channels at once',
  charStyle: 'toon',
  color: '#ff5f4a',
  color2: '#19b8b0',
  music: 'cartoon',
  duration: 70,
  words: 1,
  does: 'Find the wanted face',
  howTo: ['Find the wanted face before the others do.', 'Catch the wrong one and you see static.'],
  tips: ['First to find it gets 5 points, then 3, 2 and 1.', 'Found it already? JAM the rest in thick static.', 'Last place gets a tip on the phone. Follow them.'],
  controls: [{ icon: 'stick', label: 'Move your lens' }, { icon: 'a', label: 'Catch, later jam' }],
});
