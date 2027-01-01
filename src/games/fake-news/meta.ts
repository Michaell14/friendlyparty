import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'fake-news',
  channel: 58,
  title: 'Fake News',
  tagline: 'One headline is true. The rest is your fault.',
  secretCards: true,
  mode: 'ffa',
  category: 'words',
  view: '2d',
  look: 'Two-colour newspaper print',
  charStyle: 'print',
  color: '#e8432e',
  color2: '#efe6d2',
  music: 'cozy',
  duration: 145,
  maxTime: 380,
  countdown: false,
  does: 'Invent the news',
  howTo: ['Fill the gap with your best lie.', 'Then find the one true headline.'],
  tips: ['Every player who believes your lie brings you readers.', 'No idea? Send a question mark and the office writes one.', 'The last edition counts double.'],
  controls: [{ icon: 'type', label: 'Write' }, { icon: 'choose', label: 'Vote' }, { icon: 'tap', label: 'Throw paper' }],
});
