import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'statue-of-limitations',
  channel: 39,
  title: 'Statue of Limitations',
  tagline: 'You are art. Act like it.',
  mode: 'ffa',
  category: 'race',
  view: '2d',
  look: 'Three-colour block print',
  charStyle: 'print',
  color: '#2f8f86',
  color2: '#e6482e',
  music: 'sneaky',
  duration: 65,
  does: 'Freeze when it looks',
  howTo: ['Sneak to the diamond before the others.', 'Owl looks round? Let go of SNEAK.'],
  tips: ['While frozen, POSE for points. Never in the spotlight.', 'PSST makes the owl turn round. Best used on somebody else’s sprint.'],
  controls: [{ icon: 'hold', label: 'Sneak' }, { icon: 'b', label: 'Strike a pose' }, { icon: 'tap', label: 'Psst! Once' }],
  snapDist: 700,
});
