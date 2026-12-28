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

const nameKey = (w: { name: string }) => w.name.trim().toLowerCase().replace(/:25565$/, '').replace(/\.$/, '');

/** Whether a name is the address of a server that is the same one for everybody: not of somebody's own network. */
export const isPublicServer = (name: string) =>
  /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(name) && !/^(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(name) && !/\.local(:|$)/i.test(name);

/**
 * Whether two worlds are really the same one, written down twice: when joining an album and again when the computer
 * finds the server, for example. Different seeds or different albums mean that they are not.
 */
export function sameWorld(a: World, b: World): boolean {
  if (a.id === b.id || a.deleted || b.deleted || (a.album && b.album && a.album !== b.album)) return false;
  const [x, y] = [a, b].map((w) => parseSeed(w.seed ?? ''));
  if (x !== null && y !== null) return x === y;
  // Two people can each have a world called New World, but not on this account and with the same name by chance.
  return nameKey(a) === nameKey(b);
}

/** Makes one of two worlds: the one to save, the one to delete, and the pictures that have to change place. */
export function mergeWorlds(a: World, b: World, shots: Shot[]): { keep: World; drop: World; move: Shot[] } {
  const mine = shots.filter((s) => !s.by);
  const inside = (w: World) => mine.filter((s) => worldIdOf(s) === w.id);
  // The one that new pictures go to by themselves stays, or else the album, or else the fuller one.
  const detected = (w: World) => mine.some((s) => s.world && worldIdFor(s.world) === w.id) || worldIdFor(w.name) === w.id;
  const score = (w: World) => (detected(w) ? 1e9 : 0) + (w.album ? 1e6 : 0) + inside(w).length;
  const [keep, drop] = score(b) > score(a) ? [b, a] : [a, b];
  const version = oldest([keep.version, drop.version]);
  return {
    keep: { ...keep, seed: keep.seed || drop.seed, version, album: keep.album ?? drop.album },
    drop: { ...drop, album: undefined, deleted: true },
    move: inside(drop),
  };
}
