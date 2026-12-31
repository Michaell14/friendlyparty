import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'stack-attack',
  channel: 13,
  title: 'Stack Attack',
  tagline: 'Affordable housing, one shaky floor at a time.',
  mode: 'ffa',
  category: 'reflex',
  view: '3d',
  look: 'Voxel city',
  charStyle: 'voxel',
  color: '#ff6f59',
  color2: '#ffd94a',
  music: 'chiptune_b',
  duration: 55,
  does: 'Stack the tallest tower',
  howTo: ['Build the tallest tower.', 'Tap to DROP. What hangs over falls off.'],
  tips: ['Three perfect drops in a row grow it back.', 'Five in a row send a wrecking ball at the leader.', 'Is the ball coming? A perfect floor knocks it back.'],
  controls: [{ icon: 'tap', label: 'Drop' }],
});
