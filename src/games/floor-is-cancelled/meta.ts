import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'floor-is-cancelled',
  channel: 3,
  title: 'The Floor Is Cancelled',
  tagline: 'Three decks. No second season.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'TV studio on demolition day',
  charStyle: 'toon3d',
  color: '#e8407f',
  color2: '#ffd23c',
  music: 'action_a',
  duration: 70,
  does: 'Outrun the falling floor',
  howTo: ['Be the last one on the decks.', 'Tiles drop when touched. Keep moving, keep jumping.'],
  tips: ['Star tiles throw you up a deck.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Jump' }],
});
