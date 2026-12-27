import { type SeedMatch, nearestCandidate, parseSeed } from './seed.ts';
import { type Shot, hasCoords } from './shot.ts';
import { STRUCTURE_SETS } from './structure-sets.ts';
import { type StructureId, isStructure } from './structures.ts';
import { type World, biomesOf, worldIdOf } from './world.ts';

/** Pictures of the same structure closer than this are one place. */
const SAME_PLACE = 96;

/** What the user says it is, or else what the model saw. */
export function structureOf(s: Shot): StructureId | undefined {
  const id = s.structure ?? s.tags?.structure?.value;
  return isStructure(id) ? id : undefined;
}

export const dimensionOf = (s: Shot): string | undefined => s.dimension ?? s.tags?.dimension?.value;

export interface Place {
  id: string;
  structure: StructureId;
  worldId?: string;
  dimension?: string;
  x?: number;
  y?: number;
  z?: number;
  /** Newest first. */
  shots: Shot[];
  /** Whether the seed can generate this structure here; undefined when it cannot be known. */
  seed?: SeedMatch | null;
}

/** Checks a sighting against the world's seed. */
export function checkSeed(
  structure: string,
  world: World | undefined,
  dimension: string | undefined,
  x: number,
  z: number,
): SeedMatch | null | undefined {
  const seed = parseSeed(world?.seed ?? '');
  if (seed === null || !STRUCTURE_SETS[structure]) return undefined;
  return nearestCandidate(structure, seed, x, z, { biomeAt: biomesOf(world, dimension) });
}

/** The structures somebody has actually photographed, one entry per real place. */
export function findPlaces(shots: Shot[], worlds: World[]): Place[] {
  const byId = new Map(worlds.map((w) => [w.id, w]));
  const places: Place[] = [];
  for (const s of [...shots].sort((a, b) => b.takenAt - a.takenAt)) {
    const structure = structureOf(s);
    if (!structure) continue;
    const worldId = worldIdOf(s);
    const dimension = dimensionOf(s);
    if (!hasCoords(s)) {
      places.push({ id: s.id, structure, worldId, dimension, shots: [s] });
      continue;
    }
    const seed = checkSeed(structure, worldId ? byId.get(worldId) : undefined, dimension, s.x, s.z);
    const x = seed?.x ?? s.x;
    const z = seed?.z ?? s.z;
    const same = places.find(
      (p) =>
        p.structure === structure &&
        p.worldId === worldId &&
        p.dimension === dimension &&
        p.x !== undefined &&
        Math.hypot(p.x - x, p.z! - z) < SAME_PLACE,
    );
    if (same) same.shots.push(s);
    else places.push({ id: s.id, structure, worldId, dimension, x, y: s.y, z, shots: [s], seed });
  }
  return places;
}
