import { STRUCTURE_SETS, type StructureSet } from './structure-sets.ts';

const MASK = (1n << 48n) - 1n;
const MULTIPLIER = 0x5deece66dn;

/** java.util.Random, which the game still uses to place structures. */
export class JavaRandom {
  private s = 0n;

  setSeed(seed: bigint) {
    this.s = (seed ^ MULTIPLIER) & MASK;
  }
  private next(bits: number): number {
    this.s = (this.s * MULTIPLIER + 0xbn) & MASK;
    return Number(BigInt.asIntN(32, this.s >> BigInt(48 - bits)));
  }
  nextInt(bound: number): number {
    if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    for (;;) {
      const bits = this.next(31);
      const value = bits % bound;
      if (bits - value + (bound - 1) <= 0x7fffffff) return value;
    }
  }
  nextInt32(): number {
    return this.next(32);
  }
  nextFloat(): number {
    return this.next(24) / (1 << 24);
  }
  nextDouble(): number {
    return (this.next(26) * 2 ** 27 + this.next(27)) / 2 ** 53;
  }
  nextLong(): bigint {
    return BigInt.asIntN(64, (BigInt(this.next(32)) << 32n) + BigInt(this.next(32)));
  }
  setRegion(seed: bigint, x: number, z: number, salt: number) {
    this.setSeed(BigInt.asIntN(64, BigInt(x) * 341873128712n + BigInt(z) * 132897987541n + seed + BigInt(salt)));
  }
}

/** What people type as a seed: a number is used as it is, any other text through Java's String.hashCode. */
export function parseSeed(text: string): bigint | null {
  const t = text.trim();
  if (!t) return null;
  if (/^[+-]?\d+$/.test(t)) {
    const n = BigInt(t);
    if (n === BigInt.asIntN(64, n)) return n;
  }
  let hash = 0;
  for (let i = 0; i < t.length; i++) hash = (Math.imul(hash, 31) + t.charCodeAt(i)) | 0;
  return BigInt(hash);
}

/** Rare structures skip most of their places. */
export function passesFrequency(set: StructureSet, seed: bigint, x: number, z: number): boolean {
  if (!set.frequency) return true;
  const r = new JavaRandom();
  if (set.reduction === 'legacy_type_1') {
    r.setSeed(BigInt.asIntN(64, BigInt((x >> 4) ^ ((z >> 4) << 4)) ^ seed));
    r.nextInt(2 ** 31 - 1);
    return r.nextInt(Math.trunc(1 / set.frequency)) === 0;
  }
  if (set.reduction === 'legacy_type_2') {
    r.setRegion(seed, x, z, 10387320);
    return r.nextFloat() < set.frequency;
  }
  r.setSeed(seed);
  const a = r.nextLong();
  const b = r.nextLong();
  r.setSeed(BigInt.asIntN(64, (BigInt(x) * a) ^ (BigInt(z) * b) ^ seed));
  return r.nextDouble() < set.frequency;
}

/** Fortresses and bastions share their places; the game draws lots, two against three. */
function isBastion(seed: bigint, x: number, z: number): boolean {
  const r = new JavaRandom();
  r.setSeed(seed);
  const a = r.nextLong();
  const b = r.nextLong();
  r.setSeed(BigInt.asIntN(64, (BigInt(x) * a) ^ (BigInt(z) * b) ^ seed));
  return r.nextInt(5) >= 2;
}

/** The only chunk of a region where the game may start a structure of this set. */
export function candidateChunk(set: StructureSet, seed: bigint, regionX: number, regionZ: number): { x: number; z: number } {
  const r = new JavaRandom();
  r.setRegion(seed, regionX, regionZ, set.salt);
  const range = set.spacing - set.separation;
  const pick = () => (set.triangular ? Math.floor((r.nextInt(range) + r.nextInt(range)) / 2) : r.nextInt(range));
  const x = regionX * set.spacing + pick();
  const z = regionZ * set.spacing + pick();
  return { x, z };
}

export interface SeedMatch {
  /** Block coordinates of the middle of the starting chunk. */
  x: number;
  z: number;
  distance: number;
}

/** The name of the biome at a block, when it can be known. */
export type BiomeAt = (blockX: number, blockZ: number) => string;

/**
 * The nearest place where this seed may have generated `structure`, if there is one within `reach` blocks. With
 * `biomeAt` it also has to be a biome where the game puts it. A few such places still stay empty, because the terrain
 * was not flat enough or the like: this confirms a sighting, it does not promise one.
 */
export function nearestCandidate(
  structure: string,
  seed: bigint,
  x: number,
  z: number,
  { reach = 160, biomeAt }: { reach?: number; biomeAt?: BiomeAt } = {},
): SeedMatch | null {
  const set = STRUCTURE_SETS[structure];
  if (!set) return null;
  const size = set.spacing * 16;
  const regions = (v: number) => {
    const out: number[] = [];
    for (let r = Math.floor((v - reach) / size); r <= Math.floor((v + reach) / size); r++) out.push(r);
    return out;
  };
  let best: SeedMatch | null = null;
  for (const rx of regions(x)) {
    for (const rz of regions(z)) {
      const c = candidateChunk(set, seed, rx, rz);
      if (!passesFrequency(set, seed, c.x, c.z)) continue;
      if (structure === 'bastion_remnant' && !isBastion(seed, c.x, c.z)) continue;
      // A bastion that does not fit its biome becomes a fortress, so only the opposite can be ruled out.
      if (biomeAt && set.biomes?.includes(biomeAt(c.x * 16 + 8, c.z * 16 + 8)) === false) continue;
      const match = { x: c.x * 16 + 8, z: c.z * 16 + 8, distance: 0 };
      match.distance = Math.round(Math.hypot(match.x - x, match.z - z));
      if (match.distance <= reach && (!best || match.distance < best.distance)) best = match;
    }
  }
  return best;
}

/**
 * How much the seed changes the odds of having seen a structure at a place: up to five times likelier right on top of
 * where it can be, ten times less likely where it cannot. Fitted on real screenshots of two worlds.
 */
export function seedWeight(structure: string, seed: bigint, x: number, z: number, biomeAt?: BiomeAt): number {
  if (!STRUCTURE_SETS[structure]) return 1;
  const match = nearestCandidate(structure, seed, x, z, { biomeAt });
  if (!match) return 0.1;
  const weight = 0.1 + 5 * Math.exp(-match.distance / 60);
  // Where the lot fell on a bastion, a fortress is only possible in basalt deltas.
  const bastion = structure === 'fortress' && nearestCandidate('bastion_remnant', seed, match.x, match.z, { reach: 16, biomeAt });
  return bastion ? weight / 4 : weight;
}
