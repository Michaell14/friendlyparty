/**
 * The English dictionary behind Word Bomb. Server only: the word list weighs 3.4 MB.
 *
 * The list is kept as the one flat JSON text it is shipped as and searched in place. Parsed into 275,000 little strings
 * and put in a Set it would cost several times the memory, on a server that is meant to run in the smallest box money can rent.
 */
import text from 'an-array-of-english-words/index.json?raw';
import type { Rng } from '@/shared/rng';
import { isUnclean } from './family';

/** Everyday words the list is too old or too strict for. People will type them and be right. */
const ALSO = new Set(
  ('selfie selfies emoji emojis sudoku wifi goosebumps dragonfruit livestream livestreams cosplay cosplayer photobomb smartwatch smartwatches kombucha matcha bitcoin unfollow retweet touchscreen facepalm bromance yolo lol ' +
    'supervillain supervillains bluetooth autocorrect timelapse crowdfunding paywall doomscroll doomscrolling monday mondays tuesday tuesdays wednesday wednesdays thursday thursdays friday fridays saturday saturdays sunday sundays ' +
    'january february april june july september october november december christmas halloween easter').split(' '),
);

/** Lower case, letters only, accents folded: "Café!" → "cafe". Compare and store used words in this form. */
export const normalizeWord = (w: string): string => w.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, '');

/** Binary search over the text: jump to the middle, walk back to the start of the word there, compare, halve. */
function listed(w: string): boolean {
  let lo = 0, hi = text.lastIndexOf('"');
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    // Every word is followed by '",' (or '"]'), so the last '["' or ',"' before mid opens the word around it.
    const open = Math.max(text.lastIndexOf(',', mid), 0) + 1, close = text.indexOf('"', open + 1), word = text.slice(open + 1, close);
    if (word === w) return true;
    if (word < w) lo = close + 1; else hi = open - 1;
  }
  return false;
}

/** Is this an English word (any case, accents ignored)? Slurs are not accepted, whatever the lexicographers say. */
export function isWord(w: string): boolean {
  const n = normalizeWord(w);
  if (n.length < 2 || n.length > 28 || w.trim().split(/\s+/).length > 1) return false;
  return (ALSO.has(n) || listed(n)) && !isUnclean(n, false);
}

/* ------------------------------------------------------------------ everyday words */

