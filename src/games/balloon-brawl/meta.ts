import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'balloon-brawl',
  channel: 27,
  title: 'Balloon Brawl',
  tagline: 'Whoever is on top does the popping.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Sticker scrapbook',
  charStyle: 'sticker',
  color: '#ff6f91',
  color2: '#8fdcff',
  music: 'cartoon',
  duration: 60,
  does: 'Pop their balloons',
  howTo: ['Bump rivals from above to pop their balloons.', 'Out of balloons? Mash to pump one up.'],
  tips: ['Eaten? Steer the shark and bite someone to get back in.', 'At night the leader wears a crown. Pop them for triple points.'],
  controls: [{ icon: 'stick-x', label: 'Drift' }, { icon: 'tap', label: 'Flap' }],
});
