import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'landslide',
  channel: 10,
  title: 'Landslide',
  tagline: 'The view is lovely. Somebody up there disagrees.',
  mode: '1vAll',
  category: 'action',
  view: '3d',
  look: 'Low-poly alps at sunrise',
  charStyle: 'lowpoly',
  color: '#1d7f8c',
  color2: '#ff9d5c',
  music: 'epic',
  duration: 60,
  does: 'Climb past the boulders',
  howTo: ['Climbers: get half the team to the flag.', 'Boss: roll everything down the mountain.'],
  controls: [{ icon: 'stick-x', label: 'Move' }, { icon: 'a', label: 'Jump / Boulder' }],
  roles: {
    solo: { name: 'The Mountain Boss', howTo: 'Keep the climbers away from the flag.', tip: 'Boulders fall straight, logs follow the path. CAT works once. Make it count.', controls: [{ icon: 'stick-x', label: 'Aim' }, { icon: 'a', label: 'Boulder' }, { icon: 'b', label: 'Log' }] },
    crew: { name: 'The Climbers', howTo: 'Get half your team to the flag.', tip: 'Jump the logs. Under a roof you are safe from the cat.', controls: [{ icon: 'stick-x', label: 'Run' }, { icon: 'a', label: 'Jump' }] },
  },
});
