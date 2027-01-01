import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'dish-duty',
  channel: 78,
  title: 'Dish Duty',
  tagline: 'Good reception is a question of where you stand.',
  mode: 'coop',
  category: 'action',
  view: '3d',
  look: 'Golden hour on a low-poly summit',
  charStyle: 'lowpoly',
  color: '#ef6a3a',
  color2: '#3b4a94',
  music: 'space',
  duration: 70,
  maxTime: 110,
  does: 'Tilt a giant dish',
  howTo: ['Your weight tilts the dish. Fill the ring.', 'Birds are heavy. SHOVE them off.'],
  tips: ['Dish too far left? Walk to the right.', 'Steep dish, short stay. You climb back in 3 seconds.', 'The last 8 seconds count double.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Shove' }],
});
