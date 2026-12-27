import { FINDS, type FindId, findIcon, isFind } from './finds.ts';
import { type Shot, hasCoords } from './shot.ts';
import { STRUCTURES, type StructureId, type Text, isStructure, pixelSvg } from './structures.ts';
import { type World, biomesOf } from './world.ts';

/** Anything that can be found in a picture and pinned on the map. */
export type SightId = StructureId | FindId;

export const isSight = (id: string | undefined): id is SightId => isStructure(id) || isFind(id);

export const sightName = (id: SightId): Text => (isStructure(id) ? STRUCTURES[id] : FINDS[id]).name;

export const sightSvg = (id: SightId): string => pixelSvg(isStructure(id) ? STRUCTURES[id].icon : findIcon(id));

/** What the user says it is, or else what the model saw. */
export function structureOf(s: Shot): StructureId | undefined {
  const id = s.structure ?? s.tags?.structure?.value;
  return isStructure(id) ? id : undefined;
}

/** Ores, mobs and spawners: the user's list if there is one, or else what F3 was pointing at and what the model saw. */
export function findsOf(s: Shot): FindId[] {
  const ids = s.found ?? [s.target, ...(s.finds ?? []).map((f) => f.value)];
  return [...new Set(ids.filter(isFind))];
}

export const dimensionOf = (s: Shot): string | undefined => s.dimension ?? s.tags?.dimension?.value;

/** The biome on the F3 screen or typed by the user, or else the one the seed grows there. */
export function biomeOf(s: Shot, world?: World): string | undefined {
  if (s.biome) return s.biome;
  if (!hasCoords(s)) return undefined;
  return biomesOf(world, dimensionOf(s), s.gameVersion)?.(Math.floor(s.x), Math.floor(s.z));
}
