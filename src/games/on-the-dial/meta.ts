import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'on-the-dial',
  channel: 64,
  title: 'On the Dial',
  tagline: 'One knows the spot. The rest get a clue. If it is not bleeped.',
  mode: 'teams',
  category: 'social',
  view: '2d',
  look: 'Sixties living-room radio',
  charStyle: 'flat',
  color: '#f0682c',
  color2: '#3f9cc4',
  music: 'guide',
  duration: 105,
  maxTime: 320,
  countdown: false,
  snapHz: 20,
  does: 'Tune to the clue',
  howTo: ['Tune to the spot your friend describes.', 'Jam words of the other clue.'],
  tips: ['Two words: one may survive the bleep.', 'Then bet: is their spot left or right of their needle?', 'Last round: one radio, one spot, both clues. The closest team takes three extra.'],
  controls: [{ icon: 'type', label: 'Write a clue' }, { icon: 'slide', label: 'Tune' }, { icon: 'choose', label: 'Left or right' }],
});
