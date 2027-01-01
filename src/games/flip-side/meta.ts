import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'flip-side',
  channel: 28,
  title: 'Flip Side',
  tagline: 'One button. Gravity takes requests.',
  mode: 'ffa',
  category: 'reflex',
  view: '2d',
  look: 'Pocket handheld, two inks a world',
  charStyle: 'pixel',
  color: '#2f8f96',
  color2: '#ffc933',
  music: 'chiptune_a',
  duration: 55,
  does: 'Flip gravity, keep running',
  howTo: ['Keep running. Tap to flip gravity.', 'Flip last to squash whoever went first.'],
  tips: ['The big coin hangs in the middle: be the first to flip through it.', 'Every flag pays five coins to those still running.'],
  controls: [{ icon: 'tap', label: 'Flip gravity' }],
  snapDist: 60,
});
