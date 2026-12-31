/**
 * Clean-up for anything a player typed that ends up on the TV: answers, titles, guesses, clues.
 *
 * Words are judged whole, not by the letters they contain, so Scunthorpe, cocktails, grapes and Matsushita are safe.
 * Slurs go in every mode; swearing goes in family mode only. Toilet humour, "hell" and "damn" are fine: this is a party.
 * Identity words (gay, lesbian, trans, queer …) are never touched.
 */

/** What the TV shows instead. It is a network, after all. */
export const BLEEP = 'BLEEP';

interface Rule { re: RegExp; /** harmless when the text around the word (before | after) matches */ unless?: [before: RegExp | null, after: RegExp | null] }

/** Matched against one lower-case word, a–z only. */
const SLURS: Rule[] = [
  { re: /(^|[^s])nigg(er|a(?!rd)|uh)/ },
  { re: /^nig(s|let|lets)$/ },
  { re: /^(\w{0,6})fag+(s|ot|ots|otry|gots?|goty|gotry|gy|gier|gies|otty)?$/ , unless: [null, /^\W*(end|ends|packet|break)\b/] },
  { re: /^kikes?$/ },
  { re: /^spics?$/, unless: [null, /^\W*(and|n|&|'?n'?)\W+span/] },
  { re: /^chink(s|y|ie|ies|eys?)?$/, unless: [null, /^\W*(in|of)\b/] },
  { re: /^gooks?$/ },
  { re: /^wetbacks?$/ },
  { re: /^tran+(y|ie|ies|nys?)$/ },
  { re: /^shemales?$/ },
  { re: /^(re|lib|fuck)tard(s|ed|edly)?$/ },
  { re: /^coons?$/, unless: [/maine\W+$/, /^\W*(cat|cats|hound|skin)\b/] },
  { re: /^pakis?$/ },
  { re: /^bulldykes?$/ },
  { re: /^darkies$|^darky$/ },
  { re: /^golliwogs?$|^wogs?$/ },
  // Plain "black" in Spanish and Portuguese, so not next to the words it usually follows there.
  { re: /^negro(es|s)?$/, unless: [/(rio|río|gatos?|perros?|toros?|caf[eé]|arroz|pulpo|el|un|muy|mole|oro|frijol\w*|caballos?|humor|vino|pozo|monte|cerro|ojos|pelo|agujeros?)\W+$/, null] },
  { re: /^jap(s)?$/ },
  { re: /^kaf+irs?$/ },
  { re: /^(rag|towel)heads?$/ },
  { re: /^pikeys?$/ },
  { re: /^gyp+os?$/ },
  { re: /^squaws?$/ },
  { re: /^spaz+(es|zes|zed|tic)?$/ },
  { re: /^mongoloids?$/ },
];

