import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'big-foot',
  channel: 9,
  title: 'Bigfoot Is Real',
  tagline: 'He is real, he is barefoot, and this is his picnic.',
  mode: '1vAll',
  category: 'action',
  view: '3d',
  look: 'Clay picnic, ant’s-eye view',
  charStyle: 'clay',
  color: '#3f7fd0',
  color2: '#ffb52e',
  music: 'sneaky',
  duration: 60,
  does: 'Steal the picnic',
  howTo: ['Carry food to an anthill. Dodge the foot.', 'Flat three times? Throw crumbs to return.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Dive / Stomp' }],
  roles: {
    solo: { name: 'The Foot', howTo: 'Stomp the thieves flat, three times each.', tip: 'A quake makes everyone drop their food.', controls: [{ icon: 'stick', label: 'Shadow' }, { icon: 'a', label: 'Stomp' }, { icon: 'b', label: 'Quake' }] },
    crew: { name: 'The Crumb Crew', howTo: 'Carry enough food to the anthills in time.', tip: 'Diving saves your skin. Touch flat friends to peel them off.', controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Dive' }] },
  },
});
