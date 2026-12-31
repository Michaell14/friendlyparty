import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'golden-slide',
  channel: 15,
  title: 'Golden Slide',
  tagline: 'You are the award. Act heavy.',
  mode: 'ffa',
  category: 'sport',
  view: '3d',
  look: 'Black-tie award gala, velvet and polish',
  charStyle: 'gold',
  color: '#8f1537',
  color2: '#ffc83d',
  music: 'results',
  duration: 56,
  does: 'Slide onto the target',
  howTo: ['Slide to a stop on the target.', 'Pull back, let go. Bumping is allowed.'],
  tips: ['Off the bar is zero. The last round counts double.', 'Whoever is behind slides last and gets the last bump.', 'The little line marks your last pull.'],
  controls: [{ icon: 'sling', label: 'Pull back, let go' }],
});
