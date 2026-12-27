import type { BiomeMap } from './biomes.ts';
import type { BiomeAt } from './seed.ts';
import { type Shot, hasCoords } from './shot.ts';
import { type World, biomesOf } from './world.ts';
import { dimensionOf } from './sights.ts';

/** The ground a picture can have shown, seen from above: a disc around the player and a wedge ahead. In blocks. */
export interface Glimpse {
  x: number;
  z: number;
  /** Radius of the disc. */
  near: number;
  /** Length of the wedge; none when it is not known where the player was looking. */
  far: number;
  /** Where the wedge points and half of how wide it is, in radians on a map with X to the right and Z down. */
  angle: number;
  half: number;
}

const NEAR = 40;
/** How far terrain is usually drawn and still made out. */
const HORIZON = 224;
const SEA_LEVEL = 63;
const RADIANS = Math.PI / 180;
/** Half of the game's normal field of view, up and down. */
const HALF_VIEW = 35 * RADIANS;
/** The game counts from south, clockwise. */
const YAW: Record<string, number> = { south: 0, west: 90, north: 180, east: -90 };

export function glimpseOf(s: Shot): Glimpse | null {
  if (!hasCoords(s)) return null;
  const yaw = s.yaw ?? YAW[s.facing ?? ''];
  const base = { x: s.x, z: s.z, near: NEAR, far: 0, angle: 0, half: 0 };
  // In a cave or a room nothing is seen of what lies further away.
  const sky = s.tags?.sky?.value;
  const enclosed = dimensionOf(s) === 'overworld' && (sky ? sky === 'none' : s.y < SEA_LEVEL - 15);
  if (yaw === undefined || enclosed) return base;

  const height = Math.max(s.y - SEA_LEVEL, 2);
  // From high up the terrain reaches further. Looking down, the picture ends where its upper edge meets the ground.
  const horizon = Math.min(HORIZON + height * 2, 640);
  const pitch = (s.pitch ?? 0) * RADIANS;
  if (pitch + HALF_VIEW < 0) return base;
  const top = pitch - HALF_VIEW;
  const far = top > 0 ? Math.min(height / Math.tan(top), horizon) : horizon;
  return {
    ...base,
    near: Math.min(NEAR, Math.max(far, 16)),
    far: Math.max(far, 16),
    angle: (yaw + 90) * RADIANS,
    half: Math.atan(Math.tan(HALF_VIEW) * (s.width / s.height || 1.6)),
  };
}

export function glimpses(g: Glimpse, x: number, z: number): boolean {
  const d = Math.hypot(x - g.x, z - g.z);
  if (d <= g.near) return true;
  if (d > g.far) return false;
  const turn = Math.atan2(z - g.z, x - g.x) - g.angle;
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) <= g.half;
}

const STEP = 16;
/** A biome with less of the view than this is as good as out of it. */
const ENOUGH = 0.04;

/** Every biome in the ground a picture shows, the largest first. Needs the world's seed. */
export function biomesSeen(s: Shot, world?: World): string[] {
  const g = glimpseOf(s);
  const at: BiomeAt | undefined = g ? biomesOf(world, dimensionOf(s), s.gameVersion) : undefined;
  return g && at ? inView(g, at) : [];
}

function inView<T>(g: Glimpse, at: (x: number, z: number) => T): T[] {
  const count = new Map<T, number>();
  const reach = Math.max(g.near, g.far);
  let total = 0;
  for (let dx = -reach; dx <= reach; dx += STEP) {
    for (let dz = -reach; dz <= reach; dz += STEP) {
      const [x, z] = [Math.floor(g.x + dx), Math.floor(g.z + dz)];
      if (!glimpses(g, x, z)) continue;
      const biome = at(x, z);
      count.set(biome, (count.get(biome) ?? 0) + 1);
      total++;
    }
  }
  return [...count].filter(([, n]) => n >= total * ENOUGH).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Side of the squares that discoveries are kept in, in blocks. */
const CELL = 16;
/** How far from where it was seen a biome is followed. Oceans and rivers would otherwise go on for ever. */
const REACH = 3000 / CELL;
const cellKey = (cx: number, cz: number) => (cx + 0x200000) * 0x400000 + (cz + 0x200000);

/** The whole of every patch of biome that somebody has photographed a part of. */
export class Explored {
  private cells: Map<number, number>;

  constructor(cells: Map<number, number>) {
    this.cells = cells;
  }

  static from(seen: Glimpse[], map: BiomeMap): Explored {
    const cells = new Map<number, number>();
    const centre = (c: number) => c * CELL + CELL / 2;
    let edge: [cx: number, cz: number, biome: number][] = [];
    const add = (cx: number, cz: number, biome: number) => {
      const key = cellKey(cx, cz);
      if (cells.has(key) || map.at(centre(cx), centre(cz)) !== biome) return;
      cells.set(key, biome);
      edge.push([cx, cz, biome]);
    };
    for (const g of seen) {
      const reach = Math.max(g.near, g.far);
      const biomes = inView(g, map.at);
      for (let cx = Math.floor((g.x - reach) / CELL); cx * CELL <= g.x + reach; cx++) {
        for (let cz = Math.floor((g.z - reach) / CELL); cz * CELL <= g.z + reach; cz++) {
          if (glimpses(g, centre(cx), centre(cz))) for (const b of biomes) add(cx, cz, b);
        }
      }
    }
    // All at once, a ring at a time, so that every patch is followed equally far from the pictures.
    for (let ring = 0; edge.length && ring < REACH; ring++) {
      const now = edge;
      edge = [];
      for (const [cx, cz, biome] of now) {
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) add(cx + dx, cz + dz, biome);
      }
    }
    return new Explored(cells);
  }

  /** Whether this biome, at this block, belongs to a patch that has been seen. The squares are coarser than borders are. */
  has(x: number, z: number, biome: number): boolean {
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    if (this.cells.get(cellKey(cx, cz)) === biome) return true;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (this.cells.get(cellKey(cx + dx, cz + dz)) === biome) return true;
    return false;
  }

  /** How many different biomes. */
  get size(): number {
    return new Set(this.cells.values()).size;
  }

  /** For the background threads, which cannot be sent a class. */
  get raw(): Map<number, number> {
    return this.cells;
  }
}
