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
  howTo: ['Who fits? Vote with the crowd.', 'Then guess: will it be you?'],
  tips: ['Say “That’s me” and win the page: the biggest prize there is.', 'Done early? Strike a pose. Your photo is live.', 'Last page: votes stick live, can still move, and count double.'],
  controls: [{ icon: 'choose', label: 'Vote' }, { icon: 'choose', label: 'Me or not me' }],
});
