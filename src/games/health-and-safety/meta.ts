import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'health-and-safety',
  channel: 76,
  title: 'Health & Safety',
  tagline: 'You built it. Now get across it.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Cut-away TV studio with crash mats',
  charStyle: 'toon',
  color: '#ffc21a',
  color2: '#ff6a3d',
  music: 'cartoon',
  duration: 77,
  countdown: false,
  does: 'Build it, then survive',
  howTo: ['Build the course, then reach the exit.', 'If all arrive, or nobody, nobody scores.'],
  tips: ['Your prop trips or carries somebody: one point, three at most.', 'Lean on a wall and jump again to climb it.', 'Your helmet buys you a second try.'],
  controls: [{ icon: 'choose', label: 'Pick a prop' }, { icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Place / Jump' }],
});
