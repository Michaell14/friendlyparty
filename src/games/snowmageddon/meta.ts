import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'snowmageddon',
  channel: 7,
  title: 'Snowmageddon',
  tagline: 'Chilled relations between neighbours.',
  mode: 'teams',
  category: 'action',
  view: '3d',
  look: 'Low-poly winter village at golden hour',
  charStyle: 'lowpoly',
  color: '#e8304a',
  color2: '#2563eb',
  music: 'action_b',
  duration: 75,
  does: 'Freeze the neighbours',
  howTo: ['Three hits turn a rival into a snowman.', 'Hold THROW to aim, DUCK behind the walls.'],
  tips: ['Touch frozen team-mates to thaw them. Run from the big one.', 'Frozen? Wriggle, and hope a friend comes by.'],
  controls: [{ icon: 'stick', label: 'Run and aim' }, { icon: 'hold', label: 'Hold to aim, let go to throw' }, { icon: 'b', label: 'Duck, patch walls' }],
});
