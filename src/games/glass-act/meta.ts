import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'glass-act',
  channel: 37,
  title: 'Glass Act',
  tagline: 'People in stained-glass houses.',
  mode: 'ffa',
  category: 'reflex',
  view: '2d',
  look: 'Cathedral rose window',
  charStyle: 'glass',
  color: '#4a2fa8',
  color2: '#ffcf5a',
  music: 'epic',
  duration: 58,
  does: 'Parry the lights',
  howTo: ['Keep the lights off your glass.', 'A good PARRY sends the light back faster.'],
  tips: ['Four cracks and your pane is gone.', 'Out? Haunt the wall. Four bites and you are back.'],
  controls: [{ icon: 'stick', label: 'Slide along your wall' }, { icon: 'a', label: 'Parry on impact' }],
  snapHz: 60,
  lerp: ['u'],
});
