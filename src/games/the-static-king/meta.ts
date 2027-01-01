import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'the-static-king',
  channel: 24,
  title: 'The Static King',
  tagline: 'Every thrown-out TV remembers. This one stood up.',
  mode: 'coop',
  category: 'action',
  view: '3d',
  look: 'Rain-soaked TV junkyard',
  charStyle: 'toon3d',
  color: '#2fd9cc',
  color2: '#ff5a3c',
  music: 'epic',
  duration: 85,
  does: 'Beat the giant together',
  howTo: ['Beat him together before time runs out.', 'Red screen? THROW a glowing tube at it.'],
  tips: ['JUMP the cable. Hide behind a TV from the laser.', 'Throw at the same moment and his picture goes out.', 'You all share the revives.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Jump' }, { icon: 'b', label: 'Throw' }],
});
