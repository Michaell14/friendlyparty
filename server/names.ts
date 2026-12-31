/**
 * Name clean-up. The rude-word filter is deliberately small: it stops the obvious, it does not police.
 * It looks at words, not at letters running across them, so Scunthorpe, Mr Hancock, a grape and "Push it" all get to play.
 */

/** Rude wherever they turn up inside a word, except inside the innocent words below. */
const ANYWHERE = ['fuck', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'dildo', 'asshole', 'arsehole', 'motherf', 'wanker', 'hitler', 'bastard', 'dickhead', 'shithead', 'bullshit'];
/** Rude only as a word of their own. */
const WHOLE = new Set(('shit shits shitty shite shitface slut sluts slutty rape raper raped rapist penis vagina pussy nazi nazis retard retards retarded ' +
  'twat twats wank wanks cock cocks cocksucker dickface fag fags spic spics cum cumshot tits jizz porn porno incest pedo paedo').split(' '));
const INNOCENT = /scunthorpe|snigger|dildora/gi;
const SLUR = /n[i1]gg(er|a)|faggot/i;
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

function rudeWord(word: string): boolean {
  const w = word.replace(INNOCENT, '');
  return ANYWHERE.some((r) => w.includes(r)) || WHOLE.has(w);
}

export function isRude(text: string): boolean {
  const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const words = plain.split(/[^a-z]+/).filter(Boolean);
  // Digits and signs stand in for letters only next to letters: "sh1t" is read, "Player 13" is left alone.
  for (const t of plain.match(/[a-z0-9@$!]+/g) ?? []) if (/[a-z]/.test(t)) words.push(t.replace(/!+$/, '').replace(/[^a-z]/g, (c) => LEET[c] ?? ''));
  // "f u c k", "f.u.c.k": a run of single letters is one word.
  for (const run of plain.match(/(?<![a-z])[a-z](?:[^a-z]+[a-z](?![a-z]))+/g) ?? []) words.push(run.replace(/[^a-z]/g, ''));
  return words.some((w) => rudeWord(w) || rudeWord(w.replace(/(.)\1{2,}/g, '$1')) || rudeWord(w.replace(/(.)\1{2,}/g, '$1$1')));
}

export function cleanName(raw: string, max: number, family: boolean): string {
  const name = raw.slice(0, 200).normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M} ._'’!?&+-]/gu, '')
    .replace(/\p{M}{3,}/gu, '') // towers of accents that climb over the neighbours
    .replace(/\s+/g, ' ').trim();
  // Count whole code points, so a cut never leaves half a character behind.
  const short = [...name].slice(0, max).join('').trim();
  // With the family filter off people may swear, but slurs never make it to the screen.
  return (family && isRude(short)) || SLUR.test(short.normalize('NFD').replace(/[^a-z]/gi, '').replace(INNOCENT, '')) ? 'Friendly' : short;
}
