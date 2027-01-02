# Building a minigame

A minigame is a folder `src/games/<id>/` with three files. It is discovered automatically; there is no list to edit.

| file | runs on | job |
| --- | --- | --- |
| `meta.ts` | everywhere | title, mode, colours, instructions |
| `logic.ts` | server (60 Hz), tests, harness | all rules, scoring, bots, phone controllers |
| `view.ts` | every big screen | drawing only |

Extra files in the folder are fine (levels, helpers, sub-views). Import shared code with `@/…`. Read `src/shared/types.ts` and `src/engine/view.ts` first: they are the contract and are commented.
Do **not** edit anything outside your game folders. If shared code has a bug, work around it and say so in your report.

### The words on the card
Between the vote and the first move people have about half a minute, and they use it to talk. So (reasons in `docs/UX.md`, tests enforce it):
- `does`: what you do, 2 to 4 words with a verb, for the voting card. "Dodge the wall".
- `howTo`: the goal in at most 8 words, then at most one more line of 8. Nothing else is shown on the TV.
- `tips`: up to three finer points of 14 words, shown with the game in the channel guide on the TV.
- `roles` (1vAll): `howTo` is that side's goal in at most 8 words, `tip` one finer point.
- Keys by the word on them, in capitals ("Hold DRIFT"), never "press A": no key is called A on a phone or a laptop. The labels in `controls` say the same words as the pad.
- If two lines are not enough, the game is too complicated or its first ten seconds do not explain themselves. Fix that, not the text.

## Logic
```ts
export default defineLogic<State>({
  create(ctx) {
    const state: State = { … };              // JSON only; sent to screens ~30×/s as a delta per top-level key
    ctx.control('all', { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP' }] });   // must be set in create()
    return { state, tick(dt) {…}, onAction(pid, action) {…}, bot(pid, pad, dt) {…}, timeout() {…} };
  },
});
```
- `create` runs before the 3-2-1 countdown; `tick` starts after it with `ctx.time` = 0. The view shows the initial state meanwhile, so make it a good-looking starting line-up.
- `ctx.pad(pid)`: `x`, `y` (**y is down**; in 3D use it as +z, toward the camera), `a/b/c/d` held, `aDown`/`aUp` edges, `taps`, `aAt` (latency-corrected press time – use it for reaction/rhythm games).
  `stick(pad)` from `@/shared/math` applies the deadzone.
- Discrete controllers (choice, text, draw, swipe, …) arrive in `onAction`, already validated against the controller the player is looking at.
- Private information goes **only** into `ctx.control` (`secret`, `note`, `info`), never into `state` (a game with `secret` sets `secretCards: true` in its `meta.ts`): the state is on the shared screen's machine for all to see, and laptop players receive it.
- **People try the game out first.** It runs beside the rules, at two thirds of its size, and begins again when it is over, a fast game after 30 s at the latest. Practice is the same game with its own seed, so there is nothing to build, except that it must not give anything away: draw questions, words and prompts from
  `ctx.stock(LIST)` instead of `LIST`. Practice gets a quarter of them, the round that counts the rest. If you need one of each kind, name the kind: `ctx.stock(TRIVIA, (t) => t.cat)`.
  If the first thing people do takes longer than 35 s (writing, drawing), give them 20 to 30 s when `ctx.practice` is set, or nobody ever sees what comes after it.
- Use `ctx.rng`, `ctx.after`, `ctx.every`, `ctx.time`. Never `Math.random`, `Date`, `setTimeout`. Runs must be deterministic.
  `ctx.finish()` drops every timer that is still waiting, so the cheer or the fanfare of an ending is timed after it, not before.
- `ctx.hud({ timer, label, scores, out, teamScores })` draws the house HUD. Update `scores` when they change, `timer` every tick is fine: it is rounded to tenths and sent only when it changes. The clock leaves by itself when the game ends.
  Keep scores short: a number, or up to about 6 characters with the unit ("77%", "35/42"). The strip makes longer ones smaller, and with 8 players that gets hard to read from the sofa. The crown goes to whoever leads in `scores`; in 1vAll it goes round among the others only, because the lone player counts something else.
