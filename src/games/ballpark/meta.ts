import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'ballpark',
  channel: 65,
  title: 'Ballpark Figures',
  tagline: 'Nobody knows the answer. Somebody is close.',
  mode: 'ffa',
  category: 'trivia',
  view: '2d',
  look: 'Old baseball scorecard',
  charStyle: 'print',
  color: '#5f7f3a',
  color2: '#f3c65e',
  music: 'sport',
  duration: 120,
  countdown: false,
  snapHz: 15,
  does: 'Guess, then bet',
  howTo: ['Guess the number.', 'Bet two chips on the closest guess.'],
  tips: ['Over is out: a guess above the answer never wins.', 'One base takes both chips. Two bases take one each.', 'Guesses at the ends pay more than the ones in the middle.'],
  controls: [{ icon: 'type', label: 'Guess a number' }, { icon: 'choose', label: 'Place your chips' }],
});
