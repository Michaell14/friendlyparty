/** Guards the factual content: shapes, lengths that fit the screens, no repeats, fair balance, and places that lie where they claim to. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { feature } from 'topojson-client';
import { ESTIMATES } from '@/content/estimates';
import { HEADLINES } from '@/content/headlines';
import { ORDERS } from '@/content/orders';
import { PLACES } from '@/content/places';
import { STATEMENTS } from '@/content/trueFalse';
import { TRIVIA } from '@/content/trivia';
import { SPARE } from '@/games/fake-news/spare';

const CATS = ['science', 'history', 'geography', 'nature', 'food', 'screen', 'music', 'sport', 'words', 'oddities'];
const len = (s: string) => [...s].length;
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();
/** Collects every offender before failing, so one run shows the whole to-do list. */
const none = (bad: string[]) => expect(bad).toEqual([]);

const STOP = new Set('a an the of in on at to is was were are be been it its his her their and or for by with from that which what who whose how many much did does do has have had as than then into out up you your year one first world called name most when where between before after they there not no can could would will only every about over under long tall high country city word language literally mean come film game kind'.split(' '));
const keywords = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies|es|s)$/, '')));
/** Pairs of texts that share most of their meaningful words: the same question asked twice. */
function nearDuplicates(texts: string[], limit = 0.6): string[] {
  const sets = texts.map(keywords), out: string[] = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
    const a = sets[i], b = sets[j];
    let both = 0;
    for (const w of a) if (b.has(w)) both++;
    if (both >= 2 && both / Math.min(a.size, b.size) >= limit && both / Math.max(a.size, b.size) >= limit * 0.75) out.push(`${texts[i]}  <>  ${texts[j]}`);
  }
  return out;
}
const repeated = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);

/** The bundled fonts carry Latin-1 and common punctuation only; anything else would fall back to a different typeface. */
const PRINTABLE = /^[\u0020-\u007e\u00a0-\u00ff\u0152\u0153\u2010-\u2027\u2030-\u205e\u20ac\u2212]*$/;
/** Names that belong to somebody: brands, companies, products, games, characters, bands and titles still in copyright. */
const OWNED = /\b(apple|macintosh|ipods?|iphones?|coca|coke|pepsi|disney(land)?|barbie|lego|toy story|rubik|scrabble|monopoly|tetris|pok[eé]mon|nintendo|star wars|yoda|lion king|dalmatians|lord of the rings|harry potter|batman|superman|james bond|haddock|tintin|asterix|eurovision|abba|ice ice baby|bohemian rhapsody|beatles|borat|friends episodes?|ebay|google|amazon|facebook|youtube|netflix|toyota|harrier|vespa|ferrari|ikea|mcdonald|guinness|botox)\b/i;
const allText = [
  ...TRIVIA.flatMap((t) => [t.q, ...t.a, t.fact ?? '']),
  ...STATEMENTS.flatMap((t) => [t.s, t.fact]),
  ...ESTIMATES.flatMap((t) => [t.q, t.unit, t.fact ?? '']),
  ...PLACES.flatMap((t) => [t.name, t.country, t.hint]),
  ...HEADLINES.flatMap((t) => [t.text, t.truth, ...t.decoys, t.source]),
];

