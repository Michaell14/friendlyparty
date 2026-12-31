import type { TriviaQuestion } from './types';

export interface OrderItem {
  /** at most 16 characters, fits a hen's sign and a row on the phone */
  label: string;
  /** what decides the order; only comparable within its own set (years count BC as negative) */
  value: number;
  /** the same value the way people read it, for the reveal */
  show: string;
}
export interface OrderSet {
  cat: TriviaQuestion['cat'];
  /** 1 easy, 2 medium, 3 hard */
  d: 1 | 2 | 3;
  /** always starts with the direction, "Heaviest first: …" */
  ask: string;
  /** signs at the two ends of the perch */
  from: string; to: string;
  /** five things in the right order, `from` end first: shuffle before showing */
  items: [OrderItem, OrderItem, OrderItem, OrderItem, OrderItem];
}

/**
 * Five things to put in order. Neighbours are at least 15 % apart, or a whole countable thing that nobody disputes,
 * and nothing depends on a record that falls every year. Weights and sizes of animals are typical adults.
 */
export const ORDERS: OrderSet[] = [
  // nature
  { cat: 'nature', d: 1, ask: 'Heaviest first: who breaks the zoo’s scales?', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Elephant', value: 6000, show: '6,000 kg' }, { label: 'White rhino', value: 2300, show: '2,300 kg' }, { label: 'Giraffe', value: 1200, show: '1,200 kg' }, { label: 'Polar bear', value: 450, show: '450 kg' }, { label: 'Lion', value: 190, show: '190 kg' }] },
  { cat: 'nature', d: 1, ask: 'Heaviest first: everybody on the farm', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Cow', value: 650, show: '650 kg' }, { label: 'Pig', value: 200, show: '200 kg' }, { label: 'Sheep', value: 80, show: '80 kg' }, { label: 'Goose', value: 5, show: '5 kg' }, { label: 'Hen', value: 2, show: '2 kg' }] },
  { cat: 'nature', d: 2, ask: 'Heaviest first: birds on the bathroom scales', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Ostrich', value: 104, show: '104 kg' }, { label: 'Emperor penguin', value: 30, show: '30 kg' }, { label: 'Mute swan', value: 11, show: '11 kg' }, { label: 'Herring gull', value: 1, show: '1 kg' }, { label: 'Robin', value: 0.018, show: '18 g' }] },
  { cat: 'nature', d: 3, ask: 'Heaviest first: brains, which are not everything', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Sperm whale', value: 7800, show: '7.8 kg' }, { label: 'Elephant', value: 4800, show: '4.8 kg' }, { label: 'Human', value: 1400, show: '1.4 kg' }, { label: 'Cat', value: 30, show: '30 g' }, { label: 'Hen', value: 4, show: '4 g' }] },
  { cat: 'nature', d: 1, ask: 'Heaviest first: one egg each, freshly laid', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Ostrich egg', value: 1400, show: '1.4 kg' }, { label: 'Emu egg', value: 600, show: '600 g' }, { label: 'Goose egg', value: 140, show: '140 g' }, { label: 'Hen’s egg', value: 60, show: '60 g' }, { label: 'Quail egg', value: 10, show: '10 g' }] },
  { cat: 'nature', d: 1, ask: 'Most legs first: who tidies the most shoes?', from: 'Most legs', to: 'Fewest legs', items: [
    { label: 'Stone centipede', value: 30, show: '30 legs' }, { label: 'Woodlouse', value: 14, show: '14 legs' }, { label: 'Crab', value: 10, show: '10 legs' }, { label: 'Spider', value: 8, show: '8 legs' }, { label: 'Ladybird', value: 6, show: '6 legs' }] },
  { cat: 'nature', d: 2, ask: 'Most eyes first: who is hard to sneak up on?', from: 'Most eyes', to: 'Fewest eyes', items: [
    { label: 'Scallop', value: 200, show: 'up to 200 eyes' }, { label: 'Box jellyfish', value: 24, show: '24 eyes' }, { label: 'Honeybee', value: 5, show: '5 eyes' }, { label: 'Hen', value: 2, show: '2 eyes' }, { label: 'Earthworm', value: 0, show: '0 eyes' }] },
  { cat: 'nature', d: 2, ask: 'Most teeth first: the dentist’s waiting room', from: 'Most teeth', to: 'Fewest teeth', items: [
    { label: 'Garden snail', value: 14_000, show: '14,000 teeth' }, { label: 'Opossum', value: 50, show: '50 teeth' }, { label: 'Dog', value: 42, show: '42 teeth' }, { label: 'Human', value: 32, show: '32 teeth' }, { label: 'Hen', value: 0, show: '0 teeth' }] },
  { cat: 'nature', d: 3, ask: 'Most eggs first: how many in one go?', from: 'Most eggs', to: 'Fewest eggs', items: [
    { label: 'Ocean sunfish', value: 300_000_000, show: '300 million' }, { label: 'Common frog', value: 2000, show: 'up to 2,000' }, { label: 'Green turtle', value: 100, show: 'about 100' }, { label: 'Mallard duck', value: 10, show: 'about 10' }, { label: 'Emperor penguin', value: 1, show: '1' }] },
  { cat: 'nature', d: 2, ask: 'Fastest first: animals that are late for something', from: 'Fastest', to: 'Slowest', items: [
    { label: 'Cheetah', value: 100, show: '100 km/h' }, { label: 'Ostrich', value: 70, show: '70 km/h' }, { label: 'Grizzly bear', value: 50, show: '50 km/h' }, { label: 'Elephant', value: 24, show: '24 km/h' }, { label: 'Hen', value: 14, show: '14 km/h' }] },
  { cat: 'nature', d: 2, ask: 'Fastest first: heartbeats per minute, nice and calm', from: 'Fastest', to: 'Slowest', items: [
    { label: 'Mouse', value: 600, show: '600 beats' }, { label: 'Hen', value: 275, show: '275 beats' }, { label: 'Human', value: 70, show: '70 beats' }, { label: 'Elephant', value: 30, show: '30 beats' }, { label: 'Diving whale', value: 6, show: '6 beats' }] },
  { cat: 'nature', d: 2, ask: 'Longest life first: who needs the most candles?', from: 'Longest life', to: 'Shortest life', items: [
    { label: 'Greenland shark', value: 270, show: '270 years' }, { label: 'Giant tortoise', value: 150, show: '150 years' }, { label: 'Elephant', value: 65, show: '65 years' }, { label: 'Horse', value: 28, show: '28 years' }, { label: 'House mouse', value: 2, show: '2 years' }] },
  { cat: 'nature', d: 3, ask: 'Shortest life first: who should not start a series?', from: 'Shortest life', to: 'Longest life', items: [
    { label: 'Adult mayfly', value: 1, show: '1 day' }, { label: 'Housefly', value: 21, show: '3 weeks' }, { label: 'Hamster', value: 730, show: '2 years' }, { label: 'Guinea pig', value: 2190, show: '6 years' }, { label: 'House cat', value: 5475, show: '15 years' }] },
  { cat: 'nature', d: 2, ask: 'Longest first: how long until the baby arrives?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Elephant', value: 669, show: '22 months' }, { label: 'Donkey', value: 365, show: '12 months' }, { label: 'Human', value: 274, show: '9 months' }, { label: 'Dog', value: 63, show: '63 days' }, { label: 'Golden hamster', value: 16, show: '16 days' }] },
  { cat: 'nature', d: 3, ask: 'Longest first: sitting on the egg until it hatches', from: 'Longest', to: 'Shortest', items: [
    { label: 'Kiwi', value: 80, show: '80 days' }, { label: 'Emperor penguin', value: 65, show: '65 days' }, { label: 'Ostrich', value: 42, show: '42 days' }, { label: 'Hen', value: 21, show: '21 days' }, { label: 'Robin', value: 13, show: '13 days' }] },
  { cat: 'nature', d: 2, ask: 'Sleepiest first: hours of sleep a day', from: 'Sleepiest', to: 'Most awake', items: [
    { label: 'Little brown bat', value: 20, show: '20 hours' }, { label: 'House cat', value: 13, show: '13 hours' }, { label: 'Human', value: 8, show: '8 hours' }, { label: 'Cow', value: 4, show: '4 hours' }, { label: 'Wild elephant', value: 2, show: '2 hours' }] },
  { cat: 'nature', d: 2, ask: 'Deepest first: how far down can they dive?', from: 'Deepest', to: 'Shallowest', items: [
    { label: 'Beaked whale', value: 2992, show: '2,992 m' }, { label: 'Sea turtle', value: 1280, show: '1,280 m' }, { label: 'Emperor penguin', value: 564, show: '564 m' }, { label: 'Sea otter', value: 100, show: '100 m' }, { label: 'Holiday diver', value: 40, show: '40 m' }] },
  { cat: 'nature', d: 2, ask: 'Longest first: the record holders, nose to tail', from: 'Longest', to: 'Shortest', items: [
    { label: 'Blue whale', value: 30, show: '30 m' }, { label: 'Whale shark', value: 19, show: '19 m' }, { label: 'Giant squid', value: 12, show: '12 m' }, { label: 'Crocodile', value: 6.2, show: '6.2 m' }, { label: 'Komodo dragon', value: 3.1, show: '3.1 m' }] },
  { cat: 'nature', d: 2, ask: 'Oldest first: who turned up on Earth when?', from: 'Oldest', to: 'Newest', items: [
    { label: 'Jellyfish', value: 505, show: '505 million years' }, { label: 'Trees', value: 385, show: '385 million years' }, { label: 'Dinosaurs', value: 230, show: '230 million years' }, { label: 'T. rex', value: 68, show: '68 million years' }, { label: 'Humans', value: 0.3, show: '300,000 years' }] },
  { cat: 'nature', d: 3, ask: 'Longest ago first: when was the last one seen?', from: 'Longest ago', to: 'Most recent', items: [
    { label: 'T. rex', value: 66_000_000, show: '66 million years' }, { label: 'Neanderthal', value: 40_000, show: '40,000 years' }, { label: 'Woolly mammoth', value: 4000, show: '4,000 years' }, { label: 'Dodo', value: 360, show: '360 years' }, { label: 'Tasmanian tiger', value: 90, show: '90 years' }] },

  // science
  { cat: 'science', d: 1, ask: 'Biggest first: planets, measured across the middle', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Jupiter', value: 139_800, show: '139,800 km' }, { label: 'Saturn', value: 116_500, show: '116,500 km' }, { label: 'Earth', value: 12_700, show: '12,700 km' }, { label: 'Mars', value: 6800, show: '6,800 km' }, { label: 'Mercury', value: 4900, show: '4,900 km' }] },
  { cat: 'science', d: 2, ask: 'Shortest year first: where is it always your birthday?', from: 'Shortest year', to: 'Longest year', items: [
    { label: 'Mercury', value: 88, show: '88 days' }, { label: 'Venus', value: 225, show: '225 days' }, { label: 'Mars', value: 687, show: '687 days' }, { label: 'Saturn', value: 10_760, show: '29 years' }, { label: 'Neptune', value: 60_200, show: '165 years' }] },
  { cat: 'science', d: 3, ask: 'Slowest first: one full spin, please', from: 'Slowest', to: 'Fastest', items: [
    { label: 'Venus', value: 243, show: '243 days' }, { label: 'Mercury', value: 59, show: '59 days' }, { label: 'Pluto', value: 6.4, show: '6.4 days' }, { label: 'Earth', value: 1, show: '24 hours' }, { label: 'Jupiter', value: 0.415, show: '10 hours' }] },
  { cat: 'science', d: 2, ask: 'Nearest first: where to go when Earth gets boring', from: 'Nearest', to: 'Farthest', items: [
    { label: 'Space station', value: 400, show: '400 km' }, { label: 'The Moon', value: 384_400, show: '384,400 km' }, { label: 'The Sun', value: 150e6, show: '150 million km' }, { label: 'The next star', value: 3.97e13, show: '4.2 light years' }, { label: 'Milky Way centre', value: 2.46e17, show: '26,000 light years' }] },
  { cat: 'science', d: 2, ask: 'Heaviest first: where does a 5 kg cat weigh the most?', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'On the Sun', value: 140, show: '140 kg' }, { label: 'On Jupiter', value: 12.6, show: '12.6 kg' }, { label: 'On Earth', value: 5, show: '5 kg' }, { label: 'On Mars', value: 1.9, show: '1.9 kg' }, { label: 'On the Moon', value: 0.8, show: '0.8 kg' }] },
  { cat: 'science', d: 2, ask: 'Oldest first: everything was new once', from: 'Oldest', to: 'Newest', items: [
    { label: 'The universe', value: 13_800, show: '13.8 billion years' }, { label: 'The Earth', value: 4500, show: '4.5 billion years' }, { label: 'The first fish', value: 520, show: '520 million years' }, { label: 'The Himalayas', value: 50, show: '50 million years' }, { label: 'Niagara Falls', value: 0.012, show: '12,000 years' }] },
  { cat: 'science', d: 1, ask: 'Hottest first: please do not touch any of these', from: 'Hottest', to: 'Coolest', items: [
    { label: 'Lightning bolt', value: 30_000, show: '30,000 °C' }, { label: 'Sun’s surface', value: 5500, show: '5,500 °C' }, { label: 'Lava', value: 1200, show: '1,200 °C' }, { label: 'Pizza oven', value: 450, show: '450 °C' }, { label: 'Boiling water', value: 100, show: '100 °C' }] },
  { cat: 'science', d: 1, ask: 'Warmest first: pick your seat', from: 'Warmest', to: 'Coldest', items: [
    { label: 'Sauna', value: 85, show: '85 °C' }, { label: 'Drinkable tea', value: 60, show: '60 °C' }, { label: 'Hot bath', value: 39, show: '39 °C' }, { label: 'Living room', value: 21, show: '21 °C' }, { label: 'Fridge', value: 4, show: '4 °C' }] },
  { cat: 'science', d: 2, ask: 'Highest first: how hot must it get to melt?', from: 'Highest', to: 'Lowest', items: [
    { label: 'Tungsten', value: 3422, show: '3,422 °C' }, { label: 'Iron', value: 1538, show: '1,538 °C' }, { label: 'Gold', value: 1064, show: '1,064 °C' }, { label: 'Lead', value: 327, show: '327 °C' }, { label: 'Chocolate', value: 34, show: '34 °C' }] },
  { cat: 'science', d: 2, ask: 'Heaviest first: one litre of each, to take away', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Gold', value: 19_300, show: '19.3 kg' }, { label: 'Lead', value: 11_300, show: '11.3 kg' }, { label: 'Iron', value: 7900, show: '7.9 kg' }, { label: 'Honey', value: 1400, show: '1.4 kg' }, { label: 'Popcorn', value: 35, show: '35 g' }] },
  { cat: 'science', d: 1, ask: 'Fastest first: no stopping on the way', from: 'Fastest', to: 'Slowest', items: [
    { label: 'Light', value: 1.08e9, show: '1.08 billion km/h' }, { label: 'Earth in orbit', value: 107_000, show: '107,000 km/h' }, { label: 'Space station', value: 28_000, show: '28,000 km/h' }, { label: 'Sound in air', value: 1235, show: '1,235 km/h' }, { label: 'Jet airliner', value: 900, show: '900 km/h' }] },
  { cat: 'science', d: 2, ask: 'Slowest first: nobody is rushing you', from: 'Slowest', to: 'Fastest', items: [
    { label: 'Stalactite', value: 0.0001, show: '0.1 mm a year' }, { label: 'Fingernails', value: 0.042, show: '4.2 cm a year' }, { label: 'Hair', value: 0.15, show: '15 cm a year' }, { label: 'Fast bamboo', value: 332, show: '91 cm a day' }, { label: 'Racing snail', value: 87_600, show: '10 m an hour' }] },
  { cat: 'science', d: 2, ask: 'Quickest first: over before you notice', from: 'Quickest', to: 'Slowest', items: [
    { label: 'Camera flash', value: 0.001, show: '0.001 seconds' }, { label: 'Bee’s wingbeat', value: 0.0043, show: '0.0043 seconds' }, { label: 'Blink', value: 0.3, show: '0.3 seconds' }, { label: 'Heartbeat', value: 0.86, show: '0.86 seconds' }, { label: 'Yawn', value: 6, show: '6 seconds' }] },
  { cat: 'science', d: 2, ask: 'Smallest first: bring the good microscope', from: 'Smallest', to: 'Biggest', items: [
    { label: 'Atom', value: 1e-7, show: '0.0000001 mm' }, { label: 'Flu virus', value: 1e-4, show: '0.0001 mm' }, { label: 'Gut bacterium', value: 0.002, show: '0.002 mm' }, { label: 'Red blood cell', value: 0.008, show: '0.008 mm' }, { label: 'Width of a hair', value: 0.07, show: '0.07 mm' }] },
  { cat: 'science', d: 1, ask: 'Loudest first: pardon? Could you say that again?', from: 'Loudest', to: 'Quietest', items: [
    { label: 'Rocket launch', value: 180, show: '180 decibels' }, { label: 'Rock concert', value: 110, show: '110 decibels' }, { label: 'Lawn mower', value: 90, show: '90 decibels' }, { label: 'Conversation', value: 60, show: '60 decibels' }, { label: 'Whisper', value: 30, show: '30 decibels' }] },
  { cat: 'science', d: 2, ask: 'Hungriest first: who needs the most power?', from: 'Hungriest', to: 'Thriftiest', items: [
    { label: 'Kettle', value: 2500, show: '2,500 watts' }, { label: 'Toaster', value: 900, show: '900 watts' }, { label: 'Big television', value: 100, show: '100 watts' }, { label: 'Human brain', value: 20, show: '20 watts' }, { label: 'LED bulb', value: 8, show: '8 watts' }] },
  { cat: 'science', d: 2, ask: 'Most room first: how much data fits in?', from: 'Most room', to: 'Least room', items: [
    { label: 'DVD', value: 4.7e9, show: '4.7 GB' }, { label: 'Music CD', value: 700e6, show: '700 MB' }, { label: 'Floppy disk', value: 1.44e6, show: '1.44 MB' }, { label: 'Apollo computer', value: 72_000, show: '72 KB' }, { label: 'Text message', value: 140, show: '140 bytes' }] },
  { cat: 'science', d: 2, ask: 'Heaviest first: parts of you', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Your skin', value: 4000, show: '4 kg' }, { label: 'Your liver', value: 1500, show: '1.5 kg' }, { label: 'Your heart', value: 300, show: '300 g' }, { label: 'One kidney', value: 150, show: '150 g' }, { label: 'One eyeball', value: 7.5, show: '7.5 g' }] },
  { cat: 'science', d: 2, ask: 'Longest first: still more parts of you', from: 'Longest', to: 'Shortest', items: [
    { label: 'Small intestine', value: 6000, show: '6 m' }, { label: 'Large intestine', value: 1500, show: '1.5 m' }, { label: 'Thigh bone', value: 480, show: '48 cm' }, { label: 'Windpipe', value: 110, show: '11 cm' }, { label: 'Stirrup in ear', value: 3, show: '3 mm' }] },
  { cat: 'science', d: 3, ask: 'Most bones first: count along on yourself', from: 'Most bones', to: 'Fewest bones', items: [
    { label: 'One hand', value: 27, show: '27 bones' }, { label: 'All the ribs', value: 24, show: '24 bones' }, { label: 'The neck', value: 7, show: '7 bones' }, { label: 'Arm without hand', value: 3, show: '3 bones' }, { label: 'One thigh', value: 1, show: '1 bone' }] },
  { cat: 'science', d: 3, ask: 'Most first: what are you made of, by weight?', from: 'Most', to: 'Least', items: [
    { label: 'Oxygen', value: 65, show: '65 %' }, { label: 'Carbon', value: 18, show: '18 %' }, { label: 'Hydrogen', value: 10, show: '10 %' }, { label: 'Nitrogen', value: 3, show: '3 %' }, { label: 'Calcium', value: 1.5, show: '1.5 %' }] },
  { cat: 'science', d: 2, ask: 'Most first: what is in the air you just breathed in?', from: 'Most', to: 'Least', items: [
    { label: 'Nitrogen', value: 78, show: '78 %' }, { label: 'Oxygen', value: 21, show: '21 %' }, { label: 'Argon', value: 0.93, show: '0.93 %' }, { label: 'Carbon dioxide', value: 0.04, show: '0.04 %' }, { label: 'Helium', value: 0.0005, show: '0.0005 %' }] },
  { cat: 'science', d: 2, ask: 'Sourest first: do not lick the last one', from: 'Sourest', to: 'Soapiest', items: [
    { label: 'Lemon juice', value: 2, show: 'pH 2' }, { label: 'Orange juice', value: 3.5, show: 'pH 3.5' }, { label: 'Black coffee', value: 5, show: 'pH 5' }, { label: 'Milk', value: 6.6, show: 'pH 6.6' }, { label: 'Bar of soap', value: 10, show: 'pH 10' }] },

  // history
  { cat: 'history', d: 1, ask: 'Oldest first: buildings on every fridge magnet', from: 'Oldest', to: 'Newest', items: [
    { label: 'Great Pyramid', value: -2560, show: '2560 BC' }, { label: 'Parthenon', value: -432, show: '432 BC' }, { label: 'Colosseum', value: 80, show: 'AD 80' }, { label: 'Taj Mahal', value: 1653, show: '1653' }, { label: 'Eiffel Tower', value: 1889, show: '1889' }] },
  { cat: 'history', d: 2, ask: 'Oldest first: more buildings, more magnets', from: 'Oldest', to: 'Newest', items: [
    { label: 'Hagia Sophia', value: 537, show: 'AD 537' }, { label: 'Angkor Wat', value: 1150, show: '1150' }, { label: 'Machu Picchu', value: 1450, show: '1450' }, { label: 'Big Ben', value: 1859, show: '1859' }, { label: 'Empire State', value: 1931, show: '1931' }] },
  { cat: 'history', d: 1, ask: 'Oldest first: inventions that changed everything', from: 'Oldest', to: 'Newest', items: [
    { label: 'Telescope', value: 1608, show: '1608' }, { label: 'Hot-air balloon', value: 1783, show: '1783' }, { label: 'Telephone', value: 1876, show: '1876' }, { label: 'Aeroplane', value: 1903, show: '1903' }, { label: 'Television', value: 1926, show: '1926' }] },
  { cat: 'history', d: 3, ask: 'Oldest first: the story of your bathroom', from: 'Oldest', to: 'Newest', items: [
    { label: 'Soap', value: -2800, show: '2800 BC' }, { label: 'Toothbrush', value: 1498, show: '1498' }, { label: 'Toilet roll', value: 1891, show: '1891' }, { label: 'Cotton buds', value: 1923, show: '1923' }, { label: 'Electric razor', value: 1931, show: '1931' }] },
  { cat: 'history', d: 3, ask: 'Oldest first: the story of your street', from: 'Oldest', to: 'Newest', items: [
    { label: 'Gas street lamp', value: 1807, show: '1807' }, { label: 'Traffic light', value: 1868, show: '1868' }, { label: 'Petrol car', value: 1886, show: '1886' }, { label: 'Parking meter', value: 1935, show: '1935' }, { label: 'Zebra crossing', value: 1951, show: '1951' }] },
  { cat: 'history', d: 3, ask: 'Oldest first: ways to say “running late”', from: 'Oldest', to: 'Newest', items: [
    { label: 'Fax machine', value: 1843, show: '1843' }, { label: 'Telephone', value: 1876, show: '1876' }, { label: 'Walkie-talkie', value: 1937, show: '1937' }, { label: 'Email', value: 1971, show: '1971' }, { label: 'Text message', value: 1992, show: '1992' }] },
  { cat: 'history', d: 3, ask: 'Oldest first: the story of your wardrobe', from: 'Oldest', to: 'Newest', items: [
    { label: 'Sandals', value: -8000, show: '8000 BC' }, { label: 'Woolly socks', value: 300, show: 'AD 300' }, { label: 'Blue jeans', value: 1873, show: '1873' }, { label: 'Modern zip', value: 1913, show: '1913' }, { label: 'Nylon stockings', value: 1940, show: '1940' }] },
  { cat: 'history', d: 2, ask: 'Oldest first: ways to be broke', from: 'Oldest', to: 'Newest', items: [
    { label: 'Coins', value: -600, show: '600 BC' }, { label: 'Paper money', value: 1024, show: '1024' }, { label: 'Credit card', value: 1950, show: '1950' }, { label: 'Cash machine', value: 1967, show: '1967' }, { label: 'Bitcoin', value: 2009, show: '2009' }] },
  { cat: 'history', d: 2, ask: 'Oldest first: things to do on a rainy Sunday', from: 'Oldest', to: 'Newest', items: [
    { label: 'Yo-yo', value: -440, show: '440 BC' }, { label: 'Jigsaw puzzle', value: 1760, show: '1760' }, { label: 'Teddy bear', value: 1902, show: '1902' }, { label: 'Crossword', value: 1913, show: '1913' }, { label: 'Games console', value: 1972, show: '1972' }] },
  { cat: 'history', d: 1, ask: 'Oldest first: guests, by year of birth', from: 'Oldest', to: 'Youngest', items: [
    { label: 'Cleopatra', value: -69, show: '69 BC' }, { label: 'Joan of Arc', value: 1412, show: '1412' }, { label: 'Shakespeare', value: 1564, show: '1564' }, { label: 'Mozart', value: 1756, show: '1756' }, { label: 'Einstein', value: 1879, show: '1879' }] },
  { cat: 'history', d: 3, ask: 'Oldest first: when did it all begin?', from: 'Oldest', to: 'Newest', items: [
    { label: 'Oxford lectures', value: 1096, show: '1096' }, { label: 'Aztec capital', value: 1325, show: '1325' }, { label: 'Printing press', value: 1450, show: '1450' }, { label: 'The USA', value: 1776, show: '1776' }, { label: 'Germany', value: 1871, show: '1871' }] },
  { cat: 'history', d: 1, ask: 'Earliest first: front pages of the last century or so', from: 'Earliest', to: 'Latest', items: [
    { label: 'Titanic sinks', value: 1912, show: '1912' }, { label: 'Penicillin', value: 1928, show: '1928' }, { label: 'Heart transplant', value: 1967, show: '1967' }, { label: 'Berlin Wall gone', value: 1989, show: '1989' }, { label: 'Euro coins', value: 2002, show: '2002' }] },
  { cat: 'history', d: 2, ask: 'Earliest first: small steps, giant leaps', from: 'Earliest', to: 'Latest', items: [
    { label: 'Satellite', value: 1957, show: '1957' }, { label: 'Human in space', value: 1961, show: '1961' }, { label: 'Moon landing', value: 1969, show: '1969' }, { label: 'Space Shuttle', value: 1981, show: '1981' }, { label: 'Mars rover', value: 1997, show: '1997' }] },
  { cat: 'history', d: 2, ask: 'Earliest first: explorers who got there in the end', from: 'Earliest', to: 'Latest', items: [
    { label: 'Around the world', value: 1522, show: '1522' }, { label: 'The South Pole', value: 1911, show: '1911' }, { label: 'Top of Everest', value: 1953, show: '1953' }, { label: 'Deepest seabed', value: 1960, show: '1960' }, { label: 'Titanic wreck', value: 1985, show: '1985' }] },
  { cat: 'history', d: 3, ask: 'Earliest first: women win the national vote', from: 'Earliest', to: 'Latest', items: [
    { label: 'New Zealand', value: 1893, show: '1893' }, { label: 'Finland', value: 1906, show: '1906' }, { label: 'USA', value: 1920, show: '1920' }, { label: 'France', value: 1944, show: '1944' }, { label: 'Switzerland', value: 1971, show: '1971' }] },
  { cat: 'history', d: 2, ask: 'Longest first: how long did it go on?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Ancient Egypt', value: 3000, show: '3,000 years' }, { label: 'Rome’s emperors', value: 500, show: '500 years' }, { label: '100 Years’ War', value: 116, show: '116 years' }, { label: 'Prohibition', value: 13, show: '13 years' }, { label: 'Zanzibar War', value: 0.0000722, show: '38 minutes' }] },
  { cat: 'history', d: 2, ask: 'Longest first: keeping the throne warm', from: 'Longest', to: 'Shortest', items: [
    { label: 'Elizabeth II', value: 70, show: '70 years' }, { label: 'Henry VIII', value: 37, show: '37 years' }, { label: 'Napoleon', value: 10, show: '10 years' }, { label: 'Edward VIII', value: 0.893, show: '326 days' }, { label: 'Lady Jane Grey', value: 0.0246, show: '9 days' }] },

  // geography
  { cat: 'geography', d: 1, ask: 'Biggest first: countries that need a lot of paint', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Russia', value: 17.1, show: '17.1 million km²' }, { label: 'Canada', value: 10, show: '10 million km²' }, { label: 'Australia', value: 7.7, show: '7.7 million km²' }, { label: 'India', value: 3.3, show: '3.3 million km²' }, { label: 'France', value: 0.55, show: '550,000 km²' }] },
  { cat: 'geography', d: 2, ask: 'Biggest first: do not trust the map at school', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Brazil', value: 8.5, show: '8.5 million km²' }, { label: 'India', value: 3.3, show: '3.3 million km²' }, { label: 'Greenland', value: 2.2, show: '2.2 million km²' }, { label: 'Spain', value: 0.506, show: '506,000 km²' }, { label: 'United Kingdom', value: 0.244, show: '244,000 km²' }] },
  { cat: 'geography', d: 2, ask: 'Biggest first: continents, no squeezing', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Asia', value: 44.6, show: '44.6 million km²' }, { label: 'Africa', value: 30.4, show: '30.4 million km²' }, { label: 'South America', value: 17.8, show: '17.8 million km²' }, { label: 'Antarctica', value: 14.2, show: '14.2 million km²' }, { label: 'Europe', value: 10.2, show: '10.2 million km²' }] },
  { cat: 'geography', d: 3, ask: 'Biggest first: islands to be stranded on', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Greenland', value: 2166, show: '2,166,000 km²' }, { label: 'Madagascar', value: 587, show: '587,000 km²' }, { label: 'Great Britain', value: 209, show: '209,000 km²' }, { label: 'Iceland', value: 103, show: '103,000 km²' }, { label: 'Sicily', value: 25.7, show: '25,700 km²' }] },
  { cat: 'geography', d: 2, ask: 'Biggest first: deserts, and one of them is freezing', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Antarctica', value: 14.2, show: '14.2 million km²' }, { label: 'Sahara', value: 9.2, show: '9.2 million km²' }, { label: 'Gobi', value: 1.3, show: '1.3 million km²' }, { label: 'Kalahari', value: 0.9, show: '900,000 km²' }, { label: 'Atacama', value: 0.14, show: '140,000 km²' }] },
  { cat: 'geography', d: 2, ask: 'Biggest first: mind the splash', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Pacific', value: 162, show: '162 million km²' }, { label: 'Atlantic', value: 85, show: '85 million km²' }, { label: 'Indian Ocean', value: 71, show: '71 million km²' }, { label: 'Arctic Ocean', value: 15, show: '15 million km²' }, { label: 'Mediterranean', value: 2.5, show: '2.5 million km²' }] },
  { cat: 'geography', d: 2, ask: 'Smallest first: countries you can cross before lunch', from: 'Smallest', to: 'Biggest', items: [
    { label: 'Vatican City', value: 0.5, show: '0.5 km²' }, { label: 'Monaco', value: 2, show: '2 km²' }, { label: 'San Marino', value: 61, show: '61 km²' }, { label: 'Liechtenstein', value: 160, show: '160 km²' }, { label: 'Andorra', value: 468, show: '468 km²' }] },
  { cat: 'geography', d: 2, ask: 'Highest first: mountains, thin air at the top', from: 'Highest', to: 'Lowest', items: [
    { label: 'Mount Everest', value: 8849, show: '8,849 m' }, { label: 'Aconcagua', value: 6961, show: '6,961 m' }, { label: 'Kilimanjaro', value: 5895, show: '5,895 m' }, { label: 'Mont Blanc', value: 4806, show: '4,806 m' }, { label: 'Mount Fuji', value: 3776, show: '3,776 m' }] },
  { cat: 'geography', d: 3, ask: 'Highest first: slightly friendlier mountains', from: 'Highest', to: 'Lowest', items: [
    { label: 'Matterhorn', value: 4478, show: '4,478 m' }, { label: 'Zugspitze', value: 2962, show: '2,962 m' }, { label: 'Ben Nevis', value: 1345, show: '1,345 m' }, { label: 'Table Mountain', value: 1085, show: '1,085 m' }, { label: 'Sugarloaf, Rio', value: 396, show: '396 m' }] },
  { cat: 'geography', d: 1, ask: 'Tallest first: towers, one of them not quite upright', from: 'Tallest', to: 'Shortest', items: [
    { label: 'Burj Khalifa', value: 828, show: '828 m' }, { label: 'Empire State', value: 443, show: '443 m' }, { label: 'Eiffel Tower', value: 330, show: '330 m' }, { label: 'Big Ben', value: 96, show: '96 m' }, { label: 'Tower of Pisa', value: 56, show: '56 m' }] },
  { cat: 'geography', d: 2, ask: 'Tallest first: statues, shoes on, pedestals off', from: 'Tallest', to: 'Shortest', items: [
    { label: 'Lady Liberty', value: 46, show: '46 m' }, { label: 'Christ in Rio', value: 30, show: '30 m' }, { label: 'David, Florence', value: 5.17, show: '5.17 m' }, { label: 'Little Mermaid', value: 1.25, show: '1.25 m' }, { label: 'Manneken Pis', value: 0.56, show: '56 cm' }] },
  { cat: 'geography', d: 2, ask: 'Longest first: rivers, from spring to sea', from: 'Longest', to: 'Shortest', items: [
    { label: 'Nile', value: 6650, show: '6,650 km' }, { label: 'Danube', value: 2850, show: '2,850 km' }, { label: 'Rhine', value: 1230, show: '1,230 km' }, { label: 'Seine', value: 777, show: '777 km' }, { label: 'Thames', value: 346, show: '346 km' }] },
  { cat: 'geography', d: 1, ask: 'Longest first: built by people with patience', from: 'Longest', to: 'Shortest', items: [
    { label: 'Great Wall', value: 21_196, show: '21,196 km' }, { label: 'Trans-Siberian', value: 9289, show: '9,289 km' }, { label: 'Suez Canal', value: 193, show: '193 km' }, { label: 'Channel Tunnel', value: 50, show: '50 km' }, { label: 'Golden Gate', value: 2.7, show: '2.7 km' }] },
  { cat: 'geography', d: 1, ask: 'Deepest first: where not to drop your phone', from: 'Deepest', to: 'Shallowest', items: [
    { label: 'Mariana Trench', value: 10_935, show: '10,935 m' }, { label: 'Titanic wreck', value: 3800, show: '3,800 m' }, { label: 'Grand Canyon', value: 1800, show: '1,800 m' }, { label: 'Channel Tunnel', value: 115, show: '115 m' }, { label: 'Olympic pool', value: 3, show: '3 m' }] },
  { cat: 'geography', d: 3, ask: 'Deepest first: lakes, monsters not included', from: 'Deepest', to: 'Shallowest', items: [
    { label: 'Lake Baikal', value: 1642, show: '1,642 m' }, { label: 'Crater Lake, USA', value: 594, show: '594 m' }, { label: 'Lake Geneva', value: 310, show: '310 m' }, { label: 'Loch Ness', value: 230, show: '230 m' }, { label: 'Lake Victoria', value: 80, show: '80 m' }] },
  { cat: 'geography', d: 1, ask: 'Nearest first: a pigeon leaves London', from: 'Nearest', to: 'Farthest', items: [
    { label: 'Paris', value: 344, show: '344 km' }, { label: 'Rome', value: 1434, show: '1,434 km' }, { label: 'New York', value: 5570, show: '5,570 km' }, { label: 'Tokyo', value: 9560, show: '9,560 km' }, { label: 'Sydney', value: 17_000, show: '17,000 km' }] },
  { cat: 'geography', d: 3, ask: 'Northernmost first: follow the swallows south', from: 'Northernmost', to: 'Southernmost', items: [
    { label: 'Oslo', value: 59.9, show: '59.9° north' }, { label: 'London', value: 51.5, show: '51.5° north' }, { label: 'Toronto', value: 43.7, show: '43.7° north' }, { label: 'Tokyo', value: 35.7, show: '35.7° north' }, { label: 'Cairo', value: 30, show: '30° north' }] },
  { cat: 'geography', d: 1, ask: 'Most people first: who needs the longest table?', from: 'Most people', to: 'Fewest people', items: [
    { label: 'India', value: 1450, show: '1.45 billion' }, { label: 'USA', value: 340, show: '340 million' }, { label: 'Japan', value: 124, show: '124 million' }, { label: 'Australia', value: 27, show: '27 million' }, { label: 'Iceland', value: 0.39, show: '390,000' }] },
  { cat: 'geography', d: 3, ask: 'Most time zones first: faraway islands included', from: 'Most time zones', to: 'Fewest', items: [
    { label: 'France', value: 12, show: '12 time zones' }, { label: 'Russia', value: 11, show: '11 time zones' }, { label: 'United Kingdom', value: 9, show: '9 time zones' }, { label: 'Brazil', value: 4, show: '4 time zones' }, { label: 'China', value: 1, show: '1 time zone' }] },
  { cat: 'geography', d: 2, ask: 'Most neighbours first: who borrows the most sugar?', from: 'Most neighbours', to: 'Fewest', items: [
    { label: 'China', value: 14, show: '14 neighbours' }, { label: 'Germany', value: 9, show: '9 neighbours' }, { label: 'Hungary', value: 7, show: '7 neighbours' }, { label: 'Switzerland', value: 5, show: '5 neighbours' }, { label: 'Portugal', value: 1, show: '1 neighbour' }] },
  { cat: 'geography', d: 2, ask: 'Most stars first: look at the flags', from: 'Most stars', to: 'Fewest stars', items: [
    { label: 'USA', value: 50, show: '50 stars' }, { label: 'Brazil', value: 27, show: '27 stars' }, { label: 'European Union', value: 12, show: '12 stars' }, { label: 'Australia', value: 6, show: '6 stars' }, { label: 'Turkey', value: 1, show: '1 star' }] },

  // food
  { cat: 'food', d: 1, ask: 'Heaviest first: juggle with care', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Watermelon', value: 9000, show: '9 kg' }, { label: 'Pineapple', value: 1500, show: '1.5 kg' }, { label: 'Apple', value: 180, show: '180 g' }, { label: 'Strawberry', value: 15, show: '15 g' }, { label: 'Blueberry', value: 2, show: '2 g' }] },
  { cat: 'food', d: 1, ask: 'Quickest first: how soon can we eat?', from: 'Quickest', to: 'Slowest', items: [
    { label: 'Pizza in Naples', value: 90, show: '90 seconds' }, { label: 'Slice of toast', value: 180, show: '3 minutes' }, { label: 'Soft-boiled egg', value: 360, show: '6 minutes' }, { label: 'Spaghetti', value: 600, show: '10 minutes' }, { label: 'Baked potato', value: 3600, show: '60 minutes' }] },
  { cat: 'food', d: 2, ask: 'Sweetest first: grams of sugar in 100 grams', from: 'Sweetest', to: 'Least sweet', items: [
    { label: 'Honey', value: 82, show: '82 g' }, { label: 'Milk chocolate', value: 52, show: '52 g' }, { label: 'Ketchup', value: 22, show: '22 g' }, { label: 'Banana', value: 12, show: '12 g' }, { label: 'Milk', value: 5, show: '5 g' }] },
  { cat: 'food', d: 2, ask: 'Most calories first: 100 grams of each', from: 'Most calories', to: 'Fewest', items: [
    { label: 'Olive oil', value: 884, show: '884 calories' }, { label: 'Butter', value: 717, show: '717 calories' }, { label: 'White bread', value: 265, show: '265 calories' }, { label: 'Banana', value: 89, show: '89 calories' }, { label: 'Lettuce', value: 15, show: '15 calories' }] },
  { cat: 'food', d: 3, ask: 'Wettest first: how much of it is just water?', from: 'Wettest', to: 'Driest', items: [
    { label: 'Cucumber', value: 95, show: '95 % water' }, { label: 'Banana', value: 75, show: '75 % water' }, { label: 'Cheddar', value: 37, show: '37 % water' }, { label: 'Butter', value: 16, show: '16 % water' }, { label: 'Potato crisps', value: 2, show: '2 % water' }] },
  { cat: 'food', d: 2, ask: 'Hottest first: keep some milk ready', from: 'Hottest', to: 'Mildest', items: [
    { label: 'Pure capsaicin', value: 16_000_000, show: '16 million Scoville' }, { label: 'Carolina Reaper', value: 1_600_000, show: '1.6 million' }, { label: 'Habanero', value: 200_000, show: '200,000' }, { label: 'Jalapeño', value: 5000, show: '5,000' }, { label: 'Bell pepper', value: 0, show: '0' }] },
  { cat: 'food', d: 2, ask: 'Strongest first: caffeine in one serving', from: 'Strongest', to: 'Weakest', items: [
    { label: 'Mug of coffee', value: 95, show: '95 mg' }, { label: 'Cup of black tea', value: 47, show: '47 mg' }, { label: 'Can of cola', value: 34, show: '34 mg' }, { label: 'Hot chocolate', value: 5, show: '5 mg' }, { label: 'Peppermint tea', value: 0, show: '0 mg' }] },
  { cat: 'food', d: 2, ask: 'Oldest first: snacks through the ages', from: 'Oldest', to: 'Newest', items: [
    { label: 'Bread', value: -12_000, show: '12,000 BC' }, { label: 'The sandwich', value: 1762, show: '1762' }, { label: 'Chocolate bar', value: 1847, show: '1847' }, { label: 'Candyfloss', value: 1897, show: '1897' }, { label: 'Instant noodles', value: 1958, show: '1958' }] },
  { cat: 'food', d: 3, ask: 'Oldest first: the best thing since what, exactly?', from: 'Oldest', to: 'Newest', items: [
    { label: 'Tin can', value: 1810, show: '1810' }, { label: 'Tin opener', value: 1855, show: '1855' }, { label: 'Pop-up toaster', value: 1921, show: '1921' }, { label: 'Sliced bread', value: 1928, show: '1928' }, { label: 'Microwave oven', value: 1947, show: '1947' }] },
  { cat: 'food', d: 3, ask: 'Biggest harvest first: one year, whole world', from: 'Biggest harvest', to: 'Smallest', items: [
    { label: 'Sugar cane', value: 1900, show: '1.9 billion tonnes' }, { label: 'Maize', value: 1200, show: '1.2 billion tonnes' }, { label: 'Wheat', value: 800, show: '800 million tonnes' }, { label: 'Potatoes', value: 380, show: '380 million tonnes' }, { label: 'Coffee', value: 11, show: '11 million tonnes' }] },

  // screen
  { cat: 'screen', d: 1, ask: 'Oldest first: reasons to stay on the sofa', from: 'Oldest', to: 'Newest', items: [
    { label: 'Cinema', value: 1895, show: '1895' }, { label: 'Talking films', value: 1927, show: '1927' }, { label: 'TV remote', value: 1950, show: '1950' }, { label: 'DVD', value: 1996, show: '1996' }, { label: '4K television', value: 2012, show: '2012' }] },
  { cat: 'screen', d: 1, ask: 'Oldest first: films to hide behind a cushion from', from: 'Oldest', to: 'Newest', items: [
    { label: 'Nosferatu', value: 1922, show: '1922' }, { label: 'King Kong', value: 1933, show: '1933' }, { label: 'Psycho', value: 1960, show: '1960' }, { label: 'Jaws', value: 1975, show: '1975' }, { label: 'Scream', value: 1996, show: '1996' }] },
  { cat: 'screen', d: 1, ask: 'Oldest first: film people, by year of birth', from: 'Oldest', to: 'Youngest', items: [
    { label: 'Charlie Chaplin', value: 1889, show: '1889' }, { label: 'Alfred Hitchcock', value: 1899, show: '1899' }, { label: 'Marilyn Monroe', value: 1926, show: '1926' }, { label: 'Steven Spielberg', value: 1946, show: '1946' }, { label: 'Emma Watson', value: 1990, show: '1990' }] },
  { cat: 'screen', d: 2, ask: 'Biggest first: the number missing from the film title', from: 'Biggest', to: 'Smallest', items: [
    { label: '… Dalmatians', value: 101, show: '101' }, { label: 'Apollo …', value: 13, show: '13' }, { label: '… Angry Men', value: 12, show: '12' }, { label: 'Magnificent …', value: 7, show: '7' }, { label: '… Weddings', value: 4, show: '4' }] },
  { cat: 'screen', d: 3, ask: 'Longest first: when should you buy the big popcorn?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Ben-Hur (1959)', value: 212, show: '212 minutes' }, { label: 'The Godfather', value: 175, show: '175 minutes' }, { label: 'Jaws', value: 124, show: '124 minutes' }, { label: 'Casablanca', value: 102, show: '102 minutes' }, { label: 'Toy Story', value: 81, show: '81 minutes' }] },
  { cat: 'screen', d: 3, ask: 'Most Oscars first: who needs a bigger shelf?', from: 'Most Oscars', to: 'Fewest Oscars', items: [
    { label: 'Titanic', value: 11, show: '11 Oscars' }, { label: 'Cabaret', value: 8, show: '8 Oscars' }, { label: 'Forrest Gump', value: 6, show: '6 Oscars' }, { label: 'Casablanca', value: 3, show: '3 Oscars' }, { label: 'Psycho', value: 0, show: '0 Oscars' }] },
  { cat: 'screen', d: 2, ask: 'Sharpest first: how many dots in the picture?', from: 'Sharpest', to: 'Blurriest', items: [
    { label: '8K television', value: 33.2, show: '33.2 million' }, { label: '4K television', value: 8.3, show: '8.3 million' }, { label: 'Full HD', value: 2.07, show: '2.07 million' }, { label: 'HD ready', value: 0.92, show: '920,000' }, { label: 'DVD', value: 0.41, show: '410,000' }] },
  { cat: 'screen', d: 2, ask: 'Earliest first: big nights on television', from: 'Earliest', to: 'Latest', items: [
    { label: 'Olympics on TV', value: 1936, show: '1936' }, { label: 'Queen is crowned', value: 1953, show: '1953' }, { label: 'Moon landing', value: 1969, show: '1969' }, { label: 'Live Aid', value: 1985, show: '1985' }, { label: 'Millennium party', value: 1999, show: '1999' }] },

  // music
  { cat: 'music', d: 1, ask: 'Most strings first: who takes longest to tune?', from: 'Most strings', to: 'Fewest strings', items: [
    { label: 'Concert harp', value: 47, show: '47 strings' }, { label: 'Kora', value: 21, show: '21 strings' }, { label: 'Guitar', value: 6, show: '6 strings' }, { label: 'Banjo', value: 5, show: '5 strings' }, { label: 'Violin', value: 4, show: '4 strings' }] },
  { cat: 'music', d: 2, ask: 'Most first: count the parts of a piano', from: 'Most', to: 'Fewest', items: [
    { label: 'Strings', value: 230, show: '230' }, { label: 'All the keys', value: 88, show: '88' }, { label: 'White keys', value: 52, show: '52' }, { label: 'Black keys', value: 36, show: '36' }, { label: 'Pedals', value: 3, show: '3' }] },
  { cat: 'music', d: 1, ask: 'Most players first: who needs the bigger van?', from: 'Most players', to: 'Fewest players', items: [
    { label: 'Full orchestra', value: 90, show: '90 players' }, { label: 'Big band', value: 17, show: '17 players' }, { label: 'Octet', value: 8, show: '8 players' }, { label: 'Quintet', value: 5, show: '5 players' }, { label: 'Trio', value: 3, show: '3 players' }] },
  { cat: 'music', d: 3, ask: 'Most symphonies first: who never stopped?', from: 'Most symphonies', to: 'Fewest', items: [
    { label: 'Haydn', value: 104, show: '104 symphonies' }, { label: 'Mozart', value: 41, show: '41 symphonies' }, { label: 'Shostakovich', value: 15, show: '15 symphonies' }, { label: 'Beethoven', value: 9, show: '9 symphonies' }, { label: 'Brahms', value: 4, show: '4 symphonies' }] },
  { cat: 'music', d: 2, ask: 'Oldest first: composers, by year of birth', from: 'Oldest', to: 'Youngest', items: [
    { label: 'Bach', value: 1685, show: '1685' }, { label: 'Mozart', value: 1756, show: '1756' }, { label: 'Beethoven', value: 1770, show: '1770' }, { label: 'Chopin', value: 1810, show: '1810' }, { label: 'Tchaikovsky', value: 1840, show: '1840' }] },
  { cat: 'music', d: 2, ask: 'Oldest first: ways to annoy the neighbours', from: 'Oldest', to: 'Newest', items: [
    { label: 'Bone flute', value: -38_000, show: '38,000 BC' }, { label: 'Piano', value: 1700, show: '1700' }, { label: 'Saxophone', value: 1846, show: '1846' }, { label: 'Theremin', value: 1920, show: '1920' }, { label: 'Electric guitar', value: 1932, show: '1932' }] },
  { cat: 'music', d: 1, ask: 'Oldest first: ways to play that song again', from: 'Oldest', to: 'Newest', items: [
    { label: 'Phonograph', value: 1877, show: '1877' }, { label: 'LP record', value: 1948, show: '1948' }, { label: 'Cassette', value: 1963, show: '1963' }, { label: 'CD', value: 1982, show: '1982' }, { label: 'MP3 player', value: 1998, show: '1998' }] },
  { cat: 'music', d: 3, ask: 'Slowest first: Italian for beats per minute', from: 'Slowest', to: 'Fastest', items: [
    { label: 'Largo', value: 50, show: '50 beats' }, { label: 'Adagio', value: 70, show: '70 beats' }, { label: 'Andante', value: 90, show: '90 beats' }, { label: 'Allegro', value: 140, show: '140 beats' }, { label: 'Presto', value: 180, show: '180 beats' }] },
  { cat: 'music', d: 2, ask: 'Highest first: who gets the top notes in the choir?', from: 'Highest', to: 'Lowest', items: [
    { label: 'Soprano', value: 1047, show: 'up to 1,047 Hz' }, { label: 'Alto', value: 698, show: 'up to 698 Hz' }, { label: 'Tenor', value: 523, show: 'up to 523 Hz' }, { label: 'Baritone', value: 440, show: 'up to 440 Hz' }, { label: 'Bass', value: 330, show: 'up to 330 Hz' }] },
  { cat: 'music', d: 2, ask: 'Longest first: when is the next toilet break?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Wagner’s Ring', value: 900, show: '15 hours' }, { label: 'Beethoven’s 9th', value: 70, show: '70 minutes' }, { label: 'Ravel’s Boléro', value: 15, show: '15 minutes' }, { label: 'Minute Waltz', value: 2, show: '2 minutes' }, { label: 'Happy Birthday', value: 0.25, show: '15 seconds' }] },

  // sport
  { cat: 'sport', d: 1, ask: 'Most players first: one team, on the field', from: 'Most players', to: 'Fewest players', items: [
    { label: 'Rugby union', value: 15, show: '15 players' }, { label: 'Football', value: 11, show: '11 players' }, { label: 'Baseball', value: 9, show: '9 players' }, { label: 'Volleyball', value: 6, show: '6 players' }, { label: 'Basketball', value: 5, show: '5 players' }] },
  { cat: 'sport', d: 1, ask: 'Most first: count them before the game', from: 'Most', to: 'Fewest', items: [
    { label: 'Snooker balls', value: 22, show: '22' }, { label: 'Golf holes', value: 18, show: '18' }, { label: 'Pool balls', value: 16, show: '16' }, { label: 'Bowling pins', value: 10, show: '10' }, { label: 'Olympic rings', value: 5, show: '5' }] },
  { cat: 'sport', d: 2, ask: 'Most points first: all you can get in one go', from: 'Most points', to: 'Fewest points', items: [
    { label: 'Perfect bowling', value: 300, show: '300 points' }, { label: 'Three darts', value: 180, show: '180 points' }, { label: 'Snooker break', value: 147, show: '147 points' }, { label: 'Rugby try', value: 5, show: '5 points' }, { label: 'Football goal', value: 1, show: '1 point' }] },
  { cat: 'sport', d: 1, ask: 'Heaviest first: do not head the first one', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Bowling ball', value: 7200, show: '7.2 kg' }, { label: 'Basketball', value: 620, show: '620 g' }, { label: 'Football', value: 430, show: '430 g' }, { label: 'Tennis ball', value: 58, show: '58 g' }, { label: 'Ping-pong ball', value: 2.7, show: '2.7 g' }] },
  { cat: 'sport', d: 2, ask: 'Heaviest first: things grown-ups throw for medals', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Shot', value: 7260, show: '7.26 kg' }, { label: 'Discus', value: 2000, show: '2 kg' }, { label: 'Javelin', value: 800, show: '800 g' }, { label: 'Baseball', value: 145, show: '145 g' }, { label: 'Dart', value: 24, show: '24 g' }] },
  { cat: 'sport', d: 3, ask: 'Fastest first: sporting speed records, please duck', from: 'Fastest', to: 'Slowest', items: [
    { label: 'Shuttlecock', value: 565, show: '565 km/h' }, { label: 'Golf ball', value: 389, show: '389 km/h' }, { label: 'Tennis ball', value: 263, show: '263 km/h' }, { label: 'Ping-pong ball', value: 149, show: '149 km/h' }, { label: 'Top sprinter', value: 44, show: '44 km/h' }] },
  { cat: 'sport', d: 2, ask: 'Quickest first: 100 metres, everybody ready?', from: 'Quickest', to: 'Slowest', items: [
    { label: 'Cheetah', value: 6, show: '6 seconds' }, { label: 'Top sprinter', value: 9.6, show: '9.6 seconds' }, { label: 'Egg-and-spooner', value: 15, show: '15 seconds' }, { label: 'Top swimmer', value: 46, show: '46 seconds' }, { label: 'Racing snail', value: 36_000, show: '10 hours' }] },
  { cat: 'sport', d: 1, ask: 'Longest first: who mows the lawn?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Polo field', value: 274, show: '274 m' }, { label: 'Football pitch', value: 105, show: '105 m' }, { label: 'Olympic pool', value: 50, show: '50 m' }, { label: 'Tennis court', value: 23.8, show: '23.8 m' }, { label: 'Ping-pong table', value: 2.74, show: '2.74 m' }] },
  { cat: 'sport', d: 1, ask: 'Highest first: how far up is it?', from: 'Highest', to: 'Lowest', items: [
    { label: 'Basketball hoop', value: 3.05, show: '3.05 m' }, { label: 'Volleyball net', value: 2.43, show: '2.43 m' }, { label: 'Badminton net', value: 1.55, show: '1.55 m' }, { label: 'Tennis net', value: 0.91, show: '91 cm' }, { label: 'Ping-pong net', value: 0.15, show: '15 cm' }] },
  { cat: 'sport', d: 2, ask: 'Longest first: how far until you may sit down?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Tour de France', value: 3400, show: '3,400 km' }, { label: 'Marathon', value: 42.2, show: '42.2 km' }, { label: 'Channel swim', value: 33, show: '33 km' }, { label: 'The Boat Race', value: 6.8, show: '6.8 km' }, { label: 'Lap of the track', value: 0.4, show: '400 m' }] },
  { cat: 'sport', d: 3, ask: 'Longest first: playing time at the Olympics', from: 'Longest', to: 'Shortest', items: [
    { label: 'Football', value: 90, show: '90 minutes' }, { label: 'Ice hockey', value: 60, show: '60 minutes' }, { label: 'Basketball', value: 40, show: '40 minutes' }, { label: 'Boxing', value: 9, show: '9 minutes' }, { label: 'Judo', value: 4, show: '4 minutes' }] },
  { cat: 'sport', d: 2, ask: 'Farthest first: men’s athletics world records', from: 'Farthest', to: 'Nearest', items: [
    { label: 'Javelin', value: 98.5, show: '98.5 m' }, { label: 'Shot put', value: 23.6, show: '23.6 m' }, { label: 'Triple jump', value: 18.3, show: '18.3 m' }, { label: 'Long jump', value: 8.95, show: '8.95 m' }, { label: 'High jump', value: 2.45, show: '2.45 m' }] },
  { cat: 'sport', d: 3, ask: 'Earliest first: when did it join the Olympics?', from: 'Earliest', to: 'Latest', items: [
    { label: 'Fencing', value: 1896, show: '1896' }, { label: 'Basketball', value: 1936, show: '1936' }, { label: 'Judo', value: 1964, show: '1964' }, { label: 'Table tennis', value: 1988, show: '1988' }, { label: 'Skateboarding', value: 2021, show: '2021' }] },

  // words
  { cat: 'words', d: 1, ask: 'Biggest first: Roman numerals', from: 'Biggest', to: 'Smallest', items: [
    { label: 'M', value: 1000, show: '1,000' }, { label: 'D', value: 500, show: '500' }, { label: 'C', value: 100, show: '100' }, { label: 'L', value: 50, show: '50' }, { label: 'X', value: 10, show: '10' }] },
  { cat: 'words', d: 1, ask: 'Biggest first: which number is in the story?', from: 'Biggest', to: 'Smallest', items: [
    { label: 'Arabian Nights', value: 1001, show: '1,001 nights' }, { label: 'Round the world', value: 80, show: '80 days' }, { label: 'Ali Baba', value: 40, show: '40 thieves' }, { label: 'Snow White', value: 7, show: '7 dwarfs' }, { label: 'The little pigs', value: 3, show: '3 pigs' }] },
  { cat: 'words', d: 2, ask: 'Most first: old words for how many', from: 'Most', to: 'Fewest', items: [
    { label: 'A ream', value: 500, show: '500' }, { label: 'A gross', value: 144, show: '144' }, { label: 'A score', value: 20, show: '20' }, { label: 'A baker’s dozen', value: 13, show: '13' }, { label: 'A brace', value: 2, show: '2' }] },
  { cat: 'words', d: 1, ask: 'Most used first: letters in English texts', from: 'Most used', to: 'Least used', items: [
    { label: 'E', value: 12.7, show: '12.7 %' }, { label: 'A', value: 8.2, show: '8.2 %' }, { label: 'L', value: 4, show: '4 %' }, { label: 'B', value: 1.5, show: '1.5 %' }, { label: 'Z', value: 0.07, show: '0.07 %' }] },
  { cat: 'words', d: 2, ask: 'Most letters first: who has the longest alphabet?', from: 'Most letters', to: 'Fewest letters', items: [
    { label: 'Russian', value: 33, show: '33 letters' }, { label: 'English', value: 26, show: '26 letters' }, { label: 'Greek', value: 24, show: '24 letters' }, { label: 'Hebrew', value: 22, show: '22 letters' }, { label: 'Hawaiian', value: 13, show: '13 letters' }] },
  { cat: 'words', d: 1, ask: 'Most lines first: poems, for people in a hurry', from: 'Most lines', to: 'Fewest lines', items: [
    { label: 'Sonnet', value: 14, show: '14 lines' }, { label: 'Limerick', value: 5, show: '5 lines' }, { label: 'Quatrain', value: 4, show: '4 lines' }, { label: 'Haiku', value: 3, show: '3 lines' }, { label: 'Couplet', value: 2, show: '2 lines' }] },
  { cat: 'words', d: 2, ask: 'Most speakers first: learned from their parents', from: 'Most speakers', to: 'Fewest', items: [
    { label: 'Mandarin', value: 990, show: '990 million' }, { label: 'Spanish', value: 485, show: '485 million' }, { label: 'Japanese', value: 124, show: '124 million' }, { label: 'Italian', value: 60, show: '60 million' }, { label: 'Icelandic', value: 0.35, show: '350,000' }] },
  { cat: 'words', d: 3, ask: 'Most languages first: official ones, hence long signs', from: 'Most languages', to: 'Fewest', items: [
    { label: 'Bolivia', value: 37, show: '37 languages' }, { label: 'Zimbabwe', value: 16, show: '16 languages' }, { label: 'South Africa', value: 12, show: '12 languages' }, { label: 'Switzerland', value: 4, show: '4 languages' }, { label: 'Canada', value: 2, show: '2 languages' }] },
  { cat: 'words', d: 2, ask: 'Most words first: pick your bedtime reading', from: 'Most words', to: 'Fewest words', items: [
    { label: 'King James Bible', value: 783_000, show: '783,000 words' }, { label: 'War and Peace', value: 587_000, show: '587,000 words' }, { label: 'Dracula', value: 160_000, show: '160,000 words' }, { label: 'Hamlet', value: 30_000, show: '30,000 words' }, { label: 'Poe’s The Raven', value: 1100, show: '1,100 words' }] },
  { cat: 'words', d: 2, ask: 'Oldest first: books people say they have read', from: 'Oldest', to: 'Newest', items: [
    { label: 'The Odyssey', value: -700, show: '700 BC' }, { label: 'Don Quixote', value: 1605, show: '1605' }, { label: 'Robinson Crusoe', value: 1719, show: '1719' }, { label: 'Frankenstein', value: 1818, show: '1818' }, { label: 'Dracula', value: 1897, show: '1897' }] },

  // oddities
  { cat: 'oddities', d: 1, ask: 'Most socks first: one for every foot', from: 'Most socks', to: 'Fewest socks', items: [
    { label: 'Football team', value: 22, show: '22 socks' }, { label: 'Ant', value: 6, show: '6 socks' }, { label: 'Cat', value: 4, show: '4 socks' }, { label: 'Hen', value: 2, show: '2 socks' }, { label: 'Snail', value: 1, show: '1 sock' }] },
  { cat: 'oddities', d: 1, ask: 'Most first: how many are on Earth right now?', from: 'Most', to: 'Fewest', items: [
    { label: 'Chickens', value: 27_000, show: '27 billion' }, { label: 'People', value: 8000, show: '8 billion' }, { label: 'Cows', value: 1500, show: '1.5 billion' }, { label: 'Horses', value: 60, show: '60 million' }, { label: 'Wild pandas', value: 0.0019, show: '1,900' }] },
  { cat: 'oddities', d: 1, ask: 'Heaviest first: moving day, who carries what?', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'Concert piano', value: 480, show: '480 kg' }, { label: 'Washing machine', value: 70, show: '70 kg' }, { label: 'The cat', value: 4.5, show: '4.5 kg' }, { label: 'Toaster', value: 1.5, show: '1.5 kg' }, { label: 'Pair of socks', value: 0.06, show: '60 g' }] },
  { cat: 'oddities', d: 2, ask: 'Heaviest first: bend your knees', from: 'Heaviest', to: 'Lightest', items: [
    { label: 'The Titanic', value: 52_000, show: '52,000 tonnes' }, { label: 'Eiffel Tower', value: 10_000, show: '10,000 tonnes' }, { label: 'Moon rocket', value: 2900, show: '2,900 tonnes' }, { label: 'Jumbo jet', value: 400, show: '400 tonnes' }, { label: 'Blue whale', value: 150, show: '150 tonnes' }] },
  { cat: 'oddities', d: 2, ask: 'Longest first: records that went on a bit', from: 'Longest', to: 'Shortest', items: [
    { label: 'Hiccups', value: 24_837, show: '68 years' }, { label: 'Sneezing fit', value: 976, show: '976 days' }, { label: 'Staying awake', value: 11, show: '11 days' }, { label: 'Tennis match', value: 0.4583, show: '11 hours' }, { label: 'Baseball game', value: 0.3507, show: '8.4 hours' }] },
  { cat: 'oddities', d: 2, ask: 'Likeliest first: how lucky do you feel?', from: 'Likeliest', to: 'Unlikeliest', items: [
    { label: 'Coin lands heads', value: 2, show: '1 in 2' }, { label: 'Rolling a six', value: 6, show: '1 in 6' }, { label: 'Double six', value: 36, show: '1 in 36' }, { label: 'Double-yolk egg', value: 1000, show: '1 in 1,000' }, { label: 'Royal flush', value: 649_740, show: '1 in 649,740' }] },
  { cat: 'oddities', d: 2, ask: 'Most first: count what is in the games cupboard', from: 'Most', to: 'Fewest', items: [
    { label: 'Chessboard', value: 64, show: '64 squares' }, { label: 'Deck of cards', value: 52, show: '52 cards' }, { label: 'Chess set', value: 32, show: '32 pieces' }, { label: 'Dominoes', value: 28, show: '28 tiles' }, { label: 'One dice', value: 21, show: '21 dots' }] },
  { cat: 'oddities', d: 2, ask: 'Longest first: married, and what does it say on the cake?', from: 'Longest', to: 'Shortest', items: [
    { label: 'Diamond', value: 60, show: '60 years' }, { label: 'Gold', value: 50, show: '50 years' }, { label: 'Silver', value: 25, show: '25 years' }, { label: 'Tin', value: 10, show: '10 years' }, { label: 'Paper', value: 1, show: '1 year' }] },
  { cat: 'oddities', d: 2, ask: 'Fastest first: spins per minute, hold on', from: 'Fastest', to: 'Slowest', items: [
    { label: 'Dentist’s drill', value: 400_000, show: '400,000 spins' }, { label: 'Washing machine', value: 1400, show: '1,400 spins' }, { label: 'Helicopter rotor', value: 400, show: '400 spins' }, { label: 'LP record', value: 33, show: '33 spins' }, { label: 'Second hand', value: 1, show: '1 spin' }] },
];
