/** Which places come up, and which picture their postcard gets. */
import { PLACES } from '@/content/places';
import type { Place } from '@/content/types';
import { lonLatToMap } from '@/content/worldMap';
import type { Rng } from '@/shared/rng';
import { kmBetween, STOPS, TWIST, type Motif } from './trip';

const PICTURE: [Motif, RegExp][] = [
  ['tower', /eiffel|big ben|pisa|toronto|baikonur/i],
  ['statue', /liberty|redeemer|easter|rushmore/i],
  ['temple', /angkor|kyoto|bagan|lalibela|thimphu|djenn|beijing|hiroshima|kathmandu|tokyo|seoul|xi.an/i],
  ['dome', /taj|sophia|samarkand|moscow|istanbul|vatican|yamou|marrakesh|cairo/i],
  ['pyramid', /giza|chich|tikal/i],
  ['ruins', /colosseum|stonehenge|machu|pompeii|timgad|bekli|athens|petra/i],
  ['falls', /falls/i],
  ['mountain', /everest|fuji|kilim|zhang|sigiriya|meteora|cappadocia|yellowstone|quito|bogot/i],
  ['ice', /south pole|longyear|hell|nuuk|oymyakon|iqaluit|reykjav|ushuaia|erebus/i],
  ['castle', /neuschwan|alhambra|mont-saint|edinburgh|bran castle|blarney|prague|qu.bec/i],
  ['desert', /uluru|dubai|skeleton|nazca|area 51|timbuktu|alice|coober|kolmans|darvaza|canyon|uyuni|baobab|las vegas|chuqui/i],
  ['sea', /loch|dead sea|baikal|titicaca|retba|barrier|point nemo|trench|canal|venice|giethoorn|gansbaai|sealand/i],
  ['island', /island|santorini|gal.pagos|bali|bora|tasmania|socotra|zanzibar|nauru|tristan|honolulu|kingston|singapore/i],
];
export const pictureOf = (p: Place): Motif => PICTURE.find(([, re]) => re.test(p.name))?.[0] ?? 'city';

/** Real places only, without other people's films in the clue. */
const POOL = PLACES.filter((p) => !/disney|hollywood|indiana jones|star wars|found nemo/i.test(p.name + p.hint));
const LEVEL: readonly (readonly number[])[] = [[1], [1, 2], [1], [2], [2, 3], [2]];

/** A clue that does not give the name or the country away, for the stop without a name. */
const silent = (p: Place) => {
  const clue = p.hint.toLowerCase();
  return !`${p.name} ${p.country}`.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 3 && clue.includes(w)) && p.hint.length > 34;
};

export const at = (p: Place) => lonLatToMap(p.lon, p.lat);

/** Six stops, far enough apart that every leg of the trip is a real one. */
export function plan(rng: Rng): Place[] {
  const trip: Place[] = [];
  for (let i = 0; i < STOPS; i++) {
    const fits = rng.shuffle(POOL).filter((p) => LEVEL[i]!.includes(p.d) && !trip.includes(p) && (TWIST[i + 1] !== 'riddle' || silent(p)));
    const far = (p: Place) => trip.every((o) => { const a = at(p), b = at(o); return kmBetween(a.x, a.y, b.x, b.y) > 2600; });
    trip.push(fits.find(far) ?? fits[0]!);
  }
  return trip;
}

/** Somewhere people could mix it up with: for computer players' honest mistakes and dishonest advice. */
export function elsewhere(rng: Rng, x: number, y: number, tries: number, min = 1500): { x: number; y: number } {
  let best = { x: 0.5, y: 0.4 }, bestKm = Infinity;
  for (let i = 0; i < tries; i++) {
    const q = at(rng.pick(POOL)), km = kmBetween(x, y, q.x, q.y);
    if (km > min && km < bestKm) { best = q; bestKm = km; }
  }
  return best;
}
