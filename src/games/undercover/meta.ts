import { defineMeta } from '@/shared/types';

export default defineMeta({
  id: 'undercover',
  channel: 62,
  title: 'Undercover',
  tagline: 'Everybody is a suspect. Especially you.',
  mode: '1vAll',
  category: 'social',
  view: '2d',
  look: 'Film noir in moonlight and red string',
  charStyle: 'shadow',
  color: '#c8283a',
  color2: '#8fa6bd',
  music: 'sneaky',
  duration: 140,
  maxTime: 420,
  countdown: false,
  snapHz: 15,
  secretRoles: true,
  does: 'Find the impostor',
  howTo: ['One of you gets different questions.', 'Compare answers and arrest the impostor.'],
  tips: ['Your phone tells you in secret who you are.', 'Impostor? You never see the real question first. Answer vaguely.', 'The third vote decides. In a tie, earlier accusations count.'],
  roles: {
    solo: { name: 'the impostor', howTo: 'Blend in. Your questions are different.', tip: 'Accuse somebody early. Loud people look innocent.', controls: [{ icon: 'choose', label: 'Answer, then accuse' }] },
    crew: { name: 'the detectives', howTo: 'Find out whose answers do not fit.', tip: 'An odd answer proves nothing. Three odd answers do.', controls: [{ icon: 'choose', label: 'Answer, then accuse' }] },
  },
  controls: [{ icon: 'choose', label: 'Answer, then accuse' }],
});
