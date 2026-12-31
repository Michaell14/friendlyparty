import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'sling-kingdoms',
  channel: 42,
  title: 'Sling Kingdoms',
  tagline: 'Good fences make poor ammunition. You make excellent ammunition.',
  mode: 'teams',
  category: 'action',
  view: '2d',
  look: 'Pop-up book theatre',
  charStyle: 'paper',
  color: '#e2583e',
  color2: '#2a8c94',
  music: 'epic',
  duration: 60,
  does: 'Fling yourself at castles',
  howTo: ['Topple all three crowns next door.', 'Pull back, let go. You are the ammo.'],
  tips: ['A crown is lost once it touches the ground.', 'Watch the paper streamer in the middle: that is the wind.', 'Time up? The castle with more left wins.'],
  controls: [{ icon: 'sling', label: 'Pull back, let go' }],
  snapDist: 420,
});
