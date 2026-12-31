/**
 * Tonight's Titles: after every game each player gets a silly title for what they really did.
 *
 * House rules: at most 26 characters, understood when read once from a sofa, affectionate. The joke is on the performance or on
 * television, never on the person: nothing about looks, bodies, gender, origin, religion or being clever. No words that Britain
 * and America spell differently. Only the server needs this file; screens get the finished titles in `results.titles`.
 */
import type { Rng } from '@/shared/rng';
import type { GameCategory, GameMode, Pid } from '@/shared/types';

export interface TitleFacts {
  place: number;
  total: number;
  won: boolean;
  mode: GameMode;
  category: GameCategory;
  gameId: string;
  /** Played alone against everybody. */
  solo: boolean;
  /** What the game counted for this player: falls, hits, coins, votes, correct ... plus `best` / `worst` from `sideRank`. */
  stats: Record<string, number>;
  /** Including this game: wins in a row, last places in a row, second places tonight, places climbed in the table. */
  winStreak: number; lastStreak: number; seconds: number; climbed: number;
}

/** Who shone and who was carried on a side of two or more. Merge into `stats`; ties are nobody's fault. */
export function sideRank(pid: Pid, side: readonly Pid[], scores: Record<Pid, number>): { best?: 1; worst?: 1 } {
  const mine = scores[pid] ?? 0, mates = side.filter((id) => id !== pid).map((id) => scores[id] ?? 0);
  if (!mates.length) return {};
  return mates.every((s) => mine > s) ? { best: 1 } : mates.every((s) => mine < s) ? { worst: 1 } : {};
}

/* ------------------------------------------------------------------ what happened */

type Stat = 'falls' | 'hits' | 'coins' | 'votes' | 'correct';

/** The facts, sorted out. Exactly one of won, draw, second, middle, last and beaten is true. */
interface Seen extends TitleFacts {
  /** Two sides, so there is no second or last place, only a beaten side. */
  sides: boolean; crew: boolean;
  draw: boolean; second: boolean; middle: boolean; last: boolean; beaten: boolean;
  /** Last, or on the beaten side. */
  flop: boolean;
  /** Not in the better half. */
  low: boolean;
  /** Everybody starts the night in first place, so after the first round nearly all of them have "dropped". */
  settled: boolean;
  /** Counted a lot of it, for this game. */
  lots(s: Stat): boolean;
  /** The game counts it, and this player has none. */
  none(s: Stat): boolean;
}

/** What is a lot of something: about what the busiest fifth gets, measured with bots. Infinity: it means something else here, or everybody has it. Games not listed get the usual. */
const USUAL: Record<Stat, number> = { falls: 4, hits: 6, coins: 20, votes: 5, correct: 5 };
const LOTS: Record<string, Partial<Record<Stat, number>>> = {
  'balloon-brawl': { falls: Infinity, hits: 12 },
  'beach-blobs': { falls: 8, hits: Infinity },
  'big-foot': { falls: 3, hits: 8, coins: 25 },
  'cardboard-grand-prix': { falls: 7, hits: 7 },
  'chomp-champs': { hits: 3, coins: 15 },
  'claw-and-disorder': { falls: 2, hits: Infinity },
  'crowd-control': { coins: Infinity },
  'flip-side': { hits: 13, coins: 45 },
  'floor-is-cancelled': { hits: 2 },
  'free-fallin': { falls: 6, hits: 4, coins: 60 },
  'ghost-shift': { falls: 2, hits: 3, coins: Infinity },
  'globe-trotters': { falls: Infinity, hits: 3 },
  'golden-slide': { falls: 2, hits: 13 },
  'gone-fishin': { falls: Infinity, hits: Infinity },
  'hot-spud': { hits: Infinity },
  landslide: { falls: 12, hits: 40 },
  'loot-goblins': { coins: 30 },
  'pane-management': { falls: 5 },
  'par-tee': { falls: 3, hits: 10 },
  'raft-riot': { hits: 4 },
  'rocket-boots': { hits: 4 },
  snowmageddon: { hits: 15 },
  'splat-squad': { hits: 11 },
  'stack-attack': { falls: 3, hits: 1 },
  'statue-of-limitations': { hits: Infinity },
  'tin-tanks': { falls: 11, hits: 12 },
  'true-or-falls': { falls: 3, hits: 16, correct: 6 },
  'tug-of-roar': { falls: 2, hits: Infinity },
};
/** Games where having none of it is the normal case, so nothing to write home about. */
const RARE: Record<string, Stat[]> = {
  'beach-blobs': ['falls', 'hits'], 'claw-and-disorder': ['falls', 'hits'], 'crowd-control': ['falls'], 'floor-is-cancelled': ['hits'], 'ghost-shift': ['falls', 'hits'], 'golden-slide': ['falls'], 'gone-fishin': ['falls', 'hits'], 'stack-attack': ['hits'], 'tug-of-roar': ['falls'],
};
/** Games in which people really fall down. Others count spins, freezes, splashes or wrecks as falls, and gravity had nothing to do with those. */
const GRAVITY = new Set(['dish-duty', 'floor-is-cancelled', 'globe-trotters', 'golden-slide', 'landslide', 'pane-management', 'rocket-boots', 'tilt-trip', 'true-or-falls']);
const KNOWING = new Set<GameCategory>(['trivia', 'words', 'puzzle']);

