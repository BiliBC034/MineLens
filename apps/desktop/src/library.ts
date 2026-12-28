import { EventEmitter } from 'node:events';
import { EDITABLE, type Present, type Shot, type ShotEdit } from '@minelens/core';
import { JsonFile } from './store.ts';

/** A shot plus what only this computer needs to know about it. */
export interface Entry extends Shot {
  path: string;
  /** Size and mtime of the file, to skip it on the next scan without hashing it again. */
  stamp: string;
  /** Which edition of the F3 and log readers went over it. */
  reader?: number;
  /** Which edition of the questions `tags` answers; older ones are asked again. */
  analysis?: number;
  /** The same for the questions about ores, mobs and spawners. */
  searched?: number;
  /** What `caption` was written from; `true` in the ones from before 0.7. */
  captioned?: string | true;
  /** `base` has the picture and coordinates; `full` also has what the AI saw. */
  uploaded?: 'base' | 'full';
  editPending?: boolean;
  /** The album that has a copy of it, and what that copy says. */
  shared?: Present;
}

export class Library extends EventEmitter<{ change: [] }> {
  private file: JsonFile<{ shots: Record<string, Entry>; lastPull: number }>;
  private byStamp = new Map<string, string>();

  constructor(path: string) {
    super();
    this.file = new JsonFile(path, { shots: {}, lastPull: 0 });
    for (const e of this.all()) this.byStamp.set(this.key(e.path, e.stamp), e.id);
  }

  private key(path: string, stamp: string) {
    return `${stamp}|${path}`;
  }

  all(): Entry[] {
    return Object.values(this.file.data.shots);
  }

  get(id: string): Entry | undefined {
    return this.file.data.shots[id];
  }

  knows(path: string, stamp: string) {
    return this.byStamp.has(this.key(path, stamp));
  }

  put(entry: Entry) {
    this.file.data.shots[entry.id] = entry;
    this.byStamp.set(this.key(entry.path, entry.stamp), entry.id);
    this.changed();
  }

  patch(id: string, patch: Partial<Entry>) {
    const entry = this.get(id);
    if (!entry) return;
    Object.assign(entry, patch);
    this.changed();
  }

  edit(id: string, edit: ShotEdit) {
    this.patch(id, { ...edit, editedAt: Date.now(), editPending: true });
  }

  /** An edit made on another device. The newest wins; what only this computer had changed is kept, and sent back. */
  merge(id: string, edit: ShotEdit, editedAt: number) {
    const mine = this.get(id);
    if (!mine || (mine.editedAt ?? 0) >= editedAt) return;
    const extra = mine.editPending && EDITABLE.some((k) => mine[k] !== undefined && edit[k] === undefined);
    this.patch(id, { ...edit, editedAt: extra ? Date.now() : editedAt, editPending: extra });
  }

  /** Marks everything for upload again: used when another account signs in. */
  resetSync() {
    for (const e of this.all()) {
      e.uploaded = undefined;
      e.shared = undefined;
      e.editPending = e.editedAt !== undefined;
    }
    this.file.data.lastPull = 0;
    this.changed();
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

  private changed() {
    this.file.save();
    this.emit('change');
  }
}
