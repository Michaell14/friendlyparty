/**
 * Secret subjects for the gallery game: two ideas that do not belong together, drawable by thumb in a minute.
 * Each comes with four titles another player might plausibly invent for the drawing. Those are written like the real ones
 * ("a ...", "the ..."), because anything that sounds like a caption would be ruled out at a glance.
 * The recipe is what a CPU player composes its own masterpiece from (see doodleFor).
 */
import type { Rng } from '@/shared/rng';
import { roughen, sketchOf } from './drawWords';
import type { DrawPrompt } from './types';

export interface DoodlePrompt extends DrawPrompt {
  /** "a" alone, "a b" side by side, "a / b" on top of each other; "+mood" and "+prop" are added to a. See doodleFor. */
  doodle: string;
}

const p = (text: string, doodle: string, ...decoys: string[]): DoodlePrompt => ({ text, doodle, decoys });

export const DRAW_PROMPTS: DoodlePrompt[] = [
  /* ---- things with feelings */
  p('a jealous lighthouse', 'lighthouse sailboat +angry', 'a tower that hates boats', 'an angry salt shaker', 'a candle with a grudge', 'the last lamp post at sea'),
  p('a toaster in love', 'toaster +love', 'a robot’s first kiss', 'a fridge that is far too friendly', 'a microwave on its wedding day', 'a slice of bread with a crush'),
  p('a cactus that needs a hug', 'cactus +sad', 'the loneliest plant in the desert', 'a pickle asking for help', 'a cactus without any party guests', 'a sad saguaro saying goodbye'),
  p('a very proud potato', 'potato +smug +crown', 'a king of the vegetables', 'a rock that won a prize', 'the most handsome stone', 'a meteor with confidence'),
  p('a nervous pair of scissors', 'scissors +scared', 'a hairdresser’s first day at work', 'a pair of scissors that met a rock', 'a crab that lost its body', 'two swords in a panic'),
  p('an umbrella that hates rain', 'umbrella +angry', 'the grumpy parasol', 'a bat having a bad day', 'an umbrella on strike', 'a furious mushroom'),
  p('a rainbow in a bad mood', 'rainbow +angry', 'a bridge with a headache', 'the end of a long storm', 'the rainbow that lost its gold', 'a bridge that hates Mondays'),
  p('an angry cupcake', 'cupcake +angry', 'the birthday nobody remembered', 'a muffin seeking revenge', 'a dessert that fights back', 'a volcano made of icing'),
  p('a sleepy alarm clock', 'clock +sleepy', 'a clock on a day off', 'a plate that is tired of dinner', 'a yawning watch', 'the clock that missed Monday'),
  p('a grumpy door', 'door +angry', 'the entrance that said no', 'a wardrobe with an attitude', 'a doorman who became the door', 'a door that was slammed too often'),
  p('an unhappy hot-air balloon', 'hot-air_balloon +sad', 'a light bulb going on holiday', 'a balloon that is scared of birds', 'the slowest escape ever', 'a flying onion in tears'),
  p('a very dramatic banana', 'banana +scared', 'the moon having a breakdown', 'a banana seeing its first monkey', 'a banana at the opera', 'a phone call with terrible news'),
  p('a broken-hearted sandwich', 'burger +sad', 'the lunch that nobody ate', 'a burger after the breakup', 'a mattress in mourning', 'the saddest picnic'),
  p('a clock that is late', 'clock +scared +fast', 'a clock running out of time', 'a watch in a hurry', 'a clock being chased', 'the race against midnight'),
  p('a shy volcano', 'volcano +scared', 'a mountain holding a sneeze', 'the hill with stage fright', 'a volcano that forgot its lines', 'an embarrassed anthill'),
  p('a balloon afraid of a cactus', 'balloon cactus +scared', 'the worst blind date in the desert', 'a very risky birthday party', 'a cactus with a new pet', 'a cherry running from a pickle'),
  p('an iceberg that is scared of ships', 'pyramid sailboat +scared', 'a tooth in the ocean', 'the ghost of a mountain', 'a boat meeting a wizard hat', 'an ice cube learning to swim'),
  p('a snowman staring at a hairdryer', 'snowman campfire +scared', 'a snowman meeting his worst enemy', 'a snowman at the hairdresser', 'an ice cream being robbed', 'the snowman and the space gun'),
  p('a telephone ignoring a call', 'telephone +smug', 'a phone pretending to be asleep', 'a phone with the wrong number', 'a phone that knows it is Grandma', 'the rudest office machine'),
  p('a lonely sock looking for its partner', 'sock +sad', 'the washing machine’s only survivor', 'a boot that lost the war', 'a foot that lost its body', 'a sock at a dating event'),

  /* ---- animals with jobs and hobbies */
  p('a penguin on its first day as a pilot', 'penguin / plane', 'a waiter stealing a plane', 'a bird that takes the plane', 'the coldest airline in the world', 'a penguin late for summer'),
  p('a shark at the dentist', 'shark tooth +scared', 'a shark with a toothache', 'the tooth fairy’s hardest night', 'a fish with a sweet tooth', 'the bravest dentist alive'),
  p('an octopus playing all the drums', 'octopus drum +music', 'a one-animal band', 'a squid in a very busy kitchen', 'the loudest thing in the sea', 'an octopus washing the dishes'),
  p('a duck robbing a bank', 'duck gift +hat', 'the return of the bread thief', 'a very wet getaway', 'a duck collecting its pension', 'a gangster at bath time'),
  p('a fish driving a bus', 'fish / bus', 'the school run', 'a sushi delivery that got lost', 'a bus with a leak', 'a sardine on public transport'),
  p('a bear pretending to be a rug', 'bear +smug', 'the flattest bear in the forest', 'a teddy bear that saw everything', 'a bear after a long lunch', 'the carpet that growled'),
  p('a chicken crossing a tightrope', 'chicken +scared', 'a chicken with second thoughts', 'the bravest egg-layer in the circus', 'a chicken on a power line', 'a chicken who missed the bus'),
  p('a mouse lifting weights', 'mouse dice +fast', 'the strongest thing in the wall', 'a mouse stealing two cheeses', 'a rat with ambition', 'a mouse preparing for the cat'),
  p('a giraffe in a very small car', 'giraffe / car', 'a giraffe that needs a sunroof', 'a giraffe that ate a car', 'the tallest taxi driver', 'a crane on its way to work'),
  p('an elephant hiding behind a flower', 'elephant flower', 'the worst hide and seek player', 'an elephant with hay fever', 'an elephant on a first date', 'an elephant who forgot the anniversary'),
  p('a snail moving house', 'snail / suitcase', 'the slowest delivery company', 'a snail with too much luggage', 'the slowest neighbour in the street', 'a caravan holiday'),
  p('a spider knitting a jumper', 'spider shirt', 'a grandma with eight legs', 'the web that kept you warm', 'a spider doing the laundry', 'an octopus in a wool shop'),
  p('a flamingo doing yoga', 'flamingo +happy', 'a flamingo standing on the wrong leg', 'a pink bird tied in a knot', 'the flamingo that lost a bet', 'a coat hanger with feathers'),
  p('a hedgehog at a balloon party', 'hedgehog balloon', 'a hedgehog about to ruin a birthday', 'the guest nobody hugged', 'a cactus with a birthday', 'a porcupine who wants to hold it'),
  p('a turtle in a hurry', 'turtle / skateboard +fast', 'the fastest helmet in the world', 'a tortoise late for its own birthday', 'a turtle being chased by a snail', 'a burger on the run'),
  p('a frog giving a speech', 'frog +speech', 'the prince’s wedding speech', 'the mayor of the swamp', 'a frog selling insurance', 'a frog explaining the rules'),
  p('a lion at the hairdresser', 'lion scissors', 'a lion who asked for a trim', 'a sunflower with teeth', 'a king with a new look', 'a very expensive haircut'),
  p('a hamster in charge of a submarine', 'mouse / submarine +hat', 'a potato under the sea', 'the captain of a very small navy', 'a mouse looking for sea cheese', 'a rat that fell in the bath'),
  p('a kangaroo delivering the mail', 'rabbit envelope', 'a rabbit with a love letter', 'a letter from Australia', 'the bounciest postman', 'a parcel that hopped away'),
  p('a penguin selling ice cream', 'penguin ice_cream', 'a waiter dropping dessert', 'a penguin with too many flavours', 'a butler on his day off', 'a penguin that finally feels warm'),
  p('a crab giving a haircut', 'crab person', 'an attack at the beach', 'the barber from the deep', 'a crab that wants a hug', 'a lobster stealing a wig'),
  p('a worm at the gym', 'worm dice', 'a worm with a personal trainer', 'the noodle that worked out', 'a snake learning to jump', 'the early bird’s breakfast'),
  p('an ant carrying a piano', 'spider / piano', 'the cheapest moving company', 'a concert for ants', 'an insect with back pain', 'a spider’s first piano lesson'),
  p('a dog walking its human', 'dog person', 'a dog that taught its owner to sit', 'a man chased by his own dog', 'a man on a very short leash', 'a postman making friends'),
  p('a pig that can finally fly', 'pig cloud +happy', 'a pig in first class', 'a farmer’s strangest morning', 'a cloud with a nose', 'an angel at the farm'),
  p('a cat that rules the world', 'cat +crown', 'a perfectly normal cat', 'a queen with whiskers', 'the planet as a ball of wool', 'an emperor waiting for dinner'),
  p('a goldfish on a skateboard', 'fish / skateboard', 'a fish that is fresh out of the bowl', 'a tuna with a dangerous hobby', 'the extreme sports aquarium', 'a fish skipping school'),
  p('a sheep dressed as a wolf', 'sheep +angry', 'the worst guard dog', 'a wolf with a perm', 'a scary jumper knitted by Grandma', 'a cloud with teeth'),
  p('a cow abducting a UFO', 'cow UFO', 'the revenge of the milk', 'an alien at the wrong farm', 'the cow that jumped too far', 'a Martian ordering a burger'),
  p('an owl that overslept', 'owl sun +sleepy', 'an owl that hates mornings', 'a night guard going home', 'two saucers and a pillow', 'a bird without its coffee'),
  p('a snake that swallowed a bicycle', 'snake bicycle +sad', 'a snake with indigestion', 'a noodle that ate a pair of glasses', 'the worst parking space', 'a very long pair of trousers'),
  p('a dinosaur learning to ride a bike', 'dinosaur / bicycle +scared', 'the real reason dinosaurs died out', 'a dinosaur without training wheels', 'a lizard late for work', 'a very old man’s first bicycle'),
  p('a jellyfish disco', 'jellyfish ball +music', 'a dance party in a washing machine', 'the wettest party of the year', 'an electric birthday', 'three umbrellas in love'),
  p('a duck wearing a smaller duck as a hat', 'duck / duck', 'a duck with a promotion', 'the fashion show at the pond', 'a duck giving its boss a lift', 'a duck sandwich'),
  p('a crocodile with a handbag', 'dinosaur suitcase', 'a dinosaur checking into a hotel', 'a lizard on a shopping trip', 'a lizard with too much luggage', 'a crocodile looking for its cousin'),
  p('a bee on a motorbike', 'bee / bicycle +fast', 'the buzz you can hear from space', 'a honey delivery in ten minutes', 'a wasp with a midlife crisis', 'a bee that is too tired to fly'),
  p('a squirrel guarding one single nut', 'mouse gift +angry', 'the smallest bank in the world', 'a rat with a football', 'a mouse that will not share', 'a rodent with one birthday present'),
  p('a hippo on a diving board', 'elephant / table', 'an elephant scaring the lifeguard', 'a cow about to regret it', 'the splash heard round the world', 'a potato learning to fly'),
  p('a llama on roller skates', 'sheep / skateboard +scared', 'a camel that cannot stop', 'a sheep with somewhere to be', 'the fluffiest accident', 'an ostrich in the wrong shoes'),
  p('a gorilla smelling a tiny flower', 'bear flower +love', 'a gentle afternoon in the jungle', 'the gardener you do not argue with', 'a big nose for small things', 'the florist’s best customer'),

  /* ---- food that got out */
  p('a banana slipping on a person', 'banana / person +scared', 'the banana’s revenge', 'a banana wanted by the police', 'a man attacked by a moon', 'a comedy written by a banana'),
  p('a hot dog walking a real dog', 'hot_dog dog', 'an awkward family photo', 'two sausages in the park', 'the snack that goes outside', 'a dachshund meeting its hero'),
  p('a pizza delivering itself', 'pizza / bicycle +happy', 'a triangle late for dinner', 'a pizza that does not need a tip', 'the slice that got away', 'a slice of cheese on wheels'),
  p('a carrot chasing a rabbit', 'carrot rabbit +angry', 'a dinner that fights back', 'the scariest vegetable', 'a rocket following a bunny', 'a vegetable with a score to settle'),
  p('a pineapple in disguise', 'pineapple +glasses +moustache', 'an undercover coconut', 'the detective from Hawaii', 'a fruit that nobody suspects', 'a hedgehog with a beard'),
  p('an onion that made itself cry', 'potato +sad', 'a turnip watching a sad movie', 'the saddest vegetable soup', 'a garlic with problems', 'an egg after bad news'),
  p('an egg with a parachute', 'smile / parachute +scared', 'an omelette falling from the sky', 'an egg that learned from last time', 'a daredevil without a skeleton', 'a very careful chicken’s plan'),
  p('a cheese escaping from a sandwich', 'cheese bread +scared +fast', 'the mouse’s favourite movie', 'a sponge running away', 'the smelliest freedom fighter', 'a slice of courage'),
  p('a burger that is far too tall', 'burger / burger', 'the leaning tower of lunch', 'a burger for a crocodile', 'a sandwich with ambitions', 'a stack of very old hats'),
  p('a peanut in a tuxedo', 'potato +tie +hat', 'a secret agent with a nut allergy', 'a potato getting married', 'the fanciest snack at the party', 'a waiter who shrank in the wash'),
  p('a chicken laying a square egg', 'chicken dice +scared', 'a hen with a gift', 'an egg that nobody can explain', 'the first dice ever made', 'the worst morning on the farm'),
  p('a storm in a teacup', 'cup lightning', 'a coffee that is much too strong', 'the angriest breakfast', 'a weather forecast for one person', 'a very small shipwreck'),
  p('a burglar made of spaghetti', 'person bucket +hat', 'the pasta that came at night', 'a mummy’s day off', 'a noodle tangled up with the law', 'a noodle in handcuffs'),
  p('a mushroom at the hairdresser', 'mushroom scissors', 'a mushroom with a bowl cut', 'an umbrella being repaired', 'a haircut in the forest', 'a toadstool that trusted a barber'),
  p('a pumpkin running for its life', 'potato +scared +fast', 'the day after Halloween', 'an orange with places to be', 'a vegetable that heard about soup', 'a basketball that quit'),
  p('a wedding cake for one', 'cake person +sad', 'a bride who is running late', 'a birthday nobody was told about', 'a wedding with too much dessert', 'a groom made of icing'),

  /* ---- monsters and legends on a normal day */
  p('a ghost who is afraid of the dark', 'ghost lamp +scared', 'a bedsheet with worries', 'a lamp that has seen too much', 'a ghost reading a bedtime story', 'a haunted reading lamp'),
  p('a ghost in the washing machine', 'fridge ghost', 'a very clean spirit', 'a ghost looking for a midnight snack', 'a bed sheet stuck on spin', 'the haunted fridge'),
  p('a dragon blowing out birthday candles', 'dragon cake', 'a cake made of charcoal', 'a very old lizard’s birthday', 'a dinosaur that ruined the party', 'a dragon that sneezed at a party'),
  p('a vampire eating ice cream', 'person ice_cream +cape +fangs', 'a vampire on a diet', 'a magician on his lunch break', 'a man with sensitive fangs', 'a cold night in Transylvania'),
  p('a skeleton eating spaghetti', 'skull +music', 'a dinner that falls straight through', 'a bony appetite', 'the bottomless dinner', 'a guest who waited too long'),
  p('a mermaid buying shoes', 'fish shoe +sad', 'a fish with big dreams', 'a trout with one shoe', 'the confused shoe shop', 'a Cinderella under the sea'),
  p('a monster under a very small bed', 'monster / bed', 'the monster who outgrew his job', 'a sleepover with the wrong guest', 'a furry landlord', 'the bed that bites'),
  p('a shy monster hiding behind a lamp', 'monster lamp +scared', 'a very bad ninja', 'the living room visitor', 'a very hairy coat stand', 'a monster with its own spotlight'),
  p('a wizard whose hat is too big', 'person +bighat +scared', 'the smallest wizard in school', 'a tent with legs', 'the boy who lived under a cone', 'a traffic cone on a walk'),
  p('a zombie on a treadmill', 'person / treadmill +angry', 'a man going nowhere slowly', 'a zombie burning calories', 'a man on the third of January', 'a man chasing his breakfast'),
  p('a genie in a ketchup bottle', 'bottle person +angry', 'three wishes and some fries', 'a genie who hates being shaken', 'a bottle with a temper', 'a tomato’s ghost'),
  p('a unicorn that popped a balloon', 'rabbit balloon +sad', 'a horse that came to say sorry', 'the shortest birthday party', 'a very pointy guest', 'a unicorn that is so sorry'),
  p('a knight fighting a bee', 'person bee', 'the smallest dragon', 'a brave man running from honey', 'the battle of the picnic', 'a knight with a tickle in his armour'),
  p('a pirate who is scared of water', 'person island +scared', 'a captain on the wrong holiday', 'a sailor whose ship left without him', 'a sailor who prefers the sofa', 'a pirate who only wanted a parrot'),
  p('a mummy running out of paper', 'person door +scared', 'a present that unwrapped itself', 'a queue for the only bathroom', 'the last roll in Egypt', 'a bandage with legs'),
  p('an alien ordering pizza', 'UFO pizza', 'a pizza with extra gravity', 'a delivery from nine light years away', 'a flying plate looking for dinner', 'a hungry alien that came in peace'),
  p('a robot eating soup', 'robot spoon +scared', 'a robot afraid of getting wet', 'a computer with a cold', 'a lunch break at the robot factory', 'the short circuit restaurant'),
  p('a skeleton that lost its dog', 'person bone +sad', 'a man who only wanted to play fetch', 'a skeleton missing one leg', 'a dog with a very big treat', 'the lonely bone collector'),

  /* ---- people in trouble */
  p('a tired superhero doing the laundry', 'person shirt +cape +sleepy', 'a cape that shrank in the wash', 'a man arguing with a towel', 'a hero with nothing clean to wear', 'the hero nobody thanked'),
  p('a superhero with his cape stuck in the door', 'person door +cape +sad', 'a man leaving a party too fast', 'a hero who is late for work', 'a door with a new cape', 'a magician locked out'),
  p('a grandma riding a shark', 'person / shark +happy', 'a grandma who never learned to swim', 'the retirement plan', 'a lifeguard’s worst nightmare', 'a mermaid in her eighties'),
  p('a cowboy riding a chicken', 'person / chicken +hat', 'a cowboy who could not afford a horse', 'the fastest egg in the West', 'a rodeo for breakfast', 'a farmer with a new hobby'),
  p('a king who lost his trousers', 'person trousers +crown', 'the royal laundry day', 'a prince with cold knees', 'the emperor’s new legs', 'the coldest castle in the land'),
  p('a king made of cheese', 'cheese +crown +smug', 'the smelliest king in history', 'the mouse’s favourite ruler', 'a slice of history', 'a sandwich waiting for its bread'),
  p('a rabbit pulling a magician out of a hat', 'rabbit hat', 'a trick that went wrong', 'a rabbit doing the dishes', 'a rabbit working on a new trick', 'a hat with a tenant'),
  p('a bank robber on a tricycle', 'person / bicycle +hat', 'the slowest getaway in history', 'a toddler with a criminal past', 'a man being chased very slowly', 'a thief who could not afford a car'),
  p('an astronaut watering a plant on the moon', 'person flower +glasses', 'the first garden in space', 'a gardener who went too far', 'the loneliest florist', 'a daisy with no gravity'),
  p('a clown losing a pie fight', 'person pizza +sad', 'a man who ordered dessert to the face', 'the last day at the circus', 'a baker’s revenge', 'a chef having the worst day'),
  p('a scarecrow having tea with a crow', 'person duck +hat', 'the worst security guard', 'two old friends in a field', 'a scarecrow that nobody is scared of', 'a farmer talking to his lunch'),
  p('a baby running a business meeting', 'smile +tie +angry', 'a boss who is still teething', 'a baby who fired everybody', 'a very young accountant', 'an angry potato in a suit'),
  p('a ninja in a bright yellow raincoat', 'person umbrella', 'the least secret agent', 'a fisherman on a secret mission', 'a ninja who hates getting wet', 'a banana that knows karate'),
  p('a wizard stuck in a revolving door', 'person door +cone', 'a wizard lost in a hotel', 'the spell that made him dizzy', 'a magician in a blender', 'a man who pushed instead of pulled'),

  /* ---- the sky and the scenery */
  p('the moon brushing its teeth', 'moon toothbrush', 'a banana at the dentist', 'a moon getting ready for the night shift', 'a night sky with fresh breath', 'a croissant with good habits'),
  p('the sun wearing sunscreen', 'sun bottle +glasses', 'a star that is too hot to handle', 'a sun that finally takes a holiday', 'an orange with sunburn', 'a sun that is afraid of itself'),
  p('two clouds having an argument', 'cloud cloud +angry', 'the real reason for thunder', 'two sheep in a bad marriage', 'a very loud weather meeting', 'a fluffy but furious neighbour'),
  p('a cloud raining frogs', 'cloud / frog', 'the worst weather forecast ever', 'a sheep dropping its shopping', 'a frog that fell out of the sky', 'a pond that is moving house'),
  p('a grumpy cloud at a birthday party', 'cloud / cake +angry', 'a thunderstorm nobody invited', 'a cake with bad weather', 'a sheep who hates cake', 'a storm wishing you all the best'),
  p('a mountain with hiccups', 'mountain +scared', 'a mountain that shook off its climbers', 'an earthquake with manners', 'a hill that drank too fast', 'a tent having a bad night'),
  p('a tree going for a walk', 'tree shoe +happy', 'a broccoli on its way to work', 'the dog’s worst day', 'a tree looking for a quieter forest', 'a bush with new shoes'),
  p('an island too small for two people', 'island person', 'the housing market these days', 'a man protecting his palm tree', 'the shortest beach holiday', 'a shared bathroom situation'),
  p('a sleeping volcano in pyjamas', 'volcano +sleepy', 'a volcano nobody should wake up', 'a mountain at bedtime', 'a hot water bottle for a giant', 'a mole hill having sweet dreams'),
  p('the world’s smallest volcano', 'volcano person', 'an ant hill with a temper', 'a volcano you could step on', 'a pimple with a view', 'a candle for a giant’s cake'),
  p('an unlucky four-leaf clover', 'flower rain +sad', 'a flower in the wrong garden', 'a lucky charm on Friday the 13th', 'a green butterfly having a bad day', 'a weed with big expectations'),
  p('a star that fell into a puddle', 'star +sad', 'a starfish on the wrong planet', 'a wish that went wrong', 'the worst landing in space', 'a cookie dropped in milk'),

  /* ---- objects going places */
  p('a castle on wheels', 'castle / skateboard', 'the king’s new camper van', 'a siege with good parking', 'a royal family on tour', 'a knight’s first mobile home'),
  p('a house with legs', 'house / shoe', 'a house running from its rent', 'a boot with a mortgage', 'a chicken in a costume', 'a shed that joined the marathon'),
  p('a car taking a bubble bath', 'car / bathtub +happy', 'the fancy car wash', 'a taxi’s day off', 'the parking space of dreams', 'a very large rubber duck'),
  p('a whale in a bathtub', 'whale / bathtub', 'a sailor’s bath toy', 'a bath with no water left', 'a goldfish that would not stop growing', 'a very ambitious rubber duck'),
  p('a bathtub sailing the ocean', 'bathtub fish', 'a clean way to travel', 'the pirate who hated being dirty', 'the budget cruise', 'a tap that nobody turned off'),
  p('a rocket full of cats', 'cat rocket', 'a cat that ran out of planets', 'an astronaut who brought his pet', 'a launch with nine lives', 'a kitten chasing the moon'),
  p('a moustache looking for a face', 'moustache +fast', 'two squirrels saying goodbye', 'an uncle who shaved too quickly', 'a very elegant bird', 'the best part of Grandpa'),
  p('a toilet with a crown', 'toilet +crown', 'the throne room', 'a king who is busy right now', 'the royal flush', 'the fanciest seat in the house'),
  p('a television watching a person', 'television person', 'a new show about humans', 'the world’s most boring show', 'a television with nothing to watch', 'a screen that stares back'),
  p('a guitar taking a nap', 'guitar bed +sleepy', 'a rock star’s retirement', 'a band on a very long break', 'a pear with strings attached', 'a lullaby playing itself'),
  p('a broom flying without its witch', 'broom moon +happy', 'a broom that is free at last', 'a horse for very thin people', 'a witch who has to walk home', 'a brush with a dream'),
  p('a spoon admiring itself in a bigger spoon', 'spoon spoon +smug', 'a father and son portrait', 'a spoon looking for its twin', 'a spoon waiting for its soup', 'two spoons in love'),
  p('a treasure chest full of socks', 'treasure_chest sock', 'the place where all socks go', 'a chest that swallowed Christmas', 'the smelliest fortune', 'a pirate’s dirty laundry'),
  p('a ladder that is afraid of heights', 'ladder +scared', 'a climber halfway up and full of regret', 'a bookshelf with nothing to say', 'a ladder that hates being climbed', 'a railway to the sky'),
  p('an igloo with a swimming pool', 'igloo penguin', 'the coldest hotel in the world', 'a hotel for penguins only', 'the holiday nobody enjoyed', 'an eggshell with a front door'),
  p('a pair of glasses reading a book', 'glasses / book', 'a bicycle that likes poetry', 'an owl that left in a hurry', 'a librarian who turned invisible', 'an invisible teacher'),
  p('a heart lifting weights', 'heart dice +happy', 'a heart with strong feelings', 'a very muscular Valentine', 'a heart on cardio day', 'a strawberry with goals'),
  p('a tooth escaping from a mouth', 'tooth +scared +fast', 'a molar that heard the drill', 'a ghost with two legs', 'a tooth that is done with sweets', 'a marshmallow on the run'),
  p('a snowman on a beach holiday', 'snowman sun +glasses', 'a puddle with a carrot', 'the last selfie', 'a snowman who booked only one day', 'three scoops without a cone'),
  p('a pencil that made a terrible mistake', 'pencil +scared', 'a pencil looking for its eraser', 'a rocket that cannot spell', 'the point of no return', 'an artist having a bad day'),
  p('a fish fishing for people', 'fish person +happy', 'a fisherman who met his match', 'a trout with a new friend', 'a very bad day at the lake', 'a fish that wants an apology'),
  p('a traffic light that cannot decide', 'traffic_light +scared', 'the reason I was late', 'a pole with three opinions', 'an indecisive robot', 'a disco for cars'),
  p('a bus stop in the middle of the ocean', 'flag fish', 'a flag for a very wet country', 'the last bus to Atlantis', 'an optimistic bus driver', 'a fish waiting for a ferry'),
  p('a doughnut proposing to a coffee', 'donut cup +love', 'a doughnut that wants to be dunked', 'a wedding ring made of sugar', 'a wedding at breakfast', 'a tyre and a bucket in love'),
  p('a library book on the run', 'book +scared +fast', 'a book that is forty years overdue', 'a bird with a boring name', 'the story that got away', 'a diary that knows too much'),
];

