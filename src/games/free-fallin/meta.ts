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
  duration: 60,
  howTo: ['Fall through the rings. First one through gets the points.', 'Hold DIVE to go first and score double, but you barely steer.', 'Last ten seconds: float down onto the target.'],
  controls: [{ icon: 'stick', label: 'Steer' }, { icon: 'hold', label: 'Dive' }],
});
