import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'prime-time-trivia',
  channel: 57,
  title: 'Prime Time Trivia',
  tagline: 'Eight questions. Four answers. One very tall podium.',
  mode: 'ffa',
  category: 'trivia',
  view: '3d',
  look: 'Golden-age quiz gala',
  charStyle: 'toon3d',
  color: '#0b6b57',
  color2: '#f2bd4b',
  music: 'quiz',
  duration: 115,
  does: 'Answer first',
  howTo: ['Pick the right answer. Fast ones pay more.', 'Locked in? Bet on who gets it wrong.'],
  tips: ['Right answers in a row pay a growing bonus.', 'From question five on, everything counts double.', 'Before the last question you choose how much to stake.'],
  controls: [{ icon: 'choose', label: 'Answer' }, { icon: 'tap', label: 'Stop the wheel' }],
});
