# The games

Every minigame is a folder in `src/games/`. The table and the headings below are made from those folders by `npm run games -- --write`; the notes
are written by hand. They say what is special about a game and must not get lost when somebody changes it: the joke, the twist, what those who are
out can do. The rules are on the card (`meta.ts`), the numbers in `logic.ts`, and how to build a new one is in [GAME_GUIDE.md](GAME_GUIDE.md).

Length is the usual one with six players. Channel 1 is free.

<!-- table: npm run games -- --write -->
98 games: 60 free-for-all, 17 two teams, 15 one against all, 6 all together.

| CH | Game | Folder | Who plays | Players | Kind | Controls | Length |
| ---: | --- | --- | --- | --- | --- | --- | ---: |
| 2 | Globe Trotters | `globe-trotters` | free-for-all | 4 to 8 | action | stick: Roll; key: Dash | 55 s |
| 3 | The Floor Is Cancelled | `floor-is-cancelled` | free-for-all | 4 to 8 | action | stick: Run; key: Jump | 60 s |
| 4 | Hot Spud | `hot-spud` | free-for-all | 4 to 8 | action | stick: Run; key: Lunge | 54 s |
| 5 | Rope Burn | `rope-burn` | free-for-all | 4 to 8 | reflex | key: Jump the red rope; second key: Hold to duck the blue one | 55 s |
| 6 | Cardboard Grand Prix | `cardboard-grand-prix` | free-for-all | 4 to 8 | race | stick: Steer; hold: Drift, let go to boost; second key: Use item | 68 s |
| 7 | Snowmageddon | `snowmageddon` | two teams | 4 to 8 | action | stick: Run and aim; hold: Hold to aim, let go to throw; second key: Duck, patch walls | 75 s |
| 8 | Rocket Boots FC | `rocket-boots` | two teams | 4 to 8 | sport | stick: Run; key: Kick (hold for power); second key: Rocket | 74 s |
| 9 | Bigfoot Is Real | `big-foot` | one against all | 4 to 8 | action | stick: Move; key: Dive / Stomp | 60 s |
| 10 | Landslide | `landslide` | one against all | 4 to 8 | action | stick, left and right: Move; key: Jump / Boulder | 60 s |
| 11 | Tug of Roar | `tug-of-roar` | two teams | 4 to 8 | rhythm | tap: Heave on the ring | 45 s |
| 12 | Free Fallin’ Ratings | `free-fallin` | free-for-all | 4 to 8 | action | stick: Steer; hold: Dive | 56 s |
| 13 | Stack Attack | `stack-attack` | free-for-all | 4 to 8 | reflex | tap: Drop | 55 s |
| 14 | Par-Tee | `par-tee` | free-for-all | 4 to 8 | sport | sling: Pull back, let go | 68 s |
| 15 | Golden Slide | `golden-slide` | free-for-all | 4 to 8 | sport | sling: Pull back, let go | 56 s |
| 16 | Gone Fishin’ | `gone-fishin` | free-for-all | 4 to 8 | luck | stick: Aim; hold: Cast, then press to hook | 75 s |
| 17 | Splat Squad | `splat-squad` | two teams | 4 to 8 | action | stick: Run and paint; key: Splat bomb; second key: Belly slide | 72 s |
| 18 | Chomp Champs | `chomp-champs` | free-for-all | 4 to 8 | action | stick: Slide along the edge; key: Chomp | 50 s |
| 19 | Bounce House of Cards | `bounce-house` | free-for-all | 4 to 8 | luck | choose: Claim, then judge | 60 s |
| 20 | Claw & Disorder | `claw-and-disorder` | one against all | 4 to 8 | action | stick: Move; key: Jump / Drop the claw | 58 s |
| 21 | Wall to Wall | `wall-to-wall` | free-for-all | 4 to 8 | reflex | swipe: Up star, down crouch, sides lean | 65 s |
| 22 | True or Falls | `true-or-falls` | free-for-all | 4 to 8 | trivia | stick: Run; key: Shove | 85 s |
| 23 | Raft Riot | `raft-riot` | two teams | 4 to 8 | race | key: Paddle; second key: Bonk | 76 s |
| 24 | The Static King | `the-static-king` | all together | 4 to 8 | action | stick: Move; key: Jump; second key: Throw | 85 s |
| 25 | Pane Management | `pane-management` | free-for-all | 4 to 8 | luck | swipe: Hop to the next row | 65 s |
| 26 | Haunt & Seek | `haunt-and-seek` | one against all | 4 to 8 | action | stick: Move; key: Beam or boo | 55 s |
| 27 | Balloon Brawl | `balloon-brawl` | free-for-all | 4 to 8 | action | stick, left and right: Drift; tap: Flap | 60 s |
| 28 | Flip Side | `flip-side` | free-for-all | 4 to 8 | reflex | tap: Flip gravity | 55 s |
| 29 | Neon Noodles | `neon-noodles` | free-for-all | 4 to 8 | action | stick, left and right: Steer | 54 s |
| 30 | Tin Tanks | `tin-tanks` | free-for-all | 4 to 8 | action | stick: Drive and aim; key: Fire; second key: Drop a mine | 75 s |
| 31 | Boom Boxes | `boom-boxes` | free-for-all | 4 to 8 | action | stick: Move; key: Drop a boombox | 80 s |
| 32 | Ghost Shift | `ghost-shift` | one against all | 4 to 8 | action | stick: Move; key: Sprint or dash | 54 s |
| 33 | Couch Clash | `couch-clash` | free-for-all | 4 to 8 | action | stick: Move and aim; key: Jump, twice; second key: Hit, hold for more | 80 s |
| 34 | Cat Burglars | `cat-burglars` | two teams | 4 to 8 | action | stick: Sneak; key: Pounce; second key: Whistle | 75 s |
| 35 | Margin of Error | `margin-of-error` | free-for-all | 4 to 8 | race | stick, left and right: Steer; key: Slam | 60 s |
| 36 | Beach Blobs | `beach-blobs` | two teams | 4 to 8 | sport | stick, left and right: Run and aim; key: Jump; second key: Spike in the air, dive on the sand | 65 s |
| 37 | Glass Act | `glass-act` | free-for-all | 4 to 8 | reflex | stick: Slide along your wall; key: Parry on impact | 58 s |
| 38 | High Noon | `high-noon` | free-for-all | 4 to 8 | reflex | tap: Shoot | 63 s |
| 39 | Statue of Limitations | `statue-of-limitations` | free-for-all | 4 to 8 | race | hold: Sneak; second key: Strike a pose; tap: Psst! Once | 55 s |
| 40 | Lost in Transmission | `head-hunters` | free-for-all | 4 to 8 | puzzle | stick: Move your lens; key: Catch, later jam | 70 s |
| 41 | Bullet Ballet | `bullet-ballet` | one against all | 4 to 8 | action | stick: Dance; key: Bomb | 60 s |
| 42 | Sling Kingdoms | `sling-kingdoms` | two teams | 4 to 8 | action | sling: Pull back, let go | 60 s |
| 43 | Loot Goblins | `loot-goblins` | free-for-all | 4 to 8 | luck | choose: Deeper or run home | 97 s |
| 44 | Chalk Dash | `chalk-dash` | free-for-all | 4 to 8 | race | hammer: Left, right, left, right; tap: Jump | 40 s |
| 45 | Whack-a-Pal | `whack-a-pal` | one against all | 4 to 8 | reflex | stick: Pick a hole; hold: Pop up or whack | 60 s |
| 46 | Crowd Control | `crowd-control` | one against all | 4 to 8 | social | stick: Move; key: Dance or peel | 60 s |
| 47 | Slice of Life | `slice-of-life` | free-for-all | 4 to 8 | puzzle | cut: Draw a line, then Cut | 66 s |
| 48 | Perfect Toast | `perfect-toast` | free-for-all | 4 to 8 | reflex | hold: Hold PUSH, let go in time | 67 s |
| 49 | Sheep Census | `sheep-census` | free-for-all | 4 to 8 | puzzle | watch: Count; tap: Sneak in; slider: Answer | 72 s |
| 50 | Off the Rails | `off-the-rails` | all together | 4 to 8 | drawing | draw: Draw your piece; hold: Hang on, or let go and scream | 114 s |
| 51 | In Hot Water | `in-hot-water` | free-for-all | 4 to 8 | action | slider: Cold to hot | 73 s |
| 52 | Order Up! | `order-up` | free-for-all | 4 to 8 | action | stick: Move; key: Shove or fling | 65 s |
| 53 | Dance Floor Emergency | `dance-floor` | free-for-all | 4 to 8 | rhythm | tap: Tap or hold a lane | 65 s |
| 54 | Shadow Puppets | `shadow-puppets` | free-for-all | 4 to 8 | puzzle | swipe: Dance the move | 72 s |
| 55 | Soda Jerk | `soda-jerk` | free-for-all | 4 to 8 | luck | shake: Shake it | 45 s |
| 56 | Tilt Trip | `tilt-trip` | free-for-all | 4 to 8 | race | tilt: Roll | 56 s |
| 57 | Prime Time Trivia | `prime-time-trivia` | free-for-all | 4 to 8 | trivia | choose: Answer; tap: Stop the wheel | 115 s |
| 58 | Fake News | `fake-news` | free-for-all | 4 to 8 | words | type: Write; choose: Vote; tap: Throw paper | 145 s |
| 59 | Punch Line | `punch-line` | free-for-all | 4 to 8 | words | type: Write; choose: Vote; tap: Shadow box | 125 s |
| 60 | Bad Art Gallery | `bad-art-gallery` | free-for-all | 4 to 8 | drawing | draw: Draw; type: Fake a title; choose: Spot the real one | 170 s |
| 61 | Quick on the Draw | `quick-on-the-draw` | free-for-all | 4 to 8 | drawing | draw: Draw live; type: Type guesses | 140 s |
| 62 | Undercover | `undercover` | one against all | 4 to 8 | social | choose: Answer, then accuse | 140 s |
| 63 | Yearbook | `yearbook` | free-for-all | 4 to 8 | social | choose: Vote; choose: Me or not me | 100 s |
| 64 | On the Dial | `on-the-dial` | two teams | 4 to 8 | social | type: Write a clue; slider: Tune; choose: Left or right | 105 s |
| 65 | Ballpark Figures | `ballpark` | free-for-all | 4 to 8 | trivia | type: Guess a number; choose: Place your chips | 125 s |
| 66 | Pin Drop | `pin-drop` | free-for-all | 4 to 8 | trivia | pin: Drop a pin | 100 s |
| 67 | Word Bomb | `word-bomb` | free-for-all | 4 to 8 | words | type: Type a word | 90 s |
| 68 | Signal Boost | `signal-boost` | all together | 4 to 8 | puzzle | choose: Work your gadget; swipe: Dodge together | 75 s |
| 69 | X Marks the Clot | `x-marks` | free-for-all | 4 to 8 | luck | choose: Pick a chest | 85 s |
| 70 | Plinkopolis | `plinkopolis` | free-for-all | 4 to 8 | luck | stick, left and right: Pick a spot, steer the fall; key: Drop, hop, tilt | 65 s |
| 71 | Pivot! | `pivot` | two teams | 4 to 8 | race | stick: Push your corner; hold: Heave the sofa up; second key: Let go, grab again | 55 s |
| 72 | Too Many Cooks | `too-many-cooks` | two teams | 4 to 8 | action | stick: Run; key: Grab, put down, hand over; hold: Work, or throw | 90 s |
| 73 | Spelling Bees | `spelling-bees` | two teams | 4 to 8 | words | tap: Tap your letters in order | 80 s |
| 74 | Garage Banned | `garage-banned` | two teams | 4 to 8 | rhythm | tap: Hit the lane | 67 s |
| 75 | Pin Pals | `pin-pals` | one against all | 4 to 8 | sport | swipe: Hop; sling: Bowl | 49 s |
| 76 | Health & Safety | `health-and-safety` | free-for-all | 4 to 8 | action | choose: Pick a prop; stick: Move; key: Place / Jump | 77 s |
| 77 | Part of the Furniture | `part-of-the-furniture` | one against all | 4 to 8 | puzzle | choose: Pick a disguise; hold: Hold your breath | 72 s |
| 78 | Dish Duty | `dish-duty` | all together | 4 to 8 | action | stick: Move; key: Shove | 70 s |
| 79 | Pass It On | `pass-it-on` | free-for-all | 4 to 8 | drawing | draw: Draw; type: Say what you see; choose: Send hearts | 160 s |
| 80 | Ducks in a Row | `ducks-in-a-row` | free-for-all | 4 to 8 | action | stick: Swim; key: Splash | 60 s |
| 81 | Standing Room Only | `standing-room-only` | free-for-all | 4 to 8 | rhythm | stick: Walk; key: Dance / slide; second key: Bump | 58 s |
| 82 | On Thin Lines | `on-thin-lines` | free-for-all | 4 to 8 | drawing | watch: Remember; draw: One line | 80 s |
| 83 | Pecking Order | `pecking-order` | free-for-all | 4 to 8 | trivia | choose: Sort and send; tap: Peck a rival | 89 s |
| 84 | Excess Baggage | `excess-baggage` | free-for-all | 4 to 8 | puzzle | stick: Move; key: Turn; second key: Drop in; hold: Zip it shut | 80 s |
| 85 | Sew Fast, Sew Furious | `sew-fast` | free-for-all | 4 to 8 | race | stick: Steer; hold: Pedal down; hammer: Thread again | 52 s |
| 86 | Staged Fight | `staged-fight` | free-for-all | 4 to 8 | reflex | stick: Walk; key: Punch; second key: Fly | 65 s |
| 87 | Get Your Story Straight | `story-straight` | one against all | 4 to 8 | social | choose: Decide, then answer | 80 s |
| 88 | No Offence | `no-offence` | two teams | 4 to 8 | action | stick: Stretch the fence; key: Whistle | 75 s |
| 89 | But Wait, There’s More! | `but-wait` | free-for-all | 4 to 8 | luck | key: Buy the heap | 70 s |
| 90 | Half-Baked | `half-baked` | one against all | 4 to 8 | action | stick: Run; key: Jump the gap | 75 s |
| 91 | Rock the Boat | `rock-the-boat` | all together | 4 to 8 | rhythm | tilt: Lean left and right | 65 s |
| 92 | Hold Your Horses | `hold-your-horses` | two teams | 4 to 8 | race | tap: Jump | 65 s |
| 93 | Was It Something I Did? | `something-i-did` | free-for-all | 4 to 8 | social | stick: Walk, and bump into guests; key: Jump at lamps; second key: Honk at the band | 92 s |
| 94 | After You | `after-you` | all together | 4 to 8 | social | tap: Go. Hold it to lean first; hammer: Through? Point, or pull them loose | 70 s |
| 95 | Mow Problems | `mow-problems` | two teams | 4 to 8 | action | hold: Hold your arrow | 82 s |
| 96 | Who Started It? | `who-started-it` | one against all | 4 to 8 | social | swipe: Dance the move | 70 s |
| 97 | Piece of Cake | `piece-of-cake` | free-for-all | 4 to 8 | social | key: Hold, or tap to switch | 70 s |
| 98 | Tall Order | `tall-order` | two teams | 4 to 8 | action | tilt: Lean left and right | 62 s |
| 99 | Fly on the Wall | `fly-on-the-wall` | one against all | 4 to 8 | reflex | stick: Fly or aim; key: Land or swat | 55 s |
<!-- /table -->

