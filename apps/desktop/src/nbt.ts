import { gunzipSync } from 'node:zlib';

export type Tag = number | bigint | string | null | Tag[] | { [key: string]: Tag };

/** Reads Minecraft's binary format. Number arrays are skipped: nothing here needs them. */
export function readNbt(file: Buffer): { [key: string]: Tag } {
  const b = file[0] === 0x1f && file[1] === 0x8b ? gunzipSync(file, { maxOutputLength: 64e6 }) : file;
  let p = 0;
  const string = () => {
    const n = b.readUInt16BE(p);
    p += 2 + n;
    return b.toString('utf8', p - n, p);
  };
  const skip = (size: number) => {
    const n = b.readInt32BE(p);
    p += 4 + n * size;
    return null;
  };
  const read = (type: number, depth: number): Tag => {
    if (depth > 64) throw new Error('NBT');
    switch (type) {
      case 1:
        return b.readInt8(p++);
      case 2:
        return b.readInt16BE((p += 2) - 2);
      case 3:
        return b.readInt32BE((p += 4) - 4);
      case 4:
        return b.readBigInt64BE((p += 8) - 8);
      case 5:
        return b.readFloatBE((p += 4) - 4);
      case 6:
        return b.readDoubleBE((p += 8) - 8);
      case 7:
        return skip(1);
      case 8:
        return string();
      case 9: {
        const item = b.readInt8(p);
        const n = b.readInt32BE(p + 1);
        p += 5;
        return Array.from({ length: n }, () => read(item, depth + 1));
      }
      case 10: {
        const out: { [key: string]: Tag } = {};
        for (let t = b.readInt8(p++); t !== 0; t = b.readInt8(p++)) {
          const key = string();
          out[key] = read(t, depth + 1);
        }
        return out;
      }
      case 11:
        return skip(4);
      case 12:
        return skip(8);
      default:
        throw new Error(`NBT ${type}`);
    }
  };
  const type = b.readInt8(p++);
  string();
  return read(type, 0) as { [key: string]: Tag };
}
