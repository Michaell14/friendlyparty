/**
 * The cast. Every character is the star of a show on the Friendly Party Network.
 * Drawing code lives in paint.ts (2D, all styles) and model3d.ts (3D rigs); both read these palettes.
 */
export interface CharDef {
  id: string;
  name: string;
  /** The show they star in. */
  show: string;
  genre: string;
  /** One-line personality, used on the select screen. */
  bio: string;
  /** Said when picked / when winning. */
  catchphrase: string;
  palette: {
    /** Dominant body colour. */
    main: string;
    /** Shadow tone of main. */
    dark: string;
    /** Highlight or belly tone. */
    light: string;
    /** Second colour. */
    accent: string;
    /** Small details. */
    detail: string;
  };
  /** What an artist needs to know; the source of truth for both 2D and 3D builders. */
  look: string;
  /** Pitch and timbre of their gibberish voice: base Hz and waveform-ish character. */
  voice: { hz: number; tone: 'round' | 'buzzy' | 'airy' | 'metal' };
}

export const ROSTER: CharDef[] = [
  {
    id: 'axl', name: 'Axl Lotl', show: 'Gills & Roses', genre: 'Music television', bio: 'Glam-rock axolotl. Regrows a limb per encore.', catchphrase: 'Louder! Wetter!',
    palette: { main: '#ff8fb8', dark: '#d9548a', light: '#ffd3e2', accent: '#ff2e63', detail: '#2b1540' },
    look: 'Wide, soft, slightly flattened head with three big feathery gill fronds sweeping up and out on each side like a glam-metal hairdo (accent red-pink with lighter tips). Wide permanent smile. Star-shaped face paint (detail colour) around one eye. Black studded collar, open black leather vest in player colour trim. Stubby paddle tail.',
    voice: { hz: 330, tone: 'buzzy' },
  },
  {
    id: 'finn', name: 'Finn Anker', show: 'The Six O’Clock Bite', genre: 'Evening news', bio: 'Shark news anchor. Smells breaking news from a mile away.', catchphrase: 'This just fin!',
    palette: { main: '#5f86a8', dark: '#3a5a7a', light: '#f2f6fa', accent: '#27364f', detail: '#ffffff' },
    look: 'Upright bullet-shaped shark: head and body one tapered torpedo, big swept dorsal fin worn like a slicked-back quiff, white belly and lower jaw, huge grin with a row of triangular teeth, gill slits. Navy blazer collar with white shirt and a necktie in player colour. Small headset mic. Tail fin behind.',
    voice: { hz: 150, tone: 'round' },
  },
  {
    id: 'prickles', name: 'Sheriff Prickles', show: 'Spine of the West', genre: 'Western', bio: 'Cactus lawman. Hugs are illegal in this town.', catchphrase: 'Needle little help?',
    palette: { main: '#4fae5b', dark: '#2c7a42', light: '#9ade7f', accent: '#8a5a33', detail: '#ffd23f' },
    look: 'Tall rounded saguaro barrel with vertical ribs and short white spines; arms are the classic upturned cactus arms. Big brown ten-gallon hat with curled brim, a pink flower on the band. Bushy moustache, half-lidded squint. Gold sheriff star. Bandana in player colour. Brown boots.',
    voice: { hz: 120, tone: 'buzzy' },
  },
  {
    id: 'crabonara', name: 'Chef Crabonara', show: 'Too Many Claws', genre: 'Cooking show', bio: 'Pinches ingredients. Also wallets.', catchphrase: 'It needs more salt water!',
    palette: { main: '#f0503c', dark: '#b32d27', light: '#ffb199', accent: '#ffffff', detail: '#3a1a1a' },
    look: 'Wide low dome of a crab: body much wider than tall, eyes on two stalks above the shell, two oversized claws for hands, little pointed legs (draw two sturdy ones plus two small on each side). Puffy white chef’s toque perched between the eye stalks. Neckerchief in player colour. Tiny curled Italian moustache.',
    voice: { hz: 210, tone: 'buzzy' },
  },
  {
    id: 'toastmaster', name: 'The Toastmaster', show: 'Late Night Toast', genre: 'Late-night talk show', bio: 'Chrome toaster with warm material and burnt takes.', catchphrase: 'I’m on a roll!',
    palette: { main: '#c9d3df', dark: '#7f8ea3', light: '#ffffff', accent: '#ffb347', detail: '#ff6a2b' },
    look: 'A rounded 1950s chrome toaster on legs: boxy-round body wider at the base, two slices of golden toast sticking out of the top like ears (they pop up when jumping or excited), face on the front panel, glowing orange heating slot, side lever and a dial as a cheek. Bow tie in player colour. White gloves, black shoes.',
    voice: { hz: 190, tone: 'metal' },
  },
  {
    id: 'snackula', name: 'Count Snackula', show: 'Days of Our Bites', genre: 'Gothic soap opera', bio: 'Drama bat. Has fainted on cue 412 times.', catchphrase: 'I vant… a snack.',
    palette: { main: '#6d4bb0', dark: '#432a7a', light: '#b79af0', accent: '#1d1230', detail: '#e8315b' },
    look: 'Round fuzzy bat with two ENORMOUS pointed ears (longer than the body is tall is fine), widow’s peak, one snaggle fang, heavy theatrical eyelids. High-collared black cape with a lining in player colour, spread like wings when jumping or running. Tiny feet.',
    voice: { hz: 170, tone: 'airy' },
  },
  {
    id: 'betty', name: 'Betty Yeti', show: 'Abominable Abs', genre: 'Morning aerobics', bio: 'Eighties aerobics queen of the frozen north.', catchphrase: 'Feel the chill!',
    palette: { main: '#e6f4ff', dark: '#9cc3e6', light: '#ffffff', accent: '#6fb1e8', detail: '#ff5fa2' },
    look: 'Big pear-shaped shaggy snow-white yeti, zig-zag fur edge, blue-tinted face mask, hands and feet, two tiny stub horns, a tall poof of fur on top held by a terry-cloth sweatband in player colour. Matching wristbands and pink leg warmers. Long strong arms.',
    voice: { hz: 260, tone: 'round' },
  },
  {
    id: 'honk', name: 'Agent Honk', show: 'Licence to Honk', genre: 'Spy thriller', bio: 'Canada goose, double-O status. Zero chill, one tuxedo.', catchphrase: 'Honk. Just Honk.',
    palette: { main: '#8c7257', dark: '#54432f', light: '#f7f3ea', accent: '#1a1a22', detail: '#ff9a2e' },
    look: 'A goose with a long upright black neck and small black head with the white cheek patch, orange bill, on a plump brown-grey body whose front is a white dress shirt and black tuxedo lapels. Bow tie in player colour. Dark sunglasses pushed on the bill. Wings as arms, orange webbed feet, short tail.',
    voice: { hz: 290, tone: 'metal' },
  },
  {
    id: 'morel', name: 'Merlin Morel', show: 'The Fungi of the Rings', genre: 'Fantasy epic', bio: 'Mushroom wizard, 900 years old, still a fun guy.', catchphrase: 'You shall not pasta!',
    palette: { main: '#1fa6a0', dark: '#0f6c74', light: '#f6e7cf', accent: '#c9fff2', detail: '#ffe066' },
    look: 'Huge drooping teal mushroom cap pulled up into a crooked wizard-hat point, pale glowing spots (accent), cream stalk body, long fluffy cream-white beard down to the feet, bushy eyebrows, sleepy kind eyes in the shadow of the cap. Rope belt and hem of robe in player colour. Often holds a twig staff.',
    voice: { hz: 135, tone: 'airy' },
  },
  {
    id: 'tina', name: 'Tina Rex', show: 'Dino Mite Club', genre: 'Kids’ show', bio: 'Children’s TV dinosaur. Sings about sharing. Does not share.', catchphrase: 'Sharing is SCARING!',
    palette: { main: '#ff8a3d', dark: '#d15a16', light: '#ffe0a3', accent: '#7a4fd0', detail: '#2a1a3a' },
    look: 'Chubby orange T-rex with a giant rounded head and jaw, cream belly, comically tiny arms, thick tail, purple back spikes running head to tail. Rainbow propeller beanie (the propeller spins when moving). Two big square front teeth. Overalls strap / bib in player colour.',
    voice: { hz: 300, tone: 'round' },
  },
  {
    id: 'zorp', name: 'Captain Zorp', show: 'Space Is Fine', genre: 'Science fiction', bio: 'One eye, no plan, full confidence.', catchphrase: 'Probably not a trap!',
    palette: { main: '#c4e538', dark: '#7fa317', light: '#eeffa3', accent: '#f4f7ff', detail: '#5a3fd6' },
    look: 'Lime-yellow egg-shaped alien whose face is one giant eye (violet iris) with a small smug mouth below; two bobbing antennae with ball tips INSIDE a clear round fishbowl helmet with a bright highlight arc. Puffy white space suit with a chest panel and stripes in player colour, chunky boots and gloves.',
    voice: { hz: 380, tone: 'metal' },
  },
  {
    id: 'nori', name: 'Nori Giri', show: 'Way of the Rice', genre: 'Martial arts', bio: 'Onigiri ninja. Silent. Deadly. Slightly sticky.', catchphrase: '…rice.',
    palette: { main: '#fbfaf5', dark: '#cfcabb', light: '#ffffff', accent: '#1f2b26', detail: '#ff4d4d' },
    look: 'A rounded TRIANGLE of white rice (subtle grain bumps on the outline), a dark seaweed ninja mask wrapped across the middle leaving a slot for two sharp narrow eyes, seaweed wrap at the base. Long headband in player colour with two tails that trail behind when moving. Little black tabi feet and mitts. Wooden katana on the back.',
    voice: { hz: 230, tone: 'airy' },
  },
];

export const charById = (id: string): CharDef => ROSTER.find((c) => c.id === id) ?? ROSTER[0]!;

/** The show's host: a television-headed presenter who explains games and reacts to results. Not playable. */
export const HOST = {
  id: 'cathy', name: 'Cathy Ray', look: 'Slim presenter in a sequinned magenta blazer whose head is a chunky rounded 1960s TV set: warm yellow plastic shell, curved screen for a face (expressions drawn as glowing cyan-white pixels/lines on dark glass), rabbit-ear antennas that act like eyebrows, two dials and a speaker grille on the side. Holds a cue card or a long microphone.',
} as const;

/** Unicode-safe default names when someone leaves the field empty. */
export const CHAR_IDS = ROSTER.map((c) => c.id);
