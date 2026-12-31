import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'chomp-champs',
  channel: 18,
  title: 'Chomp Champs',
  tagline: 'Marbles. Teeth. No table manners.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Board game commercial from 1986',
  charStyle: 'toon3d',
  color: '#ffc71f',
  color2: '#7a35e0',
  music: 'cartoon',
  duration: 50,
  does: 'Gobble the marbles',
  howTo: ['Chomp the most marbles. Gold counts five.', 'Black ones are chilli. Leave them alone.'],
  tips: ['Bonk heads with somebody and you both see stars.', 'Bonk the one with the crown and marbles fly out.'],
  controls: [{ icon: 'stick', label: 'Slide along the edge' }, { icon: 'a', label: 'Chomp' }],
});
