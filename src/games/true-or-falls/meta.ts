import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'true-or-falls',
  channel: 22,
  title: 'True or Falls',
  tagline: 'Stand by your answer. While it lasts.',
  mode: 'ffa',
  category: 'trivia',
  view: '3d',
  look: 'Quiz show over a foam pit',
  charStyle: 'toon3d',
  color: '#ff8a1e',
  color2: '#0fb5a4',
  music: 'quiz',
  duration: 85,
  does: 'Run to the truth',
  howTo: ['Read, then run to TRUE or FALSE.', 'The wrong floor opens. SHOVE if you must.'],
  tips: ['Right pays 2, wrong costs 1. The fewer are right, the more.', 'Shove someone onto the wrong floor and you get a point.', 'Keep an eye on the signs. Nobody screwed them on.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Shove' }],
});
