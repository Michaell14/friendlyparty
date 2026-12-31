import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'punch-line',
  channel: 59,
  title: 'Punch Line',
  tagline: 'Two answers enter the ring. One goes home laughing.',
  mode: 'ffa',
  category: 'words',
  view: '2d',
  look: 'Boxing night in a comic book',
  charStyle: 'comic',
  color: '#ffc928',
  color2: '#f0364c',
  music: 'cozy',
  duration: 125,
  maxTime: 400,
  countdown: false,
  does: 'Write funny answers',
  howTo: ['Write two punchlines.', 'Every vote for yours is a punch.'],
  tips: ['Win nearly every vote in a bout for a knockout bonus.', 'No idea? Send a question mark. The coach helps, for half the points.', 'In the final everybody answers the same question.'],
  controls: [{ icon: 'type', label: 'Write' }, { icon: 'choose', label: 'Vote' }, { icon: 'tap', label: 'Shadow box' }],
});
