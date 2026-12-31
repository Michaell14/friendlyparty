import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'loot-goblins',
  channel: 43,
  title: 'Loot Goblins',
  tagline: 'One more room. What could go wrong. Twice.',
  mode: 'ffa',
  category: 'luck',
  view: '2d',
  look: '16-bit dungeon crawler',
  charStyle: 'pixel',
  color: '#5b2f8a',
  color2: '#ffcf3f',
  music: 'sneaky',
  duration: 97,
  does: 'Grab loot, get out',
  howTo: ['Bring home the most coins.', 'Same monster twice? Everyone inside loses the lot.'],
  tips: ['Every room is split between those inside.', 'Run home in time to keep yours.', 'A crown is only for somebody who leaves alone.'],
  controls: [{ icon: 'choose', label: 'Deeper or run home' }],
  snapHz: 15,
});
