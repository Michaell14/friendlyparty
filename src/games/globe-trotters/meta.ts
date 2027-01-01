import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'globe-trotters',
  channel: 2,
  title: 'Globe Trotters',
  tagline: 'Snow globes. Thin ice. Zero brakes.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Shop-window snow globes',
  charStyle: 'toon3d',
  color: '#2b5fc4',
  color2: '#ffd98a',
  music: 'action_b',
  duration: 55,
  maxTime: 90,
  does: 'Bash them off',
  howTo: ['Bash everyone else off the ice.', 'Hit at full speed. Hearts are your lives.'],
  tips: ['Catch the star to become huge.', 'Red ice is about to drop.', 'Out? Three snowball hits, or one knock-off, and you are back in.'],
  controls: [{ icon: 'stick', label: 'Roll' }, { icon: 'a', label: 'Dash' }],
});
