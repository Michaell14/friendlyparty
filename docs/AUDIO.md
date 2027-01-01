# Audio

All sounds, music and voices are finished files in `public/audio`. The game only plays them; the programs in `scripts/audio` are needed by people who want
to change one.

## Engine (`src/engine/audio.ts`)

Nothing is created or downloaded before `audio.unlock()`, which every tap may call.

| call | what it does |
| --- | --- |
| `audio.sfx(name, { vol, rate, pan })` | One effect. At most 12 at once and 4 of the same, 30 ms retrigger guard, alternates rotate, small random pitch spread on anything without a tune in it. |
| `audio.music(track, { fade, vol })` | Crossfade; `null` fades out. Safe to call before unlock and to call rapidly: only the last request plays, abandoned downloads are cancelled. |
| `audio.musicRate(1.08)` | Hurry-up. Every new track starts at 1 again. |
| `audio.position()` / `musicBeat()` | Track time (wraps at the loop) / beats since the start (does not wrap), both for the sample leaving the speakers *now*. `null` when silent, so always have a fallback clock. |
| `syncMusic(seconds)` | Rhythm games: call every frame with the song time that should be audible. Small drift is bent away, gaps over 90 ms jump. |
| `audio.say(id)` | Announcer. Unknown id, muted or phone: resolves at once. A new line cuts off the old one. |
| `onSpeech(fn)`, `hush()` | Captions, silence. |
| `preloadMusic(track)` | Fetches the next game's track during its intro card. `preloadGame` in `src/ui/GameScreen.tsx` does it. |
| `usePhoneAudio()` / `useFullAudio()` | A phone that is only a remote loads `phone.mp3` (77 KB) and nothing else, and its sound hardware sleeps after 2 s without a sound. `src/app.tsx` decides. A sound a phone screen uses has to be in `PHONE` in `sfx/build.py`; a test compares. |

Buses: master, music, sfx, voice, with a limiter at the end. The music steps back under the announcer and under big stings.
Slider positions are kept in `localStorage`; mute (`master: 0`) is not, so a TV never comes back silent.
Sound pauses while the page is hidden and recovers from calls and other interruptions on the next touch or focus.

Every MP3 is requested as `file.mp3?v=<version>`, so browsers keep it for good; the three lists (`sfx/*.json`, `music/tracks.json`, `voice/lines.json`) are checked
on each visit. First visit of a big screen: 1.1 MB of effects, then only the tracks and lines that are actually played (about 10 KB per line).

With `npm run dev` running, `/dev/audio.html` has a button for everything, including the awkward cases.

## What the programs need
They were written on Linux and look for everything in fixed places. On Debian or Ubuntu:

```
sudo apt install python3-venv ffmpeg fluidsynth fluid-soundfont-gm musescore-general-soundfont
sudo mkdir -p /opt/audio && sudo chown $USER /opt/audio && python3 -m venv /opt/audio/venv
/opt/audio/venv/bin/pip install numpy scipy soundfile mido kokoro-onnx
```

The announcer and the crowd also need `kokoro-v1.0.onnx` and `voices-v1.0.bin` (350 MB) from the
[model files of kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0), in `/opt/audio`.

## Music (`scripts/audio/music`)

```
/opt/audio/venv/bin/python scripts/audio/music/render.py                   # all 23 tracks and tracks.json, two at a time
/opt/audio/venv/bin/python scripts/audio/music/render.py lobby disco       # some of them; the other entries are kept
/opt/audio/venv/bin/python scripts/audio/music/render.py --check           # notation and harmony only, a few seconds
/opt/audio/venv/bin/python scripts/audio/music/render.py race --plot DIR   # spectrogram and piano roll as PNG
/opt/audio/venv/bin/python scripts/audio/music/render.py race --solo bass,kit --wav DIR
/opt/audio/venv/bin/python scripts/audio/music/render.py --wav DIR         # keep the masters, then try another size in a minute:
/opt/audio/venv/bin/python scripts/audio/music/render.py --encode DIR --kbps 80
```

One file per track in `songs/`: chords, written-out parts, drum grids and the mix. The notation is described at the top of `engine/score.py`,
the instruments are presets in `engine/rack.py`. Every note is authored; the only chance involved is timing and velocity within a few
milliseconds, from fixed seeds, so the same source renders the same file, byte for byte. Tempo comes from `TRACK_BPM` and a mismatch stops the build.

