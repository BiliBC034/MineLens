import { Explored, type Glimpse } from '@minelens/core';
import type { Answer, Ground, Order, TileRequest } from './biomes.worker.ts';

/** Samples per side of a tile. */
const SIZE = 128;
const MAX_TILES = 600;
/** Beyond this many blocks per pixel a biome is smaller than a pixel, and the map would only be noise. */
export const FARTHEST = 512;

interface Tile {
  image: HTMLCanvasElement;
  step: number;
  x: number;
  z: number;
}

/** The biomes of one seed, worked out tile by tile in the background, nearest to the centre first. */
export class BiomeLayer {
  /** With discoveries to show, what they are; undefined until it has been worked out. */
  explored?: Explored;
  private waiting: boolean;
  private onTile: () => void;
  private tiles = new Map<string, Tile>();
  private wanted: TileRequest[] = [];
  private busy = new Map<Worker, string>();
  private workers: Worker[];

  /** `seen` limits it to the patches of biome that those glimpses are of. */
  constructor(ground: Ground, seen: Glimpse[] | null, onTile: () => void) {
    this.onTile = onTile;
    this.waiting = seen !== null;
    const count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    this.workers = Array.from({ length: count }, () => {
      const worker = new Worker(new URL('./biomes.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => ('key' in e.data ? this.receive(worker, e.data) : this.discover(e.data.explored));
      worker.postMessage({ ground } satisfies Order);
      return worker;
    });
    if (seen) this.workers[0].postMessage({ explore: seen } satisfies Order);
  }

  private discover(cells: Map<number, number>) {
    this.explored = new Explored(cells);
    this.waiting = false;
    for (const w of this.workers) w.postMessage({ explored: cells } satisfies Order);
    this.dispatch();
    this.onTile();
  }

  close() {
    for (const w of this.workers) w.terminate();
  }

  /** Paints what is known of a view, and asks for what is missing. `zoom` is blocks per pixel. */
  draw(ctx: CanvasRenderingContext2D, cx: number, cz: number, zoom: number, width: number, height: number) {
    ctx.clearRect(0, 0, width, height);
    if (zoom > FARTHEST) {
      this.wanted = [];
      return;
    }
    const step = Math.max(4, 2 ** Math.ceil(Math.log2(zoom)));
    const span = SIZE * step;
    const left = cx - (width / 2) * zoom;
    const top = cz - (height / 2) * zoom;
    const right = left + width * zoom;
    const bottom = top + height * zoom;

    // Tiles of other zoom levels fill in while the right ones arrive, the coarsest underneath.
    ctx.imageSmoothingEnabled = false;
    const visible = [...this.tiles.entries()]
      .filter(([, t]) => t.x < right && t.z < bottom && t.x + SIZE * t.step > left && t.z + SIZE * t.step > top)
      .sort(([, a], [, b]) => Number(a.step === step) - Number(b.step === step) || b.step - a.step);
    for (const [key, t] of visible) {
      // Whole pixels, or a hairline would show between tiles.
      const x0 = Math.round((t.x - left) / zoom);
      const y0 = Math.round((t.z - top) / zoom);
      const x1 = Math.round((t.x + SIZE * t.step - left) / zoom);
      const y1 = Math.round((t.z + SIZE * t.step - top) / zoom);
      ctx.drawImage(t.image, x0, y0, x1 - x0, y1 - y0);
      // Used last, thrown away last.
      this.tiles.delete(key);
      this.tiles.set(key, t);
    }

    const missing: (TileRequest & { far: number })[] = [];
    const asked = new Set(this.busy.values());
    for (let tx = Math.floor(left / span); tx * span < right; tx++) {
      for (let tz = Math.floor(top / span); tz * span < bottom; tz++) {
        const key = `${step},${tx},${tz}`;
        if (this.tiles.has(key) || asked.has(key)) continue;
        const [x, z] = [tx * span, tz * span];
        missing.push({ key, x, z, step, size: SIZE, far: Math.hypot(x + span / 2 - cx, z + span / 2 - cz) });
      }
    }
    this.wanted = missing.sort((a, b) => a.far - b.far).map(({ far: _, ...request }) => request);
    this.dispatch();
  }

  private dispatch() {
    if (this.waiting) return;
    for (const w of this.workers) {
      if (this.busy.has(w)) continue;
      const next = this.wanted.shift();
      if (!next) return;
      this.busy.set(w, next.key);
      w.postMessage({ tile: next } satisfies Order);
    }
  }

  private receive(worker: Worker, { key, pixels }: { key: string; pixels: Uint32Array<ArrayBuffer> }) {
    this.busy.delete(worker);
    const image = document.createElement('canvas');
    image.width = image.height = SIZE;
    image.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), SIZE, SIZE), 0, 0);
    const [step, tx, tz] = key.split(',').map(Number);
    this.tiles.set(key, { image, step, x: tx * SIZE * step, z: tz * SIZE * step });
    for (const old of this.tiles.keys()) {
      if (this.tiles.size <= MAX_TILES) break;
      this.tiles.delete(old);
    }
    this.dispatch();
    this.onTile();
  }
}
