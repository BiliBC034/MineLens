import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL_FILES, type ModelFile } from './models.ts';

/** Downloads the open models once. Interrupted downloads resume, and nothing is used before its hash matches. */
export class Installer {
  private downloading?: Promise<void>;

  private modelDir: string;
  private onProgress: (fraction: number) => void;

  constructor(
    modelDir: string,
    onProgress: (fraction: number) => void,
  ) {
    this.modelDir = modelDir;
    this.onProgress = onProgress;
  }

  private file(f: ModelFile) {
    return path.join(this.modelDir, f.name);
  }

  get isInstalled() {
    return MODEL_FILES.every((f) => {
      try {
        return fs.statSync(this.file(f)).size === f.size;
      } catch {
        return false;
      }
    });
  }

  install(): Promise<void> {
    this.downloading ??= this.download().finally(() => (this.downloading = undefined));
    return this.downloading;
  }

  private async download() {
    fs.mkdirSync(this.modelDir, { recursive: true });
    // Models that an older version used and nobody needs any more.
    const wanted = new Set(MODEL_FILES.flatMap((f) => [f.name, `${f.name}.part`]));
    for (const name of fs.readdirSync(this.modelDir)) if (!wanted.has(name)) fs.rmSync(path.join(this.modelDir, name));
    const total = MODEL_FILES.reduce((n, f) => n + f.size, 0);
    let done = 0;
    let shown = 0;
    const advance = (n: number) => {
      done += n;
      if (done / total - shown < 0.005 && done < total) return;
      shown = done / total;
      this.onProgress(shown);
    };

    for (const f of MODEL_FILES) {
      const target = this.file(f);
      if (fs.existsSync(target) && fs.statSync(target).size === f.size) {
        advance(f.size);
        continue;
      }
      const part = `${target}.part`;
      const hash = createHash('sha256');
      let have = 0;
      if (fs.existsSync(part)) {
        for await (const chunk of fs.createReadStream(part)) hash.update(chunk as Buffer);
        have = fs.statSync(part).size;
      }
      if (have < f.size) {
        const res = await fetch(f.url, { headers: have ? { range: `bytes=${have}-` } : {} });
        if (!res.ok || !res.body || (have && res.status !== 206)) throw new Error(`Descarga del modelo: HTTP ${res.status}`);
        advance(have);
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
}
