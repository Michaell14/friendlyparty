import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'ducks-in-a-row',
  channel: 80,
  title: 'Ducks in a Row',
  tagline: 'High tide in the bathtub. Everybody paddle.',
  mode: 'ffa',
  category: 'action',
  view: '3d',
  look: 'Bathtub at high tide',
  charStyle: 'jelly',
  color: '#ff8fa8',
  color2: '#ffd02e',
  music: 'tropical',
  duration: 60,
  maxTime: 80,
  does: 'Bring ducklings home',
  howTo: ['Collect ducklings and swim them home.', 'Long lines pay double. Cutting one steals it.'],
  tips: ['One duckling is one point, six in a line are twelve.', "Swim through somebody's line and everything behind you is yours.", 'The golden duckling counts as three. It knows, and it runs.'],
  controls: [{ icon: 'stick', label: 'Swim' }, { icon: 'a', label: 'Splash' }],
});