function look(f: TitleFacts, settled: boolean): Seen {
  const sides = f.mode === 'teams' || f.mode === '1vAll', draw = !f.won && f.place === 1, out = !f.won && !draw;
  const last = out && !sides && (f.lastStreak > 0 || f.place >= f.total), second = out && !sides && !last && f.place === 2, beaten = out && sides;
  return {
    ...f, settled, sides, crew: f.mode === '1vAll' && !f.solo, draw, second, last, beaten,
    middle: out && !sides && !last && !second,
    flop: last || beaten,
    low: out && (sides || last || f.place > f.total / 2),
    lots: (s) => (f.stats[s] ?? 0) >= (LOTS[f.gameId]?.[s] ?? USUAL[s]),
    none: (s) => f.stats[s] === 0 && !RARE[f.gameId]?.includes(s),
  };
}

/* ------------------------------------------------------------------ the titles */

type When = (s: Seen) => boolean;
interface Deck {
  when: When;
  /** How likely somebody it fits gets one of these rather than something more general. Below 1, so equal facts do not mean equal titles. */
  odds: number;
  titles: string[];
}
const deck = (odds: number, when: When, ...titles: string[]): Deck => ({ when, odds, titles });

const won: When = (s) => s.won, flop: When = (s) => s.flop, low: When = (s) => s.low;
const soloWon: When = (s) => s.solo && s.won, soloLost: When = (s) => s.solo && s.beaten, crewWon: When = (s) => s.crew && s.won, crewLost: When = (s) => s.crew && s.beaten;
const over = (stat: string, n: number): When => (s) => (s.stats[stat] ?? 0) >= n;
/** A big move in the table: two places among four, three among eight. */
const leap = (s: Seen) => Math.max(2, Math.round(s.total * 0.4));