/** Curated: what a normal person would come up with under pressure. Grouped by how they are inflected. */
const NOUNS = `
ability accent accident account actor address adult adventure advert advice affair agency agent agreement airport alarm album alien alley alligator alphabet ambulance
anchor angel anger angle animal ankle answer ant antelope antenna anthem apartment ape apple apricot apron aquarium arch archer architect area argument armchair armour
army arrow art article artist ash assistant astronaut athlete atlas atmosphere atom attack attic audience aunt author autumn avalanche avenue avocado award axe baby back
backpack bacon badge badger bag bagel baker bakery balcony ball ballet balloon banana band bandage bandit banjo bank banker banner bar barbecue barber bargain barn barrel
basement basket basketball bat bath bathroom battery battle bay beach bead beak bean bear beard beast beaver bed bedroom bee beef beetle beginner bell belly belt bench
berry bicycle bike bill bin bird birthday biscuit bishop bit blade blanket blender blizzard block blood blossom blouse blueberry board boat body bomb bone bonfire bonus
book bookshelf boot border boss bottle bottom boulder bow bowl box boxer boy bracelet brain brake branch brass brave bread breakfast breath breeze brick bride bridge
briefcase broccoli broom brother brush bubble bucket buckle budget buffalo buffet bug builder building bulb bull bullet bun bunny burger burglar burrito bus bush business
butcher butler butter butterfly button buzzer cab cabbage cabin cabinet cable cactus cafe cage cake calculator calendar calf camel camera camp campfire can canal canary
candle candy cannon canoe canteen canvas canyon cap cape capital captain car caramel caravan carbon card cardboard career cargo carnival carpenter carpet carriage carrot
cart cartoon case cash casino cassette castle cat catalogue caterpillar cathedral cattle cauliflower cave ceiling celebrity celery cell cellar cello cement centre century
cereal ceremony certificate chain chair chalk challenge chameleon champion chance channel chapter character charity charm chart chauffeur cheek cheese cheetah chef
chemist cherry chess chest chestnut chicken chief child chimney chimpanzee chin chip chocolate choice choir church cinema cinnamon circle circuit circus citizen city clam
clarinet class classroom claw clay cleaner clerk cliff climate clock closet cloth cloud clown club clue coach coal coast coat cobra cobweb coconut code coffee coffin coin
cola collar collection college colony colour column comb comedian comedy comet comfort comic committee community companion company compass competition computer concert
concrete condition cone confetti conversation cookie copper corn corner corridor costume cottage cotton couch cough council counter country couple courage course court
cousin cover cow cowboy coyote crab cracker cradle crane crater crayon cream creature credit crew cricket crime crisis critic crocodile crop crossroad crow crowd crown
crumb crust crystal cub cube cuckoo cucumber culture cup cupboard cupcake cure curry curtain curve cushion custard custom customer cyclone cylinder dad daisy damage
dancer danger data date daughter dawn day deal death debate debt decade decision deck decoration deer defence degree delay delight delivery demon dentist department depth
desert design desk dessert destination detail detective device devil diagram diamond diary dice dictionary diet difference dimple dinner dinosaur diploma direction dirt
disaster disc disco discount discovery disease disguise dish distance ditch diver dock doctor document dog doll dollar dolphin donkey donut door doorbell dose dot dough
doughnut dove dragon dragonfly drama drawer drawing dream dress driver drop drum drummer duck duckling dude dumpling dungeon dust duty dwarf eagle ear earring earth
earthquake east echo eclipse edge editor education effect effort egg elbow election electrician electricity elephant elevator elf emergency emotion empire employee enemy
energy engine engineer entrance envelope environment episode eraser error eruption escalator evening event evidence evil exam example excuse exercise exit expert explorer
explosion eye eyebrow face fact factory failure fair fairy faith falcon fame family fan fang farm farmer fashion father fault favour feather feature fee feeling fence
fern ferry festival fever fiddle field fig figure file film final finger finish fire fireman fireplace firework fish fisherman fist flag flame flamingo flash flavour flea
flood floor florist flour flower flu fluid flute fly foam focus fog folder food foot football footprint force forecast forehead forest fork form fort fortune fossil
fountain fox fraction frame freedom freezer friend friendship fright fringe frog front frost fruit fuel fun function funeral fur furniture future gadget galaxy gallery
gallon game gang gap garage garbage garden garlic gas gate gazelle gear gem general generation genie genius gentleman germ ghost giant gift ginger giraffe girl glacier
glass glider globe glove glue goal goat goblin god gold goldfish golf goose gorilla gossip government governor grade grain grandfather grandmother grape grapefruit graph
grass grasshopper gravity gravy greenhouse grin grip grocery ground group guard guess guest guide guitar gum gym habit hail hair haircut hairdresser half hall hallway ham
hamburger hammer hammock hamster hand handbag handkerchief handle hanger harbour hare harmony harp harvest hat hatch hawk hay head headache headline headphone health
heart heat heater heaven hedge hedgehog heel height helicopter helmet help hen herb herd hermit hero hill hint hip hippo history hive hobby hockey hole holiday honey
honeymoon hood hoof hook horizon horn horse hose hospital hostage hotel hour house hug human humour hurricane husband hut ice iceberg icicle idea idiot igloo illness
illusion image imagination impact inch income industry infant injury ink insect inside inspector instrument insurance interest internet interview invention inventor
invitation iron island item ivory ivy jacket jaguar jail jam janitor jar jaw jazz jeep jelly jellyfish jet jewel jewellery job jockey joke joker journal journalist
journey joy judge juggler juice jungle jury justice kangaroo karaoke karate kayak kebab kettle key keyboard kid kidney king kingdom kiosk kiss kit kitchen kite kitten
kiwi knee knife knight knob knot knowledge koala label laboratory labour lace ladder lady ladybird lagoon lake lamb lamp land landlord landscape language lantern lap
laptop laser laugh laughter laundry lava law lawn lawyer layer leader leaf league leather lecture leg legend lemon lemonade length lentil leopard lesson letter lettuce
library licence lid lie life lifeguard light lighthouse lightning lily limb lime limit limousine line lion lip lipstick liquid list litre litter liver lizard llama loaf
lobster lock locker locomotive log lollipop lorry loser loss lotion lottery lounge love lover luck luggage lumber lunch lung luxury machine magazine maggot magic magician
magnet maid mail mall mammal mammoth man manager mango mansion map maple marathon marble margin market marmalade marriage mask massage master mat match material
mathematics matter mattress mayor maze meadow meal measure meat meatball mechanic medal medicine melody melon member memory menu mermaid message metal meteor meter method
microphone microscope microwave middle midnight mile milk milkshake mill million millionaire mind mine miner mineral minister minute miracle mirror mission mist mistake
mixture moat model mole moment money monk monkey monster month monument mood moon moose morning mosquito moss moth mother motor motorbike motorway mountain mouse
moustache mouth movement movie mud muffin mug mule mummy muscle museum mushroom music musician mustard mystery myth nail name nap napkin nation nature navy neck necklace
needle neighbour neighbourhood nephew nerve nest net network newspaper niece night nightmare ninja noise noodle noon north nose note notebook nothing notice novel number
nurse nut oak oar oasis object ocean octopus offer office officer oil olive omelette onion opera opinion opponent opportunity option orange orbit orchestra orchid order
organ ornament orphan ostrich otter outfit outside oval oven owl owner oxygen oyster pack package pad paddle page pain paint painter painting pair pajama palace palm pan
pancake panda panic panther pants paper parachute parade paradise paragraph parcel parent park parrot parsley part partner party passenger passport password pasta paste
pastry patch path patient pattern pavement paw pay payment pea peace peach peacock peak peanut pear pearl pebble pedal pedestrian peel pelican pen penalty pencil penguin
pensioner people pepper perfume period permission person pest pet petal petrol phone photo photograph photographer phrase piano pickle picnic picture pie piece pig pigeon
pile pill pillow pilot pin pineapple pink pint pipe pirate pistachio pit pizza place plague plan plane planet plank plant plaster plastic plate platform player playground
pleasure plot plug plum plumber pocket poem poet poetry point poison poker police policeman policy polish politeness pollution pond pony pool popcorn porcupine porridge
port porter portion portrait position possibility post poster postman pot potato potion pottery pound powder power prawn prayer present president pressure pretzel price
pride priest prince princess principal print printer prison prisoner prize problem process product profession professor profit program programme project promise proof
property protection protest pub pudding puddle puffin pumpkin punch punishment pupil puppet puppy purpose purse puzzle pyramid python quality quarrel quarter queen quest
question queue quilt quiz quote rabbit raccoon race racket radar radiator radio radish raft rag railway rain rainbow raincoat raisin ram range rash raspberry rat
rattlesnake raven ray razor reaction reader reason receipt recipe record rectangle referee reflection refrigerator region regret reindeer relationship relative relief
religion remark remedy remote rent repair reply report reporter republic request rescue research reserve respect response responsibility rest restaurant result reward
rhinoceros rhythm rib ribbon rice riddle ride rider ring river road roast robber robbery robin robot rock rocket rod role roll romance roof room rooster root rope rose
routine row rubber rubbish rug rugby ruin rule ruler rumour runner sack saddle safari safety sail sailor saint salad salary sale salmon salon salt sand sandal sandcastle
sandwich satellite sauce saucepan sausage saw saxophone scale scandal scar scarecrow scarf scene scent schedule scheme school science scientist scissors scooter score
scorpion scout screen screw screwdriver script sculpture sea seagull seal search season seat secret secretary section security seed seesaw selection semester senator
sense sentence sergeant series sermon servant service session shack shade shadow shame shampoo shape share shark shed sheep sheet shelf shell shelter shepherd sheriff
shield shift shin ship shirt shoe shoelace shop shore shoulder shovel show shower shrimp sibling side siege sign signal signature silence silk silver singer sink siren
sister situation size skateboard skeleton sketch ski skill skin skirt skull skunk sky skyscraper sleeve slice slide slipper slope sloth smell smile smoke smoothie snack
snail snake sneeze snow snowball snowboard snowflake snowman soap soccer society sock sofa software soil soldier solution son song sorrow soul sound soup source south soy
space spaceship spade spaghetti spark sparrow speaker spear species speech speed spell sphere sphinx spice spider spike spinach spine spirit spoon sport spot spray spring
spy square squash squid squirrel stable stadium staff stage stain staircase stairs stamp stand star starfish start state statement station statue steak steam steel stem
step stereo stew stick sticker stomach stone stool stop store stork storm story stove stranger straw strawberry stream street strength stress string stripe student studio
stuff style subject submarine substance suburb subway success sugar suggestion suit suitcase sultan summer summit sun sunflower sunglasses sunlight sunrise sunset
sunshine supermarket supper supply support surface surgeon surgery surname surprise survey survivor suspect swamp swan sweater sweatshirt sweet swimmer swing switch sword
syllable symbol symptom syrup system table tablet tadpole tail tailor talent tambourine tank tap tape target tart task taste tattoo tax taxi tea teacher team teapot tear
technique technology teddy teenager telephone telescope television temper temperature temple tennis tent tentacle term terrace territory terror test text textbook texture
thanks theatre theme theory therapist therapy thief thigh thing thought thread threat throat throne thumb thunder thunderstorm ticket tide tie tiger tile timber time tin
tip tissue title toad toast toaster toe toilet tomato tomb tongue tool tooth toothbrush toothpaste top topic torch tornado tortoise total toucan touch tour tourist
tournament towel tower town toy track tractor trade tradition traffic tragedy trail trailer train trainer training traitor tram trampoline transport trap trapdoor trash
traveller tray treasure treat treatment tree trend trial triangle tribe trick trip triumph trolley trombone troop trophy trouble trousers trout truck trumpet trunk trust
truth tube tulip tuna tunnel turban turkey turnip turtle tutor tuxedo tweezers twig twin twist type tyre umbrella uncle underwear unicorn uniform union universe
university vacation vaccine vacuum valentine valley value vampire van vanilla variety vase vegetable vehicle veil vein velvet verb verse vest vet victim victory video
view village villain vine vinegar violence violin virus vision visitor vitamin voice volcano volleyball volume volunteer vote voyage vulture waffle wage wagon waist
waiter waitress walker wall wallet walnut walrus waltz wand war wardrobe warehouse warning warrior wasp watch water waterfall watermelon wave wax wealth weapon weather
web wedding weed week weekend weight west wetsuit whale wheat wheel wheelbarrow wheelchair whip whisker whisper whistle widow width wife wig wilderness wildlife wind
windmill window windscreen wine wing winner winter wire wisdom wish witch witness wizard wolf woman wonder wood wool word work worker workshop world worm worry wound
wreck wrestler wrinkle wrist writer yacht yard yawn year yeast yeti yoga yogurt yolk youth zebra zipper zombie zone zoo zookeeper`;
const VERBS = `
accept accuse achieve act adapt add admire admit adopt advise afford agree aim allow amaze amuse announce annoy appear applaud apply approach approve argue arrange arrest
arrive ask assemble assist assume attach attempt attend attract avoid babble backfire bake balance bang bark bathe beg behave believe belong bless blink boast boil bolt
bombard borrow bother bounce breathe bribe broadcast bruise bubble bump burn burp bury buzz calculate call calm cancel capture care carry carve cause celebrate change
charge chase chat cheat check cheer chew chop chuckle claim clap clean clear click climb cling close coach collapse collect combine come command communicate compare
compete complain complete concentrate confess confuse connect consider construct contain continue contribute control convince cook copy correct count crack crash crawl
create creep cross cruise crumble crunch crush cry cuddle cure curl cycle damage dance dare deal decide declare decorate defeat defend delay delete deliver demand
demolish deny depend describe deserve design destroy detect develop dig dine dip disagree disappear disappoint discover discuss disguise dislike distract disturb dive
divide donate doubt drag dream dribble drift drill drink drive drop drown dump dye earn eat educate elect embarrass employ encourage end enjoy enter entertain escape
establish estimate evaporate examine excite excuse exercise exist expand expect experiment explain explode explore export express extend face fade fail faint fall fasten
fear feed feel fetch fight fill fix flap flash flatten flee flip float flop flow fold follow fool forbid forget forgive found freeze frighten frown fry fumble gain gallop
gamble gargle gather gaze giggle give glance glare glide glow go gobble grab greet grind groan grow growl grumble grunt guarantee guard guess guide gulp hammer hand
handle hang happen harm hate haunt have heal hear hesitate hibernate hide hire hit hold hop hope hover howl hug hum hunt hurry hurt hypnotise identify ignore imagine
imitate impress improve include increase inflate inform inject injure insist inspect inspire instruct insult intend interrupt introduce invade invent invest invite
irritate itch jog join joke judge juggle jump keep kick kidnap kiss kneel knit knock know land last laugh launch lead lean leap learn leave lend lick lie lift like limp
link listen live load locate lock look lose love lower make manage march mark marry match matter mean measure meditate meet melt memorise mend mention mess mix moan
moisturise mop move mow multiply mumble munch murmur nail nap need negotiate nibble nod notice obey observe obtain occur offend offer open operate order organise overtake
owe own pack paddle paint panic park pass paste pat pause pay peck pedal peel peep perform permit persuade photograph pick pinch place plan plant play plead please plunge
point poke polish pop pose possess post pour practise praise pray predict prefer prepare present press pretend prevent print proceed produce program promise pronounce
propose protect protest prove provide publish pull pump punch punish purchase push put question quit race rain raise rattle reach react read realise receive recognise
recommend record recover recycle reduce refer reflect refuse regret reject relax release rely remain remember remind remove repair repeat replace reply report represent
request require rescue resist respond rest retire return reveal reverse rewind rhyme ride ring rinse rise risk roar rob roll rot rub ruin rule run rush sail satisfy save
say scare scatter scold scoop scrape scratch scream scribble scrub search see seem select sell send separate serve settle shake share sharpen shave shift shine shiver
shock shoot shop shout shovel show shrink shrug shuffle shut sigh sing sink sit ski skip slam slap sleep slide slip slurp smash smell smile smirk snap snatch sneak sneeze
sniff snooze snore snort soak solve sort spark sparkle speak spell spend spill spin splash split spoil spray spread sprinkle sprint squash squeak squeal squeeze squirt
stamp stand stare start startle steal steer step stick sting stink stir stomp stop store strap stretch strike stroke struggle study stumble submit subtract succeed suffer
suggest supply support suppose surf surprise surrender surround survive suspend swallow swap sway swear sweat sweep swell swim swing switch tackle take talk tame tango
tap taste teach tease telephone tell tempt terrify thank think threaten throw tickle tidy tie tiptoe toast toss touch tour train transform translate trap travel treat
tremble trick trip trot trust try tumble tune turn twirl twist type understand undress unfold unite unlock unpack untie upset urge use vanish vibrate visit volunteer vote
wade wag wait wake walk wander want warm warn wash waste watch water wave weave weigh welcome whine whip whirl whisper whistle win wink wipe wish wobble wonder work worry
wrap wreck wrestle wriggle write yawn yell yodel zigzag zoom`;
const ADJECTIVES = `
able angry anxious awful awkward bad bald beautiful big bitter black blank blind blue blunt bold bored boring bossy bouncy brave brief bright brilliant broad broken brown
bumpy busy calm careful careless cautious charming cheap cheeky cheerful chilly chubby classy clean clear clever clumsy cold colourful comfortable common complete
complicated confident confused cool correct cosy crazy creamy creative creepy crispy crooked cruel crunchy curious curly cute damp dangerous dark dead deaf dear deep
delicate delicious delightful desperate difficult dirty dizzy double dramatic dreadful dry dull dusty eager early easy electric elegant embarrassed empty enormous
enthusiastic equal evil exact excellent excited exciting exotic expensive extra extreme fabulous fair faithful fake famous fancy fantastic fast fat favourite fierce fine
firm flat fluffy fond foolish foreign forgetful fragile free frequent fresh friendly frozen full funny furious fuzzy generous gentle genuine giant gigantic glad glamorous
gloomy glorious golden good gorgeous grand grateful great greedy green grey grim grubby grumpy guilty hairy handsome handy happy hard harmless healthy heavy helpful
helpless hidden high hollow honest hopeful hopeless horrible hot huge humble hungry icy ideal identical illegal imaginary immediate immense important impossible
impressive incredible independent innocent intelligent interesting invisible itchy jealous jolly juicy keen kind large late lazy legal light likely lively local lonely
long loose loud lovely loyal lucky mad magical magnificent marvellous massive mature mean medium merry messy mild miserable missing modern modest moody muddy mysterious
narrow nasty natural naughty neat nervous new nice noble noisy normal nosy obedient obvious odd official old open ordinary original outrageous pale patient peaceful
peculiar perfect plain playful pleasant plump poisonous polite poor popular positive powerful precious pretty private professional proper proud public purple puzzled
quick quiet rapid rare raw ready real reasonable recent red regular relaxed reliable remarkable responsible rich ridiculous ripe romantic rotten rough round royal rude
rusty sad safe salty sandy scary selfish sensible sensitive separate serious severe shaggy shallow sharp shiny short shy sick silent silly similar simple sincere skinny
sleepy slim slippery slow small smart smelly smooth sneaky soft solid sour special spicy spiky spooky spotty stale steady steep sticky stiff strange strict strong
stubborn stupid successful sudden sunny super superb sure suspicious sweet swift talented tall tame tasty tender tense terrible terrific thick thin thirsty thoughtful
tidy tight tiny tired tough tremendous tropical true typical ugly unable unexpected unfair unfortunate unique unusual upset urgent useful useless usual vague vain
valuable various vast violent vivid warm weak wealthy weird wet white whole wicked wide wild windy wise wonderful wooden worthy wrong yellow young yummy`;
const OTHERS = `
abbreviation about above abroad accidentally accommodation accomplish achievement acrobat across activity adjective admiration advantage advertisement after afternoon
again against ago ahead alive all almost alone along alphabetical already also although always am ambition among amusement an ancestor ancient and anniversary
announcement another antique any anybody anyone anything anywhere apart apologise apology appearance appetite appointment archaeology are arithmetic around arrival as
asleep assembly assignment astronomy at attention attitude attraction august autograph automatic awake awareness away background backstage backwards backyard ballerina
barefoot battlefield be beanbag because bedtime beehive been before began begin beginning begun behaviour behind being below beneath beside best better between beyond
billionaire binoculars biography birthplace bitten blackboard blackout blew blown blueprint bodyguard bookshop boomerang both bought bowling brainstorm breakdown
breathtaking bring broomstick brought brownie built bulldozer but butterscotch by bye came campsite candlelight cannot captivity cardigan carefree carousel catastrophe
caught championship chandelier chatterbox cheerleader cheesecake childhood children chopstick chopsticks chose chosen chrysanthemum civilisation classical classmate
clipboard clockwork coincidence comeback commander commercial communication complaint composer confidence congratulations connection conscience consequence construction
container contestant continent contract convenient cooperate copyright correspondent could countdown countryside courageous crackling craftsman creativity criticism
crossword cruelty curiosity currency cutlery cyclist darkness daydream daylight deadline deckchair definition democracy dependent description determined development
dialogue did diplomat disability disadvantage disagreement disappointment discussion disgusting dishwasher distinguished do documentary does doing dominoes done doorstep
down downhill downstairs downtown drank drawn dressmaker drew driven driveway drove drumstick drunk during each earphone earthworm eaten eavesdrop eccentric economy eight
eighteen eighteenth eighty either electronic elementary eleven else elsewhere enchanted encounter encyclopedia engagement enough entertainment equation equipment
especially evaporation even eventually ever every everybody everyday everyone everything everywhere evolution exaggerate examination except exception exchange excitement
exhausted exhibition existence expedition experience explanation expression extraordinary eyelash eyelid eyesight fairground fairytale fallen fascinating feet fell felt
ferocious fertiliser few fifteen fifth fifty find finding fingernail fingerprint firefighter fireworks first five flashlight flew flexible floorboard flowerpot flown
fluorescent for forever forgave forgot forgotten fortunate forty forward fought four fourteen fourth framework freestyle friendliness from frostbite froze fundamental
gardener gardening gave geese generosity geography geometry get getting gibberish gingerbread given glassware glittering goalkeeper gone goodbye goodness got graduate
graduation graffiti grammar granddaughter gravestone greeting grew grown guardian guinea gymnast gymnastics had handcuffs handmade handshake handwriting happiness
harmonica has he headlight headmaster heard heartbeat heartbroken heavyweight held hello her here hers herself hexagon hey hibernation hid hieroglyph highlight hilarious
him himself his historical homemade homework honeycomb hopscotch horizontal horoscope horseshoe hospitality hotdog household housework how however hundred hung hypnosis
identity if ignorance illustration immigrant impatient imperfect importance impression impulse in independence individual indoors inevitable infinity influence
information ingredient inhabitant initial innocence inspiration instead instruction intelligence interaction international interpreter interruption into introduction
investigation invincible irresistible is it its itself jackpot jigsaw junction just juvenile kaleidoscope kept keyhole kindergarten kindness kingfisher knew knickers
known knuckle ladybug laid lain landmark lawnmower leadership least led left leftover leftovers lent less let letting lifeboat lifetime limestone limitation lit
literature little locksmith loneliness lost lot lots loudspeaker low lullaby lunchtime luxurious machinery made magnetic magnifying maintenance majority management
manufacture many marketplace marshmallow masterpiece maximum may maybe me meaning meant meanwhile mechanical melancholy membership men merchandise mere met metaphor mice
microchip might migration mischief mischievous misfortune misunderstanding moisture monastery monopoly moonlight more most motorcycle mountaineer much multiplication
musical must mustache my myself mythology nationality navigation near nearby nearly necessary neglect neither never next nickname nightclub nightingale nine nineteen
nineteenth ninety no nobody none nonsense nor northern nostalgia not notification novelist now nowhere nuclear nuisance numerous nursery nutrition obligation observation
obstacle occasion occupation octagon of off offspring often oh on once one online only onto opposite optical optician optimist or orangutan organisation origin other ours
ourselves out outdoors outstanding over overalls overboard overcoat overnight paid painkiller paintbrush pantomime paperclip paralysed parliament particular partnership
passionate past patience payday pendulum peninsula perception percussion performance perhaps permanent perspective pharmacy philosophy photosynthesis physical physics
pickpocket pilgrim pinball pinecone pistol pitchfork plenty plughole plumbing plus pneumonia politician pollen population porcelain possession postcard potential poverty
practical prediction preparation prescription presentation prevention priority privilege procedure profile prohibited prominent pronunciation propeller prophecy
proportion prosperity psychology punctual punctuation puppeteer pushchair qualification quantity quarterback questionnaire quicksand quicksilver quite railroad rainforest
rainstorm ran rang rather realistic reality really rebellion reception recognition recommendation recording recreation reference refreshment refugee registration
regulation rehearsal reincarnation relaxation relevant replacement reputation resemblance reservation residence resistance resolution restriction retirement revenge
revolution revolver ridden ringmaster risen rode rollercoaster roundabout rubbery runaway rung runway said same sandpaper sandstorm sang sank sapphire sarcastic sat
satisfaction scholarship scientific scoreboard screenplay sculptor seafood seashell seaside seatbelt seaweed second secondhand seen seldom selfishness sensation sent
separation sequence set seven seventeen seventy several shaken shall she shipwreck shoelaces shone shook shopkeeper shoplifter shortcut shot should showdown shown shrank
shuttlecock sideburns sideways signpost silhouette since six sixteen sixty skateboarding sleepwalk sleepwalker slept slid slingshot snorkel snowstorm so sold some
somebody somehow someone somersault something sometimes somewhere soon sorry soundtrack southern souvenir spacecraft specialist spectacular spectator spent splinter spoke
spoken spokesman sportsman spotlight spreadsheet springtime spun stalactite stampede standard starlight statistics steering stepladder stethoscope stimulate stole stolen
stood storage storyteller straightforward strategy streetlight structure stuck stung stunk stuntman subscription substitute such suffering sunbathe sunburn sung sunk
sunscreen superhero superior supernatural superstar superstition surrounding survival suspense suspicion swam sweeping sweetheart swept swollen swordfish swore sworn swum
swung sympathy symphony synchronised takeaway taken tangerine tantrum taught technician telegram temporary temptation ten terminal terrifying than thankful that the
theatrical their theirs them themselves then therapeutic there therefore thermometer these they thickness thinking third thirteen thirty this thoroughly those though
thoughtless thousand three threshold threw through throughout throwback thrown till timetable to today together told tomorrow tonight too took toothache toothpick topsoil
tore torn touchdown toughness toward towards trademark traditional transfer transformation transition translation transparent transportation treadmill treasurer tricycle
triplet trodden trophies troublemaker trying tsunami turnstile turquoise twelve twentieth twenty twice two typewriter tyrannosaurus unanimous unbelievable uncertain
uncomfortable unconscious under underestimate underground underline underneath underpants understood underwater unemployed unforgettable unhappy uninvited unkind unless
unlike unlucky unnecessary unpleasant unpredictable until up upon upside upstairs us usually vaccination vegetarian vengeance ventriloquist vertical very via viewpoint
villager vineyard violinist virtual visibility vocabulary volcanic voucher vulnerable waistcoat wallpaper warmth was washing waterproof we weakness wear wearing
weatherman weightlifter went were werewolf what whatever when whenever where wherever whether which while whirlpool whirlwind who whoever wholesale whom whose why will
willpower windowsill windshield windsurfing witchcraft with withdraw within without woke woken women won woodland woodpecker wore workplace worldwide worn worse worst
worthless would wristwatch written wrote xylophone yearbook yes yesterday yet you youngster your yours yourself zero zoologist`;

