import { DECISIONS } from './catalog.ts';
import type { Shot } from './shot.ts';
import { biomeOf, dimensionOf, findsOf, structureOf } from './sights.ts';
import { type World, hash, isPublicServer, worldIdFor, worldIdOf } from './world.ts';

/** A world that several people add their pictures to. */
export interface Album {
  id: string;
  name: string;
  seed?: string;
  version?: string;
  owner: string;
  /** Account id → the name that person goes by here. */
  members: Record<string, string>;
  /** What the invitation link carries. */
  code: string;
  editedAt: number;
}

export interface Invite {
  album: string;
  name: string;
  from: string;
  editedAt: number;
}

/** A single picture that anyone with its link can see. */
export interface PublicShot {
  by: string;
  data: Uint8Array;
  width: number;
  height: number;
  takenAt: number;
  caption?: string;
  structure?: string;
  finds?: string[];
  biome?: string;
  dimension?: string;
  x?: number;
  y?: number;
  z?: number;
}

/** Somebody in an album has said that a picture is done, or that it is not after all. Any member can. */
export interface Mark {
  id: string;
  done: boolean;
  by: string;
}

/** A picture in an album. */
export type SharedShot = Omit<Shot, 'by'> & { by: string };

/**
 * One change in the cloud, the same for every client. `mask` limits it to some fields, each given as a path, and empties
 * those that have no value. `stamp` also writes the server's time in `at`.
 */
export type Write = { path: string; data: object; mask?: string[][]; stamp?: boolean } | { path: string; delete: true };

/** What sharing needs from each client. */
export interface AlbumCloud {
  uid: string;
  apply(writes: Write[]): Promise<void>;
  read<T>(path: string): Promise<T | null>;
  /** Ids of the pictures in an album: everybody's, or one person's. */
  shotsIn(album: string, by?: string): Promise<string[]>;
  /** Ids of the pictures of an album that have a mark. */
  marksIn(album: string): Promise<string[]>;
  linksOf(uid: string): Promise<string[]>;
  worlds(): Promise<World[]>;
  saveWorld(world: World): Promise<void>;
  /** The copy of a picture that goes to the cloud. */
  picture(shot: Shot): Promise<Uint8Array>;
}

/** Everything people can do about sharing. */
export interface Sharing {
  shareWorld(world: World, nickname: string): Promise<void>;
  /** Asks what an invitation is for. Null when it is no longer valid. */
  invitation(code: string): Promise<Invite | null>;
  /** `worldId` is the world of mine that it is; without it, a new one is added. The caller has asked which. */
  joinWorld(code: string, nickname: string, worldId?: string): Promise<void>;
  renewInvite(album: Album): Promise<void>;
  /** Me, or somebody else if the album is mine. Their pictures go with them. */
  leaveWorld(album: Album, who?: string): Promise<void>;
  /** Ends the album for everybody. Everyone keeps their own pictures. */
  closeWorld(album: Album): Promise<void>;
  /** Returns the code of the link. */
  linkShot(shot: Shot, world: World | undefined, withCoordinates: boolean): Promise<string>;
  unlinkShot(shot: Shot): Promise<void>;
}

/** Random enough that nobody can guess it. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

export const inviteUrl = (origin: string, code: string) => `${origin}/#/unirse?c=${code}`;
export const linkUrl = (origin: string, code: string) => `${origin}/#/captura?c=${code}`;

/** The code in an invitation, whether somebody pastes the link or just the code. */
export function codeIn(text: string): string | null {
  return /(?:^|[?&]c=)([\w-]{22})\s*$/.exec(text.trim())?.[1] ?? null;
}

/** Two people may have the very same file, so each picture in an album carries its owner in the id. */
export const sharedId = (uid: string, id: string) => `${uid}_${id}`;
export const ownId = (shared: string) => shared.slice(shared.indexOf('_') + 1);

/** What the other members get to know about a picture. */
export function sharedCopy(s: Shot, uid: string): Shot {
  const { file, takenAt, width, height, x, y, z, facing, yaw, pitch, dimension, biome, gameVersion, target, tags, finds, found, structure, caption, note, done } = s;
  return { id: sharedId(uid, s.id), file, takenAt, width, height, x, y, z, facing, yaw, pitch, dimension, biome, gameVersion, target, tags, finds, found, structure, caption, note, done };
}

const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)]))
      : v;
/** The same for the same content, whoever wrote it and in whatever order. */
export const fingerprint = (copy: Shot) => hash(JSON.stringify(sorted(copy)));

export interface Present {
  album: string;
  print: string;
}

