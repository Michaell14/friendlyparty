import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pin-drop',
  channel: 66,
  title: 'Pin Drop',
  tagline: 'Six stops. One map. Plenty of wrong turns.',
  mode: 'ffa',
  category: 'trivia',
  view: '2d',
  look: 'Folded paper travel map',
  charStyle: 'paper',
  color: '#1f8a8c',
  color2: '#f3bd4f',
  music: 'guide',
  duration: 100,
  countdown: false,
  snapHz: 15,
  does: 'Pin the place',
  howTo: ['Drop your pin close to the place.', 'Done early? Advise the others. Or lie.'],
  tips: ['Every rival who believes your false pin is worth 15.', 'Good advice that a lost rival ignored is worth 10.', 'Closest pin gets 20 extra. The last stop counts double.'],
  controls: [{ icon: 'pin', label: 'Drop a pin' }],
});
