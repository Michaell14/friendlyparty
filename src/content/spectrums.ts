/**
 * Opposites for the dial game. A good pair has a middle worth arguing about; "hot / cold" is over in a second.
 * Samples are clues with their place on the dial (0 = far left, 1 = far right): CPU players give the nearest one, and aim by them.
 */
import type { Spectrum } from './types';

/** s('left', 'right', 'clue', position in percent, ...) */
const s = (left: string, right: string, ...pairs: (string | number)[]): Spectrum => ({
  left, right,
  samples: Array.from({ length: pairs.length / 2 }, (_, i) => ({ clue: String(pairs[i * 2]), at: Number(pairs[i * 2 + 1]) / 100 })),
});

export const SPECTRUMS: Spectrum[] = [
  /* ---- food */
  s('Snack', 'Meal', 'One peanut', 2, 'Banana', 22, 'Bowl of cereal', 50, 'Three slices of pizza', 72, 'Sunday roast', 97),
  s('Terrible pizza topping', 'Perfect pizza topping', 'Toothpaste', 1, 'Banana', 24, 'Pineapple', 48, 'Mushrooms', 76, 'Mozzarella', 98),
  s('Not a sandwich', 'Definitely a sandwich', 'Soup', 2, 'Pizza', 20, 'Hot dog', 46, 'Burger', 68, 'Ham and cheese on rye', 98),
  s('Better cold', 'Better hot', 'Ice cream', 2, 'Watermelon', 14, 'Leftover pizza', 44, 'Apple pie', 70, 'Soup', 95),
  s('Eat with your hands', 'Knife and fork, please', 'Popcorn', 2, 'Chicken wings', 18, 'Pizza', 38, 'Spare ribs', 47, 'Steak', 95),
  s('Breakfast', 'Dinner', 'Cornflakes', 3, 'Croissant', 12, 'Pancakes', 28, 'Omelette', 40, 'Lasagne', 94),
  s('Underrated food', 'Overrated food', 'Buttered toast', 8, 'Potatoes', 22, 'Pasta salad', 45, 'Avocado toast', 74, 'Gold-leaf steak', 97),
  s('Impressive to cook', 'Anyone can make it', 'Wedding cake', 3, 'Sushi', 22, 'Omelette', 58, 'Pasta', 74, 'Toast', 97),
  s('Messy to eat', 'Tidy to eat', 'Spaghetti in a white shirt', 3, 'Tacos', 16, 'Croissant', 34, 'Sushi', 75, 'A grape', 97),
  s('Children hate it', 'Children love it', 'Brussels sprouts', 4, 'Olives', 15, 'Carrots', 45, 'Fish fingers', 78, 'Ice cream', 99),

  /* ---- things */
  s('Useless invention', 'World-changing invention', 'Banana slicer', 6, 'Selfie stick', 20, 'Zip', 60, 'Fridge', 84, 'The wheel', 98),
  s('Easy to lose', 'Hard to lose', 'One sock', 2, 'Umbrella', 10, 'Phone', 35, 'Bicycle', 66, 'Elephant', 98),
  s('Fragile', 'Unbreakable', 'Soap bubble', 1, 'Wine glass', 14, 'Phone screen', 24, 'Bicycle', 62, 'Anvil', 98),
  s('Worth every penny', 'Total rip-off', 'Library card', 3, 'Good mattress', 10, 'Concert ticket', 38, 'Airport sandwich', 90, 'A bag of fresh air', 98),
  s('Looks small, is small', 'Looks small, is huge', 'Ladybird', 3, 'Mouse', 10, 'Violin', 40, 'Sofa in the shop', 74, 'A star', 99),
  s('Smells bad', 'Smells wonderful', 'Old cheese in a gym bag', 1, 'Petrol', 38, 'New book', 70, 'Coffee', 86, 'Fresh bread', 98),
  s('Nice to hug', 'Do not hug', 'Teddy bear', 2, 'Golden retriever', 6, 'Wet sheep', 40, 'Statue', 64, 'Cactus', 99),
  s('Sound of happiness', 'Sound of doom', 'Ice cream van', 4, 'Purring cat', 9, 'Office phone', 56, 'Dentist’s drill', 88, '"We need to talk"', 96),
  s('Old-fashioned', 'Futuristic', 'Horse and cart', 3, 'Typewriter', 14, 'Microwave', 48, 'Smartwatch', 72, 'Teleporter', 99),
  s('Need', 'Want', 'Oxygen', 1, 'Shoes', 16, 'Phone', 40, 'Second dessert', 86, 'Gold bathtub', 98),
  s('A thing you own one of', 'A thing you own too many of', 'Fridge', 4, 'Winter coat', 20, 'Scissors', 42, 'Mugs', 82, 'Mystery cables', 98),
  s('Good gift', 'Bad gift', 'Concert tickets', 6, 'A good book', 18, 'Scented candle', 45, 'Socks', 60, 'Used toothbrush', 99),
  s('Trash', 'Treasure', 'Banana peel', 2, 'Old receipt', 9, 'Broken clock', 34, 'Grandma’s teapot', 72, 'Gold coins', 98),
  s('Good hat', 'Bad hat', 'Top hat', 8, 'Straw hat', 22, 'Shower cap', 52, 'Colander', 70, 'Live octopus', 98),

  /* ---- animals */
  s('Terrible pet', 'Perfect pet', 'Crocodile', 3, 'Bees', 14, 'Goat', 40, 'Goldfish', 58, 'Dog', 96),
  s('Not dangerous', 'Very dangerous', 'Ladybird', 2, 'Sheep', 12, 'Goose', 42, 'Hippo', 88, 'Hungry shark', 97),
  s('Ugly animal', 'Beautiful animal', 'Naked mole rat', 4, 'Vulture', 16, 'Pug', 42, 'Horse', 78, 'Swan', 92),
  s('Animal you could outrun', 'Animal that gets you', 'Snail', 1, 'Penguin', 14, 'Goose', 45, 'Angry cow', 70, 'Cheetah', 99),
  s('Clueless animal', 'Clever animal', 'Jellyfish', 4, 'Chicken', 24, 'Cat', 54, 'Pig', 72, 'Octopus', 90),
  s('Would lose to a goose', 'Would beat a goose', 'Butterfly', 2, 'Postman', 32, 'Me', 45, 'Dog', 66, 'Rhino', 98),

  /* ---- feelings and situations */
  s('Boring', 'Exciting', 'Watching paint dry', 2, 'Ironing', 10, 'Bowling', 50, 'Roller coaster', 86, 'Skydiving', 97),
  s('Relaxing', 'Stressful', 'Hammock', 2, 'Fishing', 14, 'Cooking for friends', 48, 'Moving house', 88, 'Missing your flight', 97),
  s('Not awkward', 'Painfully awkward', 'Eating with friends', 5, 'Small talk', 40, 'Elevator with your boss', 68, 'Waving at a stranger', 80, 'Calling the teacher "Mum"', 97),
  s('Not scary', 'Scary', 'Rabbit', 2, 'Clown at a party', 48, 'Dark basement', 72, 'Public speaking', 80, 'Shark in the pool', 98),
  s('Sad song', 'Party song', 'Funeral march', 2, 'Lullaby', 24, 'National anthem', 45, 'Birthday song', 66, 'Conga line', 97),
  s('Easy', 'Hard', 'Falling asleep on the sofa', 3, 'Making toast', 10, 'Parallel parking', 52, 'Learning the violin', 82, 'Folding a fitted sheet', 95),
  s('Bad luck', 'Good luck', 'Broken mirror', 4, 'Stepping in something', 20, 'Green light', 62, 'Money in an old coat', 82, 'Winning the lottery', 99),
  s('Waste of time', 'Time well spent', 'Waiting on hold', 2, 'Arguing online', 9, 'Watching cat videos', 46, 'A walk', 80, 'Dinner with grandma', 97),
  s('Overreaction', 'Underreaction', 'Crying over a pen', 6, 'Fainting at a spider', 16, 'Hugging the postman', 32, 'Shrugging at a fire', 88, '"Hm" to a proposal', 97),
  s('Embarrassing', 'Something to be proud of', 'Trousers split on stage', 2, 'Singing in the lift', 28, 'Knowing all the lyrics', 58, 'Running a marathon', 92, 'Saving a kitten', 98),
  s('Good excuse', 'Terrible excuse', 'I was in hospital', 3, 'My train was cancelled', 14, 'I overslept', 52, 'I forgot', 68, 'The stars said no', 97),
  s('Worth getting up early for', 'Not worth getting up early for', 'Christmas morning', 3, 'A flight to the sun', 12, 'A sunrise', 32, 'A flea market', 60, 'A budget meeting', 98),
  s('Do it alone', 'Do it with friends', 'Shower', 2, 'Reading', 7, 'Cinema', 48, 'Karaoke', 84, 'Human pyramid', 99),
  s('Harmless white lie', 'Unforgivable lie', '"I love this gift"', 4, '"I’m on my way"', 18, '"I’ve read the book"', 36, '"I didn’t eat your cake"', 64, '"I’m a doctor"', 97),
  s('Forgive immediately', 'Never forgive', 'Late by two minutes', 2, 'Forgot my birthday', 40, 'Spoiled the ending', 62, 'Ate my leftovers', 74, 'Sold my dog', 99),

  /* ---- people and jobs */
  s('Bad at a party', 'Great at a party', 'Tax lecture', 3, 'Chess grandmaster', 32, 'Grandma', 60, 'Magician', 72, 'DJ', 94),
  s('Job I couldn’t do for a day', 'Job I would do for free', 'Snake milker', 4, 'Dentist', 22, 'Bus driver', 44, 'Baker', 66, 'Puppy tester', 98),
  s('Overpaid', 'Underpaid', 'Football star', 5, 'Influencer', 14, 'Plumber', 48, 'Teacher', 86, 'Nurse', 94),
  s('Villain', 'Hero', 'Captain Hook', 6, 'Wolf in a fairy tale', 14, 'Pirate', 38, 'Robin Hood', 72, 'Firefighter', 97),
  s('Unmistakably human', 'Possibly a robot', 'Crying at films', 5, 'Forgetting names', 12, 'Never being late', 66, 'Liking spreadsheets', 74, 'Humming at 50 hertz', 98),
  s('Terrible superpower', 'Amazing superpower', 'Always slightly damp', 3, 'Talking to snails', 22, 'Perfect parking', 55, 'Reading minds', 80, 'Flying', 95),
  s('Terrible roommate', 'Ideal roommate', 'Drummer', 10, 'A swarm of bees', 2, 'Vampire', 38, 'Your best friend', 70, 'A baker who shares', 96),
  s('Would trust with a secret', 'Would not trust with a secret', 'My dog', 3, 'My best friend', 14, 'My hairdresser', 62, 'A parrot', 90, 'Live television', 99),
  s('Bad babysitter', 'Great babysitter', 'Tiger', 2, 'Teenager with a phone', 40, 'Clown', 46, 'Neighbour', 65, 'Grandma', 97),
  s('Looks like work, is fun', 'Looks fun, is work', 'Baking', 10, 'Gardening', 20, 'Camping', 52, 'Hosting a party', 78, 'Owning a pool', 94),

  /* ---- places and travel */
  s('Bad place for a nap', 'Great place for a nap', 'Tightrope', 1, 'Dentist’s chair', 18, 'Train', 52, 'Beach', 74, 'Hammock', 97),
  s('Better inside', 'Better outside', 'Sleeping', 14, 'Breakfast', 36, 'Live music', 54, 'Barbecue', 88, 'Flying a kite', 98),
  s('Terrible holiday', 'Dream holiday', 'A week in a lift', 1, 'Camping in the rain', 20, 'Visiting relatives', 42, 'City trip', 70, 'Tropical island', 95),
  s('Bad first date', 'Perfect first date', 'Dental surgery', 1, 'Family funeral', 4, 'Bowling', 54, 'Dinner', 72, 'Picnic at sunset', 93),
  s('Close enough to walk', 'Definitely take a plane', 'The fridge', 1, 'The corner shop', 9, 'The next village', 34, 'Another capital city', 78, 'Australia', 97),
  s('Nobody should live there', 'Everybody wants to live there', 'Active volcano', 2, 'Above a nightclub', 14, 'Lighthouse', 48, 'Small town', 62, 'House by the sea', 95),
  s('Natural', 'Artificial', 'Mountain', 2, 'Honey', 9, 'Bread', 38, 'Garden gnome', 80, 'Plastic flower', 96),

  /* ---- culture */
  s('Bad movie title', 'Great movie title', 'The Invoice', 6, 'Soup 2', 22, 'My Neighbour Is a Horse', 58, 'Midnight Train to Nowhere', 82, 'Revenge of the Moon', 92),
  s('Not a sport', 'Definitely a sport', 'Napping', 2, 'Chess', 30, 'Darts', 48, 'Dancing', 60, 'Football', 98),
  s('Not art', 'Art', 'Parking ticket', 3, 'Doodle on a napkin', 34, 'A well-made cake', 56, 'Graffiti', 72, 'The Mona Lisa', 99),
  s('For children', 'For adults', 'Sandpit', 3, 'Balloon animals', 12, 'Board games', 46, 'Coffee', 82, 'Insurance', 98),
  s('Goes out of style', 'Always in style', 'Neon leg warmers', 6, 'Moustache', 40, 'Hats', 54, 'Jeans', 86, 'Good manners', 97),
  s('Worst thing to collect', 'Best thing to collect', 'Toenails', 1, 'Parking tickets', 7, 'Stamps', 46, 'Vinyl records', 74, 'Paintings', 90),
  s('Terrible name for a baby', 'Lovely name for a baby', 'Error', 2, 'Moustache', 8, 'Moon', 45, 'Bruno', 66, 'Emma', 90),
  s('Rude', 'Polite', 'Burping at a wedding', 3, 'Chewing loudly', 14, 'Asking someone’s age', 34, 'Holding the door', 88, 'A thank-you card', 97),
  s('Children’s bedtime story', 'Horror film', 'A sleepy rabbit', 3, 'Three little pigs', 24, 'Hansel and Gretel', 50, 'An abandoned hospital', 88, 'It’s behind you', 97),
  s('Bad excuse for a cake', 'Excellent excuse for a cake', 'It’s raining', 24, 'I found a fork', 34, 'It’s Tuesday', 44, 'New job', 78, 'Birthday', 98),
  s('Cat person', 'Dog person', 'Likes silence', 14, 'Reads in the bath', 24, 'Early riser', 60, 'Loves long walks', 84, 'Throws sticks', 97),

  /* ---- big questions */
  s('Myth', 'Real', 'Flat Earth', 2, 'Bigfoot', 9, 'Love at first sight', 48, 'Ball lightning', 80, 'Platypus', 97),
  s('Normal', 'Weird', 'Brushing your teeth', 2, 'Talking to plants', 34, 'Socks in bed', 46, 'Eating kiwi with the skin', 72, 'Ironing your socks', 88),
  s('Happens every day', 'Once in a lifetime', 'Sunrise', 1, 'Losing your keys', 24, 'Moving house', 64, 'Total eclipse', 88, 'Meeting your twin', 98),
  s('Useful in the wild', 'Useless in the wild', 'Knife', 3, 'Rope', 7, 'Umbrella', 38, 'Guitar', 66, 'Hair dryer', 98),
  s('Petty crime', 'Crime of the century', 'Taking the last biscuit', 5, 'Reclining on a plane', 24, 'Spoiling the ending', 50, 'Taking two parking spaces', 68, 'Stealing the moon', 99),
  s('Better in the past', 'Better today', 'Handwritten letters', 12, 'Trains', 30, 'Music', 46, 'Phones', 82, 'Dentists', 98),
  s('Easy to explain', 'Impossible to explain', 'Spoon', 2, 'Football', 28, 'The offside rule', 60, 'Time', 84, 'Dreams', 92),
  s('Wouldn’t miss it', 'Couldn’t live without it', 'Mosquitoes', 1, 'Fax machines', 7, 'Television', 40, 'Phone', 72, 'Sleep', 98),
  s('Improves with practice', 'You have it or you don’t', 'Typing', 5, 'Cooking', 24, 'Singing', 54, 'Humour', 76, 'Being tall', 99),
  s('Small problem', 'Big problem', 'Itchy label', 2, 'Flat tyre', 40, 'Lost passport', 70, 'Leak in the boat', 88, 'Asteroid', 99),
  s('Kitchen utensil', 'Weapon', 'Whisk', 6, 'Wooden spoon', 28, 'Rolling pin', 50, 'Frying pan', 58, 'Sword', 98),
  s('Good idea at 3 p.m.', 'Good idea at 3 a.m.', 'Dentist appointment', 2, 'Buying a sofa', 16, 'Ice cream', 46, 'Cutting your own hair', 82, 'Texting your ex', 96),
  s('Wear it to a wedding', 'Wear it to the beach', 'Tuxedo', 2, 'High heels', 9, 'Linen shirt', 48, 'Sunglasses', 72, 'Flip-flops', 96),
  s('Easy to steal', 'Hard to steal', 'Pen', 2, 'Garden gnome', 18, 'Bicycle', 38, 'Cow', 68, 'Eiffel Tower', 99),
  s('Whisper it', 'Shout it', 'A secret', 1, 'Bad news', 26, 'Your order', 52, 'Goal!', 94, 'Fire!', 99),
  s('Would survive a zombie outbreak', 'First to go', 'Cockroach', 1, 'Survival expert', 10, 'My grandma', 34, 'Someone in high heels', 76, '"Let’s split up" guy', 98),
  s('Good thing to hear from a doctor', 'Bad thing to hear from a doctor', 'You’re perfectly healthy', 2, 'Eat more chocolate', 5, 'This may tickle', 40, 'Hmm', 74, 'Oops', 98),
  s('Fine to do on a train', 'Never do it on a train', 'Read a book', 1, 'Eat an apple', 18, 'Take a loud call', 72, 'Eat fish', 84, 'Cut your toenails', 98),
  s('Wouldn’t notice for a week', 'Notice immediately', 'Missing teaspoon', 4, 'New curtains', 24, 'A friend’s haircut', 46, 'No Wi-Fi', 88, 'Horse in the kitchen', 99),
  s('Doctor approves', 'Doctor faints', 'Steamed broccoli', 3, 'Oat biscuits', 22, 'Cheese fondue', 56, 'Deep-fried butter', 90, 'Mystery sushi', 96),
  s('Tell grandma', 'Never tell grandma', 'I got the job', 2, 'I skipped lunch', 42, 'I got a tattoo', 66, 'I sold your vase', 92, 'I lost your cat', 98),
];