/* ------------------------------------------------------------------ doodles for CPU players */

type Strokes = number[][];
interface Face { x: number; y: number; s: number; /** the sketch already has eyes and a mouth */ own?: boolean }

/** Where a face goes, for sketches whose middle is the wrong place. x, y = between the eyes, s = size. */
const FACES: Record<string, Face> = {
  lighthouse: { x: 500, y: 515, s: 85 }, volcano: { x: 500, y: 720, s: 110 }, mushroom: { x: 500, y: 680, s: 62 }, cactus: { x: 500, y: 420, s: 62 }, umbrella: { x: 500, y: 370, s: 80 },
  clock: { x: 500, y: 440, s: 130 }, 'hot-air balloon': { x: 500, y: 350, s: 110 }, balloon: { x: 500, y: 370, s: 100 }, banana: { x: 330, y: 520, s: 55 }, cupcake: { x: 500, y: 430, s: 95 }, pineapple: { x: 500, y: 640, s: 90 },
  sock: { x: 495, y: 380, s: 75 }, scissors: { x: 500, y: 780, s: 180 }, mountain: { x: 400, y: 620, s: 110 }, tooth: { x: 500, y: 440, s: 100 }, moustache: { x: 500, y: 250, s: 120 }, ladder: { x: 500, y: 440, s: 90 },
  door: { x: 500, y: 330, s: 80 }, tree: { x: 500, y: 430, s: 105 }, pencil: { x: 510, y: 495, s: 48 }, sun: { x: 500, y: 460, s: 95, own: true }, carrot: { x: 500, y: 520, s: 55 }, pizza: { x: 500, y: 530, s: 70 }, heart: { x: 500, y: 440, s: 120 },
  toilet: { x: 500, y: 630, s: 80 }, donut: { x: 500, y: 330, s: 80 }, telephone: { x: 500, y: 560, s: 85 }, guitar: { x: 500, y: 740, s: 75 }, spoon: { x: 500, y: 270, s: 60 }, book: { x: 500, y: 550, s: 110 }, burger: { x: 500, y: 330, s: 90 },
  car: { x: 800, y: 480, s: 50 }, cheese: { x: 480, y: 640, s: 85 }, rainbow: { x: 500, y: 660, s: 85 }, broom: { x: 500, y: 700, s: 75 }, pyramid: { x: 430, y: 660, s: 95 }, 'traffic light': { x: 500, y: 415, s: 85 }, fridge: { x: 520, y: 560, s: 95 },
  toaster: { x: 500, y: 640, s: 110 }, person: { x: 500, y: 215, s: 78, own: true }, cat: { x: 500, y: 490, s: 180, own: true }, dog: { x: 500, y: 440, s: 160, own: true }, bear: { x: 500, y: 470, s: 200, own: true }, frog: { x: 500, y: 365, s: 300, own: true }, penguin: { x: 500, y: 385, s: 120, own: true },
  owl: { x: 500, y: 405, s: 170, own: true }, pig: { x: 500, y: 450, s: 210, own: true }, rabbit: { x: 500, y: 560, s: 150, own: true }, octopus: { x: 500, y: 370, s: 150, own: true }, jellyfish: { x: 500, y: 350, s: 150, own: true }, smile: { x: 500, y: 410, s: 220, own: true },
  duck: { x: 320, y: 325, s: 90, own: true }, chicken: { x: 325, y: 285, s: 80, own: true }, mouse: { x: 280, y: 610, s: 70, own: true }, fish: { x: 320, y: 460, s: 90, own: true }, shark: { x: 230, y: 500, s: 90, own: true }, giraffe: { x: 735, y: 195, s: 70, own: true },
  elephant: { x: 500, y: 390, s: 150, own: true }, dinosaur: { x: 835, y: 255, s: 70, own: true }, dragon: { x: 835, y: 255, s: 70, own: true }, snake: { x: 715, y: 340, s: 70, own: true }, turtle: { x: 875, y: 520, s: 60, own: true }, sheep: { x: 235, y: 420, s: 80, own: true },
  lion: { x: 500, y: 455, s: 150, own: true }, crab: { x: 500, y: 330, s: 150, own: true }, ghost: { x: 500, y: 420, s: 170, own: true }, skull: { x: 500, y: 450, s: 200, own: true }, cow: { x: 500, y: 440, s: 150, own: true }, bee: { x: 245, y: 515, s: 60, own: true },
  hedgehog: { x: 220, y: 690, s: 60, own: true }, robot: { x: 500, y: 265, s: 120, own: true }, monster: { x: 500, y: 430, s: 140, own: true }, whale: { x: 270, y: 500, s: 90, own: true }, spider: { x: 500, y: 385, s: 60, own: true }, snail: { x: 220, y: 450, s: 70, own: true },
  snowman: { x: 500, y: 260, s: 75, own: true }, flamingo: { x: 225, y: 170, s: 50, own: true }, worm: { x: 715, y: 410, s: 50, own: true }, hot_dog: { x: 500, y: 620, s: 70 }, UFO: { x: 500, y: 340, s: 70, own: true },
};

