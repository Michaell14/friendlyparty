import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'bad-art-gallery',
  channel: 60,
  title: 'Bad Art Gallery',
  tagline: 'Priceless. As in: nobody has named a price.',
  mode: 'ffa',
  category: 'drawing',
  view: '2d',
  look: 'Posh gallery in ink and gouache',
  charStyle: 'sketch',
  color: '#a62c48',
  color2: '#f0b63c',
  music: 'cozy',
  duration: 170,
  maxTime: 420,
  countdown: false,
  snapHz: 15,
  does: 'Draw, then fake titles',
  howTo: ['Paint badly and make the most money.', 'Your painting sells if people guess its title.'],
  tips: ['Real titles start like "a sleepy clock". So should yours.', 'Everybody who falls for your fake title pays you, too.', 'At the end everybody buys one favourite. That can change everything.'],
  controls: [{ icon: 'draw', label: 'Draw' }, { icon: 'type', label: 'Fake a title' }, { icon: 'choose', label: 'Spot the real one' }],
});
