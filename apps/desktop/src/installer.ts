import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL_FILES, type ModelFile, sizeOf } from './models.ts';

export interface InstallerOptions {
  modelDir: string;
  /** What should be on this computer. */
  files?: ModelFile[];
  /** 0..1 of what this download has to bring. */
  onProgress: (fraction: number) => void;
}

/** Downloads the open models once. Interrupted downloads resume, and nothing is used before its hash matches. */
export class Installer {
  private o: InstallerOptions;
  private files: ModelFile[];
  private running?: Promise<void>;
  /** What was missing when this download began. */
  private batch = new Set<ModelFile>();

  constructor(options: InstallerOptions) {
    this.o = options;
    this.files = options.files ?? MODEL_FILES;
  }

  private path(f: ModelFile) {
    return path.join(this.o.modelDir, f.name);
  }

  private has(f: ModelFile): boolean {
    return fs.statSync(this.path(f), { throwIfNoEntry: false })?.size === f.size;
  }

  get isComplete() {
    return this.files.every((f) => this.has(f));
  }

  /** Bytes that this download brings, or that one would have to. */
  get size() {
    return sizeOf(this.pending());
  }

  private pending(): ModelFile[] {
    for (const f of this.files) if (!this.has(f)) this.batch.add(f);
    return this.files.filter((f) => this.batch.has(f));
  }

  /** Deletes the models that an older version used and nobody needs any more. */
  tidy() {
    const ours = new Set(this.files.flatMap((f) => [f.name, `${f.name}.part`]));
    for (const name of fs.existsSync(this.o.modelDir) ? fs.readdirSync(this.o.modelDir) : []) {
      if (!ours.has(name)) fs.rmSync(path.join(this.o.modelDir, name), { force: true });
    }
  }

  install(): Promise<void> {
    this.running ??= this.run().finally(() => {
      this.running = undefined;
      this.batch.clear();
    });
    return this.running;
  }

  private async run() {
    fs.mkdirSync(this.o.modelDir, { recursive: true });
    for (const f of this.files) if (!this.has(f)) await this.fetch(f);
  }

  private async fetch(f: ModelFile) {
    const target = this.path(f);
    const part = `${target}.part`;
    const hash = createHash('sha256');
    let have = 0;
    let shown = -1;
    const advance = (n: number) => {
      have += n;
      const all = this.pending();
      const ready = sizeOf(all.filter((w) => w !== f && this.has(w)));
      const fraction = Math.min(1, (ready + have) / Math.max(sizeOf(all), 1));
      if (Math.abs(fraction - shown) < 0.005) return;
      shown = fraction;
      this.o.onProgress(fraction);
    };

    if (fs.existsSync(part)) {
      for await (const chunk of fs.createReadStream(part)) {
        hash.update(chunk as Buffer);
        have += (chunk as Buffer).length;
      }
    }
    if (have < f.size) {
      const res = await fetch(f.url, { headers: have ? { range: `bytes=${have}-` } : {} });
      if (!res.ok || !res.body || (have && res.status !== 206)) throw new Error(`Descarga del modelo: HTTP ${res.status}`);
      advance(0);
      const meter = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          hash.update(chunk);
          advance(chunk.length);
          cb(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body as never), meter, fs.createWriteStream(part, { flags: 'a' }));
    }
    if (hash.digest('hex') !== f.sha256) {
      fs.rmSync(part, { force: true });
      throw new Error(`El fichero ${f.name} ha llegado dañado; se volverá a descargar.`);
    }
    fs.renameSync(part, target);
  }
}