const ring = (x: number, y: number, rx: number, ry = rx, from = 0, to = 370): number[] => { const n = Math.max(6, Math.round(Math.abs(to - from) / 26)), out: number[] = []; for (let i = 0; i <= n; i++) { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; out.push(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry)); } return out; };

/** Moods and props, in the coordinates of the sketch they are drawn on. `top` is the highest line of the sketch, `left`/`right` its sides. */
function extra(name: string, f: Face, box: { left: number; right: number; top: number }): Strokes {
  const { x, y, s } = f, e = s * 0.45, at = (...k: number[]) => k.map((v, i) => Math.round(i % 2 ? y + v * s : x + v * s));
  const dots = [ring(x - e, y, s * 0.1, s * 0.14), ring(x + e, y, s * 0.1, s * 0.14)], brows = [at(-0.85, -0.55, -0.2, -0.25), at(0.85, -0.55, 0.2, -0.25)];
  const tx = Math.min(x + s * 1.25, 905), hx = f.own ? x : 500, headTop = f.own ? y - s * 0.75 : box.top;
  const smile = ring(x, y + s * 0.35, s * 0.45, s * 0.35, 20, 160), frown = ring(x, y + s * 0.85, s * 0.42, s * 0.32, 200, 340);
  const k = Math.max(60, Math.min(130, s)) / 100, on = (...v: number[]) => v.map((n, i) => Math.round(i % 2 ? headTop + n * k : hx + n * k));
  switch (name) {
    case 'angry': return f.own ? brows : [...dots, ...brows, frown];
    case 'sad': return [...(f.own ? [] : [...dots, frown]), at(e / s + 0.02, 0.25, e / s - 0.1, 0.5, e / s + 0.02, 0.62, e / s + 0.14, 0.5, e / s + 0.02, 0.25)];
    case 'happy': return f.own ? [] : [...dots, smile];
    case 'scared': return [...(f.own ? [] : [ring(x - e, y, s * 0.24), ring(x + e, y, s * 0.24), ...(s > 75 ? [ring(x - e, y, s * 0.06), ring(x + e, y, s * 0.06)] : []), ring(x, y + s * 0.7, s * 0.2, s * 0.26)]), [Math.round(tx), Math.round(y - s * 0.9), Math.round(tx + 45), Math.round(y - s * 0.9 - 70)], [Math.round(tx + 20), Math.round(y - s * 0.4), Math.round(tx + 90), Math.round(y - s * 0.4 - 25)]];
    case 'sleepy': { const z = Math.min(box.right, 820), h = Math.max(140, box.top + 40); return [...(f.own ? [] : [ring(x - e, y, s * 0.22, s * 0.16, 10, 170), ring(x + e, y, s * 0.22, s * 0.16, 10, 170), ring(x, y + s * 0.6, s * 0.14)]), [z, h, z + 60, h, z, h + 70, z + 60, h + 70], [z + 70, h - 110, z + 150, h - 110, z + 70, h - 20, z + 150, h - 20]]; }
    case 'smug': return f.own ? [at(-0.75, -0.3, -0.2, -0.3), at(0.2, -0.45, 0.75, -0.35)] : [at(-0.7, -0.1, -0.2, -0.1), at(0.2, -0.1, 0.7, -0.1), ring(x - e, y + s * 0.03, s * 0.12, s * 0.12, 0, 180), ring(x + e, y + s * 0.03, s * 0.12, s * 0.12, 0, 180), at(-0.3, 0.6, 0.1, 0.65, 0.45, 0.4)];
    case 'love': { const h = (cx: number, cy: number, q: number) => [0, 0.3, -0.5, -0.3, -1, 0.1, -0.6, 0.7, 0, 1.3, 0.6, 0.7, 1, 0.1, 0.5, -0.3, 0, 0.3].map((v, i) => Math.round((i % 2 ? cy : cx) + v * q)); return [...(f.own ? [] : [...dots, smile]), h(Math.min(box.right, 870), Math.max(110, box.top), 60), h(Math.min(box.right + 30, 930), Math.max(260, box.top + 170), 36)]; }
    case 'hat': return [on(-55, 0, -50, -105, 50, -105, 55, 0), on(-95, 5, 95, 5)];
    case 'cone': return [on(-85, 12, 15, -175, 85, 12, -85, 12), on(-20, -60, 0, -35), on(25, -80, 40, -60)];
    case 'bighat': return [on(-170, 95, 25, -300, 170, 95, -170, 95), on(-230, 95, 230, 95), on(-40, -60, -10, -30, 20, -60), on(20, -150, 45, -120)];
    case 'cape': return [at(-0.3, 1.7, -2.6, 6.1, -1.5, 5.6, -0.8, 6.2, 0, 5.6, 0.8, 6.2, 1.5, 5.6, 2.6, 6.1, 0.3, 1.7)];
    case 'fangs': return [at(-0.32, 0.82, -0.22, 1.12, -0.12, 0.92), at(0.32, 0.82, 0.22, 1.12, 0.12, 0.92)];
    case 'crown': return [on(-75, 5, -85, -85, -40, -40, 0, -105, 40, -40, 85, -85, 75, 5, -75, 5)];
    case 'glasses': return [ring(x - e, y, s * 0.4), ring(x + e, y, s * 0.4), at(-0.1, -0.05, 0.1, -0.05)];
    case 'moustache': return [at(0, 0.62, -0.35, 0.45, -0.8, 0.75, -0.95, 0.5, -0.8, 1, -0.35, 0.95, 0, 0.75, 0.35, 0.95, 0.8, 1, 0.95, 0.5, 0.8, 0.75, 0.35, 0.45, 0, 0.62)];
    case 'tie': return [at(0, 1.35, -0.55, 1.05, -0.55, 1.65, 0, 1.35, 0.55, 1.05, 0.55, 1.65, 0, 1.35)];
    case 'speech': return [ring(850, 130, 130, 85, 130, 470).concat(Math.min(860, Math.round(x + s)), Math.round(Math.max(270, y - s * 0.2)), 765, 195), [775, 110, 925, 110], [785, 150, 890, 150]];
    case 'music': return [[840, 230, 840, 90, 930, 70, 930, 205], ring(815, 235, 26, 20), ring(905, 210, 26, 20)];
    case 'fast': return [[Math.max(10, box.left - 190), 420, Math.max(80, box.left - 40), 420], [Math.max(0, box.left - 230), 540, Math.max(70, box.left - 50), 540], [Math.max(10, box.left - 190), 660, Math.max(80, box.left - 40), 660]];
    default: return [];
  }
}