const RUDE: Rule[] = [
  { re: /f+u+c+k|fvck|phuck|^fuk(k?er|kers|ing|in|s|d|u)?$|^fck(ing|er|d|n)?$|^(mo|mu)th(er|a)fu/ },
  { re: /^stfu$|^gtfo$|^milfs?$|^dilfs?$/ },
  { re: /^shi+t(s|e|es|ty|tier|tiest|ting|ted|ter|ters|face|faced|head|heads|hole|holes|house|less|load|loads|show|shows|storm|bag|bags|post|posts|posting|list|stain)?$/ },
  { re: /^(bull|horse|ape|chicken|dip|dumb|holy|bat|dog|cow|rat|gob|oh|no|eat|jack)shi+te?(s|ty|ter|ters|ting)?$/ },
  { re: /^cunt/ },
  { re: /^bi+a?tch|bitch(es|y|ing)?$/ },
  { re: /^bastards?$/ },
  { re: /^wank(s|er|ers|ed|ing|y)?$/ },
  { re: /^twats?$|^bell?ends?$/ },
  { re: /^cocks?$/, unless: [/(weather|pea|stop|black|the crowing)\W*$/, /^\W*(a\W+(doodle|leekie|hoop)|crow|crows|of the walk|robin|and bull)/] },
  { re: /^cocksuck/ },
  { re: /^dicks?$/, unless: [/(moby|spotted|philip k\W*|private|cap\w*|mr|uncle)\W+$/, /^\W*(van|tracy|turpin|whittington)\b/] },
  { re: /^dick(head|heads|wad|wads|less|pic|pics|face)$/ },
  { re: /^puss(y|ies)$/, unless: [null, /^\W*(cat|cats|willow|willows|foot|in boots)\b/] },
  { re: /^(\w{1,6}[^gl])?ass(hole|holes|hat|hats|wipe|wipes)$|^ass(es)?$|^(dumb|bad|fat|smart|kiss|kick|lard|hard)ass(es)?$/, unless: [/(wild|jenny|the ox and( the)?|ox and( an?)?|onager or)\W+$/, null] },
  { re: /^ars(e|es|ed|ehole|eholes|ey)$/ },
  { re: /^slut(s|ty|tier|tiest|tish)?$/ },
  { re: /^whor(e|es|ing|ish|ey)$|^hoe?s?bag$|^manwhores?$/ },
  { re: /^prick(s)?$/, unless: [/(finger|thumb|to|cactus|pin|needle)\W+$/, /^\W*(a|the|my|your|his|her|its|their|our|up|holes?|marks?|of a)\b/] },
  { re: /^tits$|^titt(y|ies)$|^boob(s|ies)$/, unless: [/(blue|great|coal|marsh|long-?tailed|willow|footed|bird\w*)\W+$/, /^\W*(for tats?|birds?)\b/] },
  { re: /^piss(ed|es|ing|er|ers|y|head|heads|take|flaps)?$/ },
  { re: /^bol+oc?ks$/ },
  { re: /^jiz+(z|zed)?$|^cum+(s|ming|med|shot|shots)?$/, unless: [/(magna|summa)\W+$|\w-$/, /^\W*laude\b/] },
  { re: /^(blow|hand|rim)jobs?$/ },
  { re: /^dildos?$|^boners?$|^buttplugs?$|^fleshlights?$|^strapons?$/ },
  { re: /^peni(s|ses)$|^vagina(s|l)?$|^clit(s|oris)?$|^scrotums?$|^testicles?$|^vulvas?$/ },
  { re: /^porn(o|os|s|y|star|stars|hub|ography|ographic)?$|^hentai$/ },
  { re: /^masturbat|^ejaculat|^orgasm|^orgy$|^orgies$|^fellatio$|^cunnilingus$|^threesomes?$|^gangbang/ },
  { re: /^horny$/, unless: [null, /^\W*(toads?|lizards?|devils?|beaks?|skin|shell)\b/] },
  { re: /^rap(e|ed|es|ist|ists|ey|ing)$/, unless: [/(oilseed|oil|field of|fields of)\W+$/, /^\W*(seed|oil|field|fields)\b/] },
  { re: /^nazis?$|^hitlers?$|^heil$/ },
  { re: /^dou+chebags?$|^tossers?$/ },
  // The short list from abroad: visitors swear too.
  { re: /^put(a|as|o|os|ain|ains|ana|ane)$|^mierda$|^cabron(es)?$|^pendej[oa]s?$|^ching(a|ar|ada|ado)$|^gilipollas$|^joder$|^conos?$/, unless: [/(ice|ice cream|the|los)\W+$/, null] },
  { re: /^merde$|^connards?$|^salopes?$|^encule(s|r)?$|^nique$/ },
  { re: /^schei(ss|ß|s)e?$|^scheiß\w*$|^arschl(o|oe)ch(er)?$|^fotzen?$|^hurensohn$|^wichsern?$|^wichser$|^fick(en|t|er)?$/ },
  { re: /^kurw(a|y)$|^cazz(o|i)$|^stronz(o|i|a)$|^vaffanculo$|^caralho$|^porra$|^foda(se)?$|^blyat$|^cyka$|^suka$/ },
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e' };
/** Look-alikes from other alphabets. Only used when a word mixes them with Latin letters. */
const TWINS: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ѕ: 's', к: 'k', т: 't', м: 'm', н: 'h', в: 'b', ο: 'o', α: 'a', ε: 'e', ι: 'i', κ: 'k', υ: 'u', ν: 'v', τ: 't' };

