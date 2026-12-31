import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'tug-of-roar',
  channel: 11,
  title: 'Tug of Roar',
  tagline: 'Heave together or be lunch.',
  mode: 'teams',
  category: 'rhythm',
  view: '3d',
  look: 'Felt toy theatre',
  charStyle: 'plush',
  color: '#ef8a2b',
  color2: '#2f9fd0',
  music: 'epic',
  duration: 45,
  maxTime: 110,
  does: 'Pull on the beat',
  howTo: ['Pull the other team into the pit.', 'HEAVE when the ring meets the button.'],
  tips: ['Best of three. Pull in sync for more power.', 'When the monster has to sneeze, hands off.', 'Still nobody in the pit? Tap like mad.'],
  controls: [{ icon: 'tap', label: 'Heave on the ring' }],
});
