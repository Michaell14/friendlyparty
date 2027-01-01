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
  duration: 58,
  does: 'Escape the claw',
  howTo: ['Toys: break five buttons before time runs out.', 'Hang on to a caught friend to help.'],
  tips: ['Every broken button frees a prize.', 'Two toys fit down the chute. Not three.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Jump / Drop the claw' }],
  roles: {
    solo: { name: 'The Claw', howTo: 'Fill the tray, or hold out till closing.', tip: 'Line up the shadow and DROP. The grip soon gives out.', controls: [{ icon: 'stick', label: 'Move the claw' }, { icon: 'a', label: 'Drop' }] },
    crew: { name: 'The Prizes', howTo: 'Jump on lit buttons until all five break.', tip: 'Hide in a pile when the shadow finds you.', controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Jump, or wriggle when caught' }] },
  },
});
