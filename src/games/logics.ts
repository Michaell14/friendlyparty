import type { GameLogic } from '@/shared/types';

const mods = import.meta.glob<{ default: GameLogic }>('./*/logic.ts');

/** Server, tests and harness only – never import this from the client app. */
export async function loadLogic(id: string): Promise<GameLogic> {
  const load = mods[`./${id}/logic.ts`];
  if (!load) throw new Error(`No logic for game "${id}"`);
  return (await load()).default;
}
export const logicIds = () => Object.keys(mods).map((p) => p.split('/')[1]!);
