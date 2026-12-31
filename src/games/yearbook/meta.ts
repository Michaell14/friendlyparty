import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'yearbook',
  channel: 63,
  title: 'Yearbook',
  tagline: 'Vote for your friends. Then see what they think of you.',
  mode: 'ffa',
  category: 'social',
  view: '2d',
  look: 'Glitter-pen scrapbook',
  charStyle: 'sticker',
  color: '#8e3b8f',
  color2: '#8ff0d4',
  music: 'results',
  duration: 100,
  countdown: false,
  snapHz: 15,
  does: 'Vote for a friend',
  howTo: ['Vote with the crowd.', 'Then guess: will it be you?'],
  tips: ['Say "That’s me" and win the page: the biggest prize there is.', 'On the last page votes stick live. Change yours until the flash.', 'The last page counts double.'],
  controls: [{ icon: 'choose', label: 'Vote' }, { icon: 'choose', label: 'Me or not me' }],
});
