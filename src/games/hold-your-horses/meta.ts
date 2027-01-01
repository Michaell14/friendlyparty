import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'hold-your-horses',
  channel: 92,
  title: 'Hold Your Horses',
  tagline: 'One long horse. Too many people inside.',
  mode: 'teams',
  category: 'race',
  view: '2d',
  look: 'Felt, zips and a horse costume',
  charStyle: 'stitch',
  color: '#f08c2b',
  color2: '#7a4fa6',
  music: 'sport',
  duration: 65,
  maxTime: 130,
  does: 'Jump with your legs',
  howTo: ['JUMP when the fence meets your own legs.', 'Water? All jump together, so count aloud.'],
  tips: ['You are one pair of legs in one very long horse.', 'Clean jumps make the horse faster. Hopping for no reason slows it down.', 'It cannot turn round. The way back goes rear first.'],
  controls: [{ icon: 'tap', label: 'Jump' }],
});
