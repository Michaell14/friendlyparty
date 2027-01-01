import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'staged-fight',
  channel: 86,
  title: 'Staged Fight',
  tagline: 'Nobody gets hurt. Somebody has to sell it.',
  mode: 'ffa',
  category: 'reflex',
  view: '3d',
  look: 'Plush TV wrestling with a paper crowd',
  charStyle: 'plush',
  color: '#d8344a',
  color2: '#ffcf5c',
  music: 'action_a',
  duration: 65,
  maxTime: 90,
  does: 'Fake a big fight',
  howTo: ['Stage fake fights. Both of you score.', 'Press FLY exactly when the punch lands.'],
  tips: ['Change partners: the same two twice running earn half.', 'Punched by two at once? The flyer earns extra.', 'Somebody flies past? Press FLY and go down with them.'],
  controls: [{ icon: 'stick', label: 'Walk' }, { icon: 'a', label: 'Punch' }, { icon: 'b', label: 'Fly' }],
});
