import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'par-tee',
  channel: 14,
  title: 'Par-Tee',
  tagline: 'Crazy golf. Everyone swings at once.',
  mode: 'ffa',
  category: 'sport',
  view: '3d',
  look: 'Candy-coloured golf resort',
  charStyle: 'toon3d',
  color: '#ff6fae',
  color2: '#7be26a',
  music: 'tropical',
  duration: 68,
  does: 'Race to the hole',
  howTo: ['Be first to get your ball in.', 'Pull back, let go. Everyone plays at once.'],
  tips: ['Already in? You get a heavy ball. Go bump somebody.', 'Shove a ball into the cup or the sea: 1 point for you.', 'A ball that still rolls at the end may drop.'],
  controls: [{ icon: 'sling', label: 'Pull back, let go' }],
});
