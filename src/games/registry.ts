/**
 * Games are discovered from folders: src/games/<id>/{meta,logic,view}.ts. There is no list to edit.
 * Metas are loaded eagerly (tiny); logic and views are separate chunks loaded on demand.
 */
import type { GameLogic, GameMeta } from '@/shared/types';

const metaMods = import.meta.glob<{ default: GameMeta }>('./*/meta.ts', { eager: true });

export const GAMES: GameMeta[] = Object.values(metaMods)
  .map((m) => m.default)
  .sort((a, b) => a.channel - b.channel);

const byId = new Map(GAMES.map((g) => [g.id, g]));
export const gameMeta = (id: string): GameMeta | undefined => byId.get(id);
