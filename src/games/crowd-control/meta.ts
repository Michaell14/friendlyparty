import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'crowd-control',
  channel: 46,
  title: 'Crowd Control',
  tagline: 'Forty bananas at a disco. Some of them are you.',
  mode: '1vAll',
  category: 'social',
  view: '2d',
  look: 'Two-tone banana disco',
  charStyle: 'flat',
  color: '#e0247f',
  color2: '#ffd92e',
  music: 'disco',
  duration: 70,
  snapHz: 20,
  does: 'Spot the fake bananas',
  howTo: ['Crew: taste all four snacks without being spotted.', 'Doorman: peel the fakes before they finish.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Dance or peel' }],
  roles: {
    solo: { name: 'The Doorman', howTo: 'Peel the fake bananas. Real ones cost you.', tip: 'When the DJ calls, every real banana does as it is told.', controls: [{ icon: 'stick', label: 'Aim the light' }, { icon: 'a', label: 'Peel' }] },
    crew: { name: 'The Gatecrashers', howTo: 'Visit all four snacks. Act like a banana.', tip: 'Wiggle to find yourself. Do what the DJ says.', controls: [{ icon: 'stick', label: 'Waddle' }, { icon: 'a', label: 'Dance' }] },
  },
});