const bounds = (all: Strokes) => { let l = 1e4, t = 1e4, r = -1e4, b = -1e4; for (const s of all) for (let i = 0; i < s.length; i += 2) { l = Math.min(l, s[i]!); r = Math.max(r, s[i]!); t = Math.min(t, s[i + 1]!); b = Math.max(b, s[i + 1]!); } return { l, t, r, b }; };

/** Scales a drawing into a box; `low` stands it on the box's floor instead of centring it. */
function fit(all: Strokes, x: number, y: number, w: number, h: number, low = false): Strokes {
  const { l, t, r, b } = bounds(all), k = Math.min(w / Math.max(1, r - l), h / Math.max(1, b - t)), dx = x + (w - (r - l) * k) / 2 - l * k, dy = y + (h - (b - t) * k) / (low ? 1 : 2) - t * k;
  return all.map((s) => s.map((v, i) => Math.round(i % 2 ? v * k + dy : v * k + dx)));
}

const SKY = new Set(['sun', 'moon', 'cloud', 'UFO', 'balloon', 'bee', 'lightning', 'rain', 'rocket', 'island', 'sailboat', 'heart']);

const BY_TEXT = new Map(DRAW_PROMPTS.map((d) => [d.text, d]));

/**
 * What a CPU player draws for a prompt: strokes as flat x,y lists in 0..1000, or null for a prompt without a recipe.
 * Pass `rng` for a wobbly, slightly different drawing every time.
 */
