import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'hot-spud',
  channel: 4,
  title: 'Hot Spud',
  tagline: 'Baked for an hour. Lit just now.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Plush toys on a living-room rug',
  charStyle: 'plush',
  color: '#d9553f',
  color2: '#ffd98a',
  music: 'cartoon',
  duration: 56,
  does: 'Pass the hot potato',
  howTo: ['Do not hold the potato when it blows.', 'Touch someone to pass it. LUNGE to reach.'],
  tips: ['Faster ticking means less time. Last one standing wins.', 'From the sofa: hit someone right before their bang and take their place.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Lunge' }],
});
