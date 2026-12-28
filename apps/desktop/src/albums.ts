import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {
  type Album,
  type Mark,
  type Present,
  type SharedShot,
  type Shot,
  type World,
  albumChanges,
  cleanAlbum,
  describeWrites,
  doneWrites,
  dropWrites,
  fromAlbum,
  hideWrites,
  ownId,
  putWrites,
  sharedId,
  withMark,
  worldIdOf,
} from '@minelens/core';
import { type Cloud, DeniedError } from './cloud.ts';
import type { Library } from './library.ts';
import { JsonFile } from './store.ts';
import type { Worlds } from './worlds.ts';

const NEVER = '1970-01-01T00:00:00Z';
const PICTURES_KEPT = 30;

interface Stored {
  albums: Record<string, Album>;
  /** Up to when each album has been read, by the server's clock. */
  since: Record<string, string>;
  /** Other people's pictures, by album. */
  shots: Record<string, Record<string, SharedShot>>;
  /** What the members have said is done, by album and picture, and up to when that has been read. */
  marks: Record<string, Record<string, Mark>>;
  marksSince: Record<string, string>;
}

/** The shared worlds this computer takes part in: gives them my pictures, and keeps the other people's. */
export class Albums extends EventEmitter<{ change: [] }> {
  private file: JsonFile<Stored>;
  private o: { library: Library; worlds: Worlds; thumb: (id: string) => string };
  private pictures = new Map<string, Buffer>();

  constructor(file: string, options: Albums['o']) {
    super();
    this.file = new JsonFile<Stored>(file, { albums: {}, since: {}, shots: {}, marks: {}, marksSince: {} });
    this.o = options;
  }

  all(): Album[] {
    return Object.values(this.file.data.albums);
  }

  /** Other people's pictures, each in the world of mine that its album is. */
  shots(): Shot[] {
    const { shots, marks } = this.file.data;
    return this.worlds().flatMap(([album, world]) =>
      Object.values(shots[album.id] ?? {}).map((s) => withMark(fromAlbum(s, album, world.id), marks[album.id]?.[s.id], album)),
    );
  }

  /** Each album I am in, with the world of mine that it is. Only one, or its pictures would be there twice. */
  private worlds(): [Album, World][] {
    const found = new Map<string, [Album, World]>();
    for (const w of this.o.worlds.all()) {
      const album = w.album && this.file.data.albums[w.album];
      if (album && !found.has(album.id)) found.set(album.id, [album, w]);
    }
    return [...found.values()];
  }

  private albumOf(shot: Shot): Album | undefined {
    if (shot.private) return undefined;
    const id = this.o.worlds.get(worldIdOf(shot))?.album;
    return id ? this.file.data.albums[id] : undefined;
  }

  /** One of my own pictures, with what its album says about it. */
  marked(shot: Shot, uid: string | undefined): Shot {
    const album = uid ? this.albumOf(shot) : undefined;
    return album ? withMark(shot, this.file.data.marks[album.id]?.[sharedId(uid!, shot.id)], album) : shot;
  }

  /** Says that some pictures are done, or not, to everybody who has them. */
  async mark(shots: Shot[], done: boolean, cloud: Cloud | null) {
    const { data } = this.file;
    for (const shot of shots) {
      const album = this.albumOf(shot);
      const id = shot.by || !cloud ? shot.id : sharedId(cloud.session.uid, shot.id);
      if (album && cloud && (shot.by || this.o.library.get(shot.id)?.shared)) {
        await cloud.apply(doneWrites(album.id, id, done, cloud.session.uid));
        (data.marks[album.id] ??= {})[id] = { id, done, by: cloud.session.uid };
      }
      if (!shot.by) this.o.library.edit(shot.id, { done });
    }
    this.changed();
  }

  private find(id: string): SharedShot | undefined {
    for (const shots of Object.values(this.file.data.shots)) if (shots[id]) return shots[id];
    return undefined;
  }

  has(id: string) {
    return this.find(id) !== undefined;
  }

  /** The large one is not kept on this computer: it stays with whoever took it. */
  async picture(id: string, cloud: Cloud): Promise<Buffer | null> {
    const kept = this.pictures.get(id);
    if (kept) return kept;
    const shot = this.find(id);
    const image = shot && (await cloud.read<{ data?: string }>(`users/${shot.by}/images/${ownId(id)}`));
    if (!image?.data) return null;
    const data = Buffer.from(image.data, 'base64');
    this.pictures.set(id, data);
    if (this.pictures.size > PICTURES_KEPT) this.pictures.delete(this.pictures.keys().next().value!);
    return data;
  }