## Notes

### 2 · globe-trotters: "Globe Trotters"
*Shop-window snow globes. 3D, characters: toon3d, music: action_b.*
Everybody is sealed in a snow globe on a shelf that breaks off ring by ring, until the last piece wobbles and nobody can hold on for ever. A star makes one player huge for a while, and a snowflake in the middle blows away whoever hides in the safest spot. Whoever is out throws snowballs from beside the ice and can earn a way back.

### 3 · floor-is-cancelled: "The Floor Is Cancelled"
*TV studio on demolition day. 3D, characters: toon3d, music: action_a.*
Three decks, one act each, with sirens before a deck goes and a wrecking ball dropping by. In the first two acts a net throws everybody back up; in the last one the tiles stop coming back and the deck closes from the rim to the middle. Star tiles appear mostly on the deck where help is needed.

### 4 · hot-spud: "Hot Spud"
*Plush toys on a living-room rug. 3D, characters: plush, music: cartoon.*
The fuse can be heard and seen, never read. Every round drops as many potatoes as it takes to keep the game short. From the sofa you throw cushions, and if the one you hit blows up in the same round, you take that place. The first round costs nobody anything.

### 5 · rope-burn: "Rope Burn"
*Stop-motion clay disco. 3D, characters: clay, music: disco.*
Every tempo is counted in beats of the song, so the jumping lands in the groove. The first laps are a warm-up: a miss costs no heart until the first step up. Jump in the last moment and you kick the rope on, which is bad news for the next in line. Everybody who is out fills one hype meter together; when it is full, the one who has waited longest comes back.

