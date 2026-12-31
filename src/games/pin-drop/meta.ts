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
  howTo: ['Drop your pin close to the place.', 'Done early? Plant a false pin for others.'],
  tips: ['Closest pin of a stop gets 20 extra.', 'Every rival who falls for your false pin pays you 15.', 'The last stop counts double.'],
  controls: [{ icon: 'pin', label: 'Drop a pin' }],
});
