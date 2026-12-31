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
  duration: 75,
  does: 'Run to the truth',
  howTo: ['Read, then run to TRUE or FALSE.', 'The wrong floor opens. SHOVE if you must.'],
  tips: ['Being right pays 2, wrong costs 1. Only one right? Triple.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Shove' }],
});
