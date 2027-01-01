import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'wall-to-wall',
  channel: 21,
  title: 'Wall to Wall',
  tagline: 'There is a hole in it. Please be that shape.',
  mode: 'ffa',
  category: 'reflex',
  view: '3d',
  look: 'Foam and pool game show',
  charStyle: 'clay',
  color: '#ff3d86',
  color2: '#ffd021',
  music: 'cartoon',
  duration: 65,
  does: 'Fit through the hole',
  howTo: ['Copy the shape of your hole.', 'Strike the pose. Tall and narrow? Press STAND.'],
  tips: ['Hands off also means standing.', 'Three splats? Flip two holes from the pool and you are back.'],
  controls: [{ icon: 'swipe', label: 'Up star, down crouch, sides lean' }],
});
