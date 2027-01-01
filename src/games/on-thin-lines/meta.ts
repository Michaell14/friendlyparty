import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'on-thin-lines',
  channel: 82,
  title: 'On Thin Lines',
  tagline: 'Figure skating from memory. The ice remembers everything.',
  mode: 'ffa',
  category: 'drawing',
  view: '3d',
  look: 'Hologram rink at midnight',
  charStyle: 'holo',
  color: '#0c4a46',
  color2: '#ffc95c',
  music: 'neon',
  duration: 80,
  maxTime: 190,
  snapHz: 20,
  does: 'Skate from memory',
  howTo: ['Remember the figure on the ice.', 'Draw it on your phone in one line.'],
  tips: ['Size and place do not matter. Shape does.', 'One judge looks at the whole, one for gaps, one for stray lines.', 'Figure four wants a mirror image. Figure five moves, and counts double.'],
  controls: [{ icon: 'look', label: 'Remember' }, { icon: 'draw', label: 'One line' }],
});