### 6 · cardboard-grand-prix: "Cardboard Grand Prix"
*Cardboard on a kid’s desk. 3D, characters: cardboard, music: race.*
One drift key does three things: hold for a boost, tap to hop over glue and paper planes, tap in the air for a trick. Leaders get things to drop, the back of the field gets things to catch up with, and the house cat takes an interest in whoever is first.

### 7 · snowmageddon: "Snowmageddon"
*Low-poly winter village at golden hour. 3D, characters: lowpoly, music: action_b.*
Snow walls wear down and can be patched from behind. Giant snowballs come three times: one down the street, two through both forts, then everything at once. The smaller team packs snow faster and thaws sooner.

### 8 · rocket-boots: "Rocket Boots FC"
*Toy stadium under floodlights. 3D, characters: toon3d, music: sport.*
Football with help you do not notice: near misses bend just inside the post, and wild shots in front of your own goal turn away from it. No goal for a while brings a second ball, the last stretch a golden one. The smaller team gets quicker legs and a harder kick.

### 9 · big-foot: "Bigfoot Is Real"
*Clay picnic, ant’s-eye view. 3D, characters: clay, music: sneaky.*
One player is a shadow with a foot in it, the others steal a picnic. Big food is slow alone and quick together. Later the other foot joins in. Flattened three times, you throw crumbs from the sandwich and climb back down with one heart. What is in the air at the bell still counts.

