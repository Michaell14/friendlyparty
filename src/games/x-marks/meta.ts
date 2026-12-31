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
  duration: 60,
  countdown: false,
  snapHz: 15,
  does: 'Pick a lonely chest',
  howTo: ['Pick the chest nobody else picks.', 'Two at one chest? The parrot takes it.'],
  tips: ['Big numbers draw big crowds.', 'In the last round the parrot puts its hoard up.'],
  controls: [{ icon: 'choose', label: 'Pick a chest' }],
});