describe('all factual content', () => {
  it('is typographically clean', () => {
    none(allText.filter((s) => !PRINTABLE.test(s) || s !== s.trim() || /  |\.\.\.|["']/.test(s)));
  });
  it('leaves nothing unfinished', () => {
    none(allText.filter((s) => /\b(TODO|FIXME|TBD|XXX|Lorem)\b/.test(s)));
  });
});

/** The same for the two quiz lists, which also talk about apples and the Amazon. Whole words, so that marionettes and cabbages are safe. */
const OWNED_QUIZ = new RegExp(`\\b(${[
  'nintendo|disney|mickey|lego|coca|pepsi|mario|pixar|marvel|star wars|harry potter|minecraft|pac-?man|barbie|james bond|netflix|google|pok[eé]mon|pikachu|zelda|animal crossing|the sims',
  'half-life|space invaders|tetris|simpsons?|doctor who|lord of the rings|black panther|yoda|chewbacca|darth|delorean|hunger games|toy story|nemo’s|finding nemo|shrek|lion king|jurassic park',
  'batman|superman|spider-?man|tarzan|snoopy|garfield|smurfs?|muppets?|sherlock holmes|hercule poirot|gandalf|monopoly|scrabble|cluedo|playmobil|frisbee|rubik|play-doh|potato head',
  'fedex|pringles|ikea|kitkat|ebay|samsung|nutella|marmite|michelin|lamborghini|ferrari|porsche|boeing|airbus|henry ford|velcro|jacuzzi|hoover|sellotape|photoshop|bluetooth',
  'youtube|facebook|instagram|tiktok|whatsapp|iphone|microsoft|playstation|spotify|wikipedia|adidas|nike|heinz|kellogg|mcdonald|starbucks|red bull|guinness|harvard|the beatles|elvis|abba',
].join('|')})\\b`, 'i');

/**
 * The names three shows used to filter out while picking their questions. The lists are clean now, and this keeps them that way.
 * Left out because they are harmless here: the apple, poker, the film director John Ford, Snow White of the Brothers Grimm and the Latin word nemo.
 */
const OWNED_SHOWS = new RegExp(`\\b(${[
  'nintendo|disney(land)?|mickey|lego|coca|mario|pixar|marvel|star wars|potter|minecraft|pac-man|barbie|james bond|netflix|google|pok[eé]mon|zelda|animal crossing|the sims|half-life',
  'space invaders|simpsons?|doctor who|lord of the rings|one ring|black panther|yoda|chewbacca|darth|delorean|hunger games|toy story|finding nemo|shrek|lion king|hakuna|fedex|pringles',
  'play-doh|potato head|ikea|kitkat|ebay|samsung|nutella|marmite|michelin|lamborghini|henry ford|benz|rubik',
].join('|')})\\b`, 'i');

describe('the four quiz lists', () => {
  it('contain none of the names the shows once had to filter out', () => none([
    ...TRIVIA.flatMap((t) => [t.q, ...t.a, t.fact ?? '']),
    ...STATEMENTS.flatMap((t) => [t.s, t.fact]),
    ...ESTIMATES.flatMap((t) => [t.q, t.unit, t.fact ?? '']),
    ...HEADLINES.flatMap((t) => [t.text, t.truth, ...t.decoys, t.source]),
  ].filter((s) => OWNED_SHOWS.test(s))));
});

describe('trivia', () => {
  it('has a big bank, spread over categories and difficulties', () => {
    expect(TRIVIA.length).toBeGreaterThanOrEqual(620);
    for (const cat of CATS) {
      const own = TRIVIA.filter((t) => t.cat === cat);
      for (const d of [1, 2, 3]) expect(own.filter((t) => t.d === d).length, `${cat} difficulty ${d}`).toBeGreaterThanOrEqual(25);
    }
    expect(TRIVIA.every((t) => CATS.includes(t.cat))).toBe(true);
    const share = (d: number) => TRIVIA.filter((t) => t.d === d).length / TRIVIA.length;
    expect(share(1)).toBeGreaterThan(0.28); expect(share(1)).toBeLessThan(0.4);
    expect(share(2)).toBeGreaterThan(0.33); expect(share(2)).toBeLessThan(0.5);
    expect(share(3)).toBeGreaterThan(0.25); expect(share(3)).toBeLessThan(0.35);
  });
  it('fits the screens', () => {
    // The quiz show only takes questions of up to 74 characters with answers of up to 24.
    none(TRIVIA.filter((t) => len(t.q) > 74 || len(t.q) < 12 || !/[?!:.]$|\?”$/.test(t.q)).map((t) => t.q));
    none(TRIVIA.filter((t) => t.a.length !== 4 || t.a.some((a) => !a || len(a) > 24)).map((t) => t.q));
    none(TRIVIA.filter((t) => t.fact !== undefined && (len(t.fact) > 110 || len(t.fact) < 10)).map((t) => t.fact!));
  });
  it('has four different answers', () => none(TRIVIA.filter((t) => new Set(t.a.map((a) => (/[a-z]/i.test(a) ? norm(a) : a))).size !== 4).map((t) => t.q)));
  it('does not give the answer away', () => {
    none(TRIVIA.filter((t) => len(t.a[0]) > 5 && ` ${norm(t.q)} `.includes(` ${norm(t.a[0])} `)).map((t) => t.q));
    // Players soon notice when the longest answer is usually the right one.
    const longest = TRIVIA.filter((t) => t.a.slice(1).every((a) => len(a) < len(t.a[0]))).length / TRIVIA.length;
    expect(longest).toBeLessThan(0.4);
  });
  it('asks everything once', () => {
    none(repeated(TRIVIA.map((t) => norm(t.q))));
    // With the answer included, questions built on the same pattern ("What does … mean?") do not count as repeats.
    none(nearDuplicates(TRIVIA.map((t) => `${t.q} ${t.a[0]}`)));
  });
  it('mentions nothing that belongs to somebody', () => none(TRIVIA.filter((t) => OWNED_QUIZ.test([t.q, ...t.a, t.fact ?? ''].join(' | '))).map((t) => t.q)));
  it('does not open every question the same way', () => {
    const first = new Map<string, number>();
    for (const t of TRIVIA) { const w = norm(t.q).split(' ')[0]; first.set(w, (first.get(w) ?? 0) + 1); }
    expect(Math.max(...first.values()) / TRIVIA.length).toBeLessThan(0.3);
  });
});

describe('true or false', () => {
  it('is big and exactly balanced', () => {
    expect(STATEMENTS.length).toBeGreaterThanOrEqual(300);
    expect(STATEMENTS.filter((s) => s.t).length * 2).toBe(STATEMENTS.length);
  });
  it('has enough short ones for the rounds in a hurry', () => {
    for (const t of [true, false]) expect(STATEMENTS.filter((s) => s.t === t && len(s.s) <= 46).length, String(t)).toBeGreaterThanOrEqual(60);
  });
  it('mentions nothing that belongs to somebody', () => none(STATEMENTS.filter((s) => OWNED_QUIZ.test(`${s.s} | ${s.fact}`)).map((s) => s.s)));
  it('fits the screens', () => none(STATEMENTS.filter((s) => len(s.s) > 78 || len(s.s) < 12 || !/[.!”]$/.test(s.s) || !s.fact || len(s.fact) > 110).map((s) => `${s.s} / ${s.fact}`)));
  it('does not betray itself by length', () => {
    const avg = (t: boolean) => { const l = STATEMENTS.filter((s) => s.t === t); return l.reduce((n, s) => n + len(s.s), 0) / l.length; };
    expect(Math.abs(avg(true) - avg(false))).toBeLessThan(8);
  });
  it('states everything once', () => {
    none(repeated(STATEMENTS.map((s) => norm(s.s))));
    none(nearDuplicates(STATEMENTS.map((s) => s.s)));
  });
  it('does not repeat the trivia questions', () => {
    const trivia = new Set(TRIVIA.map((t) => t.q));
    none(nearDuplicates([...TRIVIA.map((t) => t.q), ...STATEMENTS.map((s) => s.s)], 0.8).filter((p) => { const [a, b] = p.split('  <>  '); return trivia.has(a) !== trivia.has(b); }));
  });
});

describe('estimates', () => {
  it('is a big set with sensible ranges', () => {
    expect(ESTIMATES.length).toBeGreaterThanOrEqual(230);
    none(ESTIMATES.filter((e) => ![e.answer, e.min, e.max].every((n) => Number.isInteger(n) && n > 0)).map((e) => e.q));
    none(ESTIMATES.filter((e) => {
      if (e.min >= e.max) return true;
      const pos = (v: number) => (v - e.min) / (e.max - e.min);
      const log = Math.log(e.answer / e.min) / Math.log(e.max / e.min);
      // Close to an end on both a straight and a logarithmic scale means the range itself is a hint.
      return e.answer <= e.min || e.answer >= e.max || (Math.min(pos(e.answer), 1 - pos(e.answer)) < 0.1 && Math.min(log, 1 - log) < 0.15);
    }).map((e) => `${e.q} ${e.min} ${e.answer} ${e.max}`));
  });
  it('fits the screens', () => none(ESTIMATES.filter((e) => len(e.q) > 110 || !e.q.endsWith('?') || !e.unit || len(e.unit) > 18 || (e.fact !== undefined && len(e.fact) > 110)).map((e) => `${e.q} / ${e.fact}`)));
  it('asks everything once', () => {
    none(repeated(ESTIMATES.map((e) => norm(e.q))));
    none(nearDuplicates(ESTIMATES.map((e) => e.q), 0.75));
  });
  it('runs from a handful to billions', () => {
    const between = (lo: number, hi: number) => ESTIMATES.filter((e) => e.unit !== 'year' && e.answer >= lo && e.answer < hi).length;
    for (const [lo, hi, least] of [[1, 20, 20], [20, 100, 30], [100, 1000, 30], [1000, 1e5, 30], [1e5, 1e9, 10], [1e9, 1e12, 3]]) expect(between(lo, hi), `${lo} to ${hi}`).toBeGreaterThanOrEqual(least);
    // Years all feel alike after the third one.
    expect(ESTIMATES.filter((e) => e.unit === 'year').length / ESTIMATES.length).toBeLessThan(0.15);
  });
  it('does not open every question the same way', () => {
    const openings = new Map<string, number>();
    for (const e of ESTIMATES) { const o = norm(e.q).split(' ').slice(0, 2).join(' '); openings.set(o, (openings.get(o) ?? 0) + 1); }
    none([...openings].filter(([, n]) => n / ESTIMATES.length > 0.2).map(([o, n]) => `${o}: ${n}`));
  });
  it('does not answer one question in another', () => {
    const numbers = (q: string) => (q.match(/\d[\d,]*/g) ?? []).map((n) => Number(n.replace(/,/g, '')));
    none(ESTIMATES.filter((e) => e.answer >= 100).flatMap((e) => ESTIMATES.filter((o) => numbers(o.q).includes(e.answer) && (o === e || [...keywords(e.q)].some((w) => keywords(o.q).has(w)))).map((o) => `${e.q}  <>  ${o.q}`)));
  });
  it('names nothing that belongs to somebody', () => none(ESTIMATES.flatMap((e) => [e.q, e.unit, e.fact ?? '']).filter((s) => OWNED.test(s))));
});

describe('headlines', () => {
  it('is a big set, each with exactly one gap', () => {
    expect(HEADLINES.length).toBeGreaterThanOrEqual(180);
    none(HEADLINES.filter((h) => h.text.split('____').length !== 2 || h.text.replace('____', '').includes('_')).map((h) => h.text));
    // A gap at the start would need capital letters in everything the players type.
    none(HEADLINES.filter((h) => h.text.startsWith('____')).map((h) => h.text));
  });
  it('fits the screens', () => none(HEADLINES.filter((h) => len(h.text) > 100 || !h.source || len(h.source) > 110 || [h.truth, ...h.decoys].some((x) => !x || len(x) > 34)).map((h) => `${len(h.text)} ${h.text} / ${h.source}`)));
  it('has enough different decoys', () => none(HEADLINES.filter((h) => h.decoys.length < 5 || new Set([h.truth, ...h.decoys].map(norm)).size !== h.decoys.length + 1).map((h) => h.text)));
  it('tells everything once', () => {
    none(repeated(HEADLINES.map((h) => norm(h.text))));
    none(repeated(HEADLINES.map((h) => norm(h.truth))));
    none(nearDuplicates(HEADLINES.map((h) => h.text)));
  });
  it('has a made-up answer for every chair at a full table', () => none(HEADLINES.filter((h) => new Set([...h.decoys, ...(SPARE[h.truth] ?? '').split('|').filter(Boolean)].map(norm)).size < 8).map((h) => h.text)));
  it('does not print the answer next to the gap', () => none(HEADLINES.filter((h) => len(h.truth) > 3 && ` ${norm(h.text)} `.includes(` ${norm(h.truth)} `)).map((h) => `${h.text} ${h.truth}`)));
  it('names nothing that belongs to somebody', () => none(HEADLINES.flatMap((h) => [h.text, h.truth, ...h.decoys, h.source]).filter((s) => OWNED.test(s))));
});

describe('places', () => {
  it('is a big set, a third of it easy', () => {
    expect(PLACES.length).toBeGreaterThanOrEqual(150);
    const share = (d: number) => PLACES.filter((p) => p.d === d).length / PLACES.length;
    for (const d of [1, 2, 3]) { expect(share(d), `difficulty ${d}`).toBeGreaterThan(0.28); expect(share(d), `difficulty ${d}`).toBeLessThan(0.4); }
  });
  it('fits the screens', () => none(PLACES.filter((p) => !p.name || len(p.name) > 28 || !p.country || len(p.country) > 28 || len(p.hint) > 100 || len(p.hint) < 8).map((p) => `${p.name} / ${p.hint}`)));
  it('names every place once and keeps the country out of the hint', () => {
    none(repeated(PLACES.map((p) => norm(p.name))));
    none(PLACES.filter((p) => ` ${norm(p.hint)} `.includes(` ${norm(p.country)} `)).map((p) => `${p.name}: ${p.hint}`));
  });
  it('reaches every part of the world', () => {
    none(PLACES.filter((p) => !(p.lat >= -90 && p.lat <= 90 && p.lon >= -180 && p.lon <= 180)).map((p) => p.name));
    const inside = (s: number, n: number, w: number, e: number) => PLACES.filter((p) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e).length;
    expect(inside(35, 72, -12, 40), 'Europe').toBeGreaterThanOrEqual(20);
    expect(inside(-35, 35, -18, 45), 'Africa').toBeGreaterThanOrEqual(15);
    expect(inside(5, 60, 60, 145), 'Asia').toBeGreaterThanOrEqual(20);
    expect(inside(14, 75, -170, -50), 'North America').toBeGreaterThanOrEqual(15);
    expect(inside(-56, 13, -82, -34), 'South America').toBeGreaterThanOrEqual(12);
    expect(inside(-48, 0, 110, 180), 'Oceania').toBeGreaterThanOrEqual(8);
    expect(inside(-90, -60, -180, 180), 'Antarctica').toBeGreaterThanOrEqual(1);
  });
  it('puts every place in its country', () => {
    const topo = JSON.parse(readFileSync(createRequire(import.meta.url).resolve('world-atlas/countries-10m.json'), 'utf8'));
    const shapes = (feature(topo, topo.objects.countries) as any).features as { properties: { name: string }; geometry: { type: string; coordinates: any } }[];
    const ALIAS: Record<string, string> = { 'Hong Kong': 'Hong Kong', 'Baikonur Cosmodrome': 'Baikonur', 'United States': 'United States of America', 'Ivory Coast': 'Côte d\'Ivoire', 'French Polynesia': 'Fr. Polynesia', 'Pitcairn Islands': 'Pitcairn Is.', 'British Overseas Territory': 'Saint Helena' };
    const OPEN_SEA = new Set(['Pacific Ocean']);
    /** Kilometres from the place to the nearest border point, 0 when inside. */
    const distance = (p: { lat: number; lon: number }, country: string): number => {
      const f = shapes.filter((x) => x.properties.name === (ALIAS[country] ?? country));
      if (!f.length) return NaN;
      let best = Infinity, odd = false;
      const kx = 111.2 * Math.cos(p.lat * Math.PI / 180), ky = 111.2;
      for (const s of f) for (const poly of s.geometry.type === 'Polygon' ? [s.geometry.coordinates] : s.geometry.coordinates) for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j], [bx, by] = ring[i];
        if (ay > p.lat !== by > p.lat && p.lon < (bx - ax) * (p.lat - ay) / (by - ay) + ax) odd = !odd;
        const ux = (bx - ax) * kx, uy = (by - ay) * ky, vx = (p.lon - ax) * kx, vy = (p.lat - ay) * ky, l = ux * ux + uy * uy;
        const t = l ? Math.max(0, Math.min(1, (vx * ux + vy * uy) / l)) : 0;
        best = Math.min(best, Math.hypot(vx - t * ux, vy - t * uy));
      }
      return odd ? 0 : best;
    };
    // Landmarks on a coast or a border river may miss the simplified outline by a little; reefs and forts lie offshore.
    const OFFSHORE: Record<string, number> = { 'Great Barrier Reef': 200, Sealand: 20 };
    none(PLACES.filter((p) => !OPEN_SEA.has(p.country) && p.name !== 'South Pole').map((p) => [p, distance(p, p.name in ALIAS ? p.name : p.country)] as const)
      .filter(([p, km]) => !(km <= (OFFSHORE[p.name] ?? 8))).map(([p, km]) => `${p.name}, ${p.country}: ${km.toFixed(0)} km off`));
  });
});

describe('things to put in order', () => {
  const name = (o: (typeof ORDERS)[number]) => o.ask;
  const pairs = ORDERS.flatMap((o) => o.items.slice(1).map((b, i) => ({ o, a: o.items[i], b })));
  const isYear = (show: string) => /^\d{4}$| BC$|^AD /.test(show);
  const TIME: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86_400, week: 604_800, month: 2_629_800, year: 31_557_600 };
  const UNIT: Record<string, number> = {
    ...TIME, ...Object.fromEntries(Object.entries(TIME).map(([k, v]) => [`${k}s`, v])),
    mm: 0.001, cm: 0.01, m: 1, km: 1000, 'light years': 9.461e15, mg: 0.001, g: 1, kg: 1000, tonnes: 1e6, bytes: 1, KB: 1e3, MB: 1e6, GB: 1e9,
  };
  /** Reads the shown text back as a number in base units: "2.5 cm a year", "1 in 36", "up to 2,000", "600 BC". Without units, "80 days" is just 80. */
  const amount = (show: string, units = true): number => {
    if (show.endsWith(' BC')) return -Number(show.slice(0, -3).replace(/,/g, ''));
    const m = /^([\d,.]+)( million| billion)?(?: ?(\D+?))?(?: an? (\w+))?$/.exec(show.replace(/^(up to|about|pH|AD|1 in) /, ''));
    if (!m) return NaN;
    const scale = m[2] === ' million' ? 1e6 : m[2] === ' billion' ? 1e9 : 1;
    return Number(m[1].replace(/,/g, '')) * scale * (units ? (UNIT[m[3]] ?? 1) / (m[4] ? UNIT[m[4]] : 1) : 1);
  };

  it('is a big set, spread over categories and difficulties', () => {
    expect(ORDERS.length).toBeGreaterThanOrEqual(90);
    expect(ORDERS.every((o) => CATS.includes(o.cat))).toBe(true);
    // The room votes for a category between rounds, so every one of them has to last for a few nights.
    for (const cat of CATS) expect(ORDERS.filter((o) => o.cat === cat).length, cat).toBeGreaterThanOrEqual(8);
    for (const [d, lo, hi] of [[1, 0.25, 0.4], [2, 0.4, 0.6], [3, 0.12, 0.3]]) {
      const share = ORDERS.filter((o) => o.d === d).length / ORDERS.length;
      expect(share, `difficulty ${d}`).toBeGreaterThan(lo); expect(share, `difficulty ${d}`).toBeLessThan(hi);
    }
  });
  it('has five items in strict order', () => {
    none(ORDERS.filter((o) => o.items.length !== 5 || o.items.some((i) => !Number.isFinite(i.value))).map(name));
    none(ORDERS.filter((o) => { const s = o.items.slice(1).map((b, i) => Math.sign(b.value - o.items[i].value)); return s[0] === 0 || s.some((x) => x !== s[0]); }).map(name));
  });
  it('keeps neighbours clearly apart', () => {
    none(pairs.filter(({ o, a, b }) => {
      if (o.items.every((i) => isYear(i.show))) return Math.abs(a.value - b.value) < 4;
      const lo = Math.min(a.value, b.value), hi = Math.max(a.value, b.value);
      if (lo >= 0 && hi >= lo * 1.15) return false;
      // Things that can be counted on the spot (legs, players, letters) may be a single one apart.
      const counted = o.items.every((i) => Number.isInteger(i.value) && !(i.show.replace(/^[\d,.]+ /, '') in UNIT) && !/[%°²]|\/h$|watts|decibels|Hz|^pH/.test(i.show));
      return !(counted && hi <= 104 && hi - lo >= 1);
    }).map(({ o, a, b }) => `${o.ask} ${a.label} ${a.show} / ${b.label} ${b.show}`));
  });
  it('shows the very value it compares', () => {
    /** The shown amounts and the values may differ by one common factor (grams or kilograms), never by more. */
    const agree = (o: (typeof ORDERS)[number], units: boolean) => {
      const factors = o.items.filter((i) => i.value !== 0).map((i) => amount(i.show, units) / i.value);
      return factors.every((f) => Math.abs(f / factors[0] - 1) < 0.02) && o.items.every((i) => i.value !== 0 || amount(i.show) === 0);
    };
    none(ORDERS.filter((o) => !agree(o, true) && !agree(o, false)).map((o) => `${o.ask} ${o.items.map((i) => `${i.value} = ${i.show}`).join(', ')}`));
  });
  it('fits the hens and the phones', () => {
    none(ORDERS.flatMap((o) => o.items).filter((i) => !i.label || len(i.label) > 16 || !i.show || len(i.show) > 20).map((i) => `${len(i.label)} ${i.label} / ${len(i.show)} ${i.show}`));
    none(ORDERS.filter((o) => len(o.ask) > 64 || !o.from || len(o.from) > 16 || !o.to || len(o.to) > 16 || o.from === o.to).map((o) => `${len(o.ask)} ${o.ask} / ${o.from} / ${o.to}`));
    none(ORDERS.flatMap((o) => [o.ask, o.from, o.to, ...o.items.flatMap((i) => [i.label, i.show])]).filter((s) => !PRINTABLE.test(s) || s !== s.trim() || / {2}|\.\.\.|["'—]/.test(s)));
  });
  it('says at once which end comes first, and gives nothing away', () => {
    none(ORDERS.filter((o) => !norm(o.ask).startsWith(`${norm(o.from)} first `)).map((o) => `${o.ask} / ${o.from}`));
    none(ORDERS.flatMap((o) => o.items.filter((i) => i.label.includes(i.show.split(' ')[0])).map((i) => `${i.label}: ${i.show}`)));
  });
  it('asks everything once', () => {
    none(repeated(ORDERS.map((o) => norm(o.ask))));
    none(ORDERS.filter((o) => new Set(o.items.map((i) => i.label.toLowerCase())).size !== 5).map(name));
    none(ORDERS.flatMap((o, n) => ORDERS.slice(n + 1).filter((p) => p.items.filter((i) => o.items.some((j) => j.label === i.label)).length > 3).map((p) => `${o.ask}  <>  ${p.ask}`)));
  });
});
