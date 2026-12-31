/** Name clean-up. The rude-word filter is deliberately small: it stops the obvious, it does not police. */
const RUDE = ['fuck', 'shit', 'cunt', 'nigg', 'fagg', 'bitch', 'whore', 'slut', 'rape', 'penis', 'vagina', 'dildo', 'hitler', 'nazi', 'kike', 'spic', 'retard', 'twat', 'wank', 'cock', 'pussy', 'asshole', 'bastard'];
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

export function isRude(text: string): boolean {
  const flat = text.toLowerCase().replace(/[013457@$!]/g, (c) => LEET[c] ?? c).replace(/[^a-z]/g, '');
  return RUDE.some((w) => flat.includes(w));
}

export function cleanName(raw: string, max: number, family: boolean): string {
  const name = raw.normalize('NFC').replace(/[^\p{L}\p{N}\p{M} ._'’!?&+-]/gu, '').replace(/\s+/g, ' ').trim();
  const short = [...name].slice(0, max).join('').trim();
  return family && isRude(short) ? 'Friendly' : short;
}
