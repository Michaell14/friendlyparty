import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'pin-pals',
  channel: 75,
  title: 'Pin Pals',
  tagline: 'Ten pins. Some of them have opinions.',
  mode: '1vAll',
  category: 'sport',
  view: '3d',
  look: 'Velvet bowling alley, everything stuffed',
  charStyle: 'plush',
  color: '#e8456b',
  color2: '#35b5a5',
  music: 'sport',
  duration: 49,
  does: 'Dodge the ball',
  howTo: ['Pins: hop clear of the ball.', 'Bowler: knock over enough in six throws.'],
  tips: ['You get one hop per throw. Two hops into one gap end badly.', 'Knocked out? Throw your pillow at the ball from the sofa.', 'A living pin counts double. Throw six: two balls, double points.'],
  controls: [{ icon: 'swipe', label: 'Hop' }, { icon: 'sling', label: 'Bowl' }],
  roles: {
    solo: { name: 'The Bowler', howTo: 'Knock over enough pins in six throws.', tip: 'Keep steering after the throw. The ball listens.', controls: [{ icon: 'sling', label: 'Aim and throw' }, { icon: 'stick-x', label: 'Curve the ball' }] },
    crew: { name: 'The Pins', howTo: 'One hop per throw. Dodge the ball.', tip: 'Before the throw, swipe to swap places.', controls: [{ icon: 'swipe', label: 'Swap places, then hop' }] },
  },
});
