import { isFind } from './finds.ts';
import { readPixelText, type Pixels } from './ocr.ts';

export type Dimension = 'overworld' | 'the_nether' | 'the_end' | (string & {});

export interface F3Info {
  x: number;
  y: number;
  z: number;
  facing?: 'north' | 'south' | 'east' | 'west';
  yaw?: number;
  pitch?: number;
  dimension?: Dimension;
  biome?: string;
  gameVersion?: string;
  /** What the crosshair is on, when it is something worth writing down. */
  target?: string;
}

const NUM = String.raw`(-?\d+(?:[.,]\d+)?)`;
const XYZ = new RegExp(String.raw`XYZ:\s*${NUM}\s*/\s*${NUM}\s*/\s*${NUM}`);
const BLOCK = /Block:\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)/;

const num = (s: string) => Number(s.replace(',', '.'));

export function parseF3(lines: string[]): F3Info | null {
  const find = (re: RegExp) => {
    for (const l of lines) {
      const m = re.exec(l);
      if (m) return m;
    }
    return null;
  };
  const pos = find(XYZ) ?? find(BLOCK);
  if (!pos) return null;

  const info: F3Info = { x: num(pos[1]), y: num(pos[2]), z: num(pos[3]) };
  const facing = find(/Facing:\s*(north|south|east|west)/);
  if (facing) info.facing = facing[1] as F3Info['facing'];
  const look = find(new RegExp(String.raw`Facing:.*\(${NUM}\s*/\s*${NUM}\)`));
  if (look) [info.yaw, info.pitch] = [num(look[1]), num(look[2])];
  const dimension =
    find(/^\s*(?:minecraft:)?([a-z0-9_./-]+(?::[a-z0-9_./-]+)?) FC:\s*\d+/) ??
    find(/Dimension:\s*(?:minecraft:)?([a-z0-9_./-]+(?::[a-z0-9_./-]+)?)/);
  if (dimension) info.dimension = dimension[1];
  const biome = find(/Biome:\s*(?:minecraft:)?([a-z0-9_:./-]+)/);
  if (biome) info.biome = biome[1];
  const version = find(/Minecraft (\S+)(?: \(|$)/);
  if (version) info.gameVersion = version[1];
  // F3 names the block or mob under the crosshair, and names nothing else that could be mistaken for one.
  for (const l of lines) {
    const id = /(?<!#)\bminecraft:(?:deepslate_)?([a-z_]+)$/.exec(l)?.[1];
    if (isFind(id)) info.target = id;
  }
  return info;
}

/** Coordinates and friends from a screenshot, or null when they are not on screen. */
export function readF3(img: Pixels): F3Info | null {
  const accept = (l: string) => XYZ.test(l) || BLOCK.test(l);
  return parseF3(readPixelText(img, accept).map((l) => l.text));
}
