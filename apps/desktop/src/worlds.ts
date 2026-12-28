import { EventEmitter } from 'node:events';
import { type SavedWorld, type World, worldIdFor } from '@minelens/core';
import { JsonFile } from './store.ts';

type Entry = World & { pending?: boolean };
/** Before any edit, but a time all the same: other devices ask for what is later than zero. */
const DETECTED = 1;

/** The worlds the user has pictures of. */
export class Worlds extends EventEmitter<{ change: [] }> {
  private file: JsonFile<{ worlds: Record<string, Entry>; lastPull: number }>;

  constructor(path: string) {
    super();
    this.file = new JsonFile(path, { worlds: {}, lastPull: 0 });
  }

  all(): World[] {
    return Object.values(this.file.data.worlds)
      .filter((w) => !w.deleted)
      .map(({ pending: _, ...w }) => w);
  }

  get(id: string | undefined): World | undefined {
    return id ? this.file.data.worlds[id] : undefined;
  }

  pending(): World[] {
    return Object.values(this.file.data.worlds)
      .filter((w) => w.pending)
      .map(({ pending: _, ...w }) => w);
  }

  save(world: World) {
    this.put({ ...world, editedAt: Date.now(), pending: true });
  }

  /**
   * Adds a world the game revealed. What the user has typed is never replaced, and neither is what the cloud knows: it
   * counts as older than anything a person has done, here or on another device.
   */
  detect(found: SavedWorld) {
    const id = worldIdFor(found.name);
    const known = this.get(id);
    const news = !known || (found.seed && !known.seed) || (found.version && !known.version);
    if (!news) return;
    this.put({
      ...known,
      id,
      name: known?.name ?? found.name,
      seed: known?.seed || found.seed,
      version: known?.version || found.version,
      editedAt: known?.editedAt ?? DETECTED,
      pending: true,
    });
  }

  /** Changes made on another device. */
  merge(world: World) {
    const mine = this.file.data.worlds[world.id];
    if (!mine) this.put(world);
    else if (mine.editedAt < world.editedAt) {
      // What the computer has found out by itself still fills the gaps.
      const seed = world.seed || mine.seed;
      const version = world.version || mine.version;
      const more = !world.deleted && (seed !== world.seed || version !== world.version);
      this.put({ ...world, seed, version, ...(more && { pending: true }) });
    }
  }

  pushed(world: World) {
    const mine = this.file.data.worlds[world.id];
    if (mine?.editedAt === world.editedAt) this.put({ ...mine, pending: false });
  }

  /**
   * When the account changes. Albums belong to an account and not to this computer, so those worlds step back and let
   * the cloud say how they are; an account that does not know them yet gets them without the album.
   */
  resetSync() {
    const { worlds } = this.file.data;
    for (const w of Object.values(worlds)) worlds[w.id] = { ...w, pending: true, ...(w.album && { album: undefined, editedAt: DETECTED }) };
    this.lastPull = 0;
    this.emit('change');
  }

  get lastPull() {
    return this.file.data.lastPull;
  }

  set lastPull(t: number) {
    this.file.data.lastPull = t;
    this.file.save();
  }

  flush() {
    this.file.flush();
  }

  private put(world: Entry) {
    this.file.data.worlds[world.id] = world;
    this.file.save();
    this.emit('change');
  }
}