/** What has to change for every album to have exactly my pictures of its world. `present` is what is there, by my own ids. */
export function albumChanges(mine: Shot[], worlds: World[], uid: string, present: Map<string, Present>) {
  const albums = new Map(worlds.filter((w) => w.album && !w.deleted).map((w) => [w.id, w.album!]));
  const put: { shot: Shot; album: string; print: string }[] = [];
  const drop: { id: string; album: string }[] = [];
  const kept = new Set<string>();
  for (const shot of mine) {
    const album = shot.deleted || shot.private ? undefined : albums.get(worldIdOf(shot) ?? '');
    if (!album) continue;
    const print = fingerprint(sharedCopy(shot, uid));
    const there = present.get(shot.id);
    if (there?.album === album) kept.add(shot.id);
    if (there?.album !== album || there.print !== print) put.push({ shot, album, print });
  }
  for (const [id, { album }] of present) if (!kept.has(id)) drop.push({ id, album });
  return { put, drop };
}

/** Puts a picture in an album, and lets its members open the large one, which stays where it is. */
export const putWrites = (shot: Shot, album: string, uid: string, thumb: Uint8Array): Write[] => [
  { path: `albums/${album}/shots/${sharedId(uid, shot.id)}`, data: { ...sharedCopy(shot, uid), by: uid, thumb }, stamp: true },
  { path: `users/${uid}/images/${shot.id}`, data: { album }, mask: [['album']] },
];

/** Tells everybody in an album that a picture is done, or not. `id` is the one it has there. */
export const doneWrites = (album: string, id: string, done: boolean, uid: string): Write[] => [
  { path: `albums/${album}/done/${id}`, data: { id, done, by: uid } satisfies Mark, stamp: true },
];

/** A picture with what the album says about it, which counts more than what its owner wrote. */
export const withMark = (s: Shot, mark: Mark | undefined, album: Album): Shot =>
  mark ? { ...s, done: mark.done === true, doneBy: mark.done === true ? (text(album.members[mark.by]) ?? '') : undefined } : s;

/** What has to change in an album for it to call the world what its owner calls it. */
export function describeWrites(album: Album, world: World): Write[] {
  const { name, seed, version } = world;
  if (album.name === name && album.seed === seed && album.version === version) return [];
  return [{ path: `albums/${album.id}`, data: { name, seed, version, editedAt: Date.now() }, mask: [['name'], ['seed'], ['version'], ['editedAt']] }];
}

/** It leaves an empty place behind, so that everyone's computer finds out. */
const markGone = (album: string, id: string): Write => ({
  path: `albums/${album}/shots/${id}`,
  data: { id, by: id.slice(0, id.indexOf('_')), deleted: true },
  stamp: true,
});
export const dropWrites = (id: string, album: string, uid: string): Write[] => [markGone(album, sharedId(uid, id))];
export const hideWrites = (id: string, uid: string): Write[] => [{ path: `users/${uid}/images/${id}`, data: {}, mask: [['album']] }];

const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const list = (v: unknown) => (Array.isArray(v) ? v : []);
/** Whether it is a time that a calendar can show. */
const time = (v: unknown) => Math.min(Math.max(finite(v) ?? 0, 0), 8.64e15);

/**
 * What somebody else has written, down to what the app can show. The rules check sizes, not sense, and one badly formed
 * picture must not break the gallery for everybody.
 */
function sane(s: Partial<Record<keyof Shot, unknown>>): Omit<Shot, 'id' | 'by'> {
  const [x, y, z] = [s.x, s.y, s.z].map(finite);
  const placed = x !== undefined && y !== undefined && z !== undefined;
  const tags = Object.entries(s.tags && typeof s.tags === 'object' ? s.tags : {}).filter(
    ([key, d]) => (key === 'structure' || Object.hasOwn(DECISIONS, key)) && text(d?.value) !== undefined && finite(d?.p) !== undefined,
  );
  return {
    file: text(s.file) ?? '',
    takenAt: time(s.takenAt),
    width: Math.max(finite(s.width) ?? 1, 1),
    height: Math.max(finite(s.height) ?? 1, 1),
    ...(placed && { x, y, z }),
    facing: text(s.facing),
    yaw: finite(s.yaw),
    pitch: finite(s.pitch),
    dimension: text(s.dimension),
    biome: text(s.biome),
    gameVersion: text(s.gameVersion),
    target: text(s.target),
    tags: Object.fromEntries(tags),
    finds: list(s.finds).filter((f) => text(f?.value) !== undefined),
    found: s.found === undefined ? undefined : list(s.found).filter((f) => text(f) !== undefined),
    structure: text(s.structure),
    caption: text(s.caption),
    note: text(s.note),
    done: s.done === true || undefined,
  };
}

/** Somebody else's picture, as one more of the world of mine that the album is. */
export function fromAlbum(s: SharedShot, album: Album, worldId: string): Shot {
  return { ...sane(s), id: s.id, worldId, by: { id: s.by, name: text(album.members[s.by]) ?? '' } };
}

export const fromLink = (s: PublicShot): PublicShot => {
  const { takenAt, width, height, caption, structure, biome, dimension, x, y, z } = sane(s as object);
  return { by: s.by, data: s.data, takenAt, width, height, caption, structure, biome, dimension, x, y, z, finds: list(s.finds).filter((f) => text(f) !== undefined) };
};

