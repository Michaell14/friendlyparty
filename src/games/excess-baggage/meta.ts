import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'excess-baggage',
  channel: 84,
  title: 'Excess Baggage',
  tagline: 'It fits. It always fits. Somebody sit on the lid.',
  mode: 'ffa',
  category: 'puzzle',
  view: '2d',
  look: 'Airport in four greens',
  charStyle: 'gameboy',
  color: '#306230',
  color2: '#cadc9f',
  music: 'chiptune_b',
  duration: 80,
  does: 'Pack a suitcase neatly',
  howTo: ['Pack the suitcase without leaving gaps.', 'First lid shut gets the best seat.'],
  tips: ['What no longer fits stays at home. Small things come last.', 'Shut early? Each sock you throw steals a square from somebody.', 'A cactus next to a balloon ends the way you think.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Turn' }, { icon: 'b', label: 'Drop in' }, { icon: 'hold', label: 'Zip it shut' }],
});
