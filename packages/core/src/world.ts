import { biomeMap } from './biomes.ts';
import { type BiomeAt, parseSeed } from './seed.ts';
import type { Shot } from './shot.ts';
import { VERSIONS } from './versions.ts';

export interface World {
  id: string;
  name: string;
  /** As typed or as read from the save, always text: seeds do not fit in a JavaScript number. */
  seed?: string;
  /** Minecraft version the world was generated with. */
  version?: string;
  deleted?: boolean;
  /** The shared album that this world is part of. */
  album?: string;
  editedAt: number;
}

/** Older versions that a world may have been made with, and whose biomes are known too. */
export const OLDER_VERSIONS = ['1.21.4', '1.20.1', '1.19.4', '1.18.2'];

const number = (version: string) => version.split('.').reduce((n, part, i) => n + (parseInt(part, 10) || 0) / 1000 ** i, 0);

/** The oldest of some versions. A picture proves that the land in it was there by then, whatever the world runs now. */
export const oldest = (versions: (string | undefined)[]): string | undefined =>
  versions.filter((v) => v !== undefined && number(v) > 0).reduce((a, b) => (a !== undefined && number(a) <= number(b!) ? a : b), undefined);

/** Reads the biome of any block of a world, as long as its seed and version allow it. */
export function biomesOf(world: World | undefined, dimension: string | undefined, gameVersion?: string): BiomeAt | undefined {
  const seed = parseSeed(world?.seed ?? '');
  if (seed === null) return undefined;
  const map = biomeMap(seed, dimension ?? 'overworld', oldest([world?.version, gameVersion]) ?? VERSIONS[0]);
  return map ? (x, z) => map.names[map.at(x, z)] : undefined;
}

/** Short and always the same for the same text. */
export function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}

/** The same detected name gives the same world on every device, without asking anyone. */
export const worldIdFor = (name: string) => `w${hash(name)}`;

export const worldIdOf = (s: Shot): string | undefined =>
  s.worldId !== undefined ? s.worldId || undefined : s.world ? worldIdFor(s.world) : undefined;

const CHUNKBASE_DIMENSION: Record<string, string> = { overworld: 'overworld', the_nether: 'nether', the_end: 'end' };

export function chunkbaseUrl(world: World, dimension = 'overworld', x = 0, z = 0): string | null {
  if (!world.seed) return null;
  const [major, minor] = (world.version ?? VERSIONS[0]).split('.');
  const params = new URLSearchParams({
    seed: world.seed,
    platform: `java_${major}_${minor}`,
    dimension: CHUNKBASE_DIMENSION[dimension] ?? 'overworld',
    x: String(Math.round(x)),
    z: String(Math.round(z)),
    zoom: '0.5',
  });
  return `https://www.chunkbase.com/apps/seed-map#${params}`;
}
