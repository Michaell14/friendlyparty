import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'ghost-shift',
  channel: 32,
  title: 'Ghost Shift',
  tagline: 'Working late? So are they.',
  mode: '1vAll',
  category: 'action',
  view: '2d',
  look: 'Haunted open-plan office',
  charStyle: 'ghost',
  color: '#3f63c9',
  color2: '#ffb84d',
  music: 'spooky',
  duration: 54,
  does: 'Escape the night shift',
  howTo: ['Worker: eat every biscuit. Ghosts: catch the worker.', 'Doughnuts turn the lights on. Ghosts, beware.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Sprint or dash' }],
  roles: {
    solo: { name: 'The Late Worker', howTo: 'Eat every biscuit before your hearts run out.', tip: 'Doughnuts turn the lights on. Then ghosts are on the menu.', controls: [{ icon: 'stick', label: 'Run' }, { icon: 'a', label: 'Sprint' }] },
    crew: { name: 'The Night Shift', howTo: 'Catch the worker until the hearts are gone.', tip: 'Only ghosts fit through the glowing walls.', controls: [{ icon: 'stick', label: 'Float' }, { icon: 'a', label: 'Dash' }] },
  },
});
