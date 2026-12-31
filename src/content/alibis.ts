/**
 * Scenes for the alibi game: where everybody was, and what the inspector wants to know about it afterwards.
 *
 * House rules: four answers of the same size and the same silliness, so that none of them is "the obvious one" and only an agreement helps.
 * If there is a sensible answer (keys for the zookeeper, a flag for the moon), it is not on the list. The eight questions of a scene never touch the same thing twice.
 * A picture appears once per scene at most. The order means nothing: the game shuffles.
 */

/** Everything the game has to be able to draw. Each one is a few plain shapes; the label does the joke. */
export const ALIBI_PICS = [
  // animals
  'bear', 'camel', 'chicken', 'cow', 'crab', 'dog', 'duck', 'elephant', 'fish', 'flamingo', 'frog', 'goose', 'hedgehog', 'octopus', 'owl', 'penguin', 'pig', 'sheep', 'snail', 'tortoise', 'whale',
  // characters
  'clown', 'ghost', 'granny', 'knight', 'mermaid', 'pirate', 'robot', 'snowman', 'wizard',
  // food
  'banana', 'cake', 'carrot', 'cheese', 'egg', 'lemon', 'melon', 'mushroom', 'onion', 'pancakes', 'pizza', 'popcorn', 'pretzel', 'sausage', 'soup',
  // ways to travel
  'bicycle', 'boat', 'bus', 'helicopter', 'rocket', 'scooter', 'sledge', 'tractor', 'train',
  // sky
  'cloud', 'lightning', 'moon', 'rainbow', 'snowflake', 'sun',
  // things to wear
  'button', 'glove', 'hat', 'moustache', 'scarf', 'shoe', 'sock',
  // things that make a noise
  'accordion', 'bell', 'drum', 'guitar', 'piano', 'trumpet',
  // household
  'bathtub', 'broom', 'cactus', 'clock', 'door', 'feather', 'ladder', 'lamp', 'letter', 'map', 'pillow', 'sofa', 'spoon', 'teapot', 'trophy', 'umbrella', 'vase',
] as const;
export type AlibiPic = (typeof ALIBI_PICS)[number];

export interface AlibiOption { /** at most 14 characters */ label: string; pic: AlibiPic }
export interface AlibiQuestion { ask: string; options: [AlibiOption, AlibiOption, AlibiOption, AlibiOption] }
export interface AlibiScene { id: string; /** short title for signs and captions */ place: string; /** read out at the start */ line: string; /** exactly eight */ questions: AlibiQuestion[] }

type Pair = [label: string, pic: AlibiPic];
const opt = ([label, pic]: Pair): AlibiOption => ({ label, pic });
const q = (ask: string, a: Pair, b: Pair, c: Pair, d: Pair): AlibiQuestion => ({ ask, options: [opt(a), opt(b), opt(c), opt(d)] });

