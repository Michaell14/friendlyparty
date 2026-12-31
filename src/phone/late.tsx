/** Surprises come up every now and then, so their screens are fetched while people pick a character, not with the first load. */
import type { ComponentType } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { me, shell } from '@/engine/net';

const load = () => import('./Surprises');
type Acts = Awaited<ReturnType<typeof load>>;
const late = <K extends keyof Acts>(name: K) => lazy(() => load().then((m) => ({ default: m[name] as ComponentType<any> }))) as unknown as Acts[K];
export const preloadSurprises = () => void load().catch(() => { /* asked for again when one comes up */ });

export const Pirate = late('Pirate'), MissionCard = late('MissionCard'), Bets = late('Bets'), DuelScreen = late('DuelScreen');

const Key = late('GoldenKey');
/** Only for people who are in the game; whether there is anything to grab the key works out itself. */
export function GoldenKey({ slim }: { slim?: boolean }) {
  const s = shell.value, m = me.value;
  if (!m?.entered || s?.phase !== 'play' || s.twist?.k !== 'antenna' || !s.game?.teams.some((t) => t.includes(m.id))) return null;
  return <Suspense fallback={null}><Key slim={slim} /></Suspense>;
}
