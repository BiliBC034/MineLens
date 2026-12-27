import { type BiomeMap, Explored, type Glimpse, biomeColour, biomeMap } from '@minelens/core';

export interface Ground {
  seed: bigint;
  dimension: string;
  version: string;
}

export interface TileRequest {
  key: string;
  /** Block at the north-west corner, blocks between samples, samples per side. */
  x: number;
  z: number;
  step: number;
  size: number;
}

export type Order = { ground: Ground } | { explore: Glimpse[] } | { explored: Map<number, number> } | { tile: TileRequest };
export type Answer = { explored: Map<number, number> } | { key: string; pixels: Uint32Array<ArrayBuffer> };

let map: BiomeMap | null = null;
let colours = new Uint32Array();
/** When there is one, only what it has is painted. */
let explored: Explored | undefined;

onmessage = ({ data }: MessageEvent<Order>) => {
  if ('ground' in data) {
    const { seed, dimension, version } = data.ground;
    map = biomeMap(seed, dimension, version);
    // Little-endian RGBA, which is how every browser keeps its pixels.
    colours = Uint32Array.from(map?.names ?? [], (name) => {
      const c = biomeColour(name);
      return (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | (c >> 16)) >>> 0;
    });
  } else if ('explore' in data) {
    postMessage({ explored: map ? Explored.from(data.explore, map).raw : new Map() } satisfies Answer);
  } else if ('explored' in data) {
    explored = new Explored(data.explored);
  } else {
    const { key, x, z, step, size } = data.tile;
    const pixels = new Uint32Array(size * size);
    if (map) {
      for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
          const [bx, bz] = [x + i * step, z + j * step];
          const biome = map.at(bx, bz);
          if (!explored || explored.has(bx, bz, biome)) pixels[j * size + i] = colours[biome];
        }
      }
    }
    postMessage({ key, pixels } satisfies Answer, { transfer: [pixels.buffer] });
  }
};
