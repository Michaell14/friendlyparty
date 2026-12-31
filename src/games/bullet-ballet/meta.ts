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
  howTo: ['Dancers: empty the bar before time runs out.', 'Diva: bubble them all, or outlast the clock.'],
  tips: ['Stay right under her, or your shots miss.', 'Hit twice, you are in a bubble. A team-mate’s touch frees you.', 'BOMB clears the notes around you. A fresh one in act two.'],
  controls: [{ icon: 'stick', label: 'Dance' }, { icon: 'a', label: 'Bomb' }],
  roles: {
    solo: { name: 'The Diva', howTo: 'Bubble every dancer, or outlast the clock.', tip: 'Attacks cost energy. The WALL leaves its gap right under you.', controls: [{ icon: 'stick-x', label: 'Glide' }, { icon: 'a', label: 'Fan, spiral, wall, laser' }] },
    crew: { name: 'The Dancers', howTo: 'Stay under the diva and empty her bar.', tip: 'You shoot by yourself. Two hits and you need rescuing.', controls: [{ icon: 'stick', label: 'Dance' }, { icon: 'a', label: 'Bomb: clears notes' }] },
  },
});