- `ctx.banner(text, { sub, color, sec })` stands in the middle of the picture. One sent from `create()` or during "GO!" waits until the picture is free (only the last of them is kept), so no timer is needed for the opening line.
- `ctx.finish({ scores, winner?, success?, unit?, display?, stats? })` once. `scores` must rank everyone sensibly – break ties with real performance (time survived, damage, accuracy). teams/1vAll must pass `winner` (index into `ctx.teams`, 1vAll solo = 0; -1 = draw).
  The second argument takes `{ banner, outro }`. The closing line ("FINISH!" unless you give another) hangs for a moment under the score strip, clear of a winner in the middle of the picture, so `banner: ''` is only for endings that say it themselves.
- `stats` feed the finale awards: use the keys `falls`, `hits`, `votes`, `coins`, `correct` where they fit.
- 4 to 8 players. teams may be uneven (2v3, 3v4): give the smaller side a real but quiet compensation. 1vAll must be a fair fight at 1v3 **and** 1v7: scale the solo's power, targets or time with the crew size. Target 40–60% solo wins with bots.
- Humans who drop out are played by `bot`. Players who never touch the phone must not stall the game: everything has a deadline.

### Controllers
All kinds and options are in `ControllerSpec` (`src/shared/types.ts`). See and try them at `/dev/controllers.html` (`?kind=pad&v=1`, `&strip=1` for a laptop, `&easy=1` for easy controls).
- **Words on keys:** one short verb, 7 letters or fewer; the key keeps its place and shape for the whole game. Instructions draw the real key: before a game starts the server runs `create` once more, only to look at the controllers, so `create` must not touch anything outside the game. A key that only some players get is left out, and so are titles, notes and secrets.
- **Notes:** on controllers played with eyes on the TV (`pad`, `tap`, `alternate`, `swipe`, `lanes`, `sling`, `tilt`, `shake`) a `note` lies over the top edge for 4 seconds (a little longer beyond 8 words) and comes back when its text changes. About 5 words, no rules that people need later. On questions, texts and drawings it stays. A `title` always stays: keep it for a role or a place ("You sit on the left").
- **Easy controls** (phone menu, Comfort): people who cannot hold, hammer, swipe, tilt or shake press once instead. The game gets the same signals and needs no code for it, but it must say which keys are not simple presses: `press: 'hold'` for keys that are held (first press down, next press up), `press: 'mash'` for keys that are hammered (6 times a second by itself), a number for a press that long in seconds (charged jumps). `alternate` is always hammered. A test reminds you when `controls` say hold or mash and no key does. So never reward more than about 7 presses a second, and never punish a key that stays down for a while.
- **Swipe back to neutral:** `rest: 'STAND'` or `'UNDO'` adds a key in the middle (Space on a laptop). It arrives as `{ k: 'rest' }`.
- **Sling that has to wait:** `disabled` says "Reloading"; `wait: 'Next hole soon'` says it in your words.
- **Laptop:** while a controller is up, its keys belong to the game, also F, M and Space. Do not add key listeners of your own. Write all texts for a phone and a TV: "Swipe to hop", "Tap it again", "Eyes on the TV" are turned into the words for mouse, keys and one screen by `src/controller/words.ts`. Options, secrets and questions stay as they are.
- **Locked until the key changes:** an answer that was sent stays locked on the phone as long as `key` is the same, whatever else the new spec says. For another go send a new `key`. Half an answer or drawing survives a reload of the phone for just as long. For picks that may change, use one of these:
  - `changeable: true`: another option can be picked until time runs out. With `clearable: true` a second tap takes the pick back, and the game gets `{ k: 'choice', v: [] }`.
  - `multi: 4, live: true`: every tap sends all picks of the moment, also none, and there is no button. So `v` is the new list, not a tap. Send the picks back as `picked`.
