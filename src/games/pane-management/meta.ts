import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pane-management',
  channel: 25,
  title: 'Pane Management',
  tagline: 'One pane per row is real. Good luck.',
  mode: 'ffa',
  category: 'luck',
  view: '3d',
  look: 'Glass bridge in a data void',
  charStyle: 'holo',
  color: '#27d3ff',
  color2: '#ffcf3f',
  music: 'neon',
  duration: 70,
  does: 'Hop across the glass',
  howTo: ['Cross the glass bridge first.', 'One pane per row holds. The others break.'],
  tips: ['Your phone knows a safe pane or two. Share it, or do not.', 'Stand still too long and the glass goes.'],
  controls: [{ icon: 'swipe', label: 'Hop to the next row' }],
});
