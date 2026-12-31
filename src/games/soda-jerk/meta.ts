import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'soda-jerk',
  channel: 55,
  title: 'Soda Jerk',
  tagline: 'One shake too many and you fly.',
  mode: 'ffa',
  category: 'luck',
  view: '2d',
  look: 'Fifties pop-art poster',
  charStyle: 'print',
  color: '#e8392f',
  color2: '#ffc93c',
  music: 'action_b',
  duration: 45,
  does: 'Shake, don’t burst',
  howTo: ['Shake your bottle as full as you dare.', 'Closest to bursting wins. Bursting wins nothing.'],
  tips: ['The fizz keeps rising for a second after you stop.', 'The first cork to pop ends the round, and shakes both neighbours.', 'At the end everybody sprays somebody and washes caps off their head.'],
  controls: [{ icon: 'shake', label: 'Shake it' }],
});