- **Up to eight options** are all visible without scrolling on a small phone, with names of 12 letters. Long sentences with a `sub` each may scroll on a phone held sideways: keep those to about 40 letters or to six.
- **Numbers:** `numeric: true` takes "1,500", "1.500" and "1 500", and the game gets "1500". `maxLen` counts digits, not commas. Use `Number(a.v)`; no reading of your own.
- **Pictures:** `picture` on a text shows strokes next to the field, also above an open keyboard. `skip: 'Nothing to add'` on a drawing gives people who do not want to draw a way on; the game gets `{ k: 'draw', v: [] }`.
- **Live sliders:** a slider with `live: true` and no `endsAt` is a control and has no "Lock in". With `endsAt` it is an answer and has one. `lock` decides otherwise.
- **Secret cards:** `secret.label` is on the cover, for the neighbours to read. It has to be the same for everybody at any moment: "Who am I?", not "You are the impostor". The same goes for titles, colours and keys. A test compares the labels.
- **Icons:** a name from `src/controller/icons.tsx`, an emoji or one or two letters. A test finds the names nobody has drawn.
- **Which key a line of `controls` means:** `icon: 'a'` and `'b'`, or `key` together with any other icon: `{ icon: 'hold', key: 'c', label: 'Hold to shield' }`.

### Bots
Bots are how people try the game alone, fill the fourth seat, and replace dropped players, so they must look like people: reaction delay, wobble, mistakes scaled by `ctx.skill(pid)` (0..1), different preferences per bot. Never perfect, never idle, never vibrating between two targets. For text/drawing games provide funny canned answers and little doodles.

### Interpolation
Screens blend between snapshots by key name: `x y z x2 y2 z2 alt rad scale prog lift` linearly, `ang yaw rot dir heading tilt` as angles; everything else steps. Entities in arrays need a stable `id`. Bump a `tp` counter on an entity to make it jump (respawn, wrap-around). Extra keys: `meta.lerp`.

### Budgets (tests enforce them)
At most 55 KB a second to one screen with 8 players (average snapshot times `snapHz`), first snapshot ≤ 60 KB, ≤ 0.35 ms per tick, ≤ 8 controller messages/s per phone.
So: static level data under its own top-level key; never send particles, decoration or anything derivable; send bullets as spawn events (`ctx.emit`) or as compact arrays; do not rebuild big arrays every tick; do not put cooldown numbers into controllers every tick (4 steps are plenty).

## View
```ts
export default defineView2D<State>((v) => { /* build once */ return { frame(s, dt) {…}, event(name, data, s) {…} }; }, { fonts: ['Rye'] });
export default defineView3D<State>((v) => { v.kit.env('sunset'); … return { frame(s, dt) {…} }; });
```
- The stage is always **1920×1080** units. The top 90 px belong to the HUD.
- `v.char(pid, …)` draws the player's character in your `charStyle` (2D: `PaintOpts` in `characters/paint.ts`; 3D: returns a `CharRig`, see `characters/model3d.ts`). Every game shows the players' characters, animated with fitting poses: run when running, `hit` when hit, `cheer` for winners, `sad`/`ko` for losers.
- `v.tag` / `v.tag3` for name tags; `v.fx` (2D particles, floating text, rings, shake, flash, hitstop); `v.kit` (3D env, shapes, props, instancing, particles, camera). Use them instead of writing your own.
- Derive smooth motion locally (springs with `damp`, remembered previous values) rather than sending more data.
- 60 fps on an integrated GPU: allocate nothing per frame in hot paths, no `getImageData`, no `shadowBlur`/`filter` in per-frame drawing. **Pre-render** static backgrounds and expensive textures to an offscreen canvas once (`OffscreenCanvas`/`document.createElement('canvas')`), then `drawImage`. In 3D: < 220 draw calls, < 260k triangles, use `kit.pool` for repeated things, share materials through `kit.mat`.
- Honour `v.quality` (fewer particles when not `'high'`) and `v.calm`.
- Hide nothing important under the HUD. 

### Toolbox (use it before writing your own)
Study the reference game first: `src/games/globe-trotters/` (3D, complete, all three files are short).
- **3D stage** – `src/engine/kit3d.ts`, interface at the top. Preview: `/dev/kit3d.html?scene=island|env|shapes|materials|props|fx|liquid|crowd|lights`.
  - Kit shapes with the same size and surface share one draw call whatever their colour, so repeat sizes. `kit.bake(group)` freezes a finished static set; `kit.pool` for hundreds of things. `pool.set(…, { order: 'YXZ' })` turns a thing to its heading first and leans it forward after that, whichever way it faces.
  - Recolour by assigning `mesh.material = kit.mat('#hex', { kind })` (cached, free). Hide with `visible = false`; do not create or destroy meshes during play.
  - `kit.cam.to()` once per move (every call starts a new glide). Chase cameras: call `kit.cam.set()` every frame with positions you smoothed with `damp`. Arenas: `kit.cam.frame(points)`.
  - Shake 3D pictures with `kit.cam.shake` / `punch`, not `v.fx`. Danger zones: `kit.fx.marker()`. Lights down for reveals: `kit.dim()`. Audience: `kit.crowd()`, `kit.cheer()`.
