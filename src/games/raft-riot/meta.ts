import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'raft-riot',
  channel: 23,
  title: 'Raft Riot',
  tagline: 'One river. Two rafts. Nobody is steering.',
  mode: 'teams',
  category: 'race',
  view: '3d',
  look: 'Low-poly jungle river',
  charStyle: 'lowpoly',
  color: '#ffa41f',
  color2: '#7c52f0',
  music: 'tropical',
  duration: 76,
  does: 'Paddle down the river',
  howTo: ['Be the first raft over the waterfall.', 'Strokes at the same moment make a surge.'],
  tips: ['Left side paddles turn it right, right side turns it left.', 'BONK crocodiles, and rivals into the water.'],
  controls: [{ icon: 'a', label: 'Paddle' }, { icon: 'b', label: 'Bonk' }],
  // The world scrolls quickly: only a respawn-sized jump is a jump.
  snapDist: 8,
});
