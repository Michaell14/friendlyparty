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
  duration: 60,
  does: 'Bash them off',
  howTo: ['Bash everyone else off the ice.', 'Hit at full speed. You have two lives.'],
  tips: ['The edge cracks off.', 'Out? Throw snowballs at whoever is left.'],
  controls: [{ icon: 'stick', label: 'Roll' }, { icon: 'a', label: 'Dash' }],
});
