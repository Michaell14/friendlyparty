import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'dance-floor',
  channel: 53,
  title: 'Dance Floor Emergency',
  tagline: 'The party has no pulse. You are the doctor.',
  mode: 'ffa',
  category: 'rhythm',
  view: '3d',
  look: 'Seventies light floor',
  charStyle: 'toon3d',
  color: '#c2257a',
  color2: '#ffb52e',
  music: 'disco',
  duration: 65,
  does: 'Dance on the beat',
  howTo: ['Tap your lane when its light lands.', 'When somebody dances solo, copy them.'],
  tips: ['Ten in a row doubles your points, twenty-four triples them.', 'Your solo? Tap anything you like. Every miss pays you.', 'The last solo goes to whoever is behind. The finale counts double.'],
  controls: [{ icon: 'tap', label: 'Tap or hold a lane' }],
});
