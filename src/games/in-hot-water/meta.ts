import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'in-hot-water',
  channel: 51,
  title: 'In Hot Water',
  tagline: 'One small boiler. Too many tenors.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Old swimming bath in mosaic and brass',
  charStyle: 'toon3d',
  color: '#1f7a6c',
  color2: '#ffb23e',
  music: 'kitchen',
  duration: 73,
  maxTime: 110,
  snapHz: 20,
  lerp: ['valve', 'temp', 'soon', 'zone', 'half', 'gauge'],
  does: 'Share one boiler',
  howTo: ['Stay in the green and keep singing.', 'One boiler for everyone. Steal the heat.'],
  tips: ['Turning up cools all the others, turning down heats them.', 'The hollow marker shows where your water is heading.', 'Long songs fill the jar. Spoil one and the coins are yours.'],
  controls: [{ icon: 'slide', label: 'Cold to hot' }],
});