/** The most precise jokes: they only work for one game. Ids as in docs/GAMES.md. */
const GAMES: Record<string, [When, ...string[]][]> = {
  'globe-trotters': [[won, 'Shaken, Not Broken'], [low, 'Handle With Care']],
  'floor-is-cancelled': [[won, 'Refused to Be Cancelled'], [flop, 'Cancelled With the Floor']],
  'hot-spud': [[over('hits', 11), 'Potato Delivery Service'], [won, 'Cool as a Cold Potato'], [flop, 'Mashed']],
  'rope-burn': [[over('falls', 4), 'Professional Pancake']],
  'cardboard-grand-prix': [[won, 'Fastest Box in Town'], [flop, 'Recycled on the Last Lap'], [over('falls', 7), 'Spins for the Camera'], [over('stunts', 5), 'Airborne Cardboard']],
  snowmageddon: [[over('falls', 4), 'Part-Time Snowman'], [over('hits', 15), 'Banned From Snow Days']],
  'rocket-boots': [[over('hits', 4), 'Yellow Card Collector'], [over('falls', 4), 'Reviewing the Grass']],
  'big-foot': [[soloWon, 'Worst Picnic Guest Ever'], [over('falls', 3), 'Stepped On Repeatedly'], [crewWon, 'Ran Off With the Picnic']],
  landslide: [[over('falls', 12), 'Climbed It Twelve Times'], [crewWon, 'Made a Boulder Choice'], [soloWon, 'Owns the Mountain Now']],
  'free-fallin': [[flop, 'Forgot the Parachute'], [over('hits', 4), 'Pickpocket of the Skies']],
  'stack-attack': [[won, 'Blocking the Moon'], [low, 'Leaning Tower of Oops']],
  'gone-fishin': [[over('falls', 1), 'The One That Got Away'], [over('hits', 4), 'Knot Again'], [won, 'The Fish Are Furious'], [flop, 'Caught Mostly Water'], [(s) => !s.won, 'It Was This Big']],
  'par-tee': [[over('falls', 3), 'Golf Ball Swimming Coach'], [won, 'Windmill Whisperer'], [flop, 'Still on Hole One']],
  'chomp-champs': [[won, 'Ate All the Marbles'], [flop, 'Bit the Table Instead']],
  'claw-and-disorder': [[soloWon, 'Banned From the Arcade'], [soloLost, 'Says the Claw Is Rigged'], [over('falls', 2), 'Somebody’s New Plushie']],
  'splat-squad': [[over('hits', 11), 'Never Lend Them Paint'], [flop, 'Missed a Spot'], [won, 'Painted the Whole Town']],
  'true-or-falls': [[over('falls', 3), 'Lives in the Foam Pit'], [over('hits', 16), 'Pushy About the Truth']],
  'pane-management': [[over('falls', 5), 'Owes Us New Windows'], [(s) => s.won && s.stats.falls! < 2, 'Let Others Break It First']],
  'raft-riot': [[over('hits', 4), 'Paddle Is Not a Weapon'], [flop, 'Paddled in Circles']],
  'the-static-king': [[won, 'Royal Pain in the Antenna'], [flop, 'Tried Talking to It First']],
  'tug-of-roar': [[over('hits', 34), 'Pulls All the Strings'], [flop, 'Monster’s Lunch Special']],
  'wall-to-wall': [[won, 'Fits In Everywhere'], [over('dunks', 3), 'Pool Party of One'], [low, 'Left a Hole in the Wall']],
  'golden-slide': [[over('correct', 2), 'Tens Across the Board'], [won, 'Smooth in Every Way'], [flop, 'Slid Right Past the Prize']],
  'haunt-and-seek': [[crewWon, 'Boo of the Year'], [soloLost, 'Jumped at Own Shadow']],
  'balloon-brawl': [[over('falls', 3), 'Shark Pool Regular'], [flop, 'All Out of Balloons']],
  'flip-side': [[flop, 'Upside Down and Confused']],
  'neon-noodles': [[won, 'Noodle of Destiny'], [low, 'Tangled Up in Noodles']],
  'tin-tanks': [[over('owngoals', 2), 'Own Worst Enemy'], [low, 'Parked a Tank Badly']],
  'boom-boxes': [[low, 'Stood Next to Own Boom']],
  'couch-clash': [[won, 'Rules the Sofa'], [low, 'Lost Behind the Cushions']],
  'ghost-shift': [[soloWon, 'Ate the Whole Office'], [soloLost, 'Lunch Break Went Badly'], [crewWon, 'Paid in Boos']],
  'cat-burglars': [[won, 'Cat Person, Officially'], [flop, 'Rejected by Cats']],
  'margin-of-error': [[flop, 'Erased From the Story']],
  'beach-blobs': [[over('hits', 3), 'Face of the Tournament'], [flop, 'Ate a Lot of Sand']],
  'glass-act': [[flop, 'Sweeping Up the Glass']],
  'high-noon': [[won, 'Fastest Thumb in the West'], [low, 'Drew a Duck Instead']],
  'statue-of-limitations': [[over('hits', 10), 'Posed for Every Photo'], [low, 'Moved, Blames the Wind']],
  'loot-goblins': [[won, 'Left at the Right Time'], [low, 'One Door Too Many']],
  'chalk-dash': [[low, 'Tripped Over a Drawing']],
  'whack-a-pal': [[soloWon, 'Whack of All Trades'], [crewLost, 'Popped Up at a Bad Time']],
  'crowd-control': [[(s) => s.crew && s.stats.coins! >= 4, 'Ate the Evidence'], [crewWon, 'Completely Normal Guest'], [crewLost, 'Danced Too Suspiciously']],
  'slice-of-life': [[low, 'Kept the Bigger Half']],
  'perfect-toast': [[won, 'The Toast of the Town'], [low, 'Toast, Extra Crunchy']],
  'sheep-census': [[won, 'Knows Each Sheep by Name'], [low, 'Fell Asleep Counting']],
  'order-up': [[low, 'Served It on the Floor']],
  'dance-floor': [[flop, 'Did the Robot, Rebooting']],
  'soda-jerk': [[flop, 'Popped Too Early']],
  'tilt-trip': [[low, 'Found Every Single Hole']],
  'fake-news': [[won, 'Wonderful Liar'], [flop, 'Too Honest for the News']],
  'punch-line': [[flop, 'Laughed at Own Joke']],
  'bad-art-gallery': [[won, 'Sold Before It Was Dry'], [flop, 'Hangs by the Toilets']],
  undercover: [[soloWon, 'Nobody Suspected a Thing'], [soloLost, 'Worst Kept Secret'], [crewWon, 'Case Closed'], [crewLost, 'Accused Everybody Else']],
  'on-the-dial': [[flop, 'On the Wrong Wavelength']],
  ballpark: [[flop, 'Right, Give or Take a Mile']],
  'pin-drop': [[won, 'Never Needs a Map'], [low, 'Lost in the Wrong Ocean']],
  'word-bomb': [[flop, 'Speechless, Then Boom']],
  'x-marks': [[flop, 'Fought a Parrot and Lost']],
  'head-hunters': [[low, 'Waved at a Stranger']],
  'bounce-house': [[won, 'Lies Beautifully']],
  'signal-boost': [[low, 'Shouted the Wrong Button']],
  pivot: [[won, 'Professional Sofa Mover'], [flop, 'Sofa Still in the Hallway']],
  'too-many-cooks': [[flop, 'One Cook Too Many']],
  'spelling-bees': [[flop, 'Bee Minus']],
  'garage-banned': [[won, 'World Tour of One Street']],
  'pin-pals': [[crewLost, 'Knocked Over Like a Pro']],
  'health-and-safety': [[low, 'Failed the Safety Check']],
  'part-of-the-furniture': [[crewWon, 'Very Convincing Chair'], [crewLost, 'Unconvincing Lamp']],
  'dish-duty': [[low, 'Leaned the Wrong Way']],
  'pass-it-on': [[(s) => !s.won, 'It Was a Cat at First']],
  'ducks-in-a-row': [[won, 'Duck Parade Leader'], [low, 'Followed by No Ducks']],
  'standing-room-only': [[won, 'Best Seat in the House'], [low, 'Never Got to Sit Down']],
  'on-thin-lines': [[low, 'Drew a Fish by Accident']],
  'pecking-order': [[low, 'The Hens Are Confused']],
  'excess-baggage': [[low, 'Sat on the Suitcase']],
  'sew-fast': [[low, 'Lost the Thread']],
};

