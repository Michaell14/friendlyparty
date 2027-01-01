import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pecking-order',
  channel: 83,
  title: 'Pecking Order',
  tagline: 'Five hens. One perch. Somebody has to be at the bottom.',
  mode: 'ffa',
  category: 'trivia',
  view: '2d',
  look: 'Paper-craft farmyard',
  charStyle: 'paper',
  color: '#cf4630',
  color2: '#ffd978',
  music: 'quiz',
  duration: 89,
  countdown: false,
  does: 'Put hens in order',
  howTo: ['Put five things in the right order.', 'Done early? Peck someone who knows less.'],
  tips: ['Every neighbour pair the right way round lays an egg.', 'All five right is worth two more. The fastest of those gets a third.', 'A peck steals an egg if your order beats theirs. Worse, and you pay.'],
  controls: [{ icon: 'choose', label: 'Sort and send' }, { icon: 'tap', label: 'Peck a rival' }],
});
