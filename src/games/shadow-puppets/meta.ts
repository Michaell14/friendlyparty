import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'shadow-puppets',
  channel: 54,
  title: 'Shadow Puppets',
  tagline: 'Copying is allowed. So is lying.',
  mode: 'ffa',
  category: 'puzzle',
  view: '2d',
  look: 'Candle-lit shadow theatre',
  charStyle: 'shadow',
  color: '#e8a13c',
  color2: '#1f4a40',
  music: 'spooky',
  duration: 72,
  words: 1,
  does: 'Repeat the dance',
  howTo: ['Watch the maestro, then swipe the same dance.', 'Every slip blows out a candle.'],
  tips: ['The first perfect dance wins the flame: it relights a candle.', 'Finished? Keep swiping. Whoever copies your lies is fooled.', 'No candles left? Keep dancing, the flame can bring you back.'],
  controls: [{ icon: 'swipe', label: 'Dance the move' }],
});
