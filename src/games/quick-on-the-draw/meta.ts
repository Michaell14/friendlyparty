import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'quick-on-the-draw',
  channel: 61,
  title: 'Quick on the Draw',
  tagline: 'A picture says a thousand words. We need one.',
  mode: 'ffa',
  category: 'drawing',
  view: '2d',
  look: 'Evening class in coloured chalk',
  charStyle: 'chalk',
  color: '#2f6b55',
  color2: '#ffd98a',
  music: 'cartoon',
  duration: 140,
  maxTime: 420,
  countdown: false,
  snapHz: 15,
  does: 'Draw live, guess fast',
  howTo: ['One or two draw live on the board.', 'Type guesses. Early ones pay more.'],
  tips: ['In a duel both artists draw the same word. The class picks a winner.', 'Artists earn something for every right guess. Wrong guesses cost nothing.', 'Letters appear when time runs short. The last lesson pays double.'],
  controls: [{ icon: 'draw', label: 'Draw live' }, { icon: 'type', label: 'Type guesses' }],
});
