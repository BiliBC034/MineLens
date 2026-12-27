import { type SeedMatch, nearestCandidate, parseSeed } from './seed.ts';
import { type Shot, hasCoords } from './shot.ts';
import { STRUCTURE_SETS } from './structure-sets.ts';
import { isStructure } from './structures.ts';
import { type SightId, dimensionOf, findsOf, structureOf } from './sights.ts';
import { type World, biomesOf, worldIdOf } from './world.ts';

/** Pictures of the same structure closer than this are one place; a vein or a spawner is much smaller. */
const SAME_PLACE = 96;
const SAME_SPOT = 24;

export interface Place {
  id: string;
  what: SightId;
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
  gameVersion?: string,
): SeedMatch | null | undefined {
  const seed = parseSeed(world?.seed ?? '');
  if (seed === null || !STRUCTURE_SETS[structure]) return undefined;
  return nearestCandidate(structure, seed, x, z, { biomeAt: biomesOf(world, dimension, gameVersion) });
}

/** The structures, ores, mobs and spawners somebody has actually photographed, one entry per real place. */
export function findPlaces(shots: Shot[], worlds: World[]): Place[] {
  const byId = new Map(worlds.map((w) => [w.id, w]));
  const places: Place[] = [];
  for (const s of [...shots].sort((a, b) => b.takenAt - a.takenAt)) {
    const structure = structureOf(s);
    const worldId = worldIdOf(s);
    const dimension = dimensionOf(s);
    for (const what of [...(structure ? [structure] : []), ...findsOf(s)]) {
      const id = `${s.id}:${what}`;
      if (!hasCoords(s)) {
        places.push({ id, what, worldId, dimension, shots: [s] });
        continue;
      }
      const seed = checkSeed(what, worldId ? byId.get(worldId) : undefined, dimension, s.x, s.z, s.gameVersion);
      const x = seed?.x ?? s.x;
      const z = seed?.z ?? s.z;
      const reach = isStructure(what) ? SAME_PLACE : SAME_SPOT;
      const same = places.find(
        (p) =>
          p.what === what &&
          p.worldId === worldId &&
          p.dimension === dimension &&
          p.x !== undefined &&
          Math.hypot(p.x - x, p.z! - z) < reach,
      );
      if (same) same.shots.push(s);
      else places.push({ id, what, worldId, dimension, x, y: s.y, z, shots: [s], seed });
    }
  }
  return places;
}
