import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'beach-blobs',
  channel: 36,
  title: 'Beach Blobs',
  tagline: 'Sun, sand, and a ball to the face.',
  mode: 'teams',
  category: 'sport',
  view: '2d',
  look: 'Sun-bleached travel poster',
  charStyle: 'flat',
  color: '#ff6a4d',
  color2: '#0f9f9a',
  music: 'tropical',
  duration: 80,
  maxTime: 125,
  does: 'Smash the ball over',
  howTo: ['Drop the ball on their sand.', 'Run under it, jump, then SPIKE it over.'],
  tips: ['First to 7 wins. Three touches a side.', 'Too far away? On the ground the same key is a dive.'],
  controls: [{ icon: 'stick-x', label: 'Run and aim' }, { icon: 'a', label: 'Jump' }, { icon: 'b', label: 'Spike in the air, dive on the sand' }],
  snapHz: 40,
});