### 10 · landslide: "Landslide"
*Low-poly alps at sunrise. 3D, characters: lowpoly, music: epic.*
The climbers run a zigzag path while the one at the top picks what to roll down: boulders fall straight, logs follow the path, the snow cat comes once. Goats give lifts. Near the end the mountain loses its temper and everything gets quicker. Many climbers in the way of one boulder each slide a shorter way.

### 11 · tug-of-roar: "Tug of Roar"
*Felt toy theatre. 3D, characters: plush, music: epic.*
Every ring lies on the beat of the music, so the whole game plays along with the song. Off the beat costs grip, so hammering does not pay, except at the very end, when it is all that is left. When the monster breathes in, nobody may pull: most of the laughs are in that one bar.

### 12 · free-fallin: "Free Fallin’ Ratings"
*Low-poly summer sky. 3D, characters: lowpoly, music: space.*
A fall in two parts: rings and storms, then a cloud, then parachutes and a target at sea. The last ring is worth as much as the rest of its wave. Those who are down keep meddling: on deck they stand in the way, in the water they push the whole raft.

### 13 · stack-attack: "Stack Attack"
*Voxel city. 3D, characters: voxel, music: chiptune_b.*
One key. Three perfect floors widen the tower again, five in a row send a wrecking ball at the leader, and a perfect floor sends it back, faster every time. Towers far behind get a little more tolerance. Every drop is judged when the thumb went down, not when the message arrived.

### 14 · par-tee: "Par-Tee"
*Candy-coloured golf resort. 3D, characters: toon3d, music: tropical.*
One friendly hole to warm up, then two with a gimmick. Everybody shoots whenever the own ball rests. Whoever is in gets a heavy nuisance ball, and shoving somebody into the cup or the sea is worth a tip, because both make a good story. Time is up, but a ball that still rolls may drop.

### 15 · golden-slide: "Golden Slide"
*Black-tie award gala, velvet and polish. 3D, characters: gold, music: results.*
One after the other, the leader first, so whoever is behind has the last bump. A tower of champagne glasses stands in the way: the first statue into it pays, everybody after that gets a wet, fast bar. Ties are settled with a tape measure.

### 16 · gone-fishin: "Gone Fishin’"
*Low-poly dusk lake. 3D, characters: lowpoly, music: cozy.*
The quiet one among the loud games, with one good trick: a small fish left on the hook is bait for a big one. The golden carp comes in sooner with help, and helpers get a share. Lines tangle, but not during the first casts, which are for learning.

### 17 · splat-squad: "Splat Squad"
*White gallery, wet paint. 3D, characters: jelly, music: action_a.*
The floor is wiped after each of three photos, so nobody is beaten after one minute. Walking over the other team's paint leaves only a thin line: taking ground back is a job for bombs, slides and balloons. The score is covered up near the end.

### 18 · chomp-champs: "Chomp Champs"
*Board game commercial from 1986. 3D, characters: toon3d, music: cartoon.*
The dish turns, so the marbles come to you and go again. Chilli brings back the mouthful and part of the belly, and it flies all over the dish for everybody else. Whoever leads wears a crown and loses marbles when bonked.

### 19 · bounce-house: "Bounce House of Cards"
*Linocut speakeasy. 2D, characters: print, music: sneaky.*
One player claims, everybody else votes truth or lie at the same time, so nobody waits for a turn. Caught liars pull one of six strings, and one of them goes bang. Otherwise the balloon drifts to whoever called the lie first.

### 20 · claw-and-disorder: "Claw & Disorder"
*Inside a glowing arcade claw machine. 3D, characters: plush, music: chiptune_b.*
The crew breaks buttons, the claw fills its tray. Hiding in a pile of toys works, but piles shrink, and hiding until closing time wins nothing. The grip gives out by itself, sooner if somebody hangs on, and every broken button frees a prize. In a bigger crew two buttons light up at once, so the claw has to choose.

### 21 · wall-to-wall: "Wall to Wall"
*Foam and pool game show. 3D, characters: clay, music: cartoon.*
Everybody has a hole of their own. Later there are walls for two poses, and holes that turn at the last moment. Whoever is out turns holes from the pool and can come back that way. A golden rim gives a heart back, and it prefers people who are down to one.

### 22 · true-or-falls: "True or Falls"
*Quiz show over a foam pit. 3D, characters: toon3d, music: quiz.*
Right answers pay more the fewer people have them, so the brave run alone. A shove onto the wrong floor is worth a point. Later the signs come loose and change places, or only pretend to. A tie is settled by the leaders alone, with advice from everybody else, good or not.

### 23 · raft-riot: "Raft Riot"
*Low-poly jungle river. 3D, characters: lowpoly, music: tropical.*
Left paddles turn the raft right, right paddles left, together is a surge. The river helps the raft behind a little, so both stay in the picture, and the smaller crew has the lighter raft. Crocodiles cross only where there is room to go around them.

### 24 · the-static-king: "The Static King"
*Rain-soaked TV junkyard. 3D, characters: toon3d, music: epic.*
A boss fight in three phases, each with a new trick. Old televisions fall where people stand, stay as cover and hold the tubes that hurt him. If nearly everybody hits him in one go, his picture falls out. Revives come from one shared pool, which makes people look after each other.

### 25 · pane-management: "Pane Management"
*Glass bridge in a data void. 3D, characters: toon3d, music: neon.*
Every phone knows one or two panes, and together they know the whole way, if everybody is honest. The more people on a pane, the sooner it goes. On later bridges nothing stays lit, so you have to remember the way. The one real pane of a row always grows back.

### 26 · haunt-and-seek: "Haunt & Seek"
*Moonlit mansion. 3D, characters: ghost3d, music: spooky.*
Ghosts are nearly invisible on the TV, but your own glimmers when you float a little. A door slams shut behind every theft, so the best way out is never the same twice. Once a night the clock strikes and everybody who was burned comes back. The phone thumps like a heart when the watchman is near.

### 27 · balloon-brawl: "Balloon Brawl"
*Sticker scrapbook. 2D, characters: sticker, music: cartoon.*
A full bunch of balloons is floaty and slow, the last one heavy but nimble, so losing makes you dangerous. Whoever is eaten rides the shark and comes back by biting somebody. At night the leader wears a crown and a pop is worth three times as much. Lightning visits people who park under the ceiling.

