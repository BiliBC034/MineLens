import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { type Album, type Present, type SharedShot, type Shot, albumChanges, cleanAlbum, dropWrites, fromAlbum, hideWrites, ownId, putWrites } from '@minelens/core';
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
}

/** The shared worlds this computer takes part in: gives them my pictures, and keeps the other people's. */
export class Albums extends EventEmitter<{ change: [] }> {
  private file: JsonFile<Stored>;
  private o: { library: Library; worlds: Worlds; thumb: (id: string) => string };
  private pictures = new Map<string, Buffer>();

  constructor(file: string, options: Albums['o']) {
    super();
    this.file = new JsonFile<Stored>(file, { albums: {}, since: {}, shots: {} });
    this.o = options;
  }

  all(): Album[] {
    return Object.values(this.file.data.albums);
  }

  /** Other people's pictures, each in the world of mine that its album is. */
  shots(): Shot[] {
    return this.o.worlds.all().flatMap((w) => {
      const album = w.album && this.file.data.albums[w.album];
      return album ? Object.values(this.file.data.shots[album.id] ?? {}).map((s) => fromAlbum(s, album, w.id)) : [];
    });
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
    const { worlds } = this.o;
    const before = JSON.stringify([data.albums, data.since]);
    for (const world of worlds.all()) {
      if (!world.album) continue;
      const album = await cloud.read<Album>(`albums/${world.album}`);
      if (!album) {
        // It has been closed, or I am no longer in it. The world and my pictures of it are still mine.
        worlds.save({ ...world, album: undefined });
        continue;
      }
      data.albums[album.id] = cleanAlbum(album);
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
    const mine = new Set(worlds.all().map((w) => w.album));
    for (const id of Object.keys(data.albums)) if (!mine.has(id)) this.close(id);
    if (JSON.stringify([data.albums, data.since]) !== before) this.changed();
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
