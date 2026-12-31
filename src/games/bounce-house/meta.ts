import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'bounce-house',
  channel: 19,
  title: 'Bounce House of Cards',
  tagline: 'High stakes. Low pressure. Lots of hot air.',
  mode: 'ffa',
  category: 'luck',
  view: '2d',
  look: 'Linocut speakeasy',
  charStyle: 'print',
  color: '#e0952f',
  color2: '#2c7a55',
  music: 'sneaky',
  duration: 75,
  snapHz: 15,
  countdown: false,
  words: 1,
  does: 'Lie with cards',
  howTo: ['Say what you hold. Or say something better.', 'Guess wrong and your balloon floats away.'],
  tips: ['Fool somebody and their balloon is yours.', 'Caught liars pull a string. One of six goes bang.', 'Most cards are stars. Jokers are rare.'],
  controls: [{ icon: 'choose', label: 'Claim, then judge' }],
});