### 28 · flip-side: "Flip Side"
*Pocket handheld, two inks a world. 2D, characters: pixel, music: chiptune_a.*
The corridor is narrow on purpose: whoever flips last squashes whoever went first. Coins favour the one in front, so the pack keeps changing places. Whoever is out sends bugs after the runners, and enough bites lead back in.

### 29 · neon-noodles: "Neon Noodles"
*Rainy night ramen sign. 2D, characters: neon, music: neon.*
Only lit noodles bite. When somebody is out, theirs goes dark and falls off the wall, so the board never fills up with the dead. Those who are out move chopsticks along the top. The frame closes in, earlier when the table is full.

### 30 · tin-tanks: "Tin Tanks"
*Hand-drawn blueprint. 2D, characters: blueprint, music: sneaky.*
Three drawings on one desk, each with its own walls, and the last one counts double. A shell off a wall pays more than a straight one, which is why people try silly shots. Drywall breaks, sticky notes are the pick-ups, and nobody can shoot while the new tank is still protected.

### 31 · boom-boxes: "Boom Boxes"
*16-bit disco warehouse. 2D, characters: pixel, music: chiptune_a.*
Two rounds, as two sides of a tape. Until the ceiling comes down, whoever is knocked out rides a cart along the walls and is back at once after hitting somebody. Then out is out. Blasts are always on the beat.

### 32 · ghost-shift: "Ghost Shift"
*Haunted open-plan office. 2D, characters: ghost, music: spooky.*
The maze chase turned round: the hungry one is alone, and the ghosts are people. Two ghosts in one corridor catch nobody the second one would not have, so they have to talk. The more ghosts, the slower they are. Golden doughnuts at the end give the worker a last chance.

### 33 · couch-clash: "Couch Clash"
*Inked comic page. 2D, characters: comic, music: action_a.*
The more somebody has been hit, the further they fly. Nobody is out for good: a cushion brings you back. On the last page everything flies further and counts double, and a tie is played out on it.

### 34 · cat-burglars: "Cat Burglars"
*Mid-century night street. 2D, characters: flat, music: sneaky.*
Cats have a mind of their own: they wander, they like a quiet house, and a garden with too many of them loses one now and then. A pounce makes a rival drop the cat, in your own garden it also sends them home. The smaller household is quicker on its feet.

### 35 · margin-of-error: "Margin of Error"
*Ballpoint doodles on ruled paper. 2D, characters: sketch, music: cozy.*
The eraser comes from below, the teacher's red pen strikes out rows, and an equals sign makes you level with whoever leads, because that is maths. The further down the screen you are, the better your springs. Erased three times, you are an ink blot that drips from above.

### 36 · beach-blobs: "Beach Blobs"
*Sun-bleached travel poster. 2D, characters: flat, music: tropical.*
Two honest balls, then a silly one, and the coconut always comes fourth. The third touch always goes over the net, so no rally dies of politeness. A spike after real team play goes through anybody who just stands there. The smaller side runs faster.

### 37 · glass-act: "Glass Act"
*Cathedral rose window. 2D, characters: glass, music: epic.*
Everybody guards one side of a window with as many sides as there are players. The light takes the colour of whoever parried it. Out of glass, you haunt the wall and bite lights until you get your pane back.

### 38 · high-noon: "High Noon"
*Paper-cut western at sunset. 2D, characters: shadow, music: western.*
All the fun is in the wait: a handful of distractions, then the one sign that counts. A false shot costs you the round, but pays a point for everybody who follows it, so the worst mistake is also a weapon.

### 39 · statue-of-limitations: "Statue of Limitations"
*Three-colour block print. 2D, characters: print, music: sneaky.*
An owl keeps watch. It hums, squints and sometimes changes its mind. Posing while frozen pays, but tall plinths draw the spotlight. Everybody has one whistle to make the owl turn round, best used while somebody else is sprinting.

### 40 · head-hunters: "Lost in Transmission"
*Seven channels at once. 2D, characters: toon, music: cartoon.*
Every channel has another crowd, drawn in another style, and the players themselves are the most wanted. Whoever has found the face may cover the picture with static, but never until the time is up. Before long, last place gets a tip on the phone, and everybody can see that they know something.

### 41 · bullet-ballet: "Bullet Ballet"
*16-bit space opera. 2D, characters: pixel, music: chiptune_a.*
A shooting game about music: notes instead of bullets, bubbles instead of deaths, and a touch sets a friend free. Shots bend towards the ship, so nobody has to stand right under it. If the dancers fall behind, they hit harder. The bullets are never sent, every screen works them out from the same start.

### 42 · sling-kingdoms: "Sling Kingdoms"
*Pop-up book theatre. 2D, characters: paper, music: epic.*
You are the ammunition. In the second chapter both castles fold flat and two towers pop up, lost crowns stay lost. That starts at once when somebody is down to the last crown, so a runaway win still has an ending. Fewer slingers hit harder.

### 43 · loot-goblins: "Loot Goblins"
*16-bit dungeon crawler. 2D, characters: pixel, music: sneaky.*
The tunnel shows the chance that the next door ends the run, and people still go in. Treasure is split among those inside, crumbs stay on the floor for whoever leaves. The last dungeon has a dragon and the richest rooms, so nobody is out of it before the end.

### 44 · chalk-dash: "Chalk Dash"
*Pavement chalk on sunny asphalt. 2D, characters: chalk, music: sport.*
Thumbs faster than the legs gain nothing: this is a race and not a finger test. Puddles slow you down and soak the neighbours, the dog wakes up and lies down somewhere else, and whoever has fallen behind finds a second wind. Close finishes run in slow motion.

### 45 · whack-a-pal: "Whack-a-Pal"
*Sunny carnival stall in stickers. 2D, characters: sticker, music: cartoon.*
The TV does not show where the pals are hiding, only their own phones do. Tickets come faster the more pals are up together, and count only once you are down again, so greed is a group decision. Sitting still in the dark gives you away with a pair of eyes.

### 46 · crowd-control: "Crowd Control"
*Two-tone banana disco. 2D, characters: flat, music: disco.*
The crew has to find itself in the crowd first. A dance makes the phone tell where you are, and real bananas dance, too. The bell that gives away a taste rings a little late. When the lights go out, everybody who was peeled is back in a suit, and the head count tells the doorman nothing.

