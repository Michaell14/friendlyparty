import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'part-of-the-furniture',
  channel: 77,
  title: 'Part of the Furniture',
  tagline: 'Something in this showroom is breathing.',
  mode: '1vAll',
  category: 'puzzle',
  view: '2d',
  look: 'Two-colour furniture catalogue from 1974',
  charStyle: 'print',
  color: '#e8622c',
  color2: '#4a2350',
  music: 'sneaky',
  duration: 72,
  maxTime: 200,
  snapHz: 20,
  does: 'Hide as furniture',
  howTo: ['Crew: become furniture while it is dark.', 'Inspector: stamp whatever was not there before.'],
  tips: ['The first night teaches everybody the room. Look well.', 'Caught? You rattle the furniture for a night, then hide again.', 'Halfway through, everything moves one place. On the last night finds count extra.'],
  controls: [{ icon: 'choose', label: 'Pick a disguise' }, { icon: 'hold', label: 'Hold your breath' }],
  roles: {
    solo: { name: 'The Inspector', howTo: 'Stamp the furniture that was not there before.', tip: 'Fakes breathe and blink. A wrong stamp costs you time.', controls: [{ icon: 'stick', label: 'Move the lens' }, { icon: 'a', label: 'Stamp' }] },
    crew: { name: 'The Furniture', howTo: 'Hide in the dark. Then hold STILL.', tip: 'KNOCK rattles the piece next to you. Pal or not.', controls: [{ icon: 'choose', label: 'Disguise and place' }, { icon: 'hold', label: 'Hold your breath' }, { icon: 'b', label: 'Rattle a neighbour' }] },
  },
});