export const ALIBIS: AlibiScene[] = [
  {
    id: 'zoo', place: 'The zoo', line: 'Last night you were all at the zoo.',
    questions: [
      q('Which animal escaped?', ['The penguin', 'penguin'], ['The tortoise', 'tortoise'], ['The octopus', 'octopus'], ['The flamingo', 'flamingo']),
      q('What flavour was the ice cream?', ['Sausage', 'sausage'], ['Soup', 'soup'], ['Mushroom', 'mushroom'], ['Onion', 'onion']),
      q('How did you get there?', ['By helicopter', 'helicopter'], ['By tractor', 'tractor'], ['By canoe', 'boat'], ['By sledge', 'sledge']),
      q('What was the weather like?', ['Fog', 'cloud'], ['Hail', 'snowflake'], ['Thunder', 'lightning'], ['Heatwave', 'sun']),
      q('What did the parrot say?', ['Nice hat!', 'hat'], ['Wrong bus!', 'bus'], ['More cheese!', 'cheese'], ['Hide the cake!', 'cake']),
      q('What had the zookeeper lost?', ['His ladder', 'ladder'], ['His moustache', 'moustache'], ['His left boot', 'shoe'], ['His trumpet', 'trumpet']),
      q('What did you bring home?', ['A huge egg', 'egg'], ['A goose lamp', 'lamp'], ['A pig clock', 'clock'], ['A crab scarf', 'scarf']),
      q('What did the monkey throw?', ['A pizza', 'pizza'], ['A drum', 'drum'], ['A ukulele', 'guitar'], ['A pillow', 'pillow']),
    ],
  },
  {
    id: 'wedding', place: 'The wedding', line: 'On Saturday you were all at a wedding.',
    questions: [
      q('What stood on top of the cake?', ['A cactus', 'cactus'], ['A sausage', 'sausage'], ['A toy tractor', 'tractor'], ['A live duck', 'duck']),
      q('What was your present?', ['A ladder', 'ladder'], ['A goldfish', 'fish'], ['A bathtub', 'bathtub'], ['A single sock', 'sock']),
      q('Which instrument never stopped?', ['The accordion', 'accordion'], ['The bell', 'bell'], ['The drum', 'drum'], ['The guitar', 'guitar']),
      q('Where did they find the ring?', ['In the soup', 'soup'], ['In the piano', 'piano'], ['In the cheese', 'cheese'], ['In a shoe', 'shoe']),
      q('How did the couple arrive?', ['On a camel', 'camel'], ['On a sledge', 'sledge'], ['On a scooter', 'scooter'], ['On an elephant', 'elephant']),
      q('What was Grandad’s dance called?', ['The Crab', 'crab'], ['The Broom', 'broom'], ['The Teapot', 'teapot'], ['The Helicopter', 'helicopter']),
      q('What did the bride throw?', ['A pillow', 'pillow'], ['A pancake', 'pancakes'], ['An umbrella', 'umbrella'], ['A carrot', 'carrot']),
      q('Who married them?', ['A wizard', 'wizard'], ['A pirate', 'pirate'], ['A robot', 'robot'], ['A clown', 'clown']),
    ],
  },
  {
    id: 'museum', place: 'The museum', line: 'Last night you all slept in the museum.',
    questions: [
      q('What did you sleep in?', ['An old canoe', 'boat'], ['A Roman bath', 'bathtub'], ['A giant vase', 'vase'], ['A dinosaur egg', 'egg']),
      q('What moved when nobody was looking?', ['The wax pirate', 'pirate'], ['The mermaid', 'mermaid'], ['The stone owl', 'owl'], ['The mammoth', 'elephant']),
      q('What was the guard’s midnight snack?', ['Wet pancakes', 'pancakes'], ['Raw onion', 'onion'], ['Dry soup', 'soup'], ['Fizzy fish', 'fish']),
      q('What was missing from the painting?', ['The moon', 'moon'], ['The cow', 'cow'], ['The sheep', 'sheep'], ['The moustache', 'moustache']),
      q('What was the oldest thing there?', ['A pretzel', 'pretzel'], ['A sock', 'sock'], ['A broom', 'broom'], ['A button', 'button']),
      q('What set off the alarm?', ['A rubber duck', 'duck'], ['A small drum', 'drum'], ['A pink feather', 'feather'], ['A lost snail', 'snail']),
      q('What did the audio guide say?', ['Mind the goose', 'goose'], ['Feed the lamp', 'lamp'], ['Follow the pig', 'pig'], ['Thank the frog', 'frog']),
      q('Where was the toilet?', ['By the whale', 'whale'], ['By the rocket', 'rocket'], ['By the piano', 'piano'], ['By the bear', 'bear']),
    ],
  },
  {
    id: 'ship', place: 'The ship', line: 'Last week you were all on a ship.',
    questions: [
      q('What sat on the captain’s shoulder?', ['A crab', 'crab'], ['A hen', 'chicken'], ['A frog', 'frog'], ['A small dog', 'dog']),
      q('What was the ship called?', ['The Wet Sock', 'sock'], ['The Old Teapot', 'teapot'], ['The Big Onion', 'onion'], ['The Shy Goose', 'goose']),
      q('Which soup was served every day?', ['Banana soup', 'banana'], ['Pancake soup', 'pancakes'], ['Popcorn soup', 'popcorn'], ['Pretzel soup', 'pretzel']),
      q('What floated past?', ['A piano', 'piano'], ['A sofa', 'sofa'], ['A camel', 'camel'], ['A snowman', 'snowman']),
      q('Who was steering?', ['A clown', 'clown'], ['A ghost', 'ghost'], ['A robot', 'robot'], ['A bear', 'bear']),
      q('What was the evening show?', ['Spoon juggling', 'spoon'], ['Ladder dancing', 'ladder'], ['Hat throwing', 'hat'], ['Bell wrestling', 'bell']),
      q('What was the island shaped like?', ['A boot', 'shoe'], ['A fried egg', 'egg'], ['A tortoise', 'tortoise'], ['A guitar', 'guitar']),
      q('What did the bottle message say?', ['Send lemons', 'lemon'], ['Send pillows', 'pillow'], ['Send a wizard', 'wizard'], ['Send more cake', 'cake']),
    ],
  },
  {
    id: 'camping', place: 'The campsite', line: 'Last weekend you all went camping.',
    questions: [
      q('What did you forget to pack?', ['The vase', 'vase'], ['The teapot', 'teapot'], ['The cactus', 'cactus'], ['The broom', 'broom']),
      q('Who visited the tent at night?', ['A penguin', 'penguin'], ['A camel', 'camel'], ['A pig', 'pig'], ['A goose', 'goose']),
      q('What was for dinner?', ['Burnt soup', 'soup'], ['Burnt egg', 'egg'], ['Burnt melon', 'melon'], ['Burnt cheese', 'cheese']),
      q('What was the scary story about?', ['A hungry sofa', 'sofa'], ['A wet glove', 'glove'], ['A lost button', 'button'], ['A slow snail', 'snail']),
      q('What did the lake give back?', ['A bicycle', 'bicycle'], ['A trumpet', 'trumpet'], ['A bathtub', 'bathtub'], ['A trophy', 'trophy']),
      q('What did you follow to get there?', ['A duck', 'duck'], ['A rainbow', 'rainbow'], ['A tractor', 'tractor'], ['A bus', 'bus']),
      q('What was stuck in the tree?', ['A rowing boat', 'boat'], ['A red shoe', 'shoe'], ['An accordion', 'accordion'], ['An umbrella', 'umbrella']),
      q('What did the snoring sound like?', ['A whale', 'whale'], ['A train', 'train'], ['A rusty door', 'door'], ['An old piano', 'piano']),
    ],
  },
  {
    id: 'supermarket', place: 'The supermarket', line: 'Yesterday you were all in the supermarket.',
    questions: [
      q('What was on special offer?', ['Left gloves', 'glove'], ['Square eggs', 'egg'], ['Used pillows', 'pillow'], ['Blue bananas', 'banana']),
      q('What was on your shopping list?', ['One lemon', 'lemon'], ['One pretzel', 'pretzel'], ['One mushroom', 'mushroom'], ['One pancake', 'pancakes']),
      q('What was blocking aisle five?', ['A sofa', 'sofa'], ['A cow', 'cow'], ['A snowman', 'snowman'], ['A rowing boat', 'boat']),
      q('Who did the loudspeaker ask for?', ['Any wizard', 'wizard'], ['Any pirate', 'pirate'], ['Any knight', 'knight'], ['Any mermaid', 'mermaid']),
      q('Who was sitting in your trolley?', ['A penguin', 'penguin'], ['A robot', 'robot'], ['A granny', 'granny'], ['A bear', 'bear']),
      q('What was the free sample?', ['Cactus juice', 'cactus'], ['Fish popcorn', 'popcorn'], ['Onion cake', 'cake'], ['Soup on toast', 'soup']),
      q('What music was playing?', ['Sad trumpet', 'trumpet'], ['Slow accordion', 'accordion'], ['Loud bell', 'bell'], ['Whale song', 'whale']),
      q('What did you pay with?', ['Buttons', 'button'], ['Feathers', 'feather'], ['Carrots', 'carrot'], ['Love letters', 'letter']),
    ],
  },
  {
    id: 'castle', place: 'The castle', line: 'You all spent last night in a castle.',
    questions: [
      q('Who opened the door?', ['A granny', 'granny'], ['A pirate', 'pirate'], ['A penguin', 'penguin'], ['A clown', 'clown']),
      q('What was the ghost afraid of?', ['Mushrooms', 'mushroom'], ['Brooms', 'broom'], ['Ducks', 'duck'], ['Buttons', 'button']),
      q('What was behind the bookcase?', ['A bus', 'bus'], ['A cow', 'cow'], ['A tiny beach', 'sun'], ['A piano', 'piano']),
      q('What was in the royal pie?', ['A feather', 'feather'], ['A spoon', 'spoon'], ['A letter', 'letter'], ['A frog', 'frog']),
      q('What kept you awake?', ['An owl', 'owl'], ['A bell', 'bell'], ['A cuckoo clock', 'clock'], ['An accordion', 'accordion']),
      q('What was on the castle flag?', ['A snail', 'snail'], ['A sausage', 'sausage'], ['A teapot', 'teapot'], ['A sheep', 'sheep']),
      q('What swam in the moat?', ['An octopus', 'octopus'], ['A whale', 'whale'], ['A mermaid', 'mermaid'], ['A crab', 'crab']),
      q('What was up in the tower?', ['A rocket', 'rocket'], ['A bathtub', 'bathtub'], ['A flamingo', 'flamingo'], ['A tractor', 'tractor']),
    ],
  },
  {
    id: 'mountain', place: 'The mountain', line: 'On Sunday you were all up a mountain.',
    questions: [
      q('How did you get up there?', ['By ladder', 'ladder'], ['By camel', 'camel'], ['By tractor', 'tractor'], ['By scooter', 'scooter']),
      q('What was at the very top?', ['A bus stop', 'bus'], ['A bathtub', 'bathtub'], ['A pizza oven', 'pizza'], ['A piano', 'piano']),
      q('What did the echo answer?', ['Bring soup!', 'soup'], ['Shut the door!', 'door'], ['Too early!', 'clock'], ['Ask Grandma!', 'granny']),
      q('What was in the heaviest bag?', ['Nine melons', 'melon'], ['Forty spoons', 'spoon'], ['Six trophies', 'trophy'], ['Ten bells', 'bell']),
      q('What did your snowman look like?', ['A chicken', 'chicken'], ['A vase', 'vase'], ['A pirate', 'pirate'], ['An onion', 'onion']),
      q('What did the mountain goat eat?', ['The map', 'map'], ['One glove', 'glove'], ['The scarf', 'scarf'], ['The umbrella', 'umbrella']),
      q('What did the hut serve?', ['Banana stew', 'banana'], ['Egg on egg', 'egg'], ['Wet pretzel', 'pretzel'], ['Carrot tea', 'carrot']),
      q('Who overtook you going down?', ['A snail', 'snail'], ['A penguin', 'penguin'], ['A cow', 'cow'], ['A robot', 'robot']),
    ],
  },
  {
    id: 'moon', place: 'The moon', line: 'Last Tuesday you were all on the moon.',
    questions: [
      q('What did the moon taste of?', ['Pancakes', 'pancakes'], ['Lemon', 'lemon'], ['Fish', 'fish'], ['Popcorn', 'popcorn']),
      q('Who was already there?', ['A cow', 'cow'], ['A granny', 'granny'], ['A knight', 'knight'], ['A snowman', 'snowman']),
      q('What did you leave up there?', ['A broom', 'broom'], ['An umbrella', 'umbrella'], ['A sock', 'sock'], ['A cactus', 'cactus']),
      q('What floated away?', ['The spoon', 'spoon'], ['The sofa', 'sofa'], ['The map', 'map'], ['The dog', 'dog']),
      q('What was the rocket built from?', ['Two bathtubs', 'bathtub'], ['Two buses', 'bus'], ['Two teapots', 'teapot'], ['Two ladders', 'ladder']),
      q('What was the launch password?', ['Flamingo', 'flamingo'], ['Moustache', 'moustache'], ['Pretzel', 'pretzel'], ['Trumpet', 'trumpet']),
      q('What did the alien ask for?', ['A pillow', 'pillow'], ['A scarf', 'scarf'], ['A bicycle', 'bicycle'], ['A clock', 'clock']),
      q('What did you land on?', ['A whale', 'whale'], ['A train', 'train'], ['A tortoise', 'tortoise'], ['A big cake', 'cake']),
    ],
  },
  {
    id: 'television', place: 'The TV studio', line: 'Last night you were all on live television.',
    questions: [
      q('What was the show about?', ['Ladders', 'ladder'], ['Owls', 'owl'], ['Soup', 'soup'], ['Left shoes', 'shoe']),
      q('Who was the other guest?', ['A mermaid', 'mermaid'], ['A robot', 'robot'], ['A pirate', 'pirate'], ['A penguin', 'penguin']),
      q('What did you win?', ['One glove', 'glove'], ['A camel', 'camel'], ['Half a boat', 'boat'], ['A cactus', 'cactus']),
      q('What walked across the set?', ['A goose', 'goose'], ['A cow', 'cow'], ['A crab', 'crab'], ['A hedgehog', 'hedgehog']),
      q('What did the host’s hair look like?', ['A cloud', 'cloud'], ['A chicken', 'chicken'], ['A mushroom', 'mushroom'], ['A cake', 'cake']),
      q('What was the advert for?', ['Folding melons', 'melon'], ['Quiet drums', 'drum'], ['Talking spoons', 'spoon'], ['Wet umbrellas', 'umbrella']),
      q('What did the forecast promise?', ['Indoor snow', 'snowflake'], ['Slow lightning', 'lightning'], ['Dry rainbows', 'rainbow'], ['Extra moons', 'moon']),
      q('What was your dressing room?', ['A bus', 'bus'], ['A bathtub', 'bathtub'], ['A train', 'train'], ['A helicopter', 'helicopter']),
    ],
  },
  {
    id: 'farm', place: 'The farm', line: 'This morning you were all on a farm.',
    questions: [
      q('What woke you up?', ['A trumpet', 'trumpet'], ['A helicopter', 'helicopter'], ['A snoring pig', 'pig'], ['A loud drum', 'drum']),
      q('What was in the haystack?', ['An octopus', 'octopus'], ['A wizard', 'wizard'], ['A sofa', 'sofa'], ['A bus', 'bus']),
      q('What did the hen lay?', ['A lemon', 'lemon'], ['A button', 'button'], ['A small bell', 'bell'], ['A light bulb', 'lamp']),
      q('What was the scarecrow wearing?', ['One glove', 'glove'], ['A party hat', 'hat'], ['A moustache', 'moustache'], ['A scarf', 'scarf']),
      q('What was growing in the field?', ['Loud carrots', 'carrot'], ['Hairy onions', 'onion'], ['Tiny melons', 'melon'], ['Shy mushrooms', 'mushroom']),
      q('What pulled the cart?', ['Forty ducks', 'duck'], ['Two penguins', 'penguin'], ['One elephant', 'elephant'], ['Six snails', 'snail']),
      q('What was the sheepdog called?', ['Pancake', 'pancakes'], ['Teapot', 'teapot'], ['Sausage', 'sausage'], ['Mister Boots', 'shoe']),
      q('What was painted on the barn?', ['A whale', 'whale'], ['A rocket', 'rocket'], ['A mermaid', 'mermaid'], ['A rainbow', 'rainbow']),
    ],
  },
  {
    id: 'grandma', place: 'Grandma’s party', line: 'Yesterday you were all at Grandma’s birthday party.',
    questions: [
      q('What shape was the cake?', ['A hedgehog', 'hedgehog'], ['A tractor', 'tractor'], ['A boot', 'shoe'], ['A guitar', 'guitar']),
      q('What was her favourite present?', ['A drum kit', 'drum'], ['A scooter', 'scooter'], ['A pet frog', 'frog'], ['A cactus', 'cactus']),
      q('Who turned up uninvited?', ['A goose', 'goose'], ['A ghost', 'ghost'], ['A pirate', 'pirate'], ['A robot', 'robot']),
      q('What did Grandma dance with?', ['A broom', 'broom'], ['A lamp', 'lamp'], ['A snowman', 'snowman'], ['A big dog', 'dog']),
      q('What was in the sandwiches?', ['Only onion', 'onion'], ['Only lemon', 'lemon'], ['Only soup', 'soup'], ['Only pretzel', 'pretzel']),
      q('Which game did you play?', ['Sock bowling', 'sock'], ['Spoon tennis', 'spoon'], ['Hat football', 'hat'], ['Pillow chess', 'pillow']),
      q('What was Grandma’s old job?', ['Moon pilot', 'moon'], ['Sheep barber', 'sheep'], ['Whale singer', 'whale'], ['Owl teacher', 'owl']),
      q('What blew out the candles?', ['An elephant', 'elephant'], ['A trumpet', 'trumpet'], ['A helicopter', 'helicopter'], ['An accordion', 'accordion']),
    ],
  },
  {
    id: 'night-train', place: 'The night train', line: 'Last night you all took the night train.',
    questions: [
      q('Who had the top bunk?', ['A camel', 'camel'], ['A knight', 'knight'], ['A ghost', 'ghost'], ['A bear', 'bear']),
      q('What made the train stop?', ['A hedgehog', 'hedgehog'], ['A snail', 'snail'], ['A tortoise', 'tortoise'], ['A duck', 'duck']),
      q('What did the conductor collect?', ['Buttons', 'button'], ['Feathers', 'feather'], ['Odd socks', 'sock'], ['Spoons', 'spoon']),
      q('What was on the snack trolley?', ['Boiled pizza', 'pizza'], ['Loose soup', 'soup'], ['Flat popcorn', 'popcorn'], ['Fried lemons', 'lemon']),
      q('What did you pass at midnight?', ['A giant shoe', 'shoe'], ['A lost tractor', 'tractor'], ['A sad snowman', 'snowman'], ['A small rocket', 'rocket']),
      q('What did the whistle sound like?', ['An angry goose', 'goose'], ['A hot teapot', 'teapot'], ['A sad trumpet', 'trumpet'], ['A shy owl', 'owl']),
      q('What did you leave on board?', ['A ladder', 'ladder'], ['A cactus', 'cactus'], ['A goldfish', 'fish'], ['A trophy', 'trophy']),
      q('What was the last station called?', ['Much Cheese', 'cheese'], ['Upper Sausage', 'sausage'], ['Old Banana', 'banana'], ['Little Broom', 'broom']),
    ],
  },
  {
    id: 'restaurant', place: 'The restaurant', line: 'Last night you all dined somewhere very fancy.',
    questions: [
      q('What was the soup served in?', ['A boot', 'shoe'], ['A top hat', 'hat'], ['A trumpet', 'trumpet'], ['A vase', 'vase']),
      q('What was the secret ingredient?', ['Moonlight', 'moon'], ['Thunder', 'lightning'], ['Wet wool', 'sheep'], ['Feathers', 'feather']),
      q('What was the napkin folded into?', ['A camel', 'camel'], ['A crab', 'crab'], ['A tractor', 'tractor'], ['A helicopter', 'helicopter']),
      q('What did you order by mistake?', ['The sofa', 'sofa'], ['The lamp', 'lamp'], ['The piano', 'piano'], ['The door', 'door']),
      q('Who sat at the next table?', ['A ghost', 'ghost'], ['A robot', 'robot'], ['A snowman', 'snowman'], ['A mermaid', 'mermaid']),
      q('What was under the silver lid?', ['A frog', 'frog'], ['A letter', 'letter'], ['A button', 'button'], ['A tiny pizza', 'pizza']),
      q('What was the waiter riding?', ['A scooter', 'scooter'], ['A tortoise', 'tortoise'], ['A sledge', 'sledge'], ['A pig', 'pig']),
      q('What came with the bill?', ['A pillow', 'pillow'], ['A trophy', 'trophy'], ['A lemon', 'lemon'], ['A map', 'map']),
    ],
  },
  {
    id: 'opera', place: 'The opera', line: 'On Friday you were all at the opera.',
    questions: [
      q('What was the opera about?', ['A lost spoon', 'spoon'], ['A jealous egg', 'egg'], ['A brave sock', 'sock'], ['A sad pizza', 'pizza']),
      q('Who was conducting?', ['A penguin', 'penguin'], ['A chicken', 'chicken'], ['A granny', 'granny'], ['A crab', 'crab']),
      q('What did the conductor wave?', ['A carrot', 'carrot'], ['A feather', 'feather'], ['A broom', 'broom'], ['A sausage', 'sausage']),
      q('What was the dragon made of?', ['Old sofas', 'sofa'], ['Umbrellas', 'umbrella'], ['Pillows', 'pillow'], ['Ladders', 'ladder']),
      q('What rang during the big song?', ['A cow bell', 'cow'], ['A doorbell', 'door'], ['A bicycle bell', 'bicycle'], ['An alarm clock', 'clock']),
      q('What did the high note crack?', ['A button', 'button'], ['A melon', 'melon'], ['A teapot', 'teapot'], ['A trophy', 'trophy']),
      q('What was served in the break?', ['Fish cocoa', 'fish'], ['Cheese cocoa', 'cheese'], ['Onion cocoa', 'onion'], ['Pretzel cocoa', 'pretzel']),
      q('Whose hat blocked your view?', ['A wizard’s', 'wizard'], ['A clown’s', 'clown'], ['A snowman’s', 'snowman'], ['A knight’s', 'knight']),
    ],
  },
];

/** The last question is about one of the suspects, so these fit every scene. Being named must be a story, never an insult. */
export const ALIBI_CLOSERS: string[] = [
  'Who had the idea?',
  'Who fell in first?',
  'Who started the singing?',
  'Who lost a shoe?',
  'Who laughed at the wrong moment?',
  'Who ate the last biscuit?',
  'Who fell asleep standing up?',
  'Who said “follow me”?',
];
