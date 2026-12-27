import fs from 'node:fs';
import path from 'node:path';
import { type Shot, takenAtFromName } from '@minelens/core';
import { type Cloud, SignedOutError } from './cloud.ts';
import { Engine } from './engine.ts';
import { findScreenshotFolders } from './folders.ts';
import { cloudCopy, decode, modelCopy, readFinishedPng } from './images.ts';
import type { Installer } from './installer.ts';
import type { Entry, Library } from './library.ts';
import { MODELS } from './models.ts';
import { decideAll, describe } from './vision.ts';
import { worldFor } from './world.ts';

const MODEL_IMAGE_SIZE = 768;
const RETRY_MS = 60_000;

export interface PipelineOptions {
  library: Library;
  installer: Installer;
  binDir: string;
  modelDir: string;
  thumbDir: string;
  gameDirs: () => string[];
  cloud: () => Cloud | null;
  onSignedOut: () => void;
  onChange: () => void;
  onNewShot: (entry: Entry) => void;
}

/** Turns new files into library entries, then tags, captions and uploads them, one at a time. */
export class Pipeline {
  busy: '' | 'importing' | 'thinking' | 'uploading' = '';
  error = '';
  /** While the game runs, only pictures taken since then are analysed: the old ones can wait. */
  gameSince: number | null = null;

  private o: PipelineOptions;
  private jeff: Engine;
  private qwen: Engine;
  private files = new Map<string, string>();
  private skipped = new Set<string>();
  private watchers = new Map<string, fs.FSWatcher>();
  private failures = new Map<string, number>();
  private running = false;
  private again = false;
  private started = false;
  private retry?: NodeJS.Timeout;

  constructor(options: PipelineOptions) {
    this.o = options;
    const file = (name: string) => path.join(options.modelDir, name);
    this.jeff = new Engine(options.binDir, file(MODELS.jeff.name), file(MODELS.vision.name));
    this.qwen = new Engine(options.binDir, file(MODELS.qwen.name), file(MODELS.vision.name));
  }

  get folders() {
    return [...this.watchers.keys()];
  }

  get pending() {
    const ai = this.o.installer.isInstalled ? this.o.library.all().filter((e) => this.needsAi(e)).length : 0;
    return this.files.size + ai;
  }

  /** Looks for screenshot folders and files that are new since the last time. */
  scan() {
    for (const folder of findScreenshotFolders(this.o.gameDirs())) {
      if (!this.watchers.has(folder)) {
        const watcher = fs.watch(folder, () => this.scanFolder(folder));
        watcher.on('error', () => {
          watcher.close();
          this.watchers.delete(folder);
        });
        this.watchers.set(folder, watcher);
      }
      this.scanFolder(folder);
    }
  }

