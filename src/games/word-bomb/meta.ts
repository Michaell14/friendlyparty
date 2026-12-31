import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'word-bomb',
  channel: 67,
  title: 'Word Bomb',
  tagline: 'Evil geniuses, one short fuse, no spare vowels.',
  mode: 'ffa',
  category: 'words',
  view: '2d',
  look: 'Comic super-villain lair',
  charStyle: 'comic',
  color: '#6a2fb8',
  color2: '#b6f23c',
  music: 'action_c',
  duration: 90,
  countdown: false,
  snapHz: 20,
  does: 'Type and throw',
  howTo: ["Type a word with the bomb's letters.", 'Send one early and it flies by itself.'],
  tips: ['No word counts twice. Rare words are safer.', 'Light the last lamp on the machine for an extra heart.', 'Out? Every word you send is gone for the others.'],
  controls: [{ icon: 'type', label: 'Type a word' }],
});
