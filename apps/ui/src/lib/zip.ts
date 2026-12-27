const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip without compression: pictures are already as small as they get. */
export class Zip {
  private parts: BlobPart[] = [];
  private index: Uint8Array[] = [];
  private offset = 0;

  add(name: string, data: Uint8Array) {
    const path = new TextEncoder().encode(name);
    const crc = crc32(data);
    /** The fields that the entry and its line in the index share. */
    const fields = (view: DataView, at: number) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, 0x0800, true);
      // The first day a zip can speak of.
      view.setUint16(at + 8, 0x21, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, data.length, true);
      view.setUint32(at + 18, data.length, true);
      view.setUint16(at + 22, path.length, true);
    };
    const local = new Uint8Array(30 + path.length);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    fields(new DataView(local.buffer), 4);
    local.set(path, 30);

    const line = new Uint8Array(46 + path.length);
    const view = new DataView(line.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    fields(view, 6);
    view.setUint32(42, this.offset, true);
    line.set(path, 46);

    this.parts.push(local, data as BlobPart);
    this.index.push(line);
    this.offset += local.length + data.length;
  }

  finish(): Blob {
    const end = new Uint8Array(22);
    const view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, this.index.length, true);
    view.setUint16(10, this.index.length, true);
    view.setUint32(12, this.index.reduce((n, l) => n + l.length, 0), true);
    view.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...(this.index as BlobPart[]), end], { type: 'application/zip' });
  }
}