- **Loops** are 46 to 56 s. The song is mixed as a circle (reverb and echoes of the last bar ring into the first), then written as
  *loop + its first 0.5 s*. Playback starts at 0 and loops from `loopStart` to `loopEnd`, clear of the padding MP3 adds at both ends.
  `loopStart` is different for every track (0.2 to 0.3 s): the renderer picks the point where the two decoded copies agree best, because a fixed one ticked in quiet music.
- **`tracks.json`**: `{ file, bpm, loopStart, loopEnd, beats, beatsPerBar, firstBeatAt, gain, seconds, v }`. Beat *n* is at `firstBeatAt + n * 60 / bpm`.
  `seconds` is the exact length; a decoder that returns more has left the encoder delay in. `v` changes with the content and belongs in the URL.
  All tracks are in 4/4 except `spooky` (3/4).
- **Network jingle**: scale degrees 1-5-4-8, short short long held (`C5.2' G5.2' F5.4 C6.8`). It has no third, so it fits major and minor.
  It opens `finale` and is hidden in most other tracks; use it for logo stings and win fanfares.
- **`disco`** is the rhythm-game track: a kick on every beat, 120 bpm, first one at 0. Each render measures the kicks on the decoded MP3 and prints the offset.
- **Level** is -16 LUFS on the finished MP3 (the encoder's hidden 0.45 dB cut is made up for), with `guide`, `quiz`, `space` and `cozy` 0.5 to 2 dB lower because someone is reading or thinking. Do not balance tracks with `gain`; set `loudness` in the song.
- **Reading the report**: `stands out` is how far a part sits above the rest of the mix where it is strongest (below about -8 it is lost),
  `matched` is what the master EQ had to do (more than 3 dB means a part is wrong), `!` lines are notes a semitone from the chord. The ones left are passing and grace notes.

A track costs 460 to 660 KB and is only fetched when it is played.

## Effects (`scripts/audio/sfx`)

```
/opt/audio/venv/bin/python scripts/audio/sfx/build.py                      # render what changed, level, pack, verify
/opt/audio/venv/bin/python scripts/audio/sfx/build.py --sheet 'coin,ui_*'  # spectrograms in .shots/audio/sheet.png
/opt/audio/venv/bin/python scripts/audio/sfx/build.py --report             # length, level, brightness, attack of every sound
```

One function per sound in `set_*.py`, built from the toolbox in `dsp.py` (oscillators, modal and string synthesis, moving filters),
`sf.py` (real instruments through fluidsynth) and `throat.py` (formant voices; crowds are stacks of short spoken vowels plus synthesised people).
To add a sound, add its name to `SFX` in `src/shared/sounds.ts` and a function with `@sfx(name, category)`; the build fails if the two lists differ.

- **Loudness** is set by category (`LEVEL` in `build.py`), measured as the loudest 60 ms after K-weighting. Do not balance inside a sound; use `db=`.
- **Small speakers**: the build flags `BASS ONLY` when more than 9 dB of a sound sits below 220 Hz, where laptops play nothing.
- **Tuning**: melodic sounds are in or near C major and have `vary=0`.
- The sprite starts with a sync tick. The engine finds it after decoding and corrects for browsers that leave the encoder's padding in.

## Announcer (`scripts/audio/voice.py`)

```
/opt/audio/venv/bin/python scripts/audio/voice.py                          # render new and changed lines
/opt/audio/venv/bin/python scripts/audio/voice.py --titles docs/GAMES.md   # game titles too, as title_<game id>; also takes a JSON file
```

`scripts/audio/lines.json` is the script: `{ id, text, speed?, voice?, ipa? }`. `ipa` fixes a pronunciation without changing the caption.
Ids are `<occasion>_<n>`, with the occasions of `src/shell/lines.ts`; `name_<character id>` announces a character and `letter_<letter>` reads out a code.
A line that is taken out of the script loses its file on the next run.
Keep lines to about 2.5 s, 2.7 at most. **Cathy is sassy**: vain, easily bored, sure that the show is about her. She teases everybody the same and likes them all the same; never about a body, a name, a voice or how
somebody plays compared with others, and whoever comes last is left alone. If a line would hurt the shyest person in the room, she says it about herself. Cathy is a blend of three synthetic voices (`voice.py` names them), followed by EQ, 3:1 compression and a quiet slapback.

**After adding or renaming a minigame** run `npm run games -- --write`, then the second line above, so that Cathy can announce it. Until then she says nothing.

## Sources
Two free soundfonts and a free voice model, all listed in [CREDITS.md](../CREDITS.md). Everything else is computed by these programs; there are no recordings by others to clear.
