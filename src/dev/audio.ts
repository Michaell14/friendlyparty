/** /dev/audio.html: every effect, track and announcer line on a button, plus the awkward cases (floods, fast switching, sync). */
import '@/styles/fonts.css';
import { audio, audioDebug, hush, musicBeat, onSpeech, preloadAudio, syncMusic, useFullAudio, usePhoneAudio, voiceLevel, type Levels } from '@/engine/audio';
import { ROSTER } from '@/characters/roster';
import { SFX, TRACK_BPM, TRACKS, type SfxName, type TrackName } from '@/shared/sounds';

const desk = document.getElementById('desk')!;
const GROUPS: [string, SfxName][] = [
  ['Interface', 'ui_tap'], ['Flow', 'count_tick'], ['Answers', 'correct'], ['Movement', 'jump'], ['Impacts', 'hit_soft'], ['Weapons and hazards', 'shoot'],
  ['Items', 'coin'], ['Crowd and creatures', 'cheer'], ['Retro', 'retro_jump'], ['Drums', 'kick'],
];

function section(title: string, cls = '') {
  const s = document.createElement('section'), h = document.createElement('h2'), r = document.createElement('div');
  h.textContent = title;
  r.className = `row ${cls}`;
  s.append(h, r);
  desk.append(s);
  return r;
}
function button(row: HTMLElement, label: string, fn: (b: HTMLButtonElement) => void, sub = '') {
  const b = document.createElement('button');
  b.append(label);
  if (sub) { const s = document.createElement('small'); s.textContent = ` ${sub}`; b.append(s); }
  b.onclick = () => { audio.unlock(); fn(b); };
  row.append(b);
  return b;
}

/* levels */
const levels = document.getElementById('levels')!;
for (const k of ['master', 'music', 'sfx', 'voice'] as (keyof Levels)[]) {
  const l = document.createElement('label'), i = document.createElement('input');
  Object.assign(i, { type: 'range', min: '0', max: '1', step: '0.01', value: String(audio.levels[k]) });
  i.oninput = () => { audio.unlock(); audio.volume({ [k]: Number(i.value) }); };
  l.append(k, i);
  levels.append(l);
}

/* music */
const music = section('Music');
const trackButtons = new Map<TrackName, HTMLButtonElement>();
for (const t of TRACKS) trackButtons.set(t, button(music, t, () => audio.music(t), `${TRACK_BPM[t]}`));
button(music, 'Stop', () => audio.music(null));
for (const r of [1, 1.06, 1.15]) button(music, `Rate ×${r}`, () => audio.musicRate(r));

/* awkward cases */
const tests = section('Awkward cases');
button(tests, 'Flood: 200 sounds in 2 s', () => { for (let i = 0; i < 200; i++) setTimeout(() => audio.sfx(SFX[Math.floor(Math.random() * SFX.length)]!, { pan: Math.random() * 2 - 1 }), i * 10); });
button(tests, 'Eight runners', () => { for (let i = 0; i < 160; i++) setTimeout(() => audio.sfx('step', { pan: (i % 8) / 4 - 1, vol: 0.8 }), i * 31); });
button(tests, 'Combo ladder', () => (['combo1', 'combo2', 'combo3', 'combo4', 'combo5'] as const).forEach((c, i) => setTimeout(() => audio.sfx(c), i * 380)));
button(tests, 'Countdown', () => { [0, 1, 2].forEach((i) => setTimeout(() => audio.sfx('count_tick'), i * 1000)); setTimeout(() => audio.sfx('count_go'), 3000); });
button(tests, 'Zapping: 6 tracks in 1 s', () => TRACKS.slice(0, 6).forEach((t, i) => setTimeout(() => audio.music(t), i * 170)));
button(tests, 'Pan left to right', () => { for (let i = 0; i < 9; i++) setTimeout(() => audio.sfx('coin', { pan: i / 4 - 1 }), i * 160); });
let metro = 0;
button(tests, 'Metronome on the music', (b) => {
  if (metro) { clearInterval(metro); metro = 0; b.classList.remove('on'); return; }
  b.classList.add('on');
  let last = -1;
  metro = window.setInterval(() => { const n = musicBeat(); if (n !== null && Math.floor(n) !== last) { last = Math.floor(n); audio.sfx(last % 4 ? 'hat' : 'cowbell'); } }, 4);
});
let sync = 0;
button(tests, 'Lock music to the clock', (b) => {
  if (sync) { cancelAnimationFrame(sync); sync = 0; b.classList.remove('on'); return; }
  b.classList.add('on');
  const t0 = performance.now();
  const step = () => { syncMusic((performance.now() - t0) / 1000); sync = requestAnimationFrame(step); };
  step();
});
button(tests, 'Phone set only', () => usePhoneAudio());
button(tests, 'Full set', () => useFullAudio());

/* effects */
for (const [i, [title, first]] of GROUPS.entries()) {
  const to = GROUPS[i + 1] ? SFX.indexOf(GROUPS[i + 1]![1]) : SFX.length;
  const row = section(title);
  for (const name of SFX.slice(SFX.indexOf(first), to)) button(row, name, () => audio.sfx(name));
}

/* characters */
const cast = section('Gibberish');
for (const c of [...ROSTER, { name: 'Cathy Ray', voice: { hz: 260, tone: 'metal' as const } }]) button(cast, c.name, () => { for (let i = 0; i < 9; i++) setTimeout(() => audio.babble(c.voice.hz, c.voice.tone), i * 95); }, c.voice.tone);

/* announcer */
void fetch('/audio/voice/lines.json').then((r) => r.json()).then((all: Record<string, { t: string; d: number }>) => {
  const groups = new Map<string, string[]>();
  for (const id of Object.keys(all)) { const g = id.replace(/_[^_]+$/, ''); groups.set(g, [...(groups.get(g) ?? []), id]); }
  const row = section(`Announcer (${Object.keys(all).length} lines)`, 'lines');
  button(row, 'Hush', () => hush());
  for (const [g, ids] of groups) for (const id of ids) button(row, all[id]!.t, () => void audio.say(id), g);
}).catch(() => section('Announcer: no lines rendered yet'));
onSpeech((l) => { document.getElementById('caption')!.textContent = l ? l.text : ''; });

/* status */
const status = document.getElementById('status')!;
status.innerHTML = '<span id="beat"></span> <span id="text">Press anything</span>';
const dot = document.getElementById('beat')!, text = document.getElementById('text')!;
(function frame() {
  const d = audioDebug(), beat = musicBeat(), pos = audio.position();
  dot.style.transform = `scale(${beat === null ? 0.4 : 1.3 - (beat % 1) * 0.8})`;
  text.textContent = `${d.state} · ${d.sprite ?? 'no effects yet'} · ${d.voices} sounding · ${d.playing ?? 'no music'} ${pos === null ? '' : pos.toFixed(1)} · duck ${d.duck.toFixed(2)} · voice ${voiceLevel().toFixed(2)}`;
  for (const [t, b] of trackButtons) b.classList.toggle('on', d.playing === t);
  requestAnimationFrame(frame);
})();

Object.assign(window, { fp: { audio, audioDebug, musicBeat, syncMusic, preloadAudio, usePhoneAudio, useFullAudio, voiceLevel, hush } });
