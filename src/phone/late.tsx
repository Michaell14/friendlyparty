/** Surprises come up every now and then, so their screens are fetched while people pick a character, not with the first load. */
import type { ComponentType } from 'preact';
import { Suspense } from 'preact/compat';
import { me, shell } from '@/engine/net';
import { load } from '@/screen';

const loadSurprises = () => import('./Surprises');
type Acts = Awaited<ReturnType<typeof loadSurprises>>;
const late = <K extends keyof Acts>(name: K) => load('surprises', () => loadSurprises().then((m) => ({ default: m[name] as ComponentType<any> }))).Screen as unknown as Acts[K];
const loadFinale = () => import('./Finale');
export const preloadSurprises = () => { for (const f of [loadSurprises, loadFinale]) f().catch(() => { /* asked for again when it is time */ }); };

/** Once per evening, at the very end. */
export const { Screen: Finale } = load('finale', () => loadFinale().then((m) => ({ default: m.Finale as ComponentType })));

export const Pirate = late('Pirate'), MissionCard = late('MissionCard'), Bets = late('Bets'), DuelScreen = late('DuelScreen');

const Key = late('GoldenKey');
/** Only for people who are in the game; whether there is anything to grab the key works out itself. */
export function GoldenKey({ slim }: { slim?: boolean }) {
  const s = shell.value, m = me.value;
  if (!m?.entered || s?.phase !== 'play' || s.twist?.k !== 'antenna' || !s.game?.teams.some((t) => t.includes(m.id))) return null;
  return <Suspense fallback={null}><Key slim={slim} /></Suspense>;
}
