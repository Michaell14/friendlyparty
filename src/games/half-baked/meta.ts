import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'half-baked',
  channel: 90,
  title: 'Half-Baked',
  tagline: 'One snap decision, and half the crew is soup.',
  mode: '1vAll',
  category: 'action',
  view: '3d',
  look: 'Breakfast table with gummy people',
  charStyle: 'jelly',
  color: '#c9773a',
  color2: '#ffe2a8',
  music: 'kitchen',
  duration: 75,
  does: 'Stay on the biscuit',
  howTo: ['The biscuit snaps. The smaller piece sinks.', 'Crew: be on the bigger one.'],
  tips: ['Cherry or almond: shout which piece stays.', 'Every piece survived pays a sugar lump. More lie near the edge.', 'A cut that is nearly even gets glued back.'],
  controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Jump the gap' }],
  roles: {
    solo: { name: 'The Biscuit Breaker', howTo: 'Cut so that the smaller piece is full.', tip: 'Nearly half is hard to judge. Closer than 48 to 52 is wasted.', controls: [{ icon: 'cut', label: 'Draw the cut' }] },
    crew: { name: 'The Crumbs', howTo: 'Be on the bigger piece when it sinks.', tip: 'In the cocoa? Your phone knows which piece stays. Shout it!', controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Jump' }] },
  },
});
