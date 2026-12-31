import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'free-fallin',
  channel: 12,
  title: 'Free Fallin’ Ratings',
  tagline: 'The ratings are dropping. So are you.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Low-poly summer sky',
  charStyle: 'lowpoly',
  color: '#1c8fe6',
  color2: '#ff7a4d',
  music: 'space',
  duration: 56,
  does: 'Dive through the rings',
  howTo: ['Be first through each ring.', 'Hold DIVE: faster, double points, hardly any steering.'],
  tips: ['Dark circles are storms. They cost three points.', 'Bump the leader to steal three.', 'At the end, steer your chute to the bullseye. It pays 20.'],
  controls: [{ icon: 'stick', label: 'Steer' }, { icon: 'hold', label: 'Dive' }],
});