### 47 · slice-of-life: "Slice of Life"
*Late-night counter kitchen. 2D, characters: toon, music: kitchen.*
The line can be dragged until you press Cut, so it is about the eye and not about the finger. The worst cut gets the cat for the next dish and sends it to somebody's plate. Without an order the cat goes where the good food is.

### 48 · perfect-toast: "Perfect Toast"
*Chrome and gingham diner. 2D, characters: toon, music: kitchen.*
First a number, then a slice to copy, false bells, clocks at half speed and a power cut. The key never changes under a thumb that is holding it. When only one person is still toasting, the heart on the screen beats unevenly, so nobody can count by it.

### 49 · sheep-census: "Sheep Census"
*Embroidered prairie. 2D, characters: stitch, music: western.*
Everybody can put on a wool suit and jump the fence. Whoever counts you as a sheep pays for it. The question is told before the first animal arrives, and the answer stands wherever the slider is when time runs out.

### 50 · off-the-rails: "Off the Rails"
*Matchstick funfair on a cellar workbench. 2D, characters: toon, music: race.*
Nobody sees the others' track until the sheets come off, and then everybody has to ride it, the builder included. Screams on your piece count for you, people thrown out of it cost you, and a flat line earns nothing. Nobody is ever out: whoever flies off flaps behind the train on a scarf and taps to climb back. On the last ride of a small group there are no posts, so neighbours agree out loud how high they meet, or the train jumps the crocodiles.

### 51 · in-hot-water: "In Hot Water"
*Old swimming bath in mosaic and brass. 3D, characters: toon3d, music: kitchen.*
One boiler, and every tap is connected: turning up freezes the others, turning down scalds them, and the TV says who it was. The tip jar is the reason to be mean: a long song fills it in plain sight, and whoever spoils it gets the coins, but never more than one jar per prank. The blobs in the pipe need most of a second, so there is time to see it coming. Those who are out sit in a turban with one pull of the toilet chain left.

### 52 · order-up: "Order Up!"
*Greasy spoon. 2D, characters: toon, music: kitchen.*
Everybody works at the same counter. Tall burgers pay far more and fall over when shoved, so the best tower is also the best target. Rush hour speeds things up. At last orders the tickets go into the bin and anything counts.

### 53 · dance-floor: "Dance Floor Emergency"
*Seventies light floor. 3D, characters: toon3d, music: disco.*
All play the same lights. In a solo somebody taps whatever they like, and a bar later the whole room has to dance it; every miss pays the soloist. The last solo goes to whoever is behind. The game learns how late each phone is, so nobody has to calibrate anything.

### 54 · shadow-puppets: "Shadow Puppets"
*Candle-lit shadow theatre. 2D, characters: shadow, music: spooky.*
Every move has its own sound, so a dance can be learned by ear. Three twists come in any order: the mirror, lights out on half of the moves, and two maestros of whom only the one with the crown is right. Whoever is done early keeps dancing nonsense to fool the slow ones.

### 55 · soda-jerk: "Soda Jerk"
*Fifties pop-art poster. 2D, characters: print, music: action_b.*
The bottle trembles nearly honestly, and the name of the soda is a clue to how much it can take. The fizz keeps rising after you stop. The first cork to pop rattles both neighbours. At the end everybody sprays somebody, mostly whoever leads.

### 56 · tilt-trip: "Tilt Trip"
*Voxel toy worlds in the sky. 3D, characters: voxel, music: chiptune_b.*
Two mazes, the second one nastier. Everybody's ball is on the same board, so they bump. Whoever is through tilts the board for the rest. Flaps that open one way are the shortcuts.

### 57 · prime-time-trivia: "Prime Time Trivia"
*Golden-age quiz gala. 3D, characters: toon3d, music: quiz.*
Whoever is behind spins the wheel of subjects, and nobody spins twice before everybody has. Locked in early, you bet on who will be wrong, so even an easy question has two games in it. Before the last question everybody chooses a stake, and the house lends something to whoever has little.

### 58 · fake-news: "Fake News"
*Two-colour newspaper print. 2D, characters: print, music: cozy.*
All headlines are true and hard to believe. A question mark gets a ready-made lie, for people without ideas. Whoever is done throws paper at those who are still writing. After the vote for the true one comes a vote for the funniest.

### 59 · punch-line: "Punch Line"
*Boxing night in a comic book. 2D, characters: comic, music: cozy.*
Every prompt is a boxing match between two answers, and the votes are the punches. Everybody meets both neighbours, so any number of players makes fair pairs. The weaker side lands its punches early, so the fight seems open until the end. Who voted stays secret.

### 60 · bad-art-gallery: "Bad Art Gallery"
*Posh gallery in ink and gouache. 2D, characters: sketch, music: cozy.*
The worst painters can win, because a painting sells when people recognise it and a fake title sells even better. Large parties auction fewer paintings, but every one is shown before the end. The poorest artist goes first.

### 61 · quick-on-the-draw: "Quick on the Draw"
*Evening class in coloured chalk. 2D, characters: chalk, music: cartoon.*
Everybody draws once and guesses in all other lessons, whoever is behind first. In a duel two people draw the same word side by side. The class learns that somebody is warm, not what was typed. The word itself never leaves the server before the end of the lesson.

### 62 · undercover: "Undercover"
*Film noir in moonlight and red string. 2D, characters: shadow, music: sneaky.*
The impostor does not see the real question before the others do. All phones show the same card and buzz in the same moment, so a glance at the neighbour gives nothing away. Screens, scores and the instructions do not know who it is either (`secretRoles`). Three questions, the wordy one last.

### 63 · yearbook: "Yearbook"
*Glitter-pen scrapbook. 2D, characters: sticker, music: results.*
Kind by design: every page is something one would like to be called, and whoever never won a page gets an entry that is true. Saying "That's me" and being right is the biggest prize, which makes people bold. On the last page all votes lie open and can still move.

### 64 · on-the-dial: "On the Dial"
*Sixties living-room radio. 2D, characters: flat, music: guide.*
Both teams work at the same time. While one writes a clue, the other types words it hopes are in it, and those go out bleeped. Later everybody bets on which side the other needle missed. In the last round both clues are for the same spot on one dial.

