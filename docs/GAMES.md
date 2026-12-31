# The channels

67 minigames: 47 free-for-all, 9 team, 9 one-versus-all and 2 co-op.

Design specs. `mode` / `view` / `charStyle` / `music` / `duration` go straight into `meta.ts`; the channel number is the heading.
The spec is the floor, not the ceiling: keep the hook, improve everything else.

---
## Batch A

### 2 · globe-trotters — "Globe Trotters"
ffa · action · 3d · toon3d · music `action_b` · 60 s
Everyone is sealed in a snow globe on a frozen shelf that keeps cracking off at the edges. Roll (stick, heavy momentum) and dash (A, 1.6 s cooldown) to bash others off. Bash force scales with closing speed. Shelf shrinks in 4 telegraphed cracks. Two lives each; falling globes smash on the floor far below and the character climbs out dizzy. Score = survival order, then knock-offs. Look: cosy winter shop window at night, fairy lights, snow swirling inside each globe reacting to motion.

### 5 · rope-burn — "Rope Burn"
ffa · reflex · 3d · clay · music `disco` · 55 s
Players stand on pedestals in a ring around a clay disco machine sweeping two arms: a low bar (JUMP, A) and later a high bar (DUCK, B hold). It speeds up, reverses with a telegraphed wind-up, fakes. Three hearts; a hit flattens the clay character for a second, then it pops back up. Score = survival time, hearts left. Look: stop-motion clay (animate on twos: hold poses at 12 fps), fingerprints, pastel set.

### 11 · tug-of-roar — "Tug of Roar"
teams · rhythm · 3d · plush · music `epic` · 50 s
Two teams on a rope across a pit with a hungry plush monster. A pulse ring closes on each team's anchor; tap A in time to heave (Perfect / Good / Miss), team-mates in sync multiply. Best of three pulls; the rhythm changes each pull (steady, syncopated, accelerating). Surprise: the monster sneezes and everyone must stop pulling (tapping = slip). Smaller team gets a strength factor. Look: toy theatre, felt mountains, button eyes, stitched rope.

---
## Batch B

### 3 · floor-is-cancelled — "The Floor Is Cancelled"
ffa · action · 3d · toon3d · music `action_a` · 70 s
Three stacked decks of hex studio tiles. A tile you step on flashes, then drops 0.55 s later. Run and jump (A). Fall through all three and you are out (land in the props department). Bonus: tiles marked with a star give a springy super jump once. Score = survival order. Look: TV studio during demolition, tiles in test-card colours per deck, scaffolding, crew signs reading ON AIR. Camera looks down at ~55° and follows the lowest survivors.

### 4 · hot-spud — "Hot Spud"
ffa · action · 3d · plush · music `cartoon` · 65 s
Someone holds a baked potato with a lit fuse. Touch another player to pass it (0.6 s immunity); the holder is slightly faster. When it blows, the holder is out (sooty, sits on the sofa heckling). Then a new spud, shorter fuse; with 6+ players start with two spuds. A = dash/lunge. Fuse length is hidden but audible and visible (spark speed, music rate). Last one standing. Look: giant living-room floor seen from the ceiling, plush toys, rug, table legs and cushions as obstacles.

### 8 · rocket-boots — "Rocket Boots FC"
teams · sport · 3d · toon3d · music `sport` · 80 s
Football with one enormous ball and rocket boots. Stick to run, A = kick (hold to charge), B = rocket dash (bump opponents, launch the ball). Walls bounce the ball. Goals reset with a slow-motion replay-style zoom. Last 20 s: second ball. Golden goal on a draw. Look: toy stadium with bouncing crowd, floodlights, striped grass, big scoreboard. Bots play positions: keeper / striker / mid.

---
## Batch C

### 6 · cardboard-grand-prix — "Cardboard Grand Prix"
ffa · race · 3d · cardboard · music `race` · 85 s
Three laps in cardboard box karts around a desk-top track of tape, books and pencils, all visible from one fixed high camera. Auto-accelerate; stick-x steers, A = drift/boost (drifting charges, release boosts), B = use item. Items from tape-dispenser boxes: glue puddle, paper plane (homing, telegraphed), fan boost. Rubber-banding is gentle. Score = finish order, then distance. Two or three track layouts picked by rng. Look: kid's desk, everything corrugated cardboard, felt-tip markings, desk lamp light. Karts must read from above: big, coloured, head sticking out.

### 7 · snowmageddon — "Snowmageddon"
teams · action · 3d · lowpoly · music `action_b` · 75 s
Snowball fight between two forts. Stick to run, hold A to charge a throw (arc shown), release to throw toward the facing direction with light aim assist; B = duck behind walls (snow walls erode when hit). Three hits freeze you into a snowman for 4 s; team-mates thaw you faster by touching. Team score = freezes; a giant snowball rolls through mid-match and flattens whoever is in the way. Look: crisp low-poly winter village at golden hour, long shadows, breath puffs.

### 15 · golden-slide — "Golden Slide"
ffa · sport · 3d · gold · music `results` · 60 s
Everyone is their own golden award statue, sliding down a polished bar toward a target. Four rounds: all aim at once with the sling controller, all launch together, statues collide and knock each other. Ring points 1/3/5/10, falling off = 0, last round double. Score = total. Look: black-tie award gala, velvet, reflective dark floor (fake reflection with a mirrored, darkened copy or a gradient), spotlights, champagne tower that topples if hit.

---
## Batch D

### 9 · big-foot — "Bigfoot Is Real"
1vAll · action · 3d · clay · music `sneaky` · 60 s
Solo steers the shadow of a colossal foot (stick) and stomps (A; 0.5 s telegraph, then slam). Crew run about a picnic blanket collecting crumbs and carrying them to the anthill (touch = pick up, carrying slows). Being stomped flattens you for 3 s and drops the loot; three flattenings and you are out. Crew wins by banking the target number of crumbs in time. B for solo = shake (slow quake that makes carriers drop, long cooldown). Look: ant's-eye picnic in clay: giant sandwich, juice box, gingham.

### 10 · landslide — "Landslide"
1vAll · action · 3d · lowpoly · music `epic` · 60 s
Crew climb a zig-zag mountain path toward a flag; Solo sits on top choosing what to roll down: boulder (A, aimed with stick-x), log (B, wide, jumpable, longer cooldown), and one snow-cat avalanche per match (C). Crew: stick + A jump. Hit = tumble down a stretch. Crew wins when the needed number of climbers (ceil(crew/2)) reach the flag; Solo wins on time. Look: low-poly alpine, whole mountain visible, goats on ledges.

### 21 · wall-to-wall — "Wall to Wall"
ffa · reflex · 3d · clay · music `cartoon` · 70 s
A foam wall with a cut-out glides toward the players, who stand in a row and must strike the matching pose by swiping (up = star, down = crouch, left/right = lean, none = stand). Each player has their own hole, all the same pose at first; later walls have different poses per player, two-step poses, a late flip. Fail = splat into the wall and dunked in the pool. Three hearts, then out. Score = walls passed, reaction speed. Look: Japanese-style TV game show, polystyrene, pool, excited commentator graphics.

---
## Batch E

