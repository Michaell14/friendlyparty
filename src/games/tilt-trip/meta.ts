import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'tilt-trip',
  channel: 56,
  title: 'Tilt Trip',
  tagline: 'Everybody is on the ball. Not for long.',
  mode: 'ffa',
  category: 'race',
  view: '3d',
  look: 'Voxel toy worlds in the sky',
  charStyle: 'voxel',
  color: '#ff7ab8',
  color2: '#3fc6ff',
  music: 'chiptune_b',
  duration: 56,
  does: 'Roll to the goal',
  howTo: ['Tilt to roll your ball through the maze.', 'First through the arch gets the most points.'],
  tips: ['Flaps open one way only. They are shortcuts, and they are mean.', 'Fell in? You are back at your last checkpoint.', 'Once you are through, your tilt rocks the board for everybody else.'],
  controls: [{ icon: 'tilt', label: 'Roll' }],
});
