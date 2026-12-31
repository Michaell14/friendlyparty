import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'couch-clash',
  channel: 33,
  title: 'Couch Clash',
  tagline: 'Family disputes, settled in print.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Inked comic page',
  charStyle: 'comic',
  color: '#e0353f',
  color2: '#ffd43b',
  music: 'action_a',
  duration: 80,
  does: 'Knock everyone off',
  howTo: ['Knock the others off the page for points.', 'Aim a hit. Hold for a big one.'],
  tips: ['The more somebody has been hit, the further they fly.'],
  controls: [{ icon: 'stick', label: 'Move and aim' }, { icon: 'a', label: 'Jump, twice' }, { icon: 'b', label: 'Hit, hold for more' }],
  snapDist: 420,
});
