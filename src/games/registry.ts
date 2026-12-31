/**
 * Games are discovered from folders: src/games/<id>/{meta,logic,view}.ts. There is no list to edit.
 * Metas are loaded eagerly (tiny); logic and views are separate chunks loaded on demand.
 */
import type { GameLogic, GameMeta } from '@/shared/types';

const metaMods = import.meta.glob<{ default: GameMeta }>('./*/meta.ts', { eager: true });

const all = Object.values(metaMods).map((m) => m.default).sort((a, b) => a.channel - b.channel);

/** Everything that can be on tonight. Channel 0 is a test card for whoever works on the engine: it never goes on air. */
export const GAMES: GameMeta[] = all.filter((g) => g.channel > 0);

const byId = new Map(all.map((g) => [g.id, g]));
export const gameMeta = (id: string): GameMeta | undefined => byId.get(id);
