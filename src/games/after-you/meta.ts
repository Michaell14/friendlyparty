import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'after-you',
  channel: 94,
  title: 'After You',
  tagline: 'The politest way ever found to get stuck in a door.',
  mode: 'coop',
  category: 'social',
  view: '3d',
  look: 'Clay grand hotel, sawn in half',
  charStyle: 'clay',
  color: '#c8963e',
  color2: '#8e2f4a',
  music: 'sneaky',
  duration: 70,
  maxTime: 130,
  noise: 1,
  words: 1,
  does: 'Leave without a word',
  howTo: ['One at a time through the door.', 'No talking! Watch each other, then press GO.'],
  tips: ['Hold GO to lean forward. That is all you may say.', 'Held it too long? You bow and let the others go first.', 'Through already? Point at the one who should go next.'],
  controls: [{ icon: 'tap', label: 'Go. Hold it to lean first' }, { icon: 'mash', label: 'Through? Point, or pull them loose' }],
});
