import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'rocket-boots',
  channel: 8,
  title: 'Rocket Boots FC',
  tagline: 'One enormous ball. No sensible footwear.',
  mode: 'teams',
  category: 'sport',
  view: '3d',
  look: 'Toy stadium under floodlights',
  charStyle: 'toon3d',
  color: '#ffb01f',
  color2: '#7a4dff',
  music: 'sport',
  duration: 74,
  maxTime: 130,
  does: 'Kick a giant ball',
  howTo: ['Get the giant ball into the other goal.', 'Hold KICK for power, let go to shoot.'],
  tips: ['ROCKET launches the ball. And anybody in the way.', 'Behind? Your rockets recharge faster.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Kick (hold for power)' }, { icon: 'b', label: 'Rocket' }],
});
