import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'plinkopolis',
  channel: 70,
  title: 'Plinkopolis',
  tagline: 'The ball is you. The building is not sorry.',
  mode: 'ffa',
  category: 'luck',
  view: '3d',
  look: 'Toy casino at midnight',
  charStyle: 'toon3d',
  color: '#2b3aa8',
  color2: '#ffc531',
  music: 'results',
  duration: 65,
  does: 'Dive for coins',
  howTo: ['Dive off the roof into a rich pocket.', 'The truck is the jackpot. BUST costs half.'],
  tips: ['One HOP per dive. It also shoves whoever is close.', 'Down already? TILT the board under the others.', 'New lamps pay a coin. Finish a whole row for a bonus.'],
  controls: [{ icon: 'stick-x', label: 'Pick a spot, steer the fall' }, { icon: 'a', label: 'Drop, hop, tilt' }],
});
