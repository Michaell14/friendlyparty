import type { ViewFactory } from '@/engine/view';

const mods = import.meta.glob<{ default: ViewFactory<any> }>('./*/view.ts');

export async function loadView(id: string): Promise<ViewFactory<any>> {
  const load = mods[`./${id}/view.ts`];
  if (!load) throw new Error(`No view for game "${id}"`);
  return (await load()).default;
}
