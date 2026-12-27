import { EventEmitter } from 'node:events';
import { type SavedWorld, type World, worldIdFor } from '@minelens/core';
import { JsonFile } from './store.ts';

type Entry = World & { pending?: boolean };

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

  /** Adds a world the game revealed. What the user has typed is never replaced. */
  detect(found: SavedWorld) {
    const id = worldIdFor(found.name);
    const known = this.get(id);
    const news = !known || (found.seed && !known.seed) || (found.version && !known.version);
    if (!news) return;
    this.save({ ...known, id, name: known?.name ?? found.name, seed: known?.seed || found.seed, version: known?.version || found.version, editedAt: 0 });
  }

  /** Changes made on another device. */
  merge(world: World) {
    const mine = this.file.data.worlds[world.id];
    if (!mine || mine.editedAt < world.editedAt) this.put(world);
  }

  pushed(world: World) {
    const mine = this.file.data.worlds[world.id];
    if (mine?.editedAt === world.editedAt) this.put({ ...mine, pending: false });
  }

  resetSync() {
    for (const w of Object.values(this.file.data.worlds)) w.pending = true;
    this.lastPull = 0;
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
