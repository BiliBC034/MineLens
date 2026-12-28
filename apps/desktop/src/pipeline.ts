import fs from 'node:fs';
import path from 'node:path';
import { cleanEdit, findsOf, type Lang, type Shot, structureOf, takenAtFromName, worldIdOf } from '@minelens/core';
import { type Cloud, SignedOutError } from './cloud.ts';
import { Engine } from './engine.ts';
import { findScreenshotFolders } from './folders.ts';
import { cloudCopy, decode, modelViews, readFinishedPng } from './images.ts';
import type { Installer } from './installer.ts';
import type { Entry, Library } from './library.ts';
import { MODELS } from './models.ts';
import { decideAll, describe, findThings, type Views } from './vision.ts';
import { worldFor } from './saves.ts';
import type { Worlds } from './worlds.ts';

const RETRY_MS = 60_000;
/** Raise it when the questions or the model change, and every picture is looked at again. */
const ANALYSIS = 2;
/** The same for ores, mobs and spawners, which are asked for apart because it takes longer. */
const SEARCH = 1;
/** The same for reading the F3 screen and the game's logs. */
const READER = 4;
/** The same for the descriptions. */
const CAPTION = 2;
/** A description is written from what is known of the picture, so it is written again when somebody corrects that. */
const captionOf = (e: Entry) => [CAPTION, structureOf(e) ?? '', ...findsOf(e)].join();