const words = (list: string) => list.trim().split(/\s+/);
const plural = (w: string) => (/[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : w + 's');

/** The regular spelling of word + ending ("stop" → "stopping", "bake" → "baking"), or nothing if there is no such word. */
function inflect(w: string, end: 'ed' | 'ing' | 'er' | 'est'): string | undefined {
  const tries: string[] = [], doubled = w + w.at(-1) + end;
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)) tries.push(doubled);
  if (w.endsWith('e')) tries.push(/[eoy]e$/.test(w) && end === 'ing' ? w + end : w.slice(0, -1) + end);
  if (/[^aeiou]y$/.test(w) && end !== 'ing') tries.push(w.slice(0, -1) + 'i' + end);
  tries.push(w + end, doubled);
  return tries.find(listed);
}

let everyday: string | undefined;
/** About 9,000 forms in one string (" able about …"): a tenth of the memory of an array, and faster to search. */
function common(): string {
  if (everyday) return everyday;
  const all = new Set<string>();
  const add = (w: string | undefined | false) => { if (w) all.add(w); };
  for (const w of words(NOUNS)) { add(w); add(listed(plural(w)) && plural(w)); }
  for (const w of words(VERBS)) { add(w); add(listed(plural(w)) && plural(w)); add(inflect(w, 'ed')); add(inflect(w, 'ing')); }
  for (const w of words(ADJECTIVES)) { add(w); if (w.length < 7) { add(inflect(w, 'er')); add(inflect(w, 'est')); } add(listed(w + 'ly') && w + 'ly'); }
  for (const w of words(OTHERS)) add(w);
  return (everyday = ` ${[...all].join(' ')} `);
}