/** First, second, middle, last. The last list also goes to a beaten side. */
const CATEGORIES: Record<GameCategory, [string[], string[], string[], string[]]> = {
  action: [
    ['Needs No Stunt Team', 'Coming Soon: the Movie', 'Walks Off in Slow Motion'],
    ['Sidekick of the Year', 'Nearly Had a Movie Deal'],
    ['Action Figure, Half Price', 'Heroic Flailing', 'Dodged Most of It', 'Brave Pose, No Plan', 'Ran Around a Lot'],
    ['Gone Before the Popcorn', 'Exploded Beautifully', 'Needs a Stunt Double', 'Hero on a Day Off'],
  ],
  race: [
    ['Too Fast for the Camera', 'Finished Before the Ads', 'Sent the Others a Postcard'],
    ['Had the Best View of First', 'One Bumper Behind'],
    ['Stopped to Enjoy the View', 'Stuck in Traffic', 'Took a Wrong Turn, Twice', 'Speed Limit Enthusiast'],
    ['Still Out There Somewhere', 'Arriving Any Minute Now', 'Overtaken by a Snail', 'Parked Halfway'],
  ],
  sport: [
    ['Cereal Box Material', 'Victory Lap in Progress', 'Sponsored by Everybody'],
    ['Silver, Still Waving', 'Lifted the Smaller Cup'],
    ['On the Bench, With Snacks', 'Here for the Halftime Show', 'Stretched for an Hour', 'Team Bus Driver'],
    ['Waved at the Ball', 'Blames the Referee', 'Good Sport, Officially', 'Pulled a Shoelace'],
  ],
  reflex: [
    ['Reacts Before It Happens', 'Thumbs of Lightning', 'Catches Flies for Fun'],
    ['Half a Blink Too Late', 'Second-Fastest Thumb'],
    ['Pressed It Eventually', 'Medium-Fast Thumbs', 'Reacts by Letter'],
    ['Reacting Any Second Now', 'Replies Within Five Days', 'Sneezed at the Wrong Time', 'Fast Asleep, Very Fast'],
  ],
  rhythm: [
    ['Beat the Beat', 'Encore Already Booked', 'The Band Works for Them'],
    ['Tambourine, Front Row', 'One Clap Short'],
    ['Claps on Most Beats', 'Plays the Triangle', 'Hums the Chorus Only'],
    ['Dancing to Another Song', 'Jazz, Probably', 'Invented a New Beat', 'Off Beat, on Purpose'],
  ],
  luck: [
    ['Called It Skill', 'Owns a Lucky Sock', 'Found a Field of Clovers'],
    ['Lucky, With Small Print', 'Four-Leaf Clover, Bent'],
    ['Medium Lucky', 'Luck Was Out for Lunch', 'Crossed the Wrong Fingers'],
    ['Walked Under Every Ladder', 'Fortune Cookie Was Empty', 'Lucky on Another Channel', 'Next to the Lucky One'],
  ],
  trivia: [
    ['Shouts at Quiz Shows', 'Teacher’s Pet, Live on Air', 'Quiz Night Legend'],
    ['Knew It, Said It Too Late', 'Second Hand on the Buzzer'],
    ['Was Going to Say That', 'Guessed With Style', 'Knew a Fact Once', 'Half Right, Fully Proud'],
    ['Answered a Nicer Question', 'The Quiz Was Wrong', 'Phoned the Wrong Friend', 'Buzzed to Say Hello'],
  ],
  puzzle: [
    ['Solved It, Then Yawned', 'Read the Manual First', 'Case Solved Before Lunch'],
    ['One Piece Missing', 'Solved It in Pencil'],
    ['Solved a Nearby Puzzle', 'Found All the Corners', 'Working On It'],
    ['Ate a Puzzle Piece', 'Still on Question One', 'Used the Hammer', 'Peeked at the Wrong Page'],
  ],
  words: [
    ['Has the Last Word', 'Word on the Street', 'Swallowed a Dictionary'],
    ['Nearly the Last Word', 'Good Line, Page Two'],
    ['Used Real Words, Mostly', 'Good Line, Wrong Moment', 'Still Typing'],
    ['Autocorrect Did This', 'Lost for Words', 'Invented a Language', 'Needs More Vowels'],
  ],
  drawing: [
    ['Fridge Door Masterpiece', 'Museums Are Calling', 'Signed It Three Times'],
    ['Gift Shop Bestseller', 'Hung Next to the Winner'],
    ['It’s a Horse, Apparently', 'Held the Pen Correctly', 'Stick Figure Specialist'],
    ['Art, Says the Artist', 'Abstract, Let’s Say', 'Drew It on a Trampoline', 'Turn It the Other Way Up'],
  ],
  social: [
    ['Reads Minds for a Living', 'Talk Show Host Material', 'Knows Everybody’s Secrets'],
    ['Good at Gossip', 'Second Opinion'],
    ['Trustworthy, They Say', 'Suspiciously Quiet', 'Nodded at the Right Time'],
    ['Read the Room Upside Down', 'Trusted the Wrong Person', 'Too Honest for This Game', 'Whispered Into the Mic'],
  ],
};

