# Building a minigame

A minigame is a folder `src/games/<id>/` with three files. It is discovered automatically; there is no list to edit.

| file | runs on | job |
| --- | --- | --- |
| `meta.ts` | everywhere | title, mode, colours, instructions |
| `logic.ts` | server (60 Hz), tests, harness | all rules, scoring, bots, phone controllers |
| `view.ts` | every big screen | drawing only |

Extra files in the folder are fine (levels, helpers, sub-views). Import shared code with `@/…`. Read `src/shared/types.ts` and `src/engine/view.ts` first: they are the contract and are commented.
Do **not** edit anything outside your game folders. If shared code has a bug, work around it and say so in your report.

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
- Private information goes **only** into `ctx.control` (`secret`, `note`, `info`), never into `state`: the state is on the shared screen's machine for all to see, and laptop players receive it.
- Use `ctx.rng`, `ctx.after`, `ctx.every`, `ctx.time`. Never `Math.random`, `Date`, `setTimeout`. Runs must be deterministic.
- `ctx.hud({ timer, label, scores, out, teamScores })` draws the house HUD. Update `scores` when they change, `timer` every tick is fine (it is rounded and delta'd – but round it yourself to 0.1 or whole seconds to save bytes).
- `ctx.finish({ scores, winner?, success?, unit?, display?, stats? })` once. `scores` must rank everyone sensibly – break ties with real performance (time survived, damage, accuracy). teams/1vAll must pass `winner` (index into `ctx.teams`, 1vAll solo = 0; -1 = draw).
- `stats` feed the finale awards: use the keys `falls`, `hits`, `votes`, `coins`, `correct` where they fit.
- 4 to 8 players. teams may be uneven (2v3, 3v4): give the smaller side a real but quiet compensation. 1vAll must be a fair fight at 1v3 **and** 1v7: scale the solo's power, targets or time with the crew size. Target 40–60% solo wins with bots.
- Humans who drop out are played by `bot`. Players who never touch the phone must not stall the game: everything has a deadline.

### Bots
Bots are how people try the game alone, fill the fourth seat, and replace dropped players, so they must look like people: reaction delay, wobble, mistakes scaled by `ctx.skill(pid)` (0..1), different preferences per bot. Never perfect, never idle, never vibrating between two targets. For text/drawing games provide funny canned answers and little doodles.

### Interpolation
Screens blend between snapshots by key name: `x y z x2 y2 z2 alt rad scale prog lift` linearly, `ang yaw rot dir heading tilt` as angles; everything else steps. Entities in arrays need a stable `id`. Bump a `tp` counter on an entity to make it jump (respawn, wrap-around). Extra keys: `meta.lerp`.

### Budgets (tests enforce them)
Average snapshot ≤ 2.6 KB with 8 players, first ≤ 60 KB, ≤ 0.35 ms per tick, ≤ 8 controller messages/s per phone.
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
- Hide nothing important under the HUD. Use the finish: a winner pose, a camera move, the right crowd sound.

## Feel checklist (what separates finished from functional)
Anticipation → action → reaction on everything. Acceleration instead of constant speed. Coyote time (~0.1 s) and jump buffering (~0.12 s) on jumps. Hit feedback in four places: sound, particles, character pose, phone buzz (`ctx.buzz`).
Escalation: the last third is faster, smaller or worth more. Comeback chances. A twist or two (golden item, sudden death, reversed round). No dead time: eliminated players either come back or it is over within ~20 s; give knocked-out players something small to do when it is cheap (e.g. throwing snowballs from the side).
Moments people will shout about.

## Tools
```
npm run shot -- <id> --players 8 --at 0,4,12,25        # screenshots with bots, prints sizes, errors, controllers, result
npm run shot -- <id> --players 4 --at 6 --burst 6 --every 0.1   # consecutive frames on one sheet, to judge animation
npm run sim  -- <id> --n 30                            # balance: length, win rates, ties, sizes, CPU
GAME=<id> npx vitest run                               # the acceptance tests
npx tsc --noEmit
```
The dev server on port 5199 is already running in this workspace and picks up edits; do not start or stop it. **Look at the screenshots** (Read the PNG) and iterate until you would put them on the store page.