/** How many everyday words contain the fragment. */
export function commonCount(fragment: string): number {
  return matches(fragment).length;
}

function matches(fragment: string): string[] {
  const list = common(), f = normalizeWord(fragment), out: string[] = [];
  if (!f) return out;
  for (let at = list.indexOf(f); at >= 0; ) {
    const end = list.indexOf(' ', at);
    out.push(list.slice(list.lastIndexOf(' ', at) + 1, end));
    at = list.indexOf(f, end);
  }
  return out;
}

/** Up to n different everyday words containing the fragment, for CPU players. Leaves out `used` (normalised words). Short ones come up more often, as they do with people. */
export function wordsWith(fragment: string, n: number, rng: Rng, used?: { has(w: string): boolean }): string[] {
  const pool = matches(fragment).filter((w) => !used?.has(w));
  return pool.map((w) => ({ w, k: rng.next() * (0.5 + w.length / 8) })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.w);
}

/* ------------------------------------------------------------------ fragments for the bomb */

export type SyllableLevel = 'easy' | 'medium' | 'hard';

/** Everyday words that contain it: easy 100 to several hundred, medium 35 or more, hard a dozen or more. The full dictionary accepts many times that. */
export const SYLLABLES: Record<SyllableLevel, readonly string[]> = {
  easy: words(`in er st ed re te le ar ti en on at an ri ea ra de se or li ro el ne al co pe la ch ve ou ly ll as ur nd sh un tr ta ca th ha
    ing est ers ion ies ent ter res tin tio ate les ted rin che ons lin ess ste ine der ble rea tra and ver per ect nce ain all`),
  medium: words(`bl pl sp cr mo wa mp gr ba vi ki fo qu br fl bu ap ck oo pp ph wh nk sw lt rk ob aw mb
    ist pro sta eat ide ear str com end igh red ght ous con tor ive age sin rat pin ort ard our ten ick pla ell are ill app cha pre dis car ang par ner chi gra ish ake ack use row sho win act low und art han ree
    min spe air ave ach ice pen sto ath rap wor ock man ful ber ugh umb old ven ame cat ash war own ail ink oth can ark`),
  hard: words(`sk kn wr gn tw ft xp zz lf oy hy az wl nj xt rp sm lk
    squ nch rge mpl ook oot bbl cro swe dge ubb ugg oom ool oad ffi mbe oon oat omb lum sna uck cla fla bra thr spr ump rch oss oil lly udd rry ngl ipp ott igg wee ski aff rum ket sco gle amp`),
};

/** A fragment for the bomb. `difficulty` is a level, or 0..1 to slide from easy to hard as the game speeds up. */
export function pickSyllable(rng: Rng, difficulty: SyllableLevel | number, used?: { has(s: string): boolean }): string {
  const level = typeof difficulty === 'string' ? difficulty : (['easy', 'medium', 'hard'] as const)[Math.max(0, Math.min(2, Math.floor(difficulty * 2.4 + rng.next() * 0.8 - 0.1)))]!;
  const fresh = SYLLABLES[level].filter((s) => !used?.has(s));
  return rng.pick(fresh.length ? fresh : SYLLABLES[level]);
}