### 65 · ballpark: "Ballpark Figures"
*Old baseball scorecard. 2D, characters: print, music: sport.*
The guesses become bases, sorted by size, and the chips show who trusts whom. Selling your own guess pays at once, before the ball knows better. Chips can move until the bell. A guess above the answer never wins, so a low guess is a real choice.

### 66 · pin-drop: "Pin Drop"
*Folded paper travel map. 2D, characters: paper, music: guide.*
Whoever is done early puts a second pin on the TV as advice, and nobody says whether it is good. Believed lies pay more than good advice that was ignored. The TV flies to the true place and shows everybody's distance.

### 67 · word-bomb: "Word Bomb"
*Comic super-villain lair. 2D, characters: comic, music: action_c.*
Everybody can type ahead, and a prepared word flies by itself when the bomb arrives. Long words burn the fuse for the next one. The players see how the fuse glows, never the time. Those who are out still shorten the fuse with words from the hatch, up to a limit.

### 68 · signal-boost: "Signal Boost"
*Blueprint of a bad idea. 2D, characters: blueprint, music: space.*
Your phone shows an order for somebody else's gadget, so the room gets loud by itself. After a while the screen helps, but heard without it counts double. Trying every setting jams the gadget. Later stages ask for what this group has shown it can do.

### 69 · x-marks: "X Marks the Clot"
*Paper-cut pirate lagoon. 2D, characters: paper, music: tropical.*
The parrot always says something true about the choices, but never which chest. Then there is a moment to think again. So every round is two: what people pick, and who loses their nerve. A few chests have rules of their own.

### 70 · plinkopolis: "Plinkopolis"
*Toy casino at midnight. 3D, characters: toon3d, music: results.*
All dive at once and bounce off each other. The best pocket always lies next to trouble. The truck with the jackpot fills up with every dive and drives faster. Whoever is down tilts the board under the others.

### 71 · pivot: "Pivot!"
*Cardboard dolls’ house. 3D, characters: toon3d, music: cartoon.*
Your stick moves only your corner, so the sofa turns when you disagree, and arrows on the floor show who is pulling where. A box you run into lands on the neighbours' side. At the last door the sofa does not fit, and somebody has to spot the window with the draught.

### 72 · too-many-cooks: "Too Many Cooks"
*Clay kitchen in a pot. 3D, characters: clay, music: kitchen.*
Two mirrored kitchens share a belt, and both get the same orders. Half way through, each kitchen comes apart, and things have to be thrown across the soup. Teams of two have boards and sinks that work by themselves, only slowly.

### 73 · spelling-bees: "Spelling Bees"
*Beehive, cut open. 2D, characters: flat, music: cozy.*
Nobody holds all the letters, so spelling is shouting. A slip is cheap, guessing is not: from the third wrong letter on, the bee sticks in honey. A swarm deals the letters again in the middle of a word, one word is spelled backwards, and a big lead makes the last word worth more.

### 74 · garage-banned: "Garage Banned"
*Neon tube garage. 2D, characters: neon, music: none.*
You only hear your instrument while you play it right, so a sloppy band has holes in its song. Bands take turns, then play together. The band that waits claps, and when it claps in time, a tomato flies and covers the other band's notes. The game makes its own music.

### 75 · pin-pals: "Pin Pals"
*Velvet bowling alley, everything stuffed. 3D, characters: plush, music: sport.*
The bowler steers the ball after the throw, the pins hop once. Two into one gap both fall, and falling pins take others along, so panic is catching. Before the throw the pins swap places. Whoever is out throws a pillow at the ball from the sofa.

### 76 · health-and-safety: "Health & Safety"
*Cut-away TV studio with crash mats. 2D, characters: toon, music: cartoon.*
The players build the course. If everybody arrives or nobody does, there are no points, so it has to be mean, but not too mean. Every prop is checked when it is placed: the set can always be finished. The first one through starts the exit door, and a round that paid nobody makes the next one worth more.

### 77 · part-of-the-furniture: "Part of the Furniture"
*Two-colour furniture catalogue from 1974. 2D, characters: print, music: sneaky.*
What has changed since the last time the light was on? That is the whole game, and the first night is for learning the room. Fakes breathe, so people hold their breath, and lungs empty. KNOCK rattles the piece next to you, which may well be a friend. Half way through, everything moves one place.

### 78 · dish-duty: "Dish Duty"
*Golden hour on a low-poly summit. 3D, characters: lowpoly, music: space.*
Where people stand is where the dish tilts. Everybody weighs a share of the crew, so four and eight feel the same. Birds are heavy, so somebody has to leave the good spot and shove them. Shoving a friend is possible, costs the picture and pays nothing. People do it anyway.

### 79 · pass-it-on: "Pass It On"
*Well-travelled scrapbook. 2D, characters: sticker, music: cozy.*
The telephone game with pictures. All letters travel at the same time, and each step ends when everybody is done. After guessing you may add one thing to the picture. Everybody is in as many of the shown letters as everybody else. The post office fills in for people who send nothing.

### 80 · ducks-in-a-row: "Ducks in a Row"
*Bathtub at high tide. 3D, characters: jelly, music: tropical.*
Long lines pay far more than single ducklings, and a line can be cut by anybody who swims through it, so greed is the whole game. The plug pulls a whirlpool into the middle; whoever goes down comes back through the tap without their ducklings. Near the end foam hides the lines.

### 81 · standing-room-only: "Standing Room Only"
*Awards gala on a red carpet. 3D, characters: toon3d, music: disco.*
Musical chairs with a band that teases: when it only pretends to stop, the rope throws the eager ones back. Dancing on the beat makes you faster. A seat is yours only when its light is on. Ushers move one chair per round and may sneeze, which the eager ones take for the signal. The last two fight for one throne on a small stage of their own, and everybody who is out joins the band and blows the throne about.

### 82 · on-thin-lines: "On Thin Lines"
*Hologram rink at midnight. 3D, characters: holo, music: neon.*
The judges compare shapes, so size and place do not matter. Each of the three looks for something else, which explains odd marks without a word. Figure four wants the mirror image, figure five moves. Nobody can look the figure up: the state says nothing while people draw.

### 83 · pecking-order: "Pecking Order"
*Paper-craft farmyard. 2D, characters: paper, music: quiz.*
Five hens, one right order. Pairs the right way round pay, so a nearly right answer is worth something. Whoever is done sits a chick on a rival: a better order steals an egg, a worse one pays. The last round is about tonight's guests themselves.

