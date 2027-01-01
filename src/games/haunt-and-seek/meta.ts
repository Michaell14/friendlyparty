import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'haunt-and-seek',
  channel: 26,
  title: 'Haunt & Seek',
  tagline: 'One torch. Five heirlooms. Several draughts.',
  mode: '1vAll',
  category: 'action',
  view: '3d',
  look: 'Moonlit mansion',
  charStyle: 'ghost3d',
  color: '#8f7bff',
  color2: '#ffd98f',
  music: 'spooky',
  duration: 55,
  does: 'Carry off the heirlooms',
  howTo: ['Ghosts: carry the five heirlooms outside.', 'Watchman: burn the ghosts with your torch.'],
  tips: ['Lost your ghost? Float a little: it glimmers in your colour.', 'Candles burn blue when a ghost is near.', 'A door slams shut behind every theft.'],
  controls: [{ icon: 'stick', label: 'Move' }, { icon: 'a', label: 'Beam or boo' }],
  roles: {
    solo: { name: 'The night watchman', howTo: 'Keep the five heirlooms in the house.', tip: 'Hold BRIGHT BEAM to burn ghosts. Walk over dropped heirlooms to return them.', controls: [{ icon: 'stick', label: 'Walk and aim' }, { icon: 'a', label: 'Hold: bright beam' }] },
    crew: { name: 'The ghosts', howTo: 'Carry the heirlooms out through the doors.', tip: 'Hover beside one to lift it. You pass through walls, heirlooms do not.', controls: [{ icon: 'stick', label: 'Float' }, { icon: 'a', label: 'Boo!' }] },
  },
});