const perGame = Object.entries(GAMES).flatMap(([id, list]) => list.map(([when, ...titles]) => deck(0.7, (s) => s.gameId === id && when(s), ...titles)));
const perCategory = Object.entries(CATEGORIES).flatMap(([c, [first, second, middle, last]]) => {
  const it = (when: When): When => (s) => s.category === c && when(s);
  return [deck(0.5, it(won), ...first), deck(0.6, it((s) => s.second), ...second), deck(0.5, it((s) => s.middle), ...middle), deck(0.5, it(flop), ...last)];
});

/** Most specific first. Everybody ends up in one of the decks at the bottom. */
const DECKS: Deck[] = [
  /* ---- a run that the whole room has noticed */
  deck(0.95, (s) => s.winStreak >= 4, 'Give the Others a Turn', 'Cannot Be Switched Off', 'Somebody Stop This Player', 'This Is Getting Silly', 'Owns the Channel Now'),
  deck(0.95, (s) => s.winStreak === 3, 'Three in a Row, Show-Off', 'Hat Trick, No Rabbit', 'The Winning Trilogy', 'Third Trophy, Full Shelf'),
  deck(0.9, (s) => s.last && s.lastStreak >= 3, 'Loyal to Last Place', 'Holding the Table Up', 'Basement With a View'),
  deck(0.95, (s) => s.lastStreak >= 3, 'The Comeback Is Loading', 'Building Suspense', 'Saving It for the Finale', 'Due a Win Any Day Now', 'Sticking to the Plan', 'Consistent, at Least', 'Long-Running Drama'),
  deck(0.95, (s) => s.second && s.seconds >= 3, 'Second, as Is Tradition', 'Allergic to First Place', 'Silver Medal Collector', 'Professional Runner-Up', 'Runner-Up Royalty'),

  ...perGame,

  /* ---- alone against everybody, and everybody against one */
  deck(0.85, soloWon, 'One-Person Show', 'Party of One', 'Final Boss', 'Played Every Part', 'Outnumbered, Never Worried', 'They Should Have Run', 'The Villain Wins This Time', 'Everybody’s Problem', 'Solo Act, Standing Ovation'),
  deck(0.85, soloLost, 'Outvoted', 'Solo Career on Hold', 'Needs Backup Singers', 'Final Boss, Unfinished', 'One vs. Too Many', 'Villain, Needs Work', 'It Was Unfair Anyway', 'Almost Beat Everybody'),
  /* ---- best and worst of a side */
  deck(0.7, (s) => s.won && !!s.stats.best, 'Carried the Whole Team', 'Did All the Group Work', 'Wants a Team of Clones', 'Team of One, Basically'),
  deck(0.7, (s) => s.won && !!s.stats.worst, 'Carried to Victory', 'Signed the Group Project', 'Along for the Ride', 'Also on the Team'),
  deck(0.7, (s) => s.beaten && !!s.stats.best, 'Needs a New Team', 'Let Down by the Cast', 'Best Player, Wrong Boat', 'Too Good for This Team'),
  deck(0.7, (s) => s.beaten && !!s.stats.worst, 'Double Agent, Apparently', 'MVP for the Other Team', 'Secret Weapon, Too Secret', 'Helped the Wrong Side'),

  /* ---- up and down the table */
  deck(0.6, (s) => !s.last && s.settled && s.climbed >= leap(s), 'Overnight Sensation', 'Breakout Star', 'Rocketed Up the Charts', 'Nobody Saw That Coming', 'Someone Found the Stairs', 'The Underdog Episode', 'Elevator Going Up', 'Do Not Look Down'),
  deck(0.5, (s) => !s.won && s.settled && -s.climbed >= leap(s), 'Took the Fast Way Down', 'Penthouse to Basement', 'Down, but Dramatically', 'Falling Star, Very Bright', 'Slid Down the Charts'),

  /* ---- what the game counted */
  deck(0.7, (s) => s.won && s.lots('falls'), 'Stumbled Into Victory', 'Fell All the Way Up', 'Won It on the Way Down', 'Messy but Magnificent'),
  deck(0.6, (s) => s.lots('falls') && GRAVITY.has(s.gameId), 'Gravity’s Best Friend', 'Frequent Faller', 'Floor Inspector', 'Gravity Works, Confirmed', 'Knows the Floor by Name', 'Sponsored by Gravity', 'Live From the Floor', 'Falls With Style', 'The Ground Says Hello', 'Down Is Also a Direction', 'Up Is Overrated'),
  deck(0.6, (s) => s.lots('falls'), 'Slapstick Legend', 'Does Their Own Stunts', 'Crash Test Celebrity', 'Needs Bubble Wrap', 'The Insurance Says No', 'Ouch, Take Seventeen', 'Professional Oops', 'Famous for the Bloopers'),
  deck(0.6, (s) => s.won && s.none('falls'), 'Flawless and a Bit Smug', 'Did Not Spill a Drop', 'Untouchable'),
  deck(0.6, (s) => s.last && s.none('falls'), 'Last, but Upright', 'Safe, Sound and Last'),
  deck(0.5, (s) => !s.won && s.none('falls'), 'Safety First, Win Later', 'Tiptoed Through It'),
  deck(0.7, (s) => s.won && s.lots('hits'), 'Won by Being a Nuisance', 'Bulldozed the Podium', 'Kindness Was Not the Plan'),
  deck(0.7, (s) => s.last && s.lots('hits'), 'All Action, No Points', 'Fought Everyone, Beat None', 'Chose Chaos, Got Last', 'Only Here to Cause Trouble'),
  deck(0.6, (s) => s.lots('hits'), 'Started It', 'Causes Scenes', 'Chaos Department', 'Sorry, Not Sorry', 'Walking Trouble', 'No Personal Space', 'Friendly Fire, Allegedly', 'Wanted on Nine Channels', 'Bumper Car Energy', 'Hugs Far Too Hard', 'Runs on Pure Chaos', 'Bumped Into Everyone Twice'),
  deck(0.6, (s) => s.won && s.none('hits'), 'Nicest Winner on TV', 'Won With Good Manners'),
  deck(0.5, (s) => !s.won && s.none('hits'), 'Wouldn’t Hurt a Fly', 'Entirely Harmless'),
  deck(0.6, (s) => s.lots('coins'), 'Mostly Here for the Loot', 'Walks Away Jingling', 'Shiny Things Specialist', 'Could Buy the Channel', 'Pockets Full of Prizes', 'Vacuum Cleaner of Loot'),
  deck(0.6, (s) => !s.won && s.none('coins'), 'Just Window Shopping', 'Money Can Wait', 'Left With Empty Pockets'),
  deck(0.65, (s) => s.lots('votes'), 'Crowd Pleaser', 'People’s Choice', 'Bribed the Audience', 'Voted Most Votable', 'Fan Club President', 'Audience in Their Pocket'),
  deck(0.65, (s) => !s.won && s.none('votes'), 'The Crowd Went Mild', 'Critics Were Confused', 'Ahead of Their Time', 'Popular on Another Planet', 'An Acquired Taste'),
  deck(0.6, (s) => !s.last && KNOWING.has(s.category) && s.lots('correct'), 'Knows Too Much', 'Walking Answer Sheet', 'Has Read the Internet', 'Suspiciously Well-Read', 'Listened at School'),
  deck(0.65, (s) => !s.won && KNOWING.has(s.category) && s.none('correct'), 'Right in Another Quiz', 'Original Answers Only', 'Wrong With Confidence', 'Technically an Answer'),

  /* ---- twice is a start */
  deck(0.6, (s) => s.winStreak === 2, 'The Sequel Was Better', 'Back-to-Back Blockbuster', 'Repeat Offender', 'On a Roll, With Butter', 'Twice Is Not Luck', 'Oops, Won Again', 'Double Feature'),
  deck(0.6, (s) => s.lastStreak === 2, 'The Sequel Also Flopped', 'Rerun Nobody Asked For', 'Same Result, New Excuse', 'Flop, Part Two', 'Twice as Unlucky'),
  deck(0.6, (s) => s.second && s.seconds === 2, 'Second Helping', 'Second Again, Suspicious', 'Silver, Part Two', 'Nearly Won Twice'),

  /* ---- sides */
  deck(0.6, crewWon, 'Strength in Numbers', 'Part of the Angry Mob', 'Ganged Up Politely', 'Brave in a Big Group', 'Hero Number Three', 'Stood Near the Hero', 'Majority Rules', 'It Took All of Us'),
  deck(0.6, crewLost, 'Beaten by One Person', 'We Had Them Surrounded', 'Hid Behind the Others', 'Outnumbered Them and Lost', 'Every Hero for Themselves', 'Bring More Friends', 'Ran in the Wrong Direction', 'Not Enough of Us'),
  deck(0.7, (s) => s.won && s.sides && !s.solo, 'Plays Well With Others', 'Shares the Trophy, Badly', 'Claims All the Credit', 'Picked the Right Team', 'High-Five Supplier', 'Part-Time Hero', 'Teammates for Now', 'Started the Group Hug', 'Carried the Water Bottles', 'Group Project, Top Marks', 'Team Photo, Front Row', 'Won by Association', 'Co-Star of the Evening', 'Team Mascot'),
  deck(0.75, (s) => s.beaten && !s.solo, 'Blames the Team', 'High-Fived Too Early', 'Good Team, Bad Weather', 'The Band Is Splitting Up', 'Wrong Team, Right Spirit', 'Group Project Survivor', 'Asking to Switch Teams', 'Lost, but Together', 'Great on Paper', 'Whose Idea Was This Team', 'Said We Needed a Plan', 'Suspects Foul Play', 'There Is No I in Oops', 'Sank With the Ship', 'Losing Side, Best Side'),
  /* ---- all in it together, but somebody did more of it */
  deck(0.6, (s) => s.mode === 'coop' && s.won, 'Carried the Whole Show', 'Did Everyone’s Homework', 'Employee of the Month'),
  deck(0.5, (s) => s.mode === 'coop' && !s.won && !s.draw, 'Supervised', 'Moral Support', 'Teamwork, Technically', 'Cheered From Very Close', 'Helped, Allegedly', 'Held the Door'),

  ...perCategory,

  /* ---- the exact place */
  deck(0.45, (s) => s.middle && s.place === 3, 'Bronze Is Basically Gold', 'Third Wheel, Still Rolling', 'Podium, Just About', 'Made the Podium Photo', 'Bronze and Very Proud'),
  deck(0.35, (s) => s.middle && s.place === 4, 'Chocolate Medal Winner', 'Fourth, With Feeling', 'Just Off the Podium', 'Robbed of a Medal'),
  deck(0.45, (s) => s.middle && s.total > 4 && s.place === s.total - 1, 'Not Last, Which Counts', 'Beat Somebody, at Least', 'Last Place Can Wait', 'Saved by One Person', 'Escaped Last Place'),

  /* ---- and for everybody else */
  deck(1, (s) => s.draw,
    'To Be Continued', 'Equal Billing', 'Agree to Disagree', 'Too Close for TV', 'Perfectly Balanced', 'Tied and Tested', 'Photo Finish, Blurry Photo', 'Winner Pending', 'Owns Half a Trophy', 'Cliffhanger Ending',
    'Shares Nicely', 'Needs a Tiebreaker', 'Same Again, Please', 'Unfinished Business', 'Rewind and Try Again', 'Everybody’s Winner'),
  deck(1, won,
    'Star of the Show', 'Main Character', 'Prime Time Legend', 'Illegally Good', 'Steals Every Scene', 'Name in Lights', 'Five Stars, Would Rewatch', 'Will Mention This Daily', 'Already Told Everyone', 'Has Been Training All Week',
    'Asking for a Statue', 'Too Good for Daytime TV', 'Would Like to Thank Nobody', 'Speech Is Far Too Long', 'Autographs After the Show', 'Humble, Obviously', 'Applauding Themselves', 'Suspiciously Good at This',
    'Check for Cheat Codes', 'Did It Half Asleep', 'Made It Look Rehearsed', 'Nailed It in One Take', 'Spoiler: Wins', 'Ratings Through the Roof', 'Please Let Others Win', 'The One on the Poster', 'Cathy’s New Best Friend',
    'Reason We Have Reruns', 'Has Their Own Theme Song', 'Soon on a T-Shirt', 'Legend, Apparently', 'Big Deal Around Here', 'Confetti Magnet', 'Interrupts the News', 'Available on All Channels', 'Unbearable Until Tomorrow'),
  deck(1, (s) => s.second,
    'Best Supporting Role', 'Nearly Famous', 'Winner, Minus the Winning', 'Robbed on Live Television', 'One Step From Confetti', 'Silver Is the New Gold', 'Had the Speech Ready', 'Clapping Very Politely', 'Second Fiddle, First Class',
    'Big Name, Smaller Font', 'Star of the Spin-Off', 'Would Have Won on Radio', 'Just Happy to Be Nominated', 'The Other Famous One', 'Smiling Through It', 'Polite Round of Applause', 'Deserves a Recount', 'Wants to See the Replay',
    'Warming Up the Throne', 'So Close It Hurts', 'Almost on the Poster', 'Best of the Rest', 'Beaten, but Glamorously'),
  deck(1, (s) => s.last,
    'Best Supporting Disaster', 'Technical Difficulties', 'Blames the Wi-Fi', 'Blames the Controller', 'Too Polite to Win', 'Gave Everyone a Head Start', 'First, if You Flip the TV', 'First From the Back', 'Winner in Reverse', 'Letting Others Shine',
    'Fashionably Late', 'Thought It Was a Rehearsal', 'Gloriously Last', 'Last, but Loudest', 'Legendary Flop', 'Highlights Not Available', 'We Do Not Talk About It', 'Audience Wants a Refund', 'Owes Cathy an Apology', 'Critics Left Early',
    'Two Stars, Both for Effort', 'Deserves a Cookie', 'Underdog of the Day', 'The Scoreboard Is Lying', 'Nowhere to Go but Up', 'Next Round’s Winner', 'Heroically Unsuccessful', 'Came for Fun, Not Points', 'Points Are Overrated',
    'Allergic to Points', 'Zero Regrets', 'Stunning Lack of Points', 'Fell Asleep in Act One', 'Exit, Stage Left', 'Trapdoor Tester', 'Needs New Batteries', 'Try Turning It Off and On', 'Autopilot Was On', 'Playing a Different Game',
    'This Is Fine', 'Big Fan of the Winner', 'Taught Them All They Know', 'Phone Was Upside Down', 'Just Warming Up', 'Blooper of the Week', 'Please Stand By'),
  // Only what is safe to say about anybody who has not won. The biggest deck: with eight players, five of them end up here every round.
  deck(1, (s) => !s.won,
    'Beloved Side Character', 'Reliable Extra', 'Third Extra on the Left', 'Extra With Big Dreams', 'Background Legend', 'Walked Through the Shot', 'Waved at the Camera', 'Best Use of a Sofa', 'Here for the Snacks', 'Snack Break Champion',
    'Thought It Was the Lobby', 'Was Told to Act Natural', 'Holding the Microphone', 'Read the Wrong Script', 'Still Reading the Rules', 'Improvised the Whole Thing', 'Forgot Which One They Were', 'Followed the Wrong Player',
    'Looked Down, Missed It', 'Two Buttons, Many Feelings', 'Pressed All the Buttons', 'Mentioned in the Credits', 'Spelled Wrong in Credits', 'Perfectly Fine, Thanks', 'Did a Thing, Went Okay', 'Not Bad, Not on the Poster',
    'Technically Participated', 'Showed Up, Which Is Nice', 'A Performance, Certainly', 'Cut for Time', 'Deleted Scene', 'Local Legend, Very Local', 'Famous Two Streets Away', 'Famous to the Dog', 'Grandma Voted Twice',
    'The Cat Was Not Impressed', 'Got Away With It', 'Innocent Bystander', 'Friend of the Show', 'Met the Star Once', 'Not Ready for the Close-Up', 'Waiting for the Good Part', 'Went Off Script', 'Winged It', 'Medium, With Extra Cheese',
    'Exactly Enough Effort', 'Energy Saving Mode', 'On Standby', 'Buffering', 'Loading, Please Wait', 'Low Battery, High Hopes', 'One Bar of Signal', 'Bad Reception, Good Heart', 'Slightly Out of Focus', 'Wandered In From Next Door',
    'Looking for the Bathroom', 'A Solid Shrug', 'Good Effort, Wrong Channel', 'Tuned In Slightly Late', 'Emotional Support Player', 'Took the Scenic Route', 'Had a Plan, Lost It', 'Also Starring', 'And Many Others',
    'Booked for the Wrong Show', 'Thought It Was Karaoke', 'Nearly Did Something', 'Subplot', 'Comic Relief', 'Filler Episode', 'Here for the T-Shirt', 'Casual Viewer', 'Nice Try, Nicer Person', 'Strategy: Unclear', 'Not Taking Questions',
    'Pretended It Was Planned', 'Meant to Do That', 'Sat on the Remote', 'Was Muted the Whole Time', 'Airs After Midnight', 'Applause Sign Operator', 'Warm-Up Act', 'Guest Star, No Lines', 'Tree Number Two', 'Back Half of the Horse',
    'Voice of the Microwave', 'Meanwhile, Elsewhere', 'Side Quest Completed', 'Tutorial Not Finished', 'Left the Oven On', 'Thinking About Lunch', 'Distracted by a Bird', 'Was Winning in Their Head', 'Had a Good Middle Bit',
    'Strong Start, Then Soup', 'Nothing Broke, Well Done', 'Kept the Seat Warm', 'Good in the Trailer', 'Better in the Book', 'Terms and Conditions Apply', 'Batteries Not Included', 'As Seen on TV', 'Sold Separately', 'May Contain Nuts',
    'Do Not Adjust Your Set', 'Some Assembly Required', 'Free With Every Cereal', 'Now With Extra Effort', 'Three and a Half Stars', 'Seven Out of Ten', 'Renewed, Surprisingly'),
];

