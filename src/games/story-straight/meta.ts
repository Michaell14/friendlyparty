import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'story-straight',
  channel: 87,
  title: 'Get Your Story Straight',
  tagline: 'Everybody was at the zoo. Now agree on the penguin.',
  mode: '1vAll',
  category: 'social',
  view: '2d',
  look: 'Newspaper comic, printed at night in a hurry',
  charStyle: 'comic',
  color: '#e4412e',
  color2: '#ffcf33',
  music: 'cozy',
  duration: 80,
  countdown: false,
  snapHz: 15,
  noise: 3,
  words: 2,
  does: 'Agree on an alibi',
  howTo: ['Agree on every answer. Out loud.', 'Then answer alone. Odd ones get handcuffed.'],
  tips: ['The one with the card decides. Say it loudly.', 'The pictures sit elsewhere on every phone.', 'The last question asks who did it. Choose a culprit.'],
  roles: {
    solo: { name: 'The Inspector', howTo: 'Listen. Ask what they never agreed on.', tip: 'Mark the answers nobody repeated.', controls: [{ icon: 'choose', label: 'Mark and ask' }] },
    crew: { name: 'The Suspects', howTo: 'Remember every answer. All say the same.', tip: 'Repeat the whole story once more before the silence.', controls: [{ icon: 'choose', label: 'Decide, then answer' }] },
  },
  controls: [{ icon: 'choose', label: 'Decide, then answer' }],
});
