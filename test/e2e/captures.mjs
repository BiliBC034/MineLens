// Pictures like the game's, with F3 drawn from its own letters, so that the real reader has something real to read.
import sharp from 'sharp';
import { GLYPHS } from '../../packages/core/src/index.ts';

const WIDTH = 1280;
const HEIGHT = 720;
const SCALE = 2;

/** `colour` makes each picture a different file. Without `at` there is no F3 on it. */
export async function capture({ at, yaw = 0, pitch = 10, dimension = 'overworld', version = '26.1.2', colour = [90, 140, 200] }) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let i = 0; i < data.length; i += 3) {
    const ground = i / 3 / WIDTH > HEIGHT / 2;
    for (let k = 0; k < 3; k++) data[i + k] = ground ? colour[k] >> 1 : colour[k];
  }
  const lines = at
    ? [
        `Minecraft ${version} (${version}/vanilla)`,
        `XYZ: ${at.map((v) => v.toFixed(3)).join(' / ')}`,
        `Block: ${at.map(Math.floor).join(' ')}`,
        `Facing: south (Towards positive Z) (${yaw.toFixed(1)} / ${pitch.toFixed(1)})`,
        `minecraft:${dimension} FC: 0`,
      ]
    : [];
  lines.forEach((line, n) => {
    let x = 2;
    for (const c of line) {
      if (c === ' ') {
        x += 4;
        continue;
      }
      const hex = GLYPHS[c];
      for (let i = 0; i < hex.length / 2; i++) {
        const column = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        for (let r = 0; r < 8; r++) {
          if (!((column >> r) & 1)) continue;
          for (let sy = 0; sy < SCALE; sy++) {
            const start = (((2 + n * 9 + r) * SCALE + sy) * WIDTH + (x + i) * SCALE) * 3;
            data.fill(0xe0, start, start + SCALE * 3);
          }
        }
      }
      x += hex.length / 2 + 1;
    }
  });
  return sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).png().toBuffer();
}
