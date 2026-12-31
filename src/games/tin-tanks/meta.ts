import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'tin-tanks',
  channel: 30,
  title: 'Tin Tanks',
  tagline: 'Good on paper. Terrible for the furniture.',
  mode: 'ffa',
  category: 'action',
  view: '2d',
  look: 'Hand-drawn blueprint',
  charStyle: 'blueprint',
  color: '#1d4fae',
  color2: '#ffe066',
  music: 'sneaky',
  duration: 75,
  does: 'Blast the other tanks',
  howTo: ['Hit the other tanks for points.', 'Off a wall counts double. Mind your own.'],
  tips: ['Shells bounce twice, and yours can hit you too.', 'Grab sticky notes. The last sheet counts double.'],
  controls: [{ icon: 'stick', label: 'Drive and aim' }, { icon: 'a', label: 'Fire' }, { icon: 'b', label: 'Drop a mine' }],
  snapDist: 200,
});
