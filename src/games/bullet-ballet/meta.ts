import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'bullet-ballet',
  channel: 41,
  title: 'Bullet Ballet',
  tagline: 'One diva. Ten thousand notes. Mind the tutu.',
  mode: '1vAll',
  category: 'action',
  view: '2d',
  look: '16-bit space opera',
  charStyle: 'pixel',
  color: '#b0246a',
  color2: '#ffd35c',
  music: 'chiptune_a',
  duration: 60,
  does: 'Weave through the notes',
  howTo: ['Dancers: empty the bar before time runs out.', 'Diva: outlast the clock. Bubbles buy you time.'],
  tips: ['Stay near her. Your shots bend toward the ship, but only a little.', 'Hit twice, you are in a bubble. A team-mate’s touch frees you.', 'BOMB clears the notes around you. A fresh one in act two.'],
  controls: [{ icon: 'stick', label: 'Dance' }, { icon: 'a', label: 'Bomb' }],
  roles: {
    solo: { name: 'The Diva', howTo: 'Outlast the clock. Bubbled dancers buy you time.', tip: 'Keep drifting. WALL leaves a gap under you: aim the LASER there.', controls: [{ icon: 'stick-x', label: 'Glide' }, { icon: 'a', label: 'Fan, spiral, wall, laser' }] },
    crew: { name: 'The Dancers', howTo: 'Stay under the diva and empty her bar.', tip: 'You shoot by yourself. Two hits and you need rescuing.', controls: [{ icon: 'stick', label: 'Dance' }, { icon: 'a', label: 'Bomb: clears notes' }] },
  },
});
