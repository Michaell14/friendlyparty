import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'claw-and-disorder',
  channel: 20,
  title: 'Claw & Disorder',
  tagline: 'One claw. Many prizes. None of them want to be won.',
  mode: '1vAll',
  category: 'action',
  view: '3d',
  look: 'Inside a glowing arcade claw machine',
  charStyle: 'plush',
  color: '#ff3fa4',
  color2: '#26e0ff',
  music: 'chiptune_b',
  duration: 60,
  does: 'Escape the claw',
  howTo: ['Toys: press five lit buttons. Claw: stop them.', 'Hang on to a caught friend to help.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Jump / Drop the claw' }],
  roles: {
    solo: { name: 'The Claw', howTo: 'Drop the toys down the chute.', tip: 'Line up the shadow and DROP. The grip soon gives out.', controls: [{ icon: 'stick', label: 'Move the claw' }, { icon: 'a', label: 'Drop' }] },
    crew: { name: 'The Prizes', howTo: 'Jump on five lit buttons to win.', tip: 'Hide in a pile when the shadow finds you.', controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Jump, or wriggle when caught' }] },
  },
});