- **3D characters** – `src/characters/model3d.ts`: `play(anim, { speed, once, legs })`, `mood`, `hold`, `wear`, `squash`, `press`, `flash`, `look`, `tint`, `setAlpha`, `height`. Characters are 1.6–2 units tall and the crab is wide: scale by `rig.height` if they must fit something.
  Create rigs in `create()`, never during play. Extra copies of a character are expensive: use `castShadow: false` for more than 8 rigs.
- **2D characters** – `src/characters/paint.ts`: 28 poses, 10 moods, front/side/back, `legs` (run while carrying), `handOf()` to put props into hands, `warmChar()` in `create()` for the poses you will use, with `bust: true` for portraits. A character drawn for the first time at a new size may stand in at a similar size for a frame or two.
- **2D drawing** – `src/engine/draw2d.ts`: 22 `texture()`s, `displayText` (animate `scale`, `sx`, `sy`, `rot`, `alpha`; every other `size` or colour is a canvas of its own, so a growing `size` makes one per frame, and the console says so), `textBox`, `speech` bubbles, `paper`/`tape`/`stamp`/`pushPin`, `panel`, `bar`, `ringGauge`, `pips`, `neon`, `glow`, `halftone`, `hatch`, `sunburst`, `ridgePath`, `pixelStage`/`pixelText`, `drawStrokes`/`bakeStrokes` for player drawings, `Spring`, `keyed`, `onSteps`. Preview: `/dev/fx.html?sheet=particles|impact|textures|draw|text`.
- **2D effects** – `v.fx`; call `v.fx.style({ … })` once in `create()` so bursts and floating text match your art style.
- **Content** – `src/content/` (shapes in `types.ts`): trivia (`a[0]` is the right answer: shuffle), statements, estimates, places + `worldMap.ts`, headlines, quips + finals, draw prompts/words (`doodleFor`, `sketchOf`, `roughen`, `judgeGuess`), undercover, superlatives, spectrums, `dictionary.ts` (**logic only**, it is 4 MB). Import the lists only in `logic.ts`; send the view just what it shows.
- **Music in time** – `musicBeat()` and `syncMusic(songSeconds)` from `@/engine/audio`; tempi in `TRACK_BPM` (`@/shared/sounds`). Derive the beat from `ctx.time` in logic; judge presses with `pad.aAt`. A game that makes its own music sets `music: 'none'` in its meta.
- **The winner** – the framework sends every view a `finish` event `{ winners, winner, success }` when `ctx.finish()` runs, and keeps ticking during the outro. Stage it: winner big in frame and cheering, losers reacting, camera move, the right burst. Do not leave the arena frozen, and do not show a results table (the shell does that next). `winners` can be several people who ended level: show them all, with words that are right for more than one (`npm run ties -- <id>`). Only a game that always breaks ties itself may count on one.
- **Screens that come on late** – a reloaded TV or a second laptop gets the whole state but none of the earlier events. Whatever players read or orient by (signs, prompts, counters, places, who is out, camera, light, crowns) must follow from the state, in the first frame or whenever the two differ; events only add the burst. An `fx` event reaches the view together with the first state that knows of it, never before. `npm run late -- <id>` puts a late screen next to one that saw everything.
- The house HUD already shows names, portraits, scores and timer. Do not draw them again; names over heads with `v.tag`/`v.tag3` are fine. They make room for each other by themselves; `compact: true` is only for a place where nothing but the shape fits.

### Composition, learned from the reference
The first version had pretty scenery and tiny players. Make characters **as big as the rules allow** (aim for 130+ px of 1080, bigger for 4 players), keep everything playable between y = 100 and y = 1040, pull the camera in when players are eliminated or the arena shrinks, and give the background one idea, two or three planes and nothing brighter than the players.

