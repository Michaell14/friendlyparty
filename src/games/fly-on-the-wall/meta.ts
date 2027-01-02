import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'fly-on-the-wall',
  channel: 99,
  title: 'Fly on the Wall',
  tagline: 'A fine old painting. One guest too many.',
  mode: '1vAll',
  category: 'reflex',
  view: '2d',
  look: 'Dutch banquet in oils',
  charStyle: 'toon',
  color: '#7c2f22',
  color2: '#e9bb55',
  music: 'sneaky',
  duration: 55,
  does: 'Swat the fly',
  howTo: ['Fly: land on noses and eat.', 'Family: swat it before it is full.'],
  tips: ['The longer the fly sits, the faster it eats. Clean noses pay little.', 'It sits on you? Sneeze. The longer it sat, the less warning it gets.', 'Every splat makes the fly hungrier. Every friend you hit gets a refill.'],
  controls: [{ icon: 'stick', label: 'Fly or aim' }, { icon: 'a', label: 'Land or swat' }],
  roles: {
    solo: { name: 'The Fly', howTo: 'Eat off their noses. Leave in time.', tip: 'Hold LAND near a nose. Let go when a shadow comes close.', controls: [{ icon: 'stick', label: 'Fly' }, { icon: 'hold', label: 'Hold to land and eat' }] },
    crew: { name: 'The Family', howTo: 'Swat the fly before it is full.', tip: 'It sits on your nose? SNEEZE, or hold still for the others.', controls: [{ icon: 'stick', label: 'Aim your shadow' }, { icon: 'a', label: 'Swat, or sneeze' }] },
  },
});