### 84 · excess-baggage: "Excess Baggage"
*Airport in four greens. 2D, characters: gameboy, music: chiptune_b.*
Packing, not falling blocks: nothing drops until you let go. Every case can be filled without a gap. Whoever shuts the lid early gets a better seat and throws socks into the others' cases. A cactus next to a balloon ends as expected. On the last trip there is a cat in the case, and it moves.

### 85 · sew-fast: "Sew Fast, Sew Furious"
*A giant patchwork quilt. 2D, characters: stitch, music: race.*
Neatness beats speed: up to 70 points for stitches on the line, up to 30 for getting home early. Crooked stitches stay visible, and at the end both are counted under the finished quilt. Fast is wild: the longer the pedal is down, the more the needle dances, and a moment without it calms everything. The lines of neighbours cross, and whoever comes first leaves a seam that bumps the other. A paw bats at the leader. The cloth pulls along whoever falls too far behind, but those stitches count for nothing.

### 86 · staged-fight: "Staged Fight"
*Plush TV wrestling with a paper crowd. 3D, characters: plush, music: action_a.*
The fights are fake, so you need a partner, and the room shouts "Hit me!". Good timing pays both. The same partner twice in a row pays half. The referee swings at people who are left alone. Whoever is last gets a chair, and at the end the hammer: everybody who plays along pays them, too.

### 87 · story-straight: "Get Your Story Straight"
*Newspaper comic, printed at night in a hurry. 2D, characters: comic, music: cozy.*
The crew agrees on an alibi out loud while the inspector listens and chooses the questions. The pictures sit in another order on every phone, so "always the first one" is no plan. Suspects can repair the story between questions, in front of the inspector. The last question is all or nothing.

### 88 · no-offence: "No Offence"
*Farmyard after rain, seen from the weathercock. 3D, characters: toon3d, music: western.*
You are the fence: a team is one loop of elastic, and every player is a post. Crossing over knots it, which can be seen and heard at once. Fewer posts get more elastic, so the yard stays the same size. Inside both loops means nobody's. The skunk spoils the catch, later with a paper snout on.

### 89 · but-wait: "But Wait, There’s More!"
*Late-night shopping channel. 2D, characters: flat, music: results.*
The next thing is never known before it lands, not even to the state on the TV. There is always one heap too few. Whoever goes without gets a goose, to throw at the heaps of others after the next buy. A tie for the last heap goes to whoever has less.

### 90 · half-baked: "Half-Baked"
*Breakfast table with gummy people. 3D, characters: jelly, music: kitchen.*
One line cuts the biscuit, and everybody guesses which piece is bigger. The dunked know the answer and shout it, and the one with the knife shouts something else. A cut too close to even is glued back with icing, so it is never a coin toss. On the last biscuit only a third of the crack shows.

### 91 · rock-the-boat: "Rock the Boat"
*Painted pier at dusk. 3D, characters: cardboard, music: action_b.*
One pendulum for everybody. Higher swings take longer, so whoever keeps the old beat spoils it, and the eye has to lead. Fog hides all but the ropes, a seasick hippo leans the wrong way until it is thrown off, and the lights of the pier go out one by one.

### 92 · hold-your-horses: "Hold Your Horses"
*Felt, zips and a horse costume. 2D, characters: stitch, music: sport.*
One horse, one pair of legs per person, and a fence that runs through the team from front to back. Every pair has its own note, so a clean jump is a little tune and a mistake is a hole in it. Long horses get more time for the water. They cannot turn, so the way back goes rear first.

### 93 · something-i-did: "Was It Something I Did?"
*Voxel garden party. 3D, characters: voxel, music: tropical.*
Everybody knows something about somebody else and nobody about themselves, so the phone is useless until people talk. Lies are allowed and pay when they come true. After popping nothing can hurt you any more. What it would have been is told when the party is over.

### 94 · after-you: "After You"
*Clay grand hotel, sawn in half. 3D, characters: clay, music: sneaky.*
The only loud rule is silence. A pressed key leans the character forward, and that is the whole language. Computer guests fill small groups up to six and lean well before they go, so that people can read them. Whoever is through points at the one who should go next.

### 95 · mow-problems: "Mow Problems"
*Suburban Sunday, folded from paper-flat facets. 3D, characters: lowpoly, music: cartoon.*
Everybody drives the same mower, each in one direction. The arrows are dealt again for every picture. Gnomes are not run over, they are returned to the neighbours. For the last seconds the pedal sticks and nobody is told the score any more.

### 96 · who-started-it: "Who Started It?"
*Pastels on toned paper, moonlight and tutus. 2D, characters: sketch, music: quiz.*
The swans copy a secret leader, and in between they dance nonsense. It does not help to ask who moved first. The leader stays out of the state, because the state is on the critic's own screen. Nobody leads twice in a row, and never somebody whose phone lies on the sofa.

### 97 · piece-of-cake: "Piece of Cake"
*Cut-paper castle, lit from behind like a lantern. 2D, characters: paper, music: spooky.*
Hold to carry, let go to eat, and eat only in the dark. If the cake arrives, the greediest wins, if it falls, the most honest. The TV shows the total and not who it was, so people watch each other's thumbs. Two clues: an open mouth when the light comes back, and cream on a nose.

### 98 · tall-order: "Tall Order"
*Art deco picture palace. 2D, characters: toon, music: sneaky.*
Each team is one respectable adult in one coat: everybody leans only their own storey, and what one leans the others have to lean back. The joke needs the slow fall and the climb back in a new order while two snobs overtake. The eyes in the slot of the counter give the ending away all evening; do not explain them. Missing people are replaced by a melon in a hat, and nobody is ever out.

### 99 · fly-on-the-wall: "Fly on the Wall"
*Dutch banquet in oils. 2D, characters: toon, music: sneaky.*
The fly wears its player's own head, and the joke is four tools on the same face and a fly that left half a second ago. Every friend you hit keeps the print until the end and gets fresh food on the nose, so bad aim feeds the fly. Whoever has the fly on their own nose sneezes with the same key. A shadow parked on a nose is pushed away, longer each time; that rule has to stay, or waiting beats playing.