## Feel checklist (what separates finished from functional)
Anticipation → action → reaction on everything. Acceleration instead of constant speed. Coyote time (~0.1 s) and jump buffering (~0.12 s) on jumps. Hit feedback in four places: sound, particles, character pose, phone buzz (`ctx.buzz`).
Escalation: the last third is faster, smaller or worth more. Comeback chances. A twist or two (golden item, sudden death, reversed round). No dead time: whoever is knocked out has something to do within 10 s (a small mischief from the side, e.g. throwing snowballs) and is never out for more than 30 s in total, also with 8 players.
Moments people will shout about.

### Fun check (ask this before calling a game finished)
A party game is good when the room laughs, not when the code is clean. For each game, answer honestly:
1. **Clear in ten seconds?** Somebody who only half read the card should know what to do from the first picture.
2. **Do players get in each other's way?** Stealing, blocking, shoving, distracting. In quiet games: reacting to each other's answers.
3. **Is there a tempting mean choice?** At least once, helping yourself and spoiling it for someone else should be two different things to do.
4. **Is losing funny?** Give every way to fail its own pose, sound and exit. The loudest laugh should be available to the player in last place.
5. **Is nobody waiting?** At most 10 s with nothing to do, at most 30 s out of the game in total, measured with 8 players.
6. **Does the end change something?** In the last quarter a rule, the pace or the stakes shift, announced with a banner, so the leader is never safe.
7. **Is it fun to watch?** A person on the sofa without a phone should be able to follow who is winning and why, and want to shout advice.
8. **Does luck leave decisions alone?** Chance may surprise, but a good choice must still pay more often than a bad one.
9. **Can people see how close it was?** Photo finishes, a slow last moment, `display` with real units ("12.4 s", "3 cm").
Fill `stats` generously (falls, hits, coins, votes, correct): they become prizes and silly titles later.

### Limits: fun without a headache
The reasons are in `docs/PACING.md`. Reviewers check these.
- **Blinking and flashing:** nothing blinks more than 2.5 times a second. Use `blink(t)` from `@/shared/math` for protected characters, warnings and tiles about to go; for warnings a steady colour that fills up is better still. No large areas of pure red, no strobes, no big moving stripes.
- **Shake:** 0.3 for a hit, 0.7 for a big moment, 1 once a game (0.8 s at most). The engine skips more than one a second.
- **One big thing at a time:** a banner, a slow-motion hit or a camera move, not all three. Small hits get small effects.
- **Sound:** at most about 12 at once; frequent sounds quiet (`vol` 0.3 to 0.5), the ones that tell the story clear.
- **Camera:** moves take 0.8 s or more, no spinning, no first person.
- **Length:** fast games 45–75 s, 90 s in rounds or for chases; `duration` in `meta.ts` is what `npm run sim` really measures (median, 6 players), because the party promises its length with it.
- **Finding yourself:** full names over the heads for the first 3 s, and 2 to 3 s of harmless moving before anything counts. Never set the blue player against the purple one as sides: use the two team colours.
- **Text in the picture:** 50 units for what people need, 40 for what is nice to know, never under 30. Never straight on a busy background: put a plate behind it.
- **On the phone:** at most a few words, and nothing to read there while the TV can hurt you. A note (`note`) appears when something changes, in about 5 words.
- **Big sounds and flashes are for success.** A shot that misses gets a small answer.
- **Reading, writing, drawing, choosing:** half as long again as people need, over as soon as everyone is done, and multiplied by `ctx.patience`.
- **Loud and quiet:** the party alternates games by category. If yours is unusually calm or loud for its category, or needs a lot of reading, set `noise` or `words` (1 to 3) in `meta.ts`.

## Tools
```
npm run shot -- <id> --players 8 --at 0,4,12,25        # screenshots with bots, prints sizes, errors, controllers, result
npm run shot -- <id> --players 4 --at 6 --burst 6 --every 0.1   # consecutive frames on one sheet, to judge animation
npm run sim  -- <id> --n 30                            # balance: length, win rates, ties, sizes, CPU
GAME=<id> npx vitest run                               # the acceptance tests
npx tsc --noEmit
```
`shot` needs a browser once (see [the README](../README.md#for-developers)) and `npm run dev:tools` running in a second terminal. That server picks up every edit by itself.
A shot takes a few seconds, longer on a computer without a graphics card. **Look at the pictures** in `.shots/` and change things until you would put them on the store page.
