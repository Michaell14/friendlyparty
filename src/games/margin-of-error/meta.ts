import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'margin-of-error',
  channel: 35,
  title: 'Margin of Error',
  tagline: 'Climb the maths page before it gets corrected.',
  mode: 'ffa',
  category: 'race',
  view: '2d',
  look: 'Ballpoint doodles on ruled paper',
  charStyle: 'sketch',
  color: '#2c3f9e',
  color2: '#ffd84a',
  music: 'cozy',
  duration: 60,
  does: 'Bounce up the page',
  howTo: ['Climb higher than everyone else.', 'You bounce by yourself. Steer to the doodles.'],
  tips: ['The eraser costs you 25 cm. After three times you drip ink from above.', 'The first three on every new page get extra centimetres.', 'Slam down for a bigger bounce. It breaks what you land on.'],
  controls: [{ icon: 'stick-x', label: 'Steer' }, { icon: 'a', label: 'Slam' }],
});