  private scanFolder(folder: string) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(folder);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.toLowerCase().endsWith('.png')) continue;
      const file = path.join(folder, name);
      const stat = fs.statSync(file, { throwIfNoEntry: false });
      if (!stat?.isFile()) continue;
      const stamp = `${stat.size}-${Math.round(stat.mtimeMs)}`;
      if (this.skipped.has(`${stamp}|${file}`) || this.o.library.knows(file, stamp)) continue;
      this.files.set(file, stamp);
    }
    if (this.files.size) this.kick();
  }

  kick() {
    this.again = true;
    if (!this.running) void this.loop();
  }

  private async loop() {
    this.running = true;
    clearTimeout(this.retry);
    while (this.again) {
      this.again = false;
      try {
        this.error = '';
        await this.importFiles();
        this.started = true;
        await this.sync();
        await this.think();
        await this.sync();
      } catch (e) {
        this.fail(e);
      }
    }
    this.busy = '';
    this.running = false;
    this.o.onChange();
  }

  private fail(e: unknown) {
    console.error(e);
    this.error = e instanceof Error ? e.message : String(e);
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.kick(), RETRY_MS);
  }

  private set(busy: Pipeline['busy']) {
    if (this.busy === busy) return;
    this.busy = busy;
    this.o.onChange();
  }

  private async importFiles() {
    while (this.files.size) {
      this.set('importing');
      const file = [...this.files.keys()].sort().at(-1)!;
      this.files.delete(file);
      try {
        await this.importFile(file);
      } catch (e) {
        // Broken or vanished file: leave it alone until it changes.
        console.error(e);
        const stat = fs.statSync(file, { throwIfNoEntry: false });
        if (stat) this.skipped.add(`${stat.size}-${Math.round(stat.mtimeMs)}|${file}`);
      }
    }
  }

  private async importFile(file: string) {
    const png = await readFinishedPng(file);
    const stat = fs.statSync(file);
    const stamp = `${stat.size}-${Math.round(stat.mtimeMs)}`;
    const { id, width, height, f3, thumb } = await decode(png);
    this.files.delete(file);

    const known = this.o.library.get(id);
    if (known) {
      this.o.library.put({ ...known, path: file, stamp });
      return;
    }
    const name = path.basename(file);
    const takenAt = takenAtFromName(name) ?? Math.round(stat.mtimeMs);
    fs.mkdirSync(this.o.thumbDir, { recursive: true });
    fs.writeFileSync(path.join(this.o.thumbDir, `${id}.webp`), thumb);
    const entry: Entry = { id, file: name, takenAt, width, height, ...f3, world: await worldFor(file, takenAt), path: file, stamp };
    this.o.library.put(entry);
    if (this.started) this.o.onNewShot(entry);
  }

  private needsAi(e: Entry) {
    if (e.deleted || (e.tagged && e.captioned)) return false;
    return this.gameSince === null || e.takenAt >= this.gameSince;
  }

  /** Jeff goes over every waiting picture first, then Qwen, so that only one model is in memory. */
  private async think() {
    if (!this.o.installer.isInstalled) return;
    await this.each((e) => !e.tagged, this.jeff, async (e, jpeg) => {
      this.o.library.patch(e.id, { tags: await decideAll(this.jeff, jpeg, e), tagged: true });
    });
    this.jeff.stop();
    await this.each((e) => !e.captioned, this.qwen, async (e, jpeg) => {
      this.o.library.patch(e.id, { caption: await describe(this.qwen, jpeg, e), captioned: true });
    });
    this.qwen.stop();
  }

  private async each(filter: (e: Entry) => boolean, engine: Engine, work: (e: Entry, jpeg: Buffer) => Promise<void>) {
    for (;;) {
      if (this.files.size) {
        await this.importFiles();
        await this.sync();
      }
      const next = this.o.library
        .all()
        .filter((e) => this.needsAi(e) && filter(e))
        .sort((a, b) => b.takenAt - a.takenAt)[0];
      if (!next) return;
      this.set('thinking');
      let png: Buffer;
      try {
        png = await readFinishedPng(next.path);
      } catch {
        this.o.library.patch(next.id, { tagged: true, captioned: true });
        continue;
      }
      try {
        await work(next, await modelCopy(png, MODEL_IMAGE_SIZE));
      } catch (e) {
        engine.stop();
        const failures = (this.failures.get(next.id) ?? 0) + 1;
        this.failures.set(next.id, failures);
        // One picture the model chokes on must not block the rest.
        if (failures >= 3) this.o.library.patch(next.id, { tagged: true, captioned: true });
        throw e;
      }
      this.o.onChange();
    }
  }

  /** Being offline must not stop the AI, so this never throws. */
  private async sync() {
    const cloud = this.o.cloud();
    if (!cloud) return;
    try {
      await this.exchange(cloud);
    } catch (e) {
      if (e instanceof SignedOutError) this.o.onSignedOut();
      else this.fail(e);
    }
  }

  private async exchange(cloud: Cloud) {
    const { library } = this.o;

    for (const e of library.all()) {
      const target = e.tagged && e.captioned ? 'full' : 'base';
      if (e.deleted || e.uploaded === target || e.uploaded === 'full') continue;
      this.set('uploading');
      let media: { thumb: Buffer; image: Buffer } | undefined;
      if (!e.uploaded) {
        if (!fs.existsSync(e.path)) continue;
        const png = fs.readFileSync(e.path);
        media = { thumb: fs.readFileSync(this.thumb(e.id)), image: await cloudCopy(png) };
      }
      await cloud.upload(shared(e), media);
      library.patch(e.id, { uploaded: target });
    }

    for (const e of library.all().filter((e) => e.editPending)) {
      const { editedAt, favorite, note, deleted } = e;
      if (e.uploaded) await cloud.pushEdit(e.id, { favorite, note, deleted, editedAt: editedAt! });
      if (e.editedAt === editedAt) library.patch(e.id, { editPending: false });
    }

    for (const { id, ...edit } of await cloud.editsSince(library.lastPull)) {
      const mine = library.get(id);
      if (mine && !mine.editPending && (mine.editedAt ?? 0) < edit.editedAt) library.patch(id, edit);
      library.lastPull = Math.max(library.lastPull, edit.editedAt);
    }
  }

  thumb(id: string) {
    return path.join(this.o.thumbDir, `${id}.webp`);
  }

  stop() {
    clearTimeout(this.retry);
    for (const w of this.watchers.values()) w.close();
    this.jeff.stop();
    this.qwen.stop();
  }
}

/** The part of an entry that may leave this computer: no local paths, no bookkeeping. */
export function shared(e: Entry): Omit<Shot, 'favorite' | 'note' | 'deleted' | 'editedAt'> {
  const { id, file, takenAt, width, height, x, y, z, facing, dimension, biome, gameVersion, world, tags, caption } = e;
  return { id, file, takenAt, width, height, x, y, z, facing, dimension, biome, gameVersion, world, tags, caption };
}
