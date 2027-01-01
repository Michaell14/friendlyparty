import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'standing-room-only',
  channel: 81,
  title: 'Standing Room Only',
  tagline: 'Awards night. Somebody forgot to count the chairs.',
  mode: 'ffa',
  category: 'rhythm',
  view: '3d',
  look: 'Awards gala on a red carpet',
  charStyle: 'toon3d',
  color: '#c81f3c',
  color2: '#ffcb4d',
  music: 'disco',
  duration: 58,
  maxTime: 110,
  noise: 3,
  does: 'Grab a seat',
  howTo: ['Music stops? Run for a seat.', 'Dancing on the beat makes you faster.'],
  tips: [
    'Seats still folded? The band is only teasing, and the rope throws you back.',
    'A bump throws somebody off a seat until its light turns on.',
    'No seat makes you an usher: move one chair a round, and sneeze.',
  ],
  controls: [{ icon: 'stick', label: 'Walk' }, { icon: 'a', label: 'Dance / slide' }, { icon: 'b', label: 'Bump' }],
});