  async sync(cloud: Cloud) {
    await this.pull(cloud);
    await this.push(cloud);
  }

  private async pull(cloud: Cloud) {
    const { data } = this.file;
    const { library, worlds } = this.o;
    const before = JSON.stringify([data.albums, data.since, data.marksSince]);
    for (const world of worlds.all()) {
      if (!world.album) continue;
      const album = await cloud.read<Album>(`albums/${world.album}`);
      if (!album) {
        // It has been closed, or I am no longer in it. The world and my pictures of it are still mine.
        worlds.save({ ...world, album: undefined });
        continue;
      }
      data.albums[album.id] = cleanAlbum(album);
      if (album.owner === cloud.session.uid) await cloud.apply(describeWrites(album, world));
      const shots = (data.shots[album.id] ??= {});
      for (const { at, thumb, ...shot } of await cloud.albumSince(album.id, data.since[album.id] ?? NEVER)) {
        data.since[album.id] = at;
        // The id becomes the name of a file, and somebody else wrote it.
        if (shot.by === cloud.session.uid || !/^[A-Za-z0-9]+_[0-9a-f]{20}$/.test(shot.id)) continue;
        if (shot.deleted) this.forget(album.id, shot.id);
        else {
          if (thumb) {
            fs.mkdirSync(path.dirname(this.o.thumb(shot.id)), { recursive: true });
            fs.writeFileSync(this.o.thumb(shot.id), Buffer.from(thumb, 'base64'));
          }
          shots[shot.id] = shot;
        }
      }
    }
    for (const [album] of this.worlds()) {
      const marks = (data.marks[album.id] ??= {});
      for (const { at, id, done, by } of await cloud.marksSince(album.id, data.marksSince[album.id] ?? NEVER)) {
        data.marksSince[album.id] = at;
        marks[id] = { id, done, by };
        // My own pictures keep it even if the album ends.
        const mine = id.startsWith(`${cloud.session.uid}_`) && library.get(ownId(id));
        if (mine && Boolean(mine.done) !== done) library.edit(mine.id, { done });
      }
    }
    const mine = new Set(worlds.all().map((w) => w.album));
    for (const id of Object.keys(data.albums)) if (!mine.has(id)) this.close(id);
    if (JSON.stringify([data.albums, data.since, data.marksSince]) !== before) this.changed();
  }

  /** Gives each album my pictures of its world as they are now, and takes back those that no longer belong there. */
  private async push(cloud: Cloud) {
    const { library, worlds, thumb } = this.o;
    const { uid } = cloud.session;
    const known = library.all().filter((e) => e.uploaded || e.shared);
    const present = new Map(known.flatMap((e): [string, Present][] => (e.shared ? [[e.id, e.shared]] : [])));
    const { put, drop } = albumChanges(known, worlds.all(), uid, present);
    // Being told that it is not possible means that there is nothing left there to change.
    const attempt = (writes: Parameters<Cloud['apply']>[0]) =>
      cloud.apply(writes).catch((e) => {
        if (!(e instanceof DeniedError)) throw e;
      });
    for (const { id, album } of drop) {
      await attempt(dropWrites(id, album, uid));
      await attempt(hideWrites(id, uid));
      library.patch(id, { shared: undefined });
    }
    for (const { shot, album, print } of put) {
      if (!fs.existsSync(thumb(shot.id))) continue;
      try {
        await cloud.apply(putWrites(shot, album, uid, fs.readFileSync(thumb(shot.id))));
      } catch (e) {
        if (e instanceof DeniedError) continue;
        throw e;
      }
      library.patch(shot.id, { shared: { album, print } });
    }
  }

  private forget(album: string, id: string) {
    delete this.file.data.shots[album]?.[id];
    this.pictures.delete(id);
    fs.rmSync(this.o.thumb(id), { force: true });
  }

  private close(album: string) {
    const { data } = this.file;
    for (const id of Object.keys(data.shots[album] ?? {})) this.forget(album, id);
    delete data.albums[album];
    delete data.since[album];
    delete data.shots[album];
    delete data.marks[album];
    delete data.marksSince[album];
  }

  /** When the account changes. */
  reset() {
    for (const id of Object.keys(this.file.data.albums)) this.close(id);
    this.changed();
  }

  flush() {
    this.file.flush();
  }

  private changed() {
    this.file.save();
    this.emit('change');
  }
}