### 12 · free-fallin — "Free Fallin’ Ratings"
ffa · action · 3d · lowpoly · music `space` · 60 s
Skydive through the clouds: stick steers, A = dive fast (more points per ring, less control). Rings worth 1/2/5 scroll up; bumping others steals a coin. For the last ten seconds parachutes open and everyone steers toward a target raft in the sea: landing accuracy gives up to 10 bonus. Look: endless blue with low-poly clouds and floating islands, camera above and behind looking down, strong speed lines.

### 13 · stack-attack — "Stack Attack"
ffa · reflex · 3d · voxel · music `chiptune_b` · 55 s
One button. A slab swings over your own tower; tap A to drop it. Overhang is sliced off and falls. Perfect drops (within 4%) keep the width and after three in a row grow it back. Miss completely = 2 s penalty and a fresh narrow slab. Swing speed rises. Score = height. All towers side by side, the camera rises with the leader and shows height markers. Characters ride on top of their tower. Look: bright voxel city, blocks get themed skins per 10 floors.

### 16 · gone-fishin — "Gone Fishin’"
ffa · luck · 3d · lowpoly · music `cozy` · 75 s
Players sit around a round lake. Stick aims the bobber, hold A to cast further; when a fish bites (phone buzz + bobber dips) press A within the window, then mash to reel while the fish pulls. Fish shadows show size: small 1, medium 3, big 6, boot -1, golden carp 12 (takes two people hooked at the same time or lots of mashing). Lines crossing tangle. Score = weight. Look: dusk lake, low-poly reeds, fireflies, wooden stools.

---
## Batch F

### 14 · par-tee — "Par-Tee"
ffa · sport · 3d · toon3d · music `tropical` · 90 s
Crazy golf, everyone at once. Three short holes (from a pool of ~8 layouts: windmill, volcano, loop ramp, moving bridge, pinball bumpers …). Aim and shoot with the sling controller whenever your ball rests; balls collide. 25 s per hole; first in gets 10, then 8, 6 …; not in = points by distance. Look: candy-coloured mini-golf resort on floating greens; the characters stand by their ball and swing.

### 18 · chomp-champs — "Chomp Champs"
ffa · action · 3d · toon3d · music `cartoon` · 50 s
Everyone rides a big mechanical chomper head around a round table; marbles pour into the bowl. Stick-x slides along your arc, A lunges and chomps. Red marbles 1, gold 5, chilli marble makes you sneeze everything out. Two feeding frenzies. Lunging into another chomper bonks both. Score = marbles. Look: over-sized 80s board-game commercial, glossy plastic, box art starburst around the table.

### 20 · claw-and-disorder — "Claw & Disorder"
1vAll · action · 3d · plush · music `chiptune_b` · 60 s
Solo operates the claw (stick moves the gantry with inertia, A drops; 2.6 s cycle). Crew are plush toys in the pit: run, jump (A), hide under the piles, and wriggle free by mashing when grabbed (team-mates can hang on to legs). Toys dropped into the chute are out. Crew also hit five glowing buttons to win early. Solo wins by getting enough toys (scale with crew). Look: inside a glowing arcade claw machine, glass reflections, prize plushies.

---
## Batch G

### 17 · splat-squad — "Splat Squad"
teams · action · 3d · jelly · music `action_a` · 70 s
Paint the floor in your team's colour by running over it; A = splat bomb (3 s cooldown, big blob, stuns opponents hit), B = belly slide (paints a long stripe). On your own paint you are faster; on theirs slower. Balloon drops with huge paint. Last 10 s hides the score bar. Result reveal: percentage bars racing. Look: white gallery rooms and sculptures getting covered; wobbly jelly characters. Paint grid as a compact string/run-length key, not per-cell objects.

### 22 · true-or-falls — "True or Falls"
ffa · trivia · 3d · toon3d · music `quiz` · 75 s
Statements appear on a giant screen; run (stick) to the TRUE or FALSE platform before the timer ends; A = shove. The wrong platform's trapdoor opens. Everyone returns each round (falling costs a point, being right pays, being the only right one pays triple). 7 statements, thinking time shrinks. Statements come from `@/content/trueFalse`. Look: glossy quiz-show set floating over a foam pit.

### 25 · pane-management — "Pane Management"
ffa · luck · 3d · holo · music `neon` · 70 s
A bridge of glass panes over the void, 9 rows × 2 (3 columns with 7+ players); one pane per row is real. Swipe left/right (up for the middle) to hop to the next row whenever you like. A wrong pane shatters and you drop back to the start, but the broken pane stays broken for everyone – so do you go first or let someone else find out? Order of arrival scores 10/8/7…; a clock forces hops (standing still for 6 s cracks your pane). Second bridge if time allows. Look: hologram characters, deep-blue data void, light trails, reflections.

---
## Batch H

### 23 · raft-riot — "Raft Riot"
teams · race · 3d · lowpoly · music `tropical` · 75 s
Two rafts race down a river side by side in one view. Each paddler sits left or right and strokes with A; strokes on the left turn the raft right and vice versa, together = straight and fast (stroking in sync gives a surge). Rocks, whirlpools, crocodiles, a fork with a shortcut. B = bonk with the paddle when rafts are close. Uneven teams: the smaller raft is lighter. First past the waterfall wins. Look: jungle river, foam, spray, dramatic waterfall finish.

### 24 · the-static-king — "The Static King"
coop · action · 3d · toon3d · music `epic` · 90 s
Boss fight: a giant made of dead TVs. Everyone together, ranked by damage. Stick to move, A jump, B throw the thing you carry. Dodge telegraphed attacks (cable whip = jump, laser sweep = duck behind sets, falling TVs), then pick up the glowing tubes and throw them at the open screen. Three phases, each with a new trick. Shared pool of revives. HP scales with players. success = boss defeated. Look: rain-soaked TV junkyard at night, screen light, static, scan lines on the boss's faces.

### 26 · haunt-and-seek — "Haunt & Seek"
1vAll · action · 3d · ghost3d · music `spooky` · 65 s
Solo is the night watchman with a torch (stick moves and aims, battery drains while A = bright beam). Crew are ghosts, nearly invisible on screen unless lit, moving fast or haunting. They steal five heirlooms by standing next to them for 2 s (A = boo: scares the watchman, flips his controls for 1 s, long cooldown). The beam burns a ghost's 100 essence; empty = out. Ghost phones buzz when the watchman is close. Look: moonlit mansion from above, dust in the light cone, portraits whose eyes follow.

---
## Batch I

### 27 · balloon-brawl — "Balloon Brawl"
ffa · action · 2d · sticker · music `cartoon` · 60 s
Joust with balloons: tap A to flap, stick-x to drift. Hit someone from above to pop one of their three balloons; without balloons you parachute down and can pump up one more (mash) before landing in the shark pool. Clouds bounce, lightning strikes linger. Screen wraps left/right. Score = pops ×2 + survival. Look: die-cut stickers with white borders on a sunny scrapbook sky, washi tape, peeling corners.

### 28 · flip-side — "Flip Side"
ffa · reflex · 2d · gameboy · music `chiptune_a` · 55 s
Auto-runner in four shades of green. Everyone runs in the same corridor; tap A to flip gravity between floor and ceiling. Spikes, gaps, moving blocks, speed-ups. Falling behind the left edge or hitting spikes = out; respawn once as a "?" bubble. Hand-authored chunks so it is always possible, difficulty ramps. Coins break ties. Look: strict 4-colour handheld at 320×180 logical pixels scaled up with crisp pixels, LCD ghosting, boot-up logo.

