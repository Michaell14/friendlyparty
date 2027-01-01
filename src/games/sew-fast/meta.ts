import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'sew-fast',
  channel: 85,
  title: 'Sew Fast, Sew Furious',
  tagline: 'Eight needles. One quilt. The cat has opinions.',
  mode: 'ffa',
  category: 'race',
  view: '2d',
  look: 'A giant patchwork quilt',
  charStyle: 'stitch',
  color: '#c2476b',
  color2: '#ffd98a',
  music: 'race',
  duration: 52,
  does: 'Sew along the line',
  howTo: ['Follow your dotted line to the finish.', 'Pedal down: faster, but wilder.'],
  tips: ['Needle glows? Lift the pedal for a moment, then go again.', 'Seams of others bump you. Ease off the pedal to cross them.', 'Neat sewing makes you faster. Buttons are a shortcut, if you hit them.'],
  controls: [{ icon: 'stick', label: 'Steer' }, { icon: 'hold', label: 'Pedal down' }, { icon: 'mash', label: 'Thread again' }],
  snapDist: 200,
  lerp: ['d', 'v', 'combo', 'thread'],
});