/* ------------------------------------------------------------------ who gets which */

export const ALL_TITLES: readonly string[] = DECKS.flatMap((d) => d.titles);

/** "Blames the Wi-Fi" and "Blames the Team" are both fine, but not next to each other. */
const opening = (title: string) => title.split(/[ ,:]/, 1)[0]!.toLowerCase();

/**
 * The most precise deck that fits usually wins, with some luck so that equal facts lead to different titles. `used` holds the titles
 * of this party, the latest at the end: nothing comes back while there is something new to say, and then the oldest first, so two
 * players never share a title in one round.
 */
export function roundTitle(f: TitleFacts, rng: Rng, used: Set<string>): string {
  const seen = look(f, used.size >= f.total), decks = DECKS.filter((d) => d.when(seen)), round = [...used].slice(-7), said = new Set(round.map(opening));
  // The third person on the floor is no news: a deck that has had its say this round gets quieter.
  const odds = (d: Deck) => (d.odds < 1 ? d.odds * 0.35 ** round.filter((t) => d.titles.includes(t)).length : 1);
  const give = (title: string) => { used.delete(title); used.add(title); return title; };
  const fresh = (d: Deck) => { const left = d.titles.filter((t) => !used.has(t)), other = left.filter((t) => !said.has(opening(t))); return other.length ? other : left; };
  for (const d of decks) { const list = fresh(d); if (list.length && rng.chance(odds(d))) return give(rng.pick(list)); }
  for (const d of decks) { const list = fresh(d); if (list.length) return give(rng.pick(list)); } // unlucky with every deck, or only the precise ones have something left
  const fits = new Set(decks.flatMap((d) => d.titles)), old = [...used].filter((t) => fits.has(t) && !round.includes(t));
  return give(rng.pick(old.slice(0, Math.ceil(old.length / 3))));
}