### 29 · neon-noodles — "Neon Noodles"
ffa · action · 2d · neon · music `neon` · 70 s
Curve-fever: everyone is a growing neon noodle that never stops; stick-x turns. Hitting a noodle or the wall ends you; little gaps appear in trails. Pick-ups: thin, fast, eraser, wall-wrap, reversed controls for others. Three quick rounds. Score per outlived opponent. Send trails incrementally as events and only heads in state; late joiners get a compact trail key. Look: rainy-night ramen bar sign: glowing tubes with glass highlights, brick wall, character sign heads.

---
## Batch J

### 30 · tin-tanks — "Tin Tanks"
ffa · action · 2d · blueprint · music `sneaky` · 75 s
Top-down tanks in a maze on a blueprint. Stick drives (tank turns toward it), A fires a shell that ricochets twice (max 3 alive), B drops a mine. One hit destroys; respawn after 2.5 s. Walls marked "drywall" break. 3 maze layouts, rotating. Score = hits, minus own goals. Look: white lines on blueprint blue, hand-lettered dimensions, stamps, smudges; destroyed tanks explode into labelled parts.

### 31 · boom-boxes — "Boom Boxes"
ffa · action · 2d · pixel · music `chiptune_a` · 80 s
Grid bombs. Stick moves on a 15×11 grid with corner-slide assistance, A drops a boombox that blasts in a cross after 2.2 s in time with the beat. Crates hide: range, extra box, speed, kick. After 50 s the walls close in in a spiral. Two rounds max; eliminated players ride the border and lob a box in every 4 s (revenge carts), a hit brings nothing but joy. Score = survival order + KOs. Look: 16-bit disco warehouse, 48 px tiles, rich pixel shading and animated speakers.

### 33 · couch-clash — "Couch Clash"
ffa · action · 2d · comic · music `action_a` · 80 s
Platform brawler on a sofa, a shelf and a ceiling fan. Stick moves, A jumps (double), B attacks (direction = jab / uppercut / dunk; hold for smash). Damage raises knock-back; ring-outs score +1, self-destruct -1. Respawn on a cushion. Items: pillow bat, remote (freezes everyone else 1 s), hot pizza (heals, throws). Look: comic panels, halftone dots, big onomatopoeia lettering (WHAP!), speed lines, freeze-frame on KOs.

---
## Batch K

### 32 · ghost-shift — "Ghost Shift"
1vAll · action · 2d · ghost · music `spooky` · 70 s
Maze chase turned around: Solo is the hungry one eating dots in a haunted office; crew are ghosts on the night shift. Power snacks let Solo eat ghosts for 6 s (they return as eyes). Ghosts pass through one-way walls. Solo needs N dots before being caught three times. Ghosts get dash (A), Solo gets a short sprint (A). Fair at 1v3 and 1v7 (dots, lives and speed scale). Look: glowing fog-blue office at night, cubicles as maze, translucent trailing ghosts, warm light around Solo.

### 34 · cat-burglars — "Cat Burglars"
teams · action · 2d · flat · music `sneaky` · 75 s
Capture the cats. Top-down two-garden street at night. Each team has five cats asleep on its side; sneak over, pick one up (touch, carrying slows and it meows, showing your position), bring it home. A = pounce to tag intruders on your own side (they drop the cat and are sent home). B = whistle to lure loose cats. Cats wander, prefer sunny… moonlit spots and occasionally walk home by themselves. Most cats when time is up. Look: mid-century flat illustration, deep teal night, warm windows, long shadows.

### 35 · margin-of-error — "Margin of Error"
ffa · race · 2d · sketch · music `cozy` · 60 s
Climb a maths notebook page: auto-bounce on doodled platforms, stick-x to steer, wrap around the sides. A giant eraser rubs out the page from below. Pencil springs, crumbling graphite, paper-plane rides, ink monsters (land on them). Being erased = redrawn at the eraser line with a time penalty, max 2, then out. Score = height. Shared camera follows the leader; stragglers get a boost. Look: ruled paper, ballpoint doodles, margin notes, teacher's red corrections as hazards.

---
## Batch L

### 36 · beach-blobs — "Beach Blobs"
teams · sport · 2d · flat · music `tropical` · 80 s
Side-on beach volleyball. Stick-x, A jump, B spike (in the air) / dive (on the ground). Three touches per side, ball speeds up per rally, first to 7 or time. Players of a side share the court in lanes of depth so 4v4 stays readable. Coconut ball every fourth rally (heavy), balloon ball (floaty). Look: sun-bleached travel poster, flat shapes, long palm shadows, crab referee.

### 37 · glass-act — "Glass Act"
ffa · reflex · 2d · glass · music `epic` · 75 s
Everybody guards one side of an N-sided stained-glass window with a sliding paddle (stick-x, or any direction along the wall). Balls of light bounce around; a miss cracks your pane; four cracks and it shatters into plain wall. A = parry with the right timing: ball leaves faster in your colour and scores if it breaks someone. More balls over time. Last pane standing. Look: cathedral-like rose window, leading, coloured light spilling on the floor, dust motes.

### 38 · high-noon — "High Noon"
ffa · reflex · 2d · shadow · music `western` · 60 s
Quick draw. Everyone stands in a row at sunset, hand on the holster. Tap when the bell tower says DRAW – not on the decoys (tumbleweed, DROW, DRAM, crow, a duck). Too early = you shoot your hat, out for the round. Six rounds with twists (wait for the second bell; draw on the colour red; double tap). Points by reaction rank, times in ms. Uses `pad.aAt`. Look: pure silhouettes against a burning sky, letterbox bars, Rye lettering, sun as the clock.

---
## Batch M

### 39 · statue-of-limitations — "Statue of Limitations"
ffa · race · 2d · print · music `sneaky` · 65 s
Red light, green light in a museum. Hold A to tiptoe along your lane toward the diamond; when the guard turns, let go. Anyone moving is sent back to the last rope. The guard hums and shows a tell; sometimes fakes. B = strike a silly statue pose while frozen for bonus points (risky: takes 0.4 s). First to the diamond ends the round soon after. Score = progress + poses. Look: three-colour block print with paper grain and misregistration.

### 41 · bullet-ballet — "Bullet Ballet"
1vAll · action · 2d · pixel · music `chiptune_a` · 60 s
Solo is the end boss of a shoot-em-up: moves along the top (stick-x) and picks attack patterns (A fan, B spiral, C wall with a gap, D laser; energy bar). Crew fly little ships, auto-fire upward, A = bomb that clears bullets nearby (one each). Two hits and you are a drifting pod that team-mates can rescue. Crew wins by draining the boss, Solo by clearing the crew or time. Bullets as deterministic patterns from spawn events, not streamed. Look: lush 16-bit space opera.

### 42 · sling-kingdoms — "Sling Kingdoms"
teams · action · 2d · paper · music `epic` · 80 s
Two pop-up-book castles. Everyone uses the sling controller to fling themselves across at the other castle's blocks; reload 2.5 s. Knock the three crowns down to win, or have more castle left at the end. Light rigid-body blocks (simple, stable, cheap). Ammo changes: heavy, splitting, bouncy. Wind shown by paper flags. Look: layered paper theatre, folded hills, visible tabs and creases, page-turn intro.