const plain = (word: string) => {
  let w = word.toLowerCase();
  if (/[a-z]/.test(w)) w = w.replace(/[\u0370-\u04ff]/g, (c) => TWINS[c] ?? c);
  return w.replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{M}/gu, '');
};

/** The ways a word might be read: as typed, with digits and symbols as letters, with streeetched letters pulled together. */
function readings(raw: string): Set<string> {
  const w = plain(raw), out = new Set<string>();
  const add = (s: string) => {
    const t = s.replace(/[^a-z]/g, '');
    if (t.length < 2) return;
    out.add(t);
    if (/(.)\1\1/.test(t)) { out.add(t.replace(/(.)\1{2,}/g, '$1')); out.add(t.replace(/(.)\1{2,}/g, '$1$1')); }
    if (/uu|ii/.test(t)) out.add(t.replace(/(u|i)\1+/g, '$1'));
  };
  add(w);
  // A number is only a disguise if there is a letter next to it: "455" is a number, "a55" is not.
  if (/[a-z]/.test(w) && /[^a-z]/.test(w)) add(w.replace(/^[!|+]+|[!|+]+$/g, '').replace(/[0134578 9@$!|+€]/g, (c) => LEET[c] ?? c));
  if (/^[@$]+[a-z$]+|^[a-z@]\$\$/.test(w)) add(w.replace(/[@$!]/g, (c) => LEET[c] ?? c));
  return out;
}

function caught(word: string, before: string, after: string, rules: Rule[]): boolean {
  const all = readings(word);
  return rules.some((r) => {
    let hit = false;
    for (const w of all) if (r.re.test(w)) { hit = true; break; }
    if (!hit) return false;
    if (!r.unless) return true;
    return !(r.unless[0]?.test(before) || r.unless[1]?.test(after));
  });
}

/** Calls `mask` for every offending stretch and returns the text with the replacements. */
function scrub(text: string, family: boolean, mask: () => string): string {
  const rules = family ? [...SLURS, ...RUDE] : SLURS;
  // "f u c k", "s.h.i.t": three or more lone letters in a row are read as one word.
  let out = text.replace(/(?<![\p{L}\p{N}])\p{L}(?:[\s._\-*~]{1,3}\p{L}(?![\p{L}\p{N}])){2,}/gu, (run) => {
    const letters = run.replace(/[^\p{L}]/gu, '');
    return caught(letters, '', '', rules) ? mask() : run;
  });
  out = out.replace(/[\p{L}\p{N}\p{M}@$!|+€]+/gu, (word, at: number, all: string) => {
    const tail = /[!|+]+$/.exec(word)?.[0] ?? '';
    const before = all.slice(Math.max(0, at - 24), at).toLowerCase(), after = all.slice(at + word.length, at + word.length + 24).toLowerCase();
    return caught(word, before, after, rules) ? mask() + tail : word;
  });
  return out;
}

/** Removes what could break the layout: control characters, invisible and direction-changing ones, stacked accents. */
const tidy = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Player-written text, ready for the TV. Slurs are always bleeped, swearing only when `family` is on. */
export function cleanText(text: string, family: boolean): string {
  return scrub(tidy(String(text)), family, () => BLEEP);
}

/** True if cleanText would bleep something. Handy for rejecting a guess instead of showing it. */
export function isUnclean(text: string, family: boolean): boolean {
  let bad = false;
  scrub(tidy(String(text)), family, () => { bad = true; return ''; });
  return bad;
}
