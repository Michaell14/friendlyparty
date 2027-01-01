/** Something good and true about somebody's evening, for their phone at the end. Never about who was last. */
/** One game as it went for one player. `how`: on their own (also one against all), on a side, or everybody together. */
export interface Outing { game: string; how: 'alone' | 'side' | 'together'; place: number; /** how many took part */ of: number; won: boolean }
/** What one player did tonight, over all games. */
export interface Evening { outings: Outing[]; stats: Record<string, number>; /** Awards say the same thing louder, so what they are about is left out here. */ awards?: string[] }

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What games count, best news first, and the award that is about it. */
const DEEDS: { stat: string; award: string; most: (n: number) => string; some: (n: number) => string }[] = [
  { stat: 'correct', award: 'brains', most: (n) => `Nobody knew more: ${count(n, 'right answer')}.`, some: (n) => `You got ${count(n, 'answer')} right.` },
  { stat: 'votes', award: 'laughs', most: (n) => `Nobody got more votes: ${n}.`, some: (n) => `${count(n, 'vote')} went to you.` },
  { stat: 'hits', award: 'hits', most: (n) => `Nobody landed more hits: ${n}.`, some: (n) => `You landed ${count(n, 'hit')}.` },
  { stat: 'coins', award: 'coins', most: (n) => `Nobody grabbed more: ${count(n, 'coin')}.`, some: (n) => `You grabbed ${count(n, 'coin')}.` },
];

/** One sentence. `others` are the evenings of everybody else, for what somebody was best at. */
export function praise({ outings, stats, awards = [] }: Evening, others: Evening[]): string {
  const won = (how: Outing['how']) => outings.filter((o) => o.won && o.how === how), alone = won('alone'), sides = won('side'), all = won('together');
  const n = (s: string) => Math.round(stats[s] ?? 0);
  if (alone.length === 1) return `You won ${alone[0]!.game}.`;
  if (alone.length === 2 && alone[0]!.game !== alone[1]!.game) return `You won ${alone[0]!.game} and ${alone[1]!.game}.`;
  if (alone.length) return `You won ${alone.length} of ${count(outings.length, 'game')}.`;
  for (const d of DEEDS) if (n(d.stat) > 1 && !awards.includes(d.award) && others.every((o) => (o.stats[d.stat] ?? 0) < n(d.stat))) return d.most(n(d.stat));
  const beaten = (o: Outing) => (o.how === 'alone' ? o.of - o.place : 0), best = outings.slice().sort((a, b) => beaten(b) - beaten(a))[0];
  if (best?.place === 2 && best.of > 2) return `Second in ${best.game}, ahead of ${count(best.of - 2, 'other')}.`;
  if (sides.length) return sides.length === 1 ? `Your side won ${sides[0]!.game}.` : `Your side won ${sides.length} times.`;
  if (all.length) return `You all pulled off ${all[0]!.game} together.`;
  if (best && beaten(best) > 1) return `You beat ${beaten(best)} others in ${best.game}.`;
  for (const d of DEEDS) if (n(d.stat) > 0) return d.some(n(d.stat));
  if (best && beaten(best)) return `You beat somebody in ${best.game}.`;
  return outings.length > 1 ? `You played ${outings.length} games to the end.` : 'You were there. That counts.';
}
