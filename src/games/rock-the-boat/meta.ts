import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'rock-the-boat',
  channel: 91,
  title: 'Rock the Boat',
  tagline: 'The ride says no loops. The ride has not met you.',
  mode: 'coop',
  category: 'rhythm',
  view: '3d',
  look: 'Painted pier at dusk',
  charStyle: 'cardboard',
  color: '#e8503a',
  color2: '#2e2a63',
  music: 'action_b',
  duration: 65,
  does: 'Swing over the top',
  howTo: ['Lean the way the ship swings. All together.', 'Once over the top wins. Three earns glory.'],
  tips: ['Higher swings take longer. Wait for the turn.', 'In the fog, watch the ropes and call it out.', 'Catch the turn together and the ship swings harder. Your lamp shows yours.'],
  controls: [{ icon: 'tilt', label: 'Lean left and right' }],
});
