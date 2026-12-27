import fs from 'node:fs';
import path from 'node:path';

/** A small JSON file that is written atomically, so a crash never leaves half of it behind. */
export class JsonFile<T extends object> {
  data: T;
  private timer?: NodeJS.Timeout;

  private file: string;

  constructor(
    file: string,
    initial: T,
  ) {
    this.file = file;
    this.data = initial;
    try {
      this.data = { ...initial, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') fs.copyFileSync(file, `${file}.broken`);
    }
  }

  save() {
    this.timer ??= setTimeout(() => this.flush(), 400);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data));
    fs.renameSync(`${this.file}.tmp`, this.file);
  }
}
