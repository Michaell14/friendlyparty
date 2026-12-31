import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'gone-fishin',
  channel: 16,
  title: 'Gone Fishin’',
  tagline: 'Peace, quiet and seven people after your fish.',
  mode: 'ffa',
  category: 'luck',
  view: '3d',
  look: 'Low-poly dusk lake',
  charStyle: 'lowpoly',
  color: '#3f7fd0',
  color2: '#ffb35c',
  music: 'cozy',
  duration: 75,
  howTo: ['Aim at a shadow, hold A to cast. Bigger shadow, heavier fish.', 'Small nibbles: wait. Big dip: press A, then mash to reel.', 'When the fish thrashes, stop, or the line snaps.'],
  controls: [{ icon: 'stick', label: 'Aim' }, { icon: 'hold', label: 'Cast, then press to hook' }],
  lerp: ['tens'],
});
