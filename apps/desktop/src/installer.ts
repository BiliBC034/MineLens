import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL_FILES, type ModelFile, sizeOf } from './models.ts';

export interface InstallerOptions {
  modelDir: string;
  /** What should be on this computer, in the order it is needed. It may change while downloading. */
  wanted: () => ModelFile[];
  /** 0..1 of what this download has to bring. */
  onProgress: (fraction: number) => void;
  /** One more file is ready to be used. */
  onFile: () => void;
}

/** Downloads the open models once. Interrupted downloads resume, and nothing is used before its hash matches. */
export class Installer {
  private o: InstallerOptions;
  private running?: Promise<void>;
  private current?: { file: ModelFile; abort: AbortController };
  /** What was missing at some point of this download. */
  private batch = new Set<ModelFile>();

  constructor(options: InstallerOptions) {
    this.o = options;
  }

  private path(f: ModelFile) {
    return path.join(this.o.modelDir, f.name);
  }

  has(files: ModelFile[]): boolean {
    return files.every((f) => fs.statSync(this.path(f), { throwIfNoEntry: false })?.size === f.size);
  }

  /** Whether any of it, finished or not, takes up space. */
  hasSome(files: ModelFile[]): boolean {
    return files.some((f) => fs.existsSync(this.path(f)) || fs.existsSync(`${this.path(f)}.part`));
  }

  get isComplete() {
    return this.has(this.o.wanted());
  }

  /** Bytes that this download brings, or that one would have to. */
  get size() {
    return sizeOf(this.pending());
  }

  private pending(): ModelFile[] {
    const wanted = this.o.wanted();
    for (const f of wanted) if (!this.has([f])) this.batch.add(f);
    return wanted.filter((f) => this.batch.has(f));
  }

  install(): Promise<void> {
    this.running ??= this.run().finally(() => {
      this.running = undefined;
      this.batch.clear();
    });
    return this.running;
  }

  /** Call it when `wanted` changes: a download that nobody wants any more stops. */
  refresh() {
    if (this.current && !this.o.wanted().includes(this.current.file)) this.current.abort.abort();
  }

  async remove(files: ModelFile[]) {
    if (this.current && files.includes(this.current.file)) this.current.abort.abort();
    for (const f of files) {
      // Windows takes a moment to let go of a file that has just been in use.
      for (const p of [this.path(f), `${this.path(f)}.part`]) await fs.promises.rm(p, { force: true, maxRetries: 20, retryDelay: 250 });
    }
  }

  private async run() {
    fs.mkdirSync(this.o.modelDir, { recursive: true });
    // Models that an older version used and nobody needs any more.
    const ours = new Set(MODEL_FILES.flatMap((f) => [f.name, `${f.name}.part`]));
    for (const name of fs.readdirSync(this.o.modelDir)) if (!ours.has(name)) fs.rmSync(path.join(this.o.modelDir, name));

    for (;;) {
      const file = this.o.wanted().find((f) => !this.has([f]));
      if (!file) return;
      const abort = new AbortController();
      this.current = { file, abort };
      try {
        await this.fetch(file, abort.signal);
        this.o.onFile();
      } catch (e) {
        if (!abort.signal.aborted) throw e;
      } finally {
        this.current = undefined;
      }
    }
  }

  private async fetch(f: ModelFile, signal: AbortSignal) {
    const target = this.path(f);
    const part = `${target}.part`;
    const hash = createHash('sha256');
    let have = 0;
    let shown = -1;
    const advance = (n: number) => {
      have += n;
      const all = this.pending();
      const ready = sizeOf(all.filter((w) => w !== f && this.has([w])));
      const fraction = Math.min(1, (ready + have) / Math.max(sizeOf(all), 1));
      if (Math.abs(fraction - shown) < 0.005) return;
      shown = fraction;
      this.o.onProgress(fraction);
    };

    if (fs.existsSync(part)) {
      for await (const chunk of fs.createReadStream(part, { signal })) {
        hash.update(chunk as Buffer);
        have += (chunk as Buffer).length;
      }
    }
    if (have < f.size) {
      const res = await fetch(f.url, { signal, headers: have ? { range: `bytes=${have}-` } : {} });
      if (!res.ok || !res.body || (have && res.status !== 206)) throw new Error(`Descarga del modelo: HTTP ${res.status}`);
      advance(0);
      const meter = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          hash.update(chunk);
          advance(chunk.length);
          cb(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body as never), meter, fs.createWriteStream(part, { flags: 'a' }), { signal });
    }
    if (hash.digest('hex') !== f.sha256) {
      fs.rmSync(part, { force: true });
      throw new Error(`El fichero ${f.name} ha llegado dañado; se volverá a descargar.`);
    }
    fs.renameSync(part, target);
  }
}
