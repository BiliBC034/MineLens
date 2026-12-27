import { type BiomeMap, biomeColour, biomeMap } from '@minelens/core';

export interface TileRequest {
  key: string;
  seed: bigint;
  dimension: string;
  version: string;
  /** Block at the north-west corner, blocks between samples, samples per side. */
  x: number;
  z: number;
  step: number;
  size: number;
}

let known: { id: string; map: BiomeMap | null; colours: Uint32Array } | undefined;

onmessage = ({ data }: MessageEvent<TileRequest>) => {
  const { key, seed, dimension, version, x, z, step, size } = data;
  const id = `${seed}|${dimension}|${version}`;
  if (known?.id !== id) {
    const map = biomeMap(seed, dimension, version);
    // Little-endian RGBA, which is how every browser keeps its pixels.
    const colours = Uint32Array.from(map?.names ?? [], (name) => {
      const c = biomeColour(name);
      return (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | (c >> 16)) >>> 0;
    });
    known = { id, map, colours };
  }
  const pixels = new Uint32Array(size * size);
  const { map, colours } = known;
  if (map) {
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) pixels[j * size + i] = colours[map.at(x + i * step, z + j * step)];
    }
  }
  postMessage({ key, pixels }, { transfer: [pixels.buffer] });
};
