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
  snapHz: 24,
  does: 'Catch the heaviest fish',
  howTo: ['Catch the heaviest haul of fish.', 'Small nibbles: wait. Big dip: hook it!'],
  tips: ['Hold to cast at a shadow. Bigger shadow, heavier fish.', 'When the fish thrashes, stop, or the line snaps.', 'A small one on the hook is bait for a big one.'],
  controls: [{ icon: 'stick', label: 'Aim' }, { icon: 'hold', label: 'Cast, then press to hook' }],
  lerp: ['tens'],
});
