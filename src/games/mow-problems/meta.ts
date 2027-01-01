import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'mow-problems',
  channel: 95,
  title: 'Mow Problems',
  tagline: 'One mower. Four arrows. No plan.',
  mode: 'teams',
  category: 'action',
  view: '3d',
  look: 'Suburban Sunday, folded from paper-flat facets',
  charStyle: 'lowpoly',
  color: '#ff7a1f',
  color2: '#2f66ee',
  music: 'cartoon',
  duration: 82,
  maxTime: 100,
  does: 'Mow the picture',
  howTo: ['Mow the chalk picture, spare the rest.', 'Nobody holds all four arrows.'],
  tips: ['Two arrows make a diagonal. Opposite arrows cancel out.', 'A gnome costs 3 points and lands on the other lawn.', 'New arrows for every picture. The last one counts double.'],
  controls: [{ icon: 'hold', label: 'Hold your arrow' }],
});
