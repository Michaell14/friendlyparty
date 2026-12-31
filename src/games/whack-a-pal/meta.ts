import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'whack-a-pal',
  channel: 45,
  title: 'Whack-a-Pal',
  tagline: 'Nine holes, one mallet, no hard feelings.',
  mode: '1vAll',
  category: 'reflex',
  view: '2d',
  look: 'Sunny carnival stall in stickers',
  charStyle: 'sticker',
  color: '#ff5d4a',
  color2: '#ffd23f',
  music: 'cartoon',
  duration: 60,
  does: 'Pop up, dodge mallet',
  howTo: ['Crew: pop up and win enough tickets.', 'Mallet: whack them before they duck.'],
  tips: ['Tickets only count once you are back down.', 'More pals up together: tickets at double or triple speed.', 'Wooden pals are fakes. Against five or more, hits also shake the neighbours.'],
  controls: [{ icon: 'stick', label: 'Pick a hole' }, { icon: 'hold', label: 'Pop up or whack' }],
  roles: {
    solo: { name: 'The Mallet', howTo: 'Whack every pal who pops up.', tip: 'Tilt the stick towards a hole. The middle one is no tilt at all.', controls: [{ icon: 'stick', label: 'Pick a hole' }, { icon: 'a', label: 'Whack' }] },
    crew: { name: 'The Pals', howTo: 'Win tickets together until the bell rings.', tip: 'Pop up together for faster tickets. Let go to keep them.', controls: [{ icon: 'stick', label: 'Sneak to a hole' }, { icon: 'hold', label: 'Hold to pop up' }] },
  },
});
