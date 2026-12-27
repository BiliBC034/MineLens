import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { type F3Info, readF3 } from '@minelens/core';
import sharp from 'sharp';

/** Firestore documents stop at 1 MiB. */
const MAX_IMAGE_BYTES = 900_000;

export interface Decoded {
  id: string;
  width: number;
  height: number;
  f3: F3Info | null;
  thumb: Buffer;
}

/** The game writes the PNG in the background: wait until its closing chunk is there. */
export async function readFinishedPng(file: string): Promise<Buffer> {
  for (let i = 0; ; i++) {
    const png = await fs.readFile(file);
    if (png.length > 20 && png.toString('latin1', png.length - 8, png.length - 4) === 'IEND') return png;
    if (i >= 40) throw new Error(`PNG incompleto: ${file}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

export async function decode(png: Buffer): Promise<Decoded> {
  const { data, info } = await sharp(png).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  return {
    id: createHash('sha256').update(png).digest('hex').slice(0, 20),
    width,
    height,
    f3: readF3({ data, width, height, channels }),
    thumb: await sharp(png).resize(480, 300, { fit: 'cover' }).webp({ quality: 72 }).toBuffer(),
  };
}

/** The copy that goes to the cloud. The original PNG stays on this computer. */
export async function cloudCopy(png: Buffer): Promise<Buffer> {
  for (const [size, quality] of [[1920, 80], [1920, 65], [1600, 60], [1280, 50]]) {
    const webp = await sharp(png).resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
    if (webp.length <= MAX_IMAGE_BYTES) return webp;
  }
  return sharp(png).resize(960, 960, { fit: 'inside' }).webp({ quality: 45 }).toBuffer();
}

export const modelCopy = (png: Buffer, size: number) =>
  sharp(png).resize(size, size, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