---
## Batch N

### 43 · loot-goblins — "Loot Goblins"
ffa · luck · 2d · pixel · music `sneaky` · 80 s
Push your luck. The party walks deeper into a dungeon; every room shows treasure that is split among those still inside, or a danger. The second time the same danger appears, everyone inside loses this run's loot. Each step, all choose secretly at once: DEEPER or RUN HOME (phone choice). Leaving banks your loot plus the leftovers in the corridor, shared with others leaving now. Four runs. Look: detailed 16-bit dungeon that scrolls room by room, torchlight, mimics, a dragon at the end.

### 44 · chalk-dash — "Chalk Dash"
ffa · race · 2d · chalk · music `sport` · 40 s
Athletics on the pavement: hit LEFT and RIGHT alternately to sprint, both jump hurdles by swapping to a big JUMP moment… keep it simple: controller `pad` with L, R and JUMP. Hurdles, puddles, a sleeping dog. Two heats of ~15 s; second heat has headwind and moving hurdles. Stumbles cost speed. Photo finish. Look: coloured pavement chalk, smudges that build up behind the runners, chalk-dust clouds, real-looking asphalt.

### 45 · whack-a-pal — "Whack-a-Pal"
1vAll · reflex · 2d · sticker · music `cartoon` · 60 s
Nine holes. Crew choose a hole and pop up by holding A (stick moves underground, unseen on TV except for a slight wobble); the longer up, the more points tick – and the more exposed. Solo swings the mallet with the stick to pick a hole and A to whack (miss = 0.8 s recovery). Hits stun 2.5 s. Decoy dummies pop too. Crew wins by reaching the target total. Look: sunny carnival stall in stickers, ticket rolls, bunting.

---
## Batch O

### 46 · crowd-control — "Crowd Control"
1vAll · social · 2d · flat · music `disco` · 70 s
Forty identical party guests shuffle about; some are the crew. Everyone in the crowd wears the same costume, so nobody knows which one is you – you have to find yourself by moving. Crew tasks: touch the four corners' snack tables without looking human. Solo moves a crosshair and has limited shots (crew + 2). Crew wins if half finish their tasks. NPCs walk in believable stop-and-go patterns. After a hit, the costume falls off and shows the character. Look: flat overhead dance floor, bold two-tone lights.

### 47 · slice-of-life — "Slice of Life"
ffa · puzzle · 2d · toon · music `kitchen` · 65 s
Cut the food exactly in half by drawing one line on your phone (`cut` controller). Six dishes from easy (toast) to nasty (croissant, octopus, a map of Italy pizza), later rounds ask for thirds or "one eye on each side". Everyone's cut is shown side by side with scales and percentages. Score by error, bonus for under 1%. Look: overhead sushi-bar counter, glossy illustrated food, characters as chefs with knives.

### 48 · perfect-toast — "Perfect Toast"
ffa · reflex · 2d · toon · music `kitchen` · 60 s
Hold A to push the toast down, let go at the perfect moment – the target time is shown, the clock disappears after two seconds. Six rounds: 5.0 s, 7.3 s, a doneness picture instead of a number, distractions (blackout, fake dings, the clock running at half speed). Closest wins, over = burnt. Toast flies out browned according to the result. Look: retro diner breakfast, chrome, gingham, everyone has their own toaster.

---
## Batch P

### 49 · sheep-census — "Sheep Census"
ffa · puzzle · 2d · stitch · music `western` · 65 s
Count them. Knitted sheep stream over the fence; five rounds asking different things (how many sheep? how many black ones? how many jumped twice? sheep minus wolves? how many legs?). Answer with a slider or number pad after the stampede. Points by closeness, exact = bonus. Later rounds: fog, night with lightning, two directions. Look: embroidered hills, wool texture, visible stitches, buttons for flowers.

### 52 · order-up — "Order Up!"
ffa · action · 2d · toon · music `kitchen` · 65 s
Move your plate (stick-x) and catch falling ingredients in the order shown on your ticket; the wrong one makes a mess (scrape off with A, costs time). Finished burgers score by size, combo for flawless ones. Everyone shares one counter and can bump plates. Rush hour doubles the rate; golden patty. Look: greasy-spoon grill, squashy ingredients that stack and wobble, ticket rail along the top (below the HUD).

### 53 · dance-floor — "Dance Floor Emergency"
ffa · rhythm · 3d · toon3d · music `disco` · 65 s
Rhythm game: phones show four coloured lanes (`lanes` controller), the TV shows notes falling toward the beat line in sync with the 120 bpm track; all players hit the same chart. Perfect / great / ok / miss, combo, crowd meter. Characters dance better the better you play (dance, dance2, dance3, stumble). Spotlight moves to the best dancer each eight bars; finale with doubles and holds. Timing uses latency-corrected `at`; windows are generous. Look: lit-up 70s dance floor, mirror ball, lasers.

---
## Batch Q

### 54 · shadow-puppets — "Shadow Puppets"
ffa · puzzle · 2d · shadow · music `spooky` · 70 s
Memory. A shadow-theatre master performs a growing sequence of moves (swipe up/down/left/right); repeat it on your phone from memory at your own pace. One mistake loses a candle (three each). Twists: play it mirrored, the lights go out on half the moves, two puppets performing at once. Speed breaks ties. Look: warm paper screen, articulated puppets of the players, wooden stage, flickering candles.

### 55 · soda-jerk — "Soda Jerk"
ffa · luck · 2d · print · music `action_b` · 45 s
Shake the phone (`shake` controller; tapping fast works too) to build pressure in your bottle; the first to pop the cork loses the round, whoever stops closest to bursting wins. Pressure keeps settling upward for a second after you stop. Pass: each round lock in with a button… three rounds, burst limits differ and are only hinted at by the bottle's wobble and sound. Final round: spray others. Look: 1950s pop-art poster, halftone, big fizz.

### 56 · tilt-trip — "Tilt Trip"
ffa · race · 3d · voxel · music `chiptune_b` · 65 s
A tilting wooden labyrinth with everyone's ball on it. Your phone's tilt (or stick) accelerates your own ball; walls, holes, bumpers, one-way gates and moving blocks. Falling in a hole = back to the last checkpoint. Balls bump. First through the goal; then a second, nastier maze. Look: voxel toy worlds (candy, lava, ice) floating in the sky; characters inside the balls running.

---
## Batch R

### 57 · prime-time-trivia — "Prime Time Trivia"
ffa · trivia · 3d · toon3d · music `quiz` · 110 s
The proper quiz show. 8 questions, 4 answers, faster = more points, streak bonus. Final question: wager. Questions from `@/content/trivia` with a category wheel. Podiums rise and fall with the score; characters react. After locking in, players see who else has locked, not what. Reveal with drum roll. Look: glamorous 3D quiz studio, light choreography on correct/wrong, host desk with a big screen.

### 58 · fake-news — "Fake News"
ffa · words · 2d · print · music `cozy` · 150 s · countdown false
A true but unbelievable headline with a missing word (`@/content/headlines`). Everyone writes a fake that sounds true; then all pick what they think is real. Points for finding the truth and for each player fooled. Three rounds, last one double. Auto-lies offered for people without ideas. Reveal one by one, authors stamped on. Look: rolling printing press, front pages, ink, Special Elite and heavy slab headlines, paper boys.

