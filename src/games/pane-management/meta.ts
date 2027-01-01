import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pane-management',
  channel: 25,
  title: 'Pane Management',
  tagline: 'One pane per row is real. Good luck.',
  secretCards: true,
  mode: 'ffa',
  category: 'luck',
  view: '3d',
  look: 'Glass bridge in a data void',
  charStyle: 'toon3d',
  color: '#27d3ff',
  color2: '#ffcf3f',
  music: 'neon',
  duration: 65,
  does: 'Hop across the glass',
  howTo: ['Cross the glass bridge first.', 'One pane per row holds. The others break.'],
  tips: ['Your phones together know the whole way. If everybody is honest.', 'Glass tires. The more people on it, the sooner it goes.', 'Reach the steel in the middle and you restart from there.'],
  controls: [{ icon: 'swipe', label: 'Hop to the next row' }],
});
