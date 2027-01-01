import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'rope-burn',
  channel: 5,
  title: 'Rope Burn',
  tagline: 'One DJ, two ropes, no mercy.',
  mode: 'ffa',
  category: 'reflex',
  view: '3d',
  look: 'Stop-motion clay disco',
  charStyle: 'clay',
  color: '#f2705c',
  color2: '#3fb6c6',
  music: 'disco',
  duration: 55,
  maxTime: 95,
  does: 'Jump and duck ropes',
  howTo: ['Be the last one standing.', 'The DJ’s eyes show where it swings next.'],
  tips: ['Jump in the last moment and you kick the rope at the next one.', 'Hold DUCK in the air and you drop like a stone.', 'Out? Fill the hype meter: the DJ goes wild and one comes back.'],
  controls: [{ icon: 'a', label: 'Jump the red rope' }, { icon: 'b', label: 'Hold to duck the blue one' }],
});