/** The album itself, with names that are names. */
export const cleanAlbum = (a: Album): Album => ({
  ...a,
  name: text(a.name) ?? '',
  seed: text(a.seed),
  version: text(a.version),
  members: Object.fromEntries(Object.entries(a.members ?? {}).map(([id, name]) => [id, text(name) ?? ''])),
});

export function sharing(io: AlbumCloud): Sharing {
  const { uid } = io;
  const invite = (album: Pick<Album, 'id' | 'name' | 'code' | 'editedAt'>, from: string): Write => ({
    path: `invites/${album.code}`,
    data: { album: album.id, name: album.name, from, editedAt: album.editedAt } satisfies Invite,
  });
  /** Unlinks my world from an album that is over for me. */
  const forget = async (album: string) => {
    for (const w of await io.worlds()) if (w.album === album) await io.saveWorld({ ...w, album: undefined });
  };

  return {
    async shareWorld(world, nickname) {
      const { name, seed, version } = world;
      const album: Album = { id: newCode(), name, seed, version, owner: uid, members: { [uid]: nickname }, code: newCode(), editedAt: Date.now() };
      await io.apply([{ path: `albums/${album.id}`, data: album }, invite(album, nickname)]);
      await io.saveWorld({ ...world, album: album.id });
    },

    invitation: (code) => io.read<Invite>(`invites/${code}`),

    async joinWorld(code, nickname, worldId) {
      const found = await io.read<Invite>(`invites/${code}`);
      if (!found) throw new Error('invite');
      const worlds = await io.worlds();
      const already = worlds.find((w) => w.album === found.album);
      if (!already) {
        await io.apply([
          {
            path: `albums/${found.album}`,
            data: { members: { [uid]: nickname }, proof: code, editedAt: Date.now() },
            mask: [['members', uid], ['proof'], ['editedAt']],
          },
        ]);
      }
      const album = await io.read<Album>(`albums/${found.album}`);
      if (!album) throw new Error('invite');
      // The address of a server gives the id that every computer will give it, so when mine finds it, it is this one.
      const server = isPublicServer(album.name) ? worldIdFor(album.name) : '';
      const id = server && !worlds.some((w) => w.id === server) ? server : crypto.randomUUID();
      const mine = already ?? worlds.find((w) => w.id === worldId) ?? { id, name: album.name, editedAt: 0 };
      await io.saveWorld({ ...mine, seed: mine.seed ?? album.seed, version: mine.version ?? album.version, album: album.id });
    },

    async renewInvite(album) {
      const next = { ...album, code: newCode(), editedAt: Date.now() };
      await io.apply([
        { path: `invites/${album.code}`, delete: true },
        { path: `albums/${album.id}`, data: { code: next.code, editedAt: next.editedAt }, mask: [['code'], ['editedAt']] },
        invite(next, album.members[uid]),
      ]);
    },

    async leaveWorld(album, who = uid) {
      const ids = await io.shotsIn(album.id, who);
      await io.apply(ids.map((id) => markGone(album.id, id)));
      if (who === uid) await io.apply(ids.flatMap((id) => hideWrites(ownId(id), uid)));
      await io.apply([{ path: `albums/${album.id}`, data: { editedAt: Date.now() }, mask: [['members', who], ['editedAt']] }]);
      if (who === uid) await forget(album.id);
    },

    async closeWorld(album) {
      const ids = await io.shotsIn(album.id);
      await io.apply(ids.map((id) => ({ path: `albums/${album.id}/shots/${id}`, delete: true })));
      await io.apply((await io.marksIn(album.id)).map((id) => ({ path: `albums/${album.id}/done/${id}`, delete: true })));
      await io.apply(ids.filter((id) => id.startsWith(`${uid}_`)).flatMap((id) => hideWrites(ownId(id), uid)));
      await io.apply([
        { path: `invites/${album.code}`, delete: true },
        { path: `albums/${album.id}`, delete: true },
      ]);
      await forget(album.id);
    },

    async linkShot(shot, world, withCoordinates) {
      const code = newCode();
      const { width, height, takenAt, caption, x, y, z } = shot;
      const data: PublicShot = {
        by: uid,
        data: await io.picture(shot),
        width,
        height,
        takenAt,
        caption,
        structure: structureOf(shot),
        finds: findsOf(shot),
        biome: biomeOf(shot, world),
        dimension: dimensionOf(shot),
        ...(withCoordinates && { x, y, z }),
      };
      await io.apply([{ path: `links/${code}`, data }]);
      return code;
    },

    unlinkShot: (shot) => io.apply([{ path: `links/${shot.link}`, delete: true }]),
  };
}

/** Before an account goes: nothing of it may stay in other people's albums, nor behind a link. */
export async function leaveEverything(io: AlbumCloud) {
  const { leaveWorld, closeWorld } = sharing(io);
  for (const { album: id } of await io.worlds()) {
    const album = id && (await io.read<Album>(`albums/${id}`).catch(() => null));
    if (album) await (album.owner === io.uid ? closeWorld(album) : leaveWorld(album));
  }
  await io.apply((await io.linksOf(io.uid)).map((code) => ({ path: `links/${code}`, delete: true })));
}