### 59 · punch-line — "Punch Line"
ffa · words · 2d · comic · music `cozy` · 150 s · countdown false
Prompts (`@/content/quips`). Each player answers two prompts; each prompt goes to two players; the two answers fight in a boxing ring and everyone else votes. Points by vote share, KNOCKOUT for a clean sweep. With an odd count one prompt goes to three. Final: everyone answers the same prompt, vote for favourites. Look: comic boxing match, characters punch each other according to votes, speech balloons for answers.

---
## Batch S

### 60 · bad-art-gallery — "Bad Art Gallery"
ffa · drawing · 2d · sketch · music `cozy` · 170 s · countdown false
Everyone secretly draws a silly prompt (`@/content/drawPrompts`) on the phone. The paintings are then auctioned one by one: others write a fake title, then all guess the real one among them. Points for right guesses, for the artist, for fooling. To stay short show at most 5 drawings with 6+ players (rng, everybody else's hang in the credits). Look: posh gallery, gilded frames, museum labels, snooty visitors, drawings drawn stroke by stroke.

### 61 · quick-on-the-draw — "Quick on the Draw"
ffa · drawing · 2d · chalk · music `cartoon` · 140 s · countdown false
Live sketching: one artist draws (live strokes on the TV), all others type guesses as fast as they can (`text` with `rapid`). Points fall with time, the artist earns per correct guess. Close guesses get "so close!". Word choice of three (`@/content/drawWords`). Four rounds with different artists, last-placed first. Letters reveal over time. Look: classroom blackboard, chalk dust, wooden frame, characters at school desks raising hands.

### 62 · undercover — "Undercover"
1vAll · social · 2d · shadow · music `sneaky` · 140 s · countdown false
Everyone answers a question on the phone – but the impostor (solo, told secretly) got a slightly different question (`@/content/undercover`). Answers appear on the TV together with the real question; discuss; vote. Three rounds with the same impostor; crew wins if the majority names them at the final vote (points per round for being suspected/unsuspected). The solo's identity must not leak through state, teams display or controller type: set `secretRoles: true` in the meta: intro cards, HUD and the view (`v.solo` is null, one team) then learn nothing; only the logic knows. Set `ctx.hud({ hidePlates: true })` too. Look: film-noir silhouettes, venetian-blind light, evidence board with red string.

---
## Batch T

### 63 · yearbook — "Yearbook"
ffa · social · 2d · sticker · music `results` · 100 s · countdown false
"Most likely to …" (`@/content/mostLikely`). Everybody votes for a player and predicts whether they themselves will win it. Points for voting with the majority, for predicting yourself right. Six quick superlatives, then a yearbook spread with everyone's awards. Kind, never mean. Look: scrapbook yearbook: photo corners, glitter pen, stickers; character portraits as class photos in different poses.

### 64 · on-the-dial — "On the Dial"
teams · social · 2d · flat · music `guide` · 140 s · countdown false
Wavelength-style. A hidden target sits somewhere on a dial between two opposites (`@/content/spectrums`). One tuner per team sees it and types a clue; team-mates turn sliders, their average moves the needle; the other team guesses left or right of it for a bonus. Two rounds per team, both teams tune at the same time to keep everybody busy. Look: giant 60s radio with glowing dial glass, needle physics, warm wood and brushed metal in flat shapes.

### 65 · ballpark — "Ballpark Figures"
ffa · trivia · 2d · print · music `sport` · 120 s · countdown false
Questions with numeric answers (`@/content/estimates`). Everyone enters a guess; guesses line up as bases sorted by size; then all bet chips on the guess they find closest (without going over). Correct bets pay by odds, the author gets a bonus. Four rounds. Look: vintage baseball scorecards and stadium organ, flip-board numbers, characters as mascots running to their bases.

---
## Batch U

### 66 · pin-drop — "Pin Drop"
ffa · trivia · 2d · paper · music `guide` · 100 s
Where in the world? Drop a pin on the map on your phone (`pin` controller with picture `world`, equirectangular 0..1). Places from `@/content/places` (cities, wonders, oddities). Zoom to the true spot, flags of all players with distances in km. Points by distance, 6 rounds, last double. Use the shared map geometry from `@/content/worldMap`. Look: folded paper travel map, ink stamps, paper planes flying from pin to pin.

### 67 · word-bomb — "Word Bomb"
ffa · words · 2d · comic · music `action_c` · 90 s
A bomb with letters on it ("ING"). The player holding it must type an English word containing them (server dictionary `@/content/dictionary`), then it flies to the next. The fuse is hidden and shortens. Three hearts. Others can cheer or type ahead (their box is open; the first valid word they prepared is used when the bomb arrives). No repeats. Bonus heart for using all letters of the mission row. Look: comic super-villain lair, giant bomb, sweat drops, KABOOM panels.

### 69 · x-marks — "X Marks the Clot"
ffa · luck · 2d · paper · music `tropical` · 60 s
Each round shows treasure chests with visible values; everyone secretly picks one. Alone at a chest = you get it. Shared = they fight and nobody gets it (or the parrot does). Seven rounds with variations: hidden value, cursed chest, "sharing allowed" chest, steal-from-the-leader chest. Quick simultaneous reveal. Look: paper-cut pirate island diorama, characters in little boats rowing to the chests.

---
## Batch V

### 70 · plinkopolis — "Plinkopolis"
ffa · luck · 3d · toon3d · music `results` · 65 s
Drop yourself down a skyscraper-sized plinko board: stick-x to choose the spot above, A to drop; in the air stick-x nudges a little. Three drops each, all at the same time so characters bounce off each other. Pockets with values, a bankrupt slot, a moving jackpot truck. Pegs light up when hit, combos for lighting whole rows. Look: Las-Vegas-by-toy-makers, big bulbs, chrome pegs, city at night behind the board.

### 40 · head-hunters — "Lost in Transmission"
ffa · puzzle · 2d · toon · music `cartoon` · 65 s
Wanted! A face is shown, then hundreds of moving characters fill the TV; steer your cursor (stick) and press A on the wanted one. First gets most; wrong click = 1.5 s stun. Seven rounds with variations: all move, spotlight only, wanted one wears a moustache, tiny ones, wanted *pair*. Use cached sprites – up to 150 characters at 60 fps. Look: channel-surfing chaos: each round's crowd in another charStyle and setting.

### 19 · bounce-house — "Bounce House of Cards"
ffa · luck · 2d · print · music `sneaky` · 75 s
Liar's poker for everybody: each has a hand of three secret cards (jokers, stars, skulls) on the phone. Around the table: claim, then the next player believes or calls the bluff. Loser of a call pulls a balloon-string (one of six pops). Keep turns under 8 s and let all others bet on "truth" or "lie" at the same time so nobody waits. Last with balloons wins; time cap by balloons left. Look: smoky speakeasy in linocut, green felt, close-up of the claimant's face with sweat drops.

---
### 68 · signal-boost — "Signal Boost"
Batch V also builds this one.
coop · puzzle · 2d · blueprint · music `space` · 75 s
Everyone together repairs the antenna: each phone shows two or three controls with silly names (dial, toggle, button) and, separately, an instruction for *somebody else's* control ("Set the Wobbulator to 3!"). Shout across the room. Missed instructions let static creep over the screen. Levels get faster; events (solar flare: everybody mash; meteor: everybody swipe). Ranked by instructions fulfilled; success = reached orbit. Use `choice`, `slider` and `tap` controllers cleverly (one controller at a time per phone: rotate). Look: technical blueprint of an absurd broadcast satellite that gets built/lit part by part.

---
# Second season

Fifteen more channels (71–85), planned to fill the gaps of the first 67: more team games (4), one-versus-all (2) and co-op (1), more
talking to each other, a course the players build themselves, and controllers and art styles that are still rare. Together: 82 games, 55 free-for-all,
13 team, 11 one-versus-all, 3 co-op.

---
## Batch W

### 71 · pivot — "Pivot!"
teams · race · 3d · cardboard · music `cartoon` · 75 s
Each team carries one sofa up a crooked stairwell and through a flat full of furniture. Every member holds one corner: your stick pushes your corner only, so the sofa turns when you disagree (rigid body, mass scaled by team size, wall slides, never stuck: B lets go and re-grips). A = heave: tips the sofa up to squeeze round a corner while held by at least half the team. Knocked-over vases cost a second each. Two identical routes side by side, one fixed camera per half that scrolls. Twist: at the last door the sofa does not fit; both teams must find the window. Score = finish order, then distance; bonus for fewer breakages. Look: cut-away dolls' house of corrugated cardboard, taped joints, felt-tip wallpaper.

### 72 · too-many-cooks — "Too Many Cooks"
teams · action · 3d · clay · music `kitchen` · 90 s
Two mirrored kitchens share one conveyor belt of ingredients down the middle. Stick runs, A = pick up / put down / hand over (auto-aims at the nearest useful thing), hold B at a station to chop, fry or wash. Orders pop up as pictures (2–4 steps); serve in time for coins, combos for serving in order. Things burn, small fires need someone with the extinguisher. Grab from the shared belt before the others do. Twist at 45 s: the kitchens slide apart in the middle and ingredients must be thrown (B while carrying). With 2 per team, chopping is automatic but slower. Score = team coins; tie-break by own actions. Look: clay kitchen on a turntable, thumb-printed vegetables, animated on twos.

### 73 · spelling-bees — "Spelling Bees"
teams · words · 2d · flat · music `cozy` · 80 s · countdown false
Every player is a bee holding one or two letters. A clue appears on the TV (words from `@/content/drawWords`, 4–8 letters, with a one-line clue in a new list `@/content/spelling`) and the team must spell the answer by tapping their letters in the right order: nobody can do it alone, so the room starts shouting. Controller `choice` with your letters. A wrong tap buzzes and locks that bee for 1.2 s. First team to finish the word fills a honeycomb cell; both teams work on the same word. Twists: a swarm swaps everybody's letters mid-word; last word is worth double. Hints fill in after 9 s. Letters are dealt so every bee is needed. Score = cells, then own correct taps. Look: flat, geometric beehive cut open, honey rising in the winning cells.

---
## Batch X

### 74 · garage-banned — "Garage Banned"
teams · rhythm · 2d · neon · music `null` (makes its own) · 70 s
Battle of the bands. Each player gets one instrument (drums, bass, keys, lead) with a two-lane chart in the `lanes` controller; you only *hear* your part while you play it right, so a sloppy band has holes in its song. Built from the existing effect samples and a synth voice on a strict 120 bpm grid. Bands take turns: 8 bars each, then a duel where both play and the louder crowd wins. Twist: "solo!" spotlights one player per band with a denser chart worth triple while the others clap along. Score = team crowd meter; own accuracy breaks ties. Look: neon tube garage, equaliser walls, crowd of glowing silhouettes moving toward the better band.

### 75 · pin-pals — "Pin Pals"
1vAll · sport · 3d · plush · music `sport` · 65 s
The crew are bowling pins and the Solo has the ball. Solo: `sling` to aim and set the power, then stick-x to curve the ball while it rolls. Pins: standing in formation, each may hop one step left, right or back (swipe) once per throw, *after* the ball has left the hand; pins knock each other over, so panic is contagious. Decoy pins fill the triangle to ten. Six throws; knocked pals are out for one throw. Twists: throw 4 splits the lane with a bumper, throw 6 uses two balls. Solo wins with at least 60 % of all possible pins, balanced by crew size. Look: velvet bowling alley, stitched pins, stuffed ball with button holes.

### 76 · health-and-safety — "Health & Safety"
ffa · action · 2d · toon · music `cartoon` · 90 s · countdown false
You build the obstacle course yourselves. Every round each player picks one of three props on the phone (`choice`: spring, saw, fan, glue, moving plank, cannon, trapdoor, bouncy castle) and places it on the studio set (stick, A), then everybody runs it at once (stick-x, A jump, wall slide). Nobody arrives or everybody arrives: no points at all, so the course has to be mean but not too mean. Points for arriving, more for being first, and 1 for the builder each time their prop takes somebody out. Three rounds, the set gets more absurd each time; the runner in last place places two props in the final round. The set is checked after every placement so it can always be finished. Look: cut-away TV studio, crash mats, tape marks, a safety inspector who faints a little more each round.

---
## Batch Y

### 77 · part-of-the-furniture — "Part of the Furniture"
1vAll · puzzle · 2d · print · music `sneaky` · 80 s
Night in a furniture showroom. In the dark each crew member picks a piece to become (`choice` of three disguises) and a spot on the grid (stick, A to settle). The light goes on: the Solo, the shop inspector, has 9 seconds and three stamps to find who was not there before. Then darkness again: everyone alive has to move at least one spot. Unlike a crowd game nothing walks: it is pure "what has changed?" – and a disguised character breathes, blinks and has your scarf colour hidden somewhere on it. Five nights; wrong stamps cost the Solo time. Score = nights survived / pals found. Look: a page of a 1970s furniture catalogue, two-colour print, price tags that comment on the action.

### 78 · dish-duty — "Dish Duty"
coop · action · 3d · lowpoly · music `space` · 75 s
Everyone stands on one giant satellite dish balanced on a mast. Where people stand is where it tilts: move together (stick) so the beam follows a satellite across the sky and keeps the picture on a huge screen behind it sharp. Fall off and you climb back in 3 s. Hazards: heavy birds land on the rim (A = shove them off), gusts, a goat. Players' weight is scaled so 4 and 8 feel the same. Three broadcasts, each satellite faster; the last one zigzags. Success = 60 % signal; ranked by time standing on the useful side and birds removed. Look: alpine peak at golden hour, low-poly clouds below, the broadcast going from static to a clear picture of your own characters.

### 79 · pass-it-on — "Pass It On"
ffa · drawing · 2d · sticker · music `cozy` · 170 s · countdown false · min. 4
The telephone game with pictures. Everyone starts with a silly sentence (`@/content/drawPrompts`), draws it (40 s), passes it on; the next writes what they see (25 s), the next draws that, and so on for 4 steps – all at the same time, and each step ends as soon as everyone is done, so nobody waits. The whole game takes 170 s at most. Then the show: each chain is revealed step by step on the TV with drum rolls, the author's character presenting. Everyone taps hearts for the funniest link; hearts are the points, plus a bonus for each chain that arrives with its key word intact. At most five chains are shown in full, the rest as a quick gallery. Look: a travelling scrapbook, washi tape, stickers of the characters, postmarks.

---
## Batch Z

### 80 · ducks-in-a-row — "Ducks in a Row"
ffa · action · 3d · jelly · music `tropical` · 60 s
Bathtub at high tide. Swim (stick, floaty) over ducklings and they follow you in a line. Bring the line to your own soap-dish nest to bank it: 1 duck = 1, but a line of six = 12, so greed pays – and anyone who swims through your line steals everything behind the cut. A = splash (pushes others, 2 s cooldown). A golden duck is worth three. Twists: at 25 s someone pulls the plug and a whirlpool drags the middle in; last ten seconds bubble bath hides the lines. Score = ducks banked. Look: glossy tiled bathroom from duck height, foam mountains, jelly characters that wobble as they paddle.

### 81 · standing-room-only — "Standing Room Only"
ffa · rhythm · 3d · toon3d · music `disco` · 65 s
Musical chairs at an awards gala. Everybody dances around the stalls; when the music stops, run for a seat (stick, A = slide the last metre, B = bump). Always fewer seats than players: one less with 4–5, two less with 6+. The unlucky ones become ushers who may carry one chair away per round. Fakes: record scratches, a sneeze, the band leader raising the baton. Dancing on the beat (A while the music plays) charges a head start. Final: one throne, moving on wheels. Uses `audio.position()` through an event so the stop is heard and seen at the same moment. Score = order of leaving. Look: red carpet, velvet seats that fold up, spotlights, flash bulbs.

### 82 · on-thin-lines — "On Thin Lines"
ffa · drawing · 3d · holo · music `neon` · 80 s
Figure skating from memory. A figure glows on the ice for three seconds (star, fish, treble clef, the logo …), then vanishes: draw it with one stroke on your phone (`draw`, maxStrokes 1). All skaters then glide their own line at once, carving it into the rink, and a judge overlays the original. Accuracy = symmetric distance after normalising position, size and rotation a little; three judges hold up cards. Five figures from easy to cruel; figure four is shown mirrored, figure five while moving. Score = sum of marks. Look: dark rink, glowing hologram skaters with light trails, ice reflections, cards flapping up.

---
## Batch AA

### 83 · pecking-order — "Pecking Order"
ffa · trivia · 2d · paper · music `quiz` · 85 s · countdown false
Put five things in order: heaviest first, oldest first, most legs first (`order` controller, new list `@/content/orders` with 80 checked sets and their real values). Hens carrying the pictures shuffle along a perch on the TV; the true order is revealed from the bottom up, wrong hens fall off with a squawk. Points per correctly ordered neighbour pair plus a bonus for perfect and for speed. Six rounds, topics voted by category between rounds; the last one is about the players themselves (points tonight, name length, games won). Look: paper-craft farmyard, cut-out hens on sticks, string and split pins.

### 84 · excess-baggage — "Excess Baggage"
ffa · puzzle · 2d · gameboy · music `chiptune_b` · 75 s
Everyone packs the same odd items (guitar, cactus, surfboard, cheese) into a 6 × 7 suitcase: stick moves, A turns, B drops into place, and nothing falls until you let go – it is packing, not a falling-block game. All get the same items in the same order. Close the lid when you are happy (hold A on the zip): a full case scores the filled squares, but whoever closes first gets the good seat. Three suitcases; the second must not place the cactus next to the balloon, the third arrives with someone's cat in it that moves every 5 s. Eight suitcases fit the TV as big, readable grids. Look: four greens, chunky pixels, airport departure board that flips.

### 85 · sew-fast — "Sew Fast, Sew Furious"
ffa · race · 2d · stitch · music `race` · 60 s
You ride the needle of a sewing machine along a dotted line on a giant quilt. Hold A = pedal down (faster and wilder), stick-x steers the cloth. Stitches near the line keep the speed combo; far off the line the thread snaps (1.2 s to re-thread, tap fast). All race on parallel lines of the same shape, which weave through each other, so whoever is ahead leaves a seam that bumps the ones behind. Shortcuts across button bridges; a cat's paw bats at the leader. The finished seams form a picture when the camera pulls back at the end. Score = finish order, then neatness. Look: patchwork, embroidery floss, pins and buttons, everything hand-sewn.

---
# Third season

Twelve ideas (86–97), planned and not built yet. They lean towards playing with each other: 4 free-for-all, 3 team, 3 one-versus-all, 2 co-op,
7 of them in 3D. Together with the first two seasons: 94 games, 59 free-for-all, 16 team, 14 one-versus-all, 5 co-op. Numbers for error rates and
balance are starting values from small simulations: tune them with `npm run sim` and with people. "Was It Something I Did?" is the riskiest.

---
## Batch AB

### 86 · staged-fight — "Staged Fight"
ffa · reflex · 3d · plush · music `action_a` · 65 s
TV wrestling is fake, so you need a partner. Stick walks, PUNCH winds up for 0.7 s at whoever you face (a ring closes on them); they press FLY as the fist arrives and sail 2 to 6 m. Within 0.08 / 0.16 / 0.3 s pays both 3 / 2 / 1, the flyer 1 more, so the room shouts "Hit me!". Too early: you fall over nothing. Too late: only the puncher suffers (sore hand, 1 s), so ambushes never pay. Same partner twice running: half. A referee swings at anyone left alone for 6 s. Half time: a cardboard chair lands beside the last player, three double hits. Last ten seconds: the last player swings a foam hammer once round the ring, 1 point per person who flies. Look: glitter capes, sagging ropes, paper crowd on sticks.

### 87 · story-straight — "Get Your Story Straight"
1vAll · social · 2d · comic · music `cozy` · 90 s · countdown false
The gang invents an alibi while the inspector (Solo) listens. A scene appears ("Last night you were all at the zoo"), 20 s to agree on everything; the Solo marks on eight question cards what is covered. Then silence and four questions: every suspect picks one of four pictures (`choice`, 6 s), in another order on every phone, so "always the first" is no plan. Everyone outside the largest group costs a pair of handcuffs; the Solo wins when all 4 / 5 / 7 / 8 / 10 pairs (crew of 3 to 7) are gone. After question two: 6 s to whisper repairs, in front of the inspector. The last question is about one of you ("Who fell in?") and counts double. New list `@/content/alibis`: 15 scenes, eight questions each. Look: newspaper comic, one panel per suspect, contradictions drawn in.

### 88 · no-offence — "No Offence"
teams · action · 3d · toon3d · music `western` · 75 s
You are not the farmer, you are the fence. Each team is one loop of elastic: a wooden post at its own edge, every other post is a person (stick). Thirty piglets follow the feed, which lands somewhere new after every bell. Every 10 s, after three-two-one, a bell: all piglets inside your loop are yours, inside both loops nobody's. WHISTLE calls piglets nearby (4 s pause). The elastic is 29 / 25 / 24 m for 2 / 3 / 4 people, which fences in the same area. Swap places and it knots: zero, shown live. A skunk inside spoils the catch, so dent the fence around him; from bell four he wears a pig's snout. Seven bells, the last counts double, in a stampede. Look: farmyard after rain, glossy mud, tinted loops with a live count, high still camera.

---
## Batch AC

### 89 · but-wait — "But Wait, There's More!"
ffa · luck · 2d · flat · music `results` · 70 s
A shopping channel offer starts with a frying pan worth 1; every 1.3 s something lands: good things +2 to +8, a goose −4, a five-year subscription −6, the total big above the heap. One key: BUY takes the heap exactly as it lies there. The offer goes on for the others, but there is always one heap too few, and from the fifth thing on the gong ends it one time in four: no heap, no points. Six offers. Three is under a cloth (one bulge honks), five has a single heap for everybody, six starts with two geese and counts double. A tie for the last heap (0.15 s) goes to whoever has less. The next thing is never in the state before it lands. Look: late-night TV in peach and gold, living rooms filling with purchases.

### 90 · half-baked — "Half-Baked"
1vAll · action · 3d · jelly · music `kitchen` · 75 s
The crew stand on a giant biscuit in cocoa; the Solo snaps it (`cut`, one line, 5 s to decide). The crack creeps for 1.8 s, the smaller piece sags for 0.5 s, then sinks: run (stick) and JUMP the gap. A cherry marks one piece, an almond the other: something to shout. Closer to half than 48 to 52 and icing glues it back: cut wasted, never a coin toss. Three biscuits (round, heart, gingerbread man), four cuts each, everyone back each time. The Solo wins with as many duckings as the crew has heads. Sugar lumps near the edge pay the greedy. The dunked see the right piece on their phones and shout it; the Solo shouts lies. On the last biscuit only a third of each crack shows. Look: breakfast table from very close, steam, gummy characters.

### 91 · rock-the-boat — "Rock the Boat"
coop · rhythm · 3d · cardboard · music `action_b` · 65 s
Everyone leans left and right (`tilt` or stick) until the pirate ship goes over the top. One pendulum: leaning the way it moves pushes, against it brakes, as a share of the crew, so 4 and 8 feel alike. Bells at 60° and 90°, the first full loop after 25 to 35 s. The higher it goes, the longer each swing takes, so whoever keeps the old beat spoils it. Every loop is a star and drops the ship back to 60°. At 20 s fog hides all but the ropes: somebody must call "left, right"; at 40 s a seasick hippo gets on and always leans wrong. Last ten seconds: the pier lights go out one by one. Success = one loop; ranked by timing. Look: painted pier at dusk, plywood waves, a figurehead turning pale, still camera.

---
## Batch AD

### 92 · hold-your-horses — "Hold Your Horses"
teams · race · 2d · stitch · music `sport` · 65 s
Show jumping in a horse costume: each team is one very long horse, you are one pair of its legs. One key, JUMP. A fence passes under the horse from front to back, 0.35 s from pair to pair: jump when it reaches your own feet (within 0.18 s). Miss and the horse stretches like an accordion, then stumbles. Every clean wave gallops faster. Water ditches need all legs up together: somebody must count aloud. A mistake costs speed divided by the number of pairs and the longer horse gets a wider ditch window, so 2 v 3 stays fair. Half time: too long to turn round, they gallop back, rear first. The finish is one wide ditch. Score = finish order, then distance. Look: felt, a zip, wooden teeth, players' heads on top, one horse above the other.

### 93 · something-i-did — "Was It Something I Did?"
ffa · social · 3d · voxel · music `tropical` · 85 s · noise 3 · words 2
Six ways to earn coins at a garden party: JUMP for lanterns, wade in the pond, wear a hat, pose for the photographer, bump into guests, HONK at the band. One of them makes you explode, and you do not know which. Somebody does: before each round every phone shows one face, one picture and POP or SAFE (6 s, the TV rests). Make it come true for 6 coins. So "Mia, not the hat!" is kindness or a lie. You start with 10; a burst scatters 8, early or late, so testing is no bargain, but afterwards you are free. Three rounds of 20 s; in the last, coins double and a golden cake stands in the pond. Fuses stay out of the state until they blow. Look: voxel lawn, brass band, confetti cubes and empty shoes.

### 94 · after-you — "After You"
coop · social · 3d · clay · music `sneaky` (the view fades it out at GO) · 70 s · noise 1 · words 1
Far too polite guests leave a grand hotel in silence: no talking, only shushing. One key, GO. A doorway takes one person for 0.9 s; if two go at once they jam for 2.5 s and pop back out. All you have is each other's eyebrows. Door one: one at a time. The lift leaves only with exactly two (an odd one gets the porter). Door three is dark, only eyes show, the queue is shuffled. Whoever is through gets PULL and tugs jams loose. The last door opens only when everyone goes within 0.5 s; each failed try adds 0.1 s. Below six people computer guests fill up, leaning forward before they go. Success = all outside before the porter has put out his lamps (the clock); ranked by clean passes. Look: hotel in cross-section, brass, top hats, door-shaped guests.

---
## Batch AE

### 95 · mow-problems — "Mow Problems"
teams · action · 3d · lowpoly · music `cartoon` · 80 s
One ride-on mower per team, and each of you can only drive it one way. Hold your giant arrow and it goes there; two arrows make a diagonal, opposite ones cancel out. Four people: one arrow each; three: one has UP and DOWN; two: an axis each. Fewer heads agree faster, so the bigger team gets the wider mower (1.1 / 1.2 / 1.35 m). Chalked on each lawn is a picture: heart, cat, then the host's face, 22 s each. Score = share of the shape cut minus share ruined outside; each gnome costs 3 points. Before every picture the arrows are dealt again; for the last ten seconds the mower sticks in turbo. Finally both lawns from the air. Look: suburban Sunday, instanced grass on a 48 × 48 grid, the team stacked on bunk seats so nobody hides the lawn.

### 96 · who-started-it — "Who Started It?"
1vAll · social · 2d · sketch · music `quiz` · 70 s · noise 2 · words 1
In a serious ballet somebody keeps starting silly dances. The crew are swans (computer swans fill up to six and may lead); swipe for chicken, robot, disco or sumo. The secret card shows who leads. At every cymbal (each 5 s, after three-two-one) each swan doing the leader's dance earns a point. In between dance anything: the Solo must find out whom the others follow, not who moves first. Leaders who repeat a dance get hiccups: no points. The Solo moves a spotlight (stick-x) and ACCUSEs, five tries, three hits win. After a hit the curtain falls for 3 s and the lead moves on. The crew wins with 60 % of all points after ten cymbals. The last three have two leaders, half the swans each. Keep the leader out of the state. Look: pastel on toned paper, falling tutus.

### 97 · piece-of-cake — "Piece of Cake"
ffa · social · 2d · paper · music `spooky` · 70 s · noise 2 · words 1
Together you carry a wedding cake through a castle with bad wiring. One key: hold = carry, let go = eat (or tap to switch). Every 5 s or so the lamps fail for 2 to 4 s, and in the dark each 0.8 s without hands is a bite. Be back before the light, or they do not count and everybody sees your open mouth. If fewer than half are carrying, a tier slides off. The cake can spare three bites per person; the TV shows only the total, so watch each other's thumbs. If it arrives, whoever ate most wins; if not, whoever ate least. The other clue: after each blackout the greediest has cream on the nose. Seven blackouts, two false flickers, the longest at the chapel door. Look: cut-paper castle lit like a lantern, soft fades.