export interface PipelineOptions {
  library: Library;
  worlds: Worlds;
  language: () => Lang;
  /** Whether the user wants a description of each picture. */
  captions: () => boolean;
  installer: Pick<Installer, 'isComplete'>;
  binDir: string;
  modelDir: string;
  thumbDir: string;
  gameDirs: () => string[];
  cloud: () => Cloud | null;
  /** The worlds shared with other people. */
  albums?: { sync(cloud: Cloud): Promise<void> };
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
  private engine: Engine;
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
    this.engine = new Engine(options.binDir, file(MODELS.decider.name), file(MODELS.deciderVision.name));
  }

  get folders() {
    return [...this.watchers.keys()];
  }

  get pending() {
    return this.files.size + this.o.library.all().filter((e) => this.needsTags(e) || this.needsSearch(e) || this.needsCaption(e)).length;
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
        await this.reread();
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
    const world = await worldFor(file, takenAt);
    if (world) this.o.worlds.detect({ version: f3?.gameVersion, ...world });
    const entry: Entry = { id, file: name, takenAt, width, height, ...f3, world: world?.name, path: file, stamp, reader: READER };
    this.o.library.put(entry);
    if (this.started) this.o.onNewShot(entry);
  }

  /** What a newer version can read in pictures that an older one already filed. */
  private async reread() {
    for (const e of this.o.library.all()) {
      if (e.reader === READER || e.deleted) continue;
      this.set('importing');
      const world = await worldFor(e.path, e.takenAt);
      if (world) this.o.worlds.detect({ version: e.gameVersion, ...world });
      else if (e.world) this.o.worlds.detect({ name: e.world, version: e.gameVersion });
      const f3 = fs.existsSync(e.path) ? (await decode(fs.readFileSync(e.path))).f3 : null;
      // Coordinates it already had may have been corrected by hand since.
      const found = { ...(world && { world: world.name }), ...(e.x === undefined ? f3 : f3 && { yaw: f3.yaw, pitch: f3.pitch, target: f3.target }) };
      const news = Object.keys(found).length > 0 && e.uploaded;
      // Knowing the dimension and the place, the model gets better questions.
      const again = e.x === undefined && f3 && { analysis: undefined, searched: undefined };
      this.o.library.patch(e.id, { ...found, ...again, reader: READER, ...(news && { uploaded: 'base' }) });
    }
  }

  private canWait(e: Entry) {
    return e.deleted || (this.gameSince !== null && e.takenAt < this.gameSince);
  }

  private needsTags = (e: Entry) => e.analysis !== ANALYSIS && !this.canWait(e) && this.o.installer.isComplete;
  /** Over half a minute per picture on the processor, so it waits for the game to close. */
  private needsSearch = (e: Entry) =>
    this.gameSince === null && e.analysis === ANALYSIS && e.searched !== SEARCH && !this.canWait(e) && this.o.installer.isComplete;
  /** Last, because it is told what the other questions have found. */
  private needsCaption = (e: Entry) =>
    this.gameSince === null && this.o.captions() && e.searched === SEARCH && e.captioned !== captionOf(e) && !this.canWait(e) && this.o.installer.isComplete;

  /** Every waiting picture gets its first look before any of them gets the next. */
  private async think() {
    const news = (e: Entry) => e.uploaded && { uploaded: 'base' as const };
    await this.each(this.needsTags, () => ({ analysis: ANALYSIS }), async (e, views) => {
      const seen = await decideAll(this.engine, views, e, this.o.worlds.get(worldIdOf(e)));
      this.o.library.patch(e.id, { ...seen, analysis: ANALYSIS, ...news(e) });
    });
    await this.each(this.needsSearch, () => ({ searched: SEARCH }), async (e, views) => {
      this.o.library.patch(e.id, { ...(await findThings(this.engine, views, e)), searched: SEARCH, ...news(e) });
    });
    await this.each(this.needsCaption, (e) => ({ captioned: captionOf(e) }), async (e, views) => {
      const captioned = captionOf(e);
      const caption = await describe(this.engine, views.whole, e, this.o.language(), this.o.worlds.get(worldIdOf(e)));
      this.o.library.patch(e.id, { caption, captioned, ...news(e) });
    });
    this.engine.stop();
  }

  /** `giveUp` is what marks a picture as done when it cannot be. */
  private async each(needs: (e: Entry) => boolean, giveUp: (e: Entry) => Partial<Entry>, work: (e: Entry, views: Views) => Promise<void>) {
    for (;;) {
      if (this.files.size) {
        await this.importFiles();
        await this.sync();
      }
      const next = this.o.library
        .all()
        .filter(needs)
        .sort((a, b) => b.takenAt - a.takenAt)[0];
      if (!next) return;
      this.set('thinking');
      this.engine.useGpu = this.gameSince === null;
      let png: Buffer;
      try {
        png = await readFinishedPng(next.path);
      } catch {
        this.o.library.patch(next.id, giveUp(next));
        continue;
      }
      try {
        const views = await modelViews(png);
        if (!needs(next)) continue;
        await work(next, views);
        this.failures.delete(next.id);
      } catch (e) {
        this.engine.stop();
        // Not a failure: the user turned it off meanwhile.
        if (!needs(next)) return;
        const failures = (this.failures.get(next.id) ?? 0) + 1;
        this.failures.set(next.id, failures);
        // One picture the model chokes on must not block the rest.
        if (failures >= 3) this.o.library.patch(next.id, giveUp(next));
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
    const { library, worlds } = this.o;

    // What other devices changed comes first, so that nothing below writes over it.
    for (const { id, editedAt, ...edit } of await cloud.editsSince(library.lastPull)) {
      library.merge(id, cleanEdit(edit), editedAt);
      library.lastPull = Math.max(library.lastPull, editedAt);
    }
    for (const w of await cloud.worldsSince(worlds.lastPull)) {
      worlds.merge(w);
      worlds.lastPull = Math.max(worlds.lastPull, w.editedAt);
    }

    for (const w of worlds.pending()) {
      await cloud.pushWorld(w);
      worlds.pushed(w);
    }
    for (const e of library.all().filter((e) => e.editPending && e.uploaded)) {
      const { editedAt } = e;
      await cloud.pushEdit(e.id, { ...cleanEdit(e), editedAt: editedAt! });
      if (e.editedAt === editedAt) library.patch(e.id, { editPending: false });
    }

    for (const e of library.all()) {
      const target = e.analysis === ANALYSIS && !this.needsSearch(e) && !this.needsCaption(e) ? 'full' : 'base';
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
      if (e.editPending) this.again = true;
    }
    await this.o.albums?.sync(cloud);
  }

  thumb(id: string) {
    return path.join(this.o.thumbDir, `${id}.webp`);
  }

  stop() {
    clearTimeout(this.retry);
    for (const w of this.watchers.values()) w.close();
    this.engine.close();
  }
}

/** What the computer found out about a shot, and may leave it: no local paths, no bookkeeping, no user edits. */
export function shared(e: Entry): Shot {
  const { id, file, takenAt, width, height, x, y, z, facing, yaw, pitch, dimension, biome, gameVersion, target, world, tags, maybe, finds, maybeFinds, caption } = e;
  return { id, file, takenAt, width, height, x, y, z, facing, yaw, pitch, dimension, biome, gameVersion, target, world, tags, maybe, finds, maybeFinds, caption };
}