export function doodleFor(prompt: DrawPrompt | string, rng?: Rng): number[][] | null {
  const recipe = BY_TEXT.get(typeof prompt === 'string' ? prompt : prompt.text)?.doodle;
  if (!recipe) return null;
  const tokens = recipe.split(' '), names = tokens.filter((t) => t !== '/' && !t.startsWith('+')), moods = tokens.filter((t) => t.startsWith('+')).map((t) => t.slice(1));
  const [first, second] = names.map((n) => sketchOf(n.replace(/_/g, ' ')));
  if (!first) return null;
  const { l, t, r } = bounds(first), name = names[0]!.replace(/_/g, ' '), box = { left: l, right: r, top: t };
  const face = FACES[name] ?? FACES[names[0]!] ?? { x: (l + r) / 2, y: (t + bounds(first).b) / 2, s: Math.min(110, (r - l) * 0.24) };
  let main = [...first, ...moods.flatMap((m) => extra(m, face, box))];
  if (!second) main = fit(main, 90, 60, 820, 880);
  // Riders stand on the thing below, overlapping a little so that they look seated rather than balanced.
  else if (tokens.includes('/')) main = [...fit(main, 200, 30, 600, 530, true), ...fit(second, 150, 500, 700, 460)];
  // Next to each other: on the same floor, unless the second thing belongs in the sky.
  else main = [...fit(main, 40, 200, 530, 740, true), ...(SKY.has(names[1]!) ? fit(second, 590, 70, 350, 430) : fit(second, 590, 330, 350, 610, true))];
  return rng ? roughen(main, rng, 0.7) : main;
}
