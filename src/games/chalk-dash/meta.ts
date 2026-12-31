import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'chalk-dash',
  channel: 44,
  title: 'Chalk Dash',
  tagline: 'Fast legs, soft edges. Rain expected.',
  mode: 'ffa',
  category: 'race',
  view: '2d',
  look: 'Pavement chalk on sunny asphalt',
  charStyle: 'chalk',
  color: '#3f8f8a',
  color2: '#ffd23f',
  music: 'sport',
  duration: 40,
  does: 'Run and jump hurdles',
  howTo: ['Hit LEFT and RIGHT in turn to run.', 'JUMP over hurdles and the dog.'],
  tips: ['Two heats. Your lead from the first is your head start.', 'Puddles slow you down, but they soak your neighbours.'],
  controls: [{ icon: 'mash', label: 'Left, right, left, right' }, { icon: 'tap', label: 'Jump' }],
});
