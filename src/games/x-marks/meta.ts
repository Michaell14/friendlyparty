import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'x-marks',
  channel: 69,
  title: 'X Marks the Clot',
  tagline: 'Pirates share everything. Except this.',
  mode: 'ffa',
  category: 'luck',
  view: '2d',
  look: 'Paper-cut pirate lagoon',
  charStyle: 'paper',
  color: '#0f7a5f',
  color2: '#ffb45e',
  music: 'tropical',
  duration: 85,
  countdown: false,
  snapHz: 15,
  does: 'Pick a lonely chest',
  howTo: ['Pick the chest nobody else picks.', 'The parrot gossips. Switch, or stay put.'],
  tips: ['Two at one chest fight, and the parrot takes it.', 'The parrot never lies. It just does not tell you everything.', 'Big numbers draw big crowds.'],
  controls: [{ icon: 'choose', label: 'Pick a chest' }],
});
