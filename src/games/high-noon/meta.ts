import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'high-noon',
  channel: 38,
  title: 'High Noon',
  tagline: 'This town has one bell and no patience.',
  mode: 'ffa',
  category: 'reflex',
  view: '2d',
  look: 'Paper-cut western at sunset',
  charStyle: 'shadow',
  color: '#ff5a2b',
  color2: '#ffc94a',
  music: 'western',
  duration: 63,
  does: 'Draw first',
  howTo: ['Wait for the sign, then shoot first.', 'Too early? You are out for the round.'],
  tips: ['Everything else is bait.', 'Your own false shot is bait too: one point for everyone who follows it.'],
  controls: [{ icon: 'tap', label: 'Shoot' }],
});
