import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'who-started-it',
  channel: 96,
  title: 'Who Started It?',
  tagline: 'A serious ballet. Somebody keeps doing the chicken.',
  mode: '1vAll',
  category: 'social',
  view: '2d',
  look: 'Pastels on toned paper, moonlight and tutus',
  charStyle: 'sketch',
  color: '#3f6fb0',
  color2: '#f2a7b5',
  music: 'quiz',
  duration: 70,
  maxTime: 120,
  snapHz: 20,
  noise: 2,
  words: 1,
  does: 'Find the secret leader',
  howTo: ['Swans copy a secret leader at every cymbal.', 'The critic finds out whom they copy.'],
  tips: ['Swans: between cymbals, dance anything. It confuses.', 'A leader who repeats a dance gets hiccups: no points.', 'The swans win at the flag. They have ten cymbals to get there.'],
  controls: [{ icon: 'swipe', label: 'Dance the move' }],
  roles: {
    solo: { name: 'The Critic', howTo: 'Three hits out of five accusations win.', tip: 'Do not ask who moved first. Ask whom they all end up copying.', controls: [{ icon: 'stick-x', label: 'Move the light' }, { icon: 'a', label: 'Accuse' }] },
    crew: { name: 'The Swans', howTo: 'Do the leader\'s dance at every cymbal.', tip: 'Your card says whom to follow. Look somewhere else while you do it.', controls: [{ icon: 'swipe', label: 'Dance the move' }] },
  },
});
