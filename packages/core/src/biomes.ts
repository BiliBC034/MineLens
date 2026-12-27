import { BIOME_TABLES, NOISE_HASHES } from './biome-tables.ts';
import { JavaRandom } from './seed.ts';

/** Answers with the index in `names` of the biome at a position given in blocks. */
export interface BiomeMap {
  names: string[];
  at(blockX: number, blockZ: number): number;
}

const U64 = (n: bigint) => BigInt.asUintN(64, n);
const rotl = (n: bigint, by: bigint) => U64((n << by) | (n >> (64n - by)));

function mix(z: bigint): bigint {
  z = U64((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
  z = U64((z ^ (z >> 27n)) * 0x94d049bb133111ebn);
  return z ^ (z >> 31n);
}

/** xoroshiro128++, the game's random source for terrain since 1.18. */
class Xoroshiro {
  private lo: bigint;
  private hi: bigint;

  constructor(lo: bigint, hi: bigint) {
    this.lo = lo;
    this.hi = hi;
  }
  static fromSeed(seed: bigint) {
    const lo = U64(seed) ^ 0x6a09e667f3bcc909n;
    return new Xoroshiro(mix(lo), mix(U64(lo + 0x9e3779b97f4a7c15n)));
  }
  next(): bigint {
    const { lo } = this;
    let { hi } = this;
    const out = U64(rotl(U64(lo + hi), 17n) + lo);
    hi ^= lo;
    this.lo = rotl(lo, 49n) ^ hi ^ U64(hi << 21n);
    this.hi = rotl(hi, 28n);
    return out;
  }
  nextDouble() {
    return Number(this.next() >> 11n) * 2 ** -53;
  }
  nextInt(bound: number) {
    const n = BigInt(bound);
    for (;;) {
      const product = (this.next() & 0xffffffffn) * n;
      const low = product & 0xffffffffn;
      if (low >= n || low >= (0x100000000n - n) % n) return Number(product >> 32n);
    }
  }
  /** A family of sources, one per name. */
  fork() {
    const lo = this.next();
    const hi = this.next();
    return (name: string) => {
      const [a, b] = NOISE_HASHES[name];
      return new Xoroshiro(a ^ lo, b ^ hi);
    };
  }
}

type Source = Pick<Xoroshiro, 'nextDouble' | 'nextInt'>;

const GRADIENTS = [
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, 0,
  -1, 1, -1, 1, 0, 0, -1, -1,
];
const GX = Float64Array.from({ length: 16 }, (_, i) => GRADIENTS[i * 3]);
const GY = Float64Array.from({ length: 16 }, (_, i) => GRADIENTS[i * 3 + 1]);
const GZ = Float64Array.from({ length: 16 }, (_, i) => GRADIENTS[i * 3 + 2]);

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (t: number, a: number, b: number) => a + t * (b - a);
const slope = (hash: number, x: number, y: number, z: number) => {
  const i = hash & 15;
  return GX[i] * x + GY[i] * y + GZ[i] * z;
};

/** The numbers 0 to 255 in the order the game puts them. */
function shuffle(p: Uint8Array, random: Source) {
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 0; i < 256; i++) {
    const j = i + random.nextInt(256 - i);
    [p[i], p[j]] = [p[j], p[i]];
  }
}

class Perlin {
  /** Twice the same 256 numbers, and a little more, so that no index has to wrap around. */
  private p = new Uint8Array(516);
  private x: number;
  private y: number;
  private z: number;

  constructor(random: Source) {
    this.x = random.nextDouble() * 256;
    this.y = random.nextDouble() * 256;
    this.z = random.nextDouble() * 256;
    shuffle(this.p, random);
    this.p.copyWithin(256, 0, 256);
    this.p.copyWithin(512, 0, 4);
  }

  at(px: number, py: number, pz: number): number {
    const { p } = this;
    const x = px + this.x;
    const y = py + this.y;
    const z = pz + this.z;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;
    const a = p[xi & 255] + (yi & 255);
    const b = p[(xi + 1) & 255] + (yi & 255);
    const c = zi & 255;
    const aa = p[a] + c;
    const ab = p[a + 1] + c;
    const ba = p[b] + c;
    const bb = p[b + 1] + c;
    const u = fade(xf);
    const v = fade(yf);
    const w = fade(zf);
    const near = lerp(
      v,
      lerp(u, slope(p[aa], xf, yf, zf), slope(p[ba], xf - 1, yf, zf)),
      lerp(u, slope(p[ab], xf, yf - 1, zf), slope(p[bb], xf - 1, yf - 1, zf)),
    );
    const far = lerp(
      v,
      lerp(u, slope(p[aa + 1], xf, yf, zf - 1), slope(p[ba + 1], xf - 1, yf, zf - 1)),
      lerp(u, slope(p[ab + 1], xf, yf - 1, zf - 1), slope(p[bb + 1], xf - 1, yf - 1, zf - 1)),
    );
    return lerp(w, near, far);
  }
}

/** The second set of octaves is sampled at a slightly different scale, to hide the grid. */
const SECOND_SCALE = 1.0181268882175227;

interface NoiseShape {
  first: number;
  amplitudes: number[];
}

/** The game's "normal noise": two stacks of Perlin octaves, scaled to a steady deviation. */
class NormalNoise {
  private octaves: { a: Perlin; b: Perlin; frequency: number; amplitude: number }[] = [];

  constructor({ first, amplitudes }: NoiseShape, stack: () => (Perlin | undefined)[]) {
    const [one, two] = [stack(), stack()];
    const used = amplitudes.flatMap((a, i) => (a ? [i] : []));
    const spread = 0.1 * (1 + 1 / (used.at(-1)! - used[0] + 1));
    const n = amplitudes.length;
    const scale = (1 / 6 / spread) * (2 ** (n - 1) / (2 ** n - 1));
    for (const i of used) {
      this.octaves.push({ a: one[i]!, b: two[i]!, frequency: 2 ** (first + i), amplitude: scale * amplitudes[i] * 0.5 ** i });
    }
  }

  static named(root: (name: string) => Xoroshiro, name: string, shape: NoiseShape) {
    const random = root(name);
    return new NormalNoise(shape, () => {
      const octave = random.fork();
      return shape.amplitudes.map((a, i) => (a ? new Perlin(octave(`octave_${shape.first + i}`)) : undefined));
    });
  }

  at(x: number, y: number, z: number): number {
    let sum = 0;
    for (const o of this.octaves) {
      const f = o.frequency;
      const g = f * SECOND_SCALE;
      sum += o.amplitude * (o.a.at(x * f, y * f, z * f) + o.b.at(x * g, y * g, z * g));
    }
    return sum;
  }
}

const SHAPES: [name: string, NoiseShape][] = [
  ['temperature', { first: -10, amplitudes: [1.5, 0, 1, 0, 0, 0] }],
  ['vegetation', { first: -8, amplitudes: [1, 1, 0, 0, 0, 0] }],
  ['continentalness', { first: -9, amplitudes: [1, 1, 2, 2, 2, 1, 1, 1, 1] }],
  ['erosion', { first: -9, amplitudes: [1, 1, 0, 1, 1] }],
  ['ridge', { first: -7, amplitudes: [1, 2, 1, 0, 0, 0] }],
];

const OFFSET: NoiseShape = { first: -3, amplitudes: [1, 1, 1, 0] };

const number = (version: string) => version.split('.').reduce((n, part, i) => n + (parseInt(part, 10) || 0) / 1000 ** i, 0);

/** The oldest version the tables are right for. */
export const OLDEST_BIOMES = '1.21.4';

function tableFor(version: string) {
  if (number(version) < number(OLDEST_BIOMES)) return null;
  const found = Object.keys(BIOME_TABLES)
    .sort((a, b) => number(b) - number(a))
    .find((v) => number(v) <= number(version));
  return BIOME_TABLES[found ?? Object.keys(BIOME_TABLES).at(-1)!];
}

function overworld(seed: bigint, version: string): BiomeMap | null {
  const table = tableFor(version)?.overworld;
  if (!table) return null;
  const { bounds, names } = table;
  const sizes = bounds.map((b) => b.length - 1);
  const cells = new Uint8Array(sizes.reduce((a, b) => a * b, 1));
  const runs = atob(table.cells);
  for (let i = 0, at = 0; i < runs.length; i += 2) {
    const count = runs.charCodeAt(i);
    cells.fill(runs.charCodeAt(i + 1), at, at + count);
    at += count;
  }

  const root = Xoroshiro.fromSeed(seed).fork();
  const offset = NormalNoise.named(root, 'offset', OFFSET);
  const noises = SHAPES.map(([name, shape]) => NormalNoise.named(root, name, shape));
  return {
    names,
    at(blockX, blockZ) {
      // Biomes are decided once every four blocks.
      const qx = Math.floor(blockX / 4);
      const qz = Math.floor(blockZ / 4);
      // The same noise bends both axes: for the second one it is read with its axes turned.
      const x = qx + offset.at(qx, 0, qz) * 4;
      const z = qz + offset.at(qz, qx, 0) * 4;
      let index = 0;
      for (let i = 0; i < 5; i++) {
        const value = noises[i].at(x, 0, z);
        const limits = bounds[i];
        let band = 0;
        while (band < sizes[i] - 1 && value > limits[band + 1]) band++;
        index = index * sizes[i] + band;
      }
      return cells[index];
    },
  };
}

function nether(seed: bigint, version: string): BiomeMap | null {
  const biomes = tableFor(version)?.nether;
  if (!biomes) return null;
  // These two noises still start the way they did in 1.16.
  const legacy = (add: bigint) => {
    const random = new JavaRandom();
    random.setSeed(BigInt.asIntN(64, seed + add));
    return new NormalNoise({ first: -7, amplitudes: [1, 1] }, () => {
      const stack: Perlin[] = [];
      new Perlin(random);
      for (let octave = 6; octave >= 0; octave--) {
        if (octave < 2) stack[octave] = new Perlin(random);
        else for (let i = 0; i < 262; i++) random.nextInt32();
      }
      return stack;
    });
  };
  const temperature = legacy(0n);
  const humidity = legacy(1n);
  return {
    names: biomes.map(([name]) => name),
    at(blockX, blockZ) {
      const x = Math.floor(blockX / 4);
      const z = Math.floor(blockZ / 4);
      const t = temperature.at(x, 0, z);
      const h = humidity.at(x, 0, z);
      let best = 0;
      let least = Infinity;
      for (let i = 0; i < biomes.length; i++) {
        const [, bt, bh, offset] = biomes[i];
        const distance = (t - bt) ** 2 + (h - bh) ** 2 + offset ** 2;
        if (distance < least) {
          least = distance;
          best = i;
        }
      }
      return best;
    },
  };
}

const END = ['the_end', 'small_end_islands', 'end_barrens', 'end_midlands', 'end_highlands'];
const SKEW = 0.5 * (Math.sqrt(3) - 1);
const UNSKEW = (3 - Math.sqrt(3)) / 6;
const THRESHOLD = Math.fround(-0.9);

const float = Math.fround;
/** The game does this one with short decimals, and far out they run out of digits. */
const islandSize = (x: number, z: number) => (float(float(Math.abs(x) * 3439) + float(Math.abs(z) * 147)) % 13) + 9;

function end(seed: bigint, version: string): BiomeMap {
  // Until 26.3 the distance to the centre overflowed, which left rings without islands from 370,000 blocks on.
  const overflows = number(version) < number('26.3');
  const random = new JavaRandom();
  random.setSeed(seed);
  for (let i = 0; i < 17292; i++) random.nextInt32();
  // Simplex noise throws away its three offsets in two dimensions, but they still use up random numbers.
  for (let i = 0; i < 3; i++) random.nextDouble();
  const p = new Uint8Array(256);
  shuffle(p, random);
  const corner = (i: number, x: number, y: number) => {
    const d = 0.5 - x * x - y * y;
    return d < 0 ? 0 : d * d * d * d * (GX[i] * x + GY[i] * y);
  };
  const simplex = (x: number, y: number) => {
    const s = (x + y) * SKEW;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const u = (i + j) * UNSKEW;
    const x0 = x - (i - u);
    const y0 = y - (j - u);
    const [a, b] = x0 > y0 ? [1, 0] : [0, 1];
    const at = (di: number, dj: number) => p[(((i + di) & 255) + p[(j + dj) & 255]) & 255] % 12;
    return (
      70 *
      (corner(at(0, 0), x0, y0) + corner(at(a, b), x0 - a + UNSKEW, y0 - b + UNSKEW) + corner(at(1, 1), x0 - 1 + 2 * UNSKEW, y0 - 1 + 2 * UNSKEW))
    );
  };
  /** The islands of a block of 16×16 cells, each as x, z and size. Hardly any cell has one. */
  const blocks = new Map<number, number[]>();
  const islandsOf = (bx: number, bz: number) => {
    const key = bx * 67108864 + bz;
    let found = blocks.get(key);
    if (!found) {
      found = [];
      for (let x = bx * 16; x < bx * 16 + 16; x++) {
        for (let z = bz * 16; z < bz * 16 + 16; z++) {
          if (x * x + z * z > 4096 && simplex(x, z) < THRESHOLD) found.push(x, z, islandSize(x, z));
        }
      }
      if (blocks.size > 20_000) blocks.clear();
      blocks.set(key, found);
    }
    return found;
  };
  const clamp = (v: number) => Math.min(80, Math.max(-100, v));

  const biomeOfChunk = (cx: number, cz: number): number => {
    if (cx * cx + cz * cz <= 4096) return 0;
    const x = cx * 2 + 1;
    const z = cz * 2 + 1;
    const hx = Math.trunc(x / 2);
    const hz = Math.trunc(z / 2);
    const centre = overflows ? float((Math.imul(x, x) + Math.imul(z, z)) | 0) : x * x + z * z;
    let height = clamp(100 - Math.sqrt(centre) * 8);
    // An island reaches twelve cells around.
    for (let bx = (hx - 12) >> 4; bx <= (hx + 12) >> 4; bx++) {
      for (let bz = (hz - 12) >> 4; bz <= (hz + 12) >> 4; bz++) {
        const islands = islandsOf(bx, bz);
        for (let i = 0; i < islands.length; i += 3) {
          const dx = islands[i] - hx;
          const dz = islands[i + 1] - hz;
          if (dx < -12 || dx > 12 || dz < -12 || dz > 12) continue;
          const ox = (x % 2) - dx * 2;
          const oz = (z % 2) - dz * 2;
          height = Math.max(height, clamp(100 - Math.sqrt(ox * ox + oz * oz) * islands[i + 2]));
        }
      }
    }
    const density = (height - 8) / 128;
    if (density > 0.25) return 4;
    if (density >= -0.0625) return 3;
    return density < -0.21875 ? 1 : 2;
  };
  let last = { cx: NaN, cz: NaN, biome: 0 };
  return {
    names: END,
    at(blockX, blockZ) {
      const cx = Math.floor(blockX / 16);
      const cz = Math.floor(blockZ / 16);
      if (cx !== last.cx || cz !== last.cz) last = { cx, cz, biome: biomeOfChunk(cx, cz) };
      return last.biome;
    },
  };
}

const recent = new Map<string, BiomeMap | null>();

/** The biomes a seed gives, seen from above, or null when they are not known for that version or dimension. */
export function biomeMap(seed: bigint, dimension: string, version: string): BiomeMap | null {
  const key = `${seed}|${dimension}|${version}`;
  let map = recent.get(key);
  if (map === undefined) {
    map =
      dimension === 'overworld'
        ? overworld(seed, version)
        : dimension === 'the_nether'
          ? nether(seed, version)
          : dimension === 'the_end'
            ? end(seed, version)
            : null;
    if (recent.size > 12) recent.clear();
    recent.set(key, map);
  }
  return map;
}
