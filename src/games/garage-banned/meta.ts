import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'garage-banned',
  channel: 74,
  title: 'Garage Banned',
  tagline: 'Two bands. One garage. One set of keys.',
  mode: 'teams',
  category: 'rhythm',
  view: '2d',
  look: 'Neon tube garage',
  charStyle: 'neon',
  color: '#ff4f7b',
  color2: '#2ee6d6',
  music: 'none', // the players are the band, see synth.ts
  duration: 67,
  does: 'Play your instrument',
  howTo: ['Hit your notes on the line.', 'Win more fans than the other band.'],
  tips: ['Your instrument goes silent when you miss.', 'Not your turn? Clap in time together and a tomato flies.', 'Solos count triple, the last four bars double.'],
  controls: [{ icon: 'tap', label: 'Hit the lane' }],
});
