import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'no-offence',
  channel: 88,
  title: 'No Offence',
  tagline: 'You are not the farmer. You are the fence.',
  mode: 'teams',
  category: 'action',
  view: '3d',
  look: 'Farmyard after rain, seen from the weathercock',
  charStyle: 'toon3d',
  color: '#1f9bff',
  color2: '#ffd02b',
  music: 'western',
  duration: 75,
  maxTime: 95,
  snapHz: 20,
  does: 'Fence in the piglets',
  howTo: ['Stretch your elastic around the piglets.', 'The bell counts who is inside.'],
  tips: ['Cross over and the fence knots: zero.', 'Whistle, then step past them.', 'Keep the skunk out. Some pigs are not pigs.'],
  controls: [{ icon: 'stick', label: 'Stretch the fence' }, { icon: 'a', label: 'Whistle' }],
});
