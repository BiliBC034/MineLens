import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLYPHS } from '../src/font.ts';
import { parseF3, readF3 } from '../src/f3.ts';
import type { Pixels } from '../src/ocr.ts';

/** Draws lines the way the game does, over a noisy background, right- or left-aligned. */
function render(lines: string[], scale: number, colour: number | ((line: number, char: number, c: string) => number) = 0xe0, right = true, width = 1920, height = 1080): Pixels {
  const data = new Uint8Array(width * height * 3);
  let seed = 7;
  for (let i = 0; i < data.length; i++) data[i] = (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 200;
  const guiW = Math.ceil(width / scale);
  const measure = (t: string) => [...t].reduce((n, c) => n + (c === ' ' ? 4 : GLYPHS[c].length / 2 + 1), 0);
  lines.forEach((line, n) => {
    let x = right ? guiW - 2 - measure(line) : 2;
    const y = 2 + n * 9;
    for (const [n2, c] of [...line].entries()) {
      const ink = typeof colour === 'number' ? colour : colour(n, n2, c);
      if (c === ' ') {
        x += 4;
        continue;
      }
      const hex = GLYPHS[c];
      for (let i = 0; i < hex.length / 2; i++) {
        const col = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        for (let r = 0; r < 8; r++) {
          if (!((col >> r) & 1)) continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = (x + i) * scale + sx;
              const py = (y + r) * scale + sy;
              if (px < width && py < height) data.fill(ink, (py * width + px) * 3, (py * width + px) * 3 + 3);
            }
          }
        }
      }
      x += hex.length / 2 + 1;
    }
  });
  return { data, width, height, channels: 3 };
}

const F3_RIGHT = [
  'Minecraft 26.1.2 (fabric-loader-0.19.2-26.1.2/fabric)',
  'XYZ: -1234.056 / 87.00000 / -567.891',
  'Block: -1235 87 -568',
  'Facing: south (Towards positive Z) (2.2 / 56.4)',
  'minecraft:overworld FC: 0',
];

test('reads the darker grey that F3 had until 26.1, on the left', () => {
  const lines = ['Minecraft 1.20.1 (1.20.1/vanilla)', 'minecraft:overworld FC: 0', 'XYZ: 123.456 / 70.12345 / -654.321', 'Facing: north (Towards negative Z) (-155.5 / 19.9)', 'Biome: minecraft:warm_ocean'];
  assert.deepEqual(readF3(render(lines, 2, 0xdd, false)), {
    x: 123.456, y: 70.12345, z: -654.321, facing: 'north', yaw: -155.5, pitch: 19.9, dimension: 'overworld', biome: 'warm_ocean', gameVersion: '1.20.1',
  });
});

for (const scale of [1, 2, 3, 4, 5]) {
  test(`reads F3 at GUI scale ${scale}`, () => {
    assert.deepEqual(readF3(render(F3_RIGHT, scale)), {
      x: -1234.056,
      y: 87,
      z: -567.891,
      facing: 'south',
      yaw: 2.2,
      pitch: 56.4,
      dimension: 'overworld',
      gameVersion: '26.1.2',
    });
  });
}

test('reads the classic left-aligned layout with biome', () => {
  const info = readF3(
    render(['XYZ: 12.500 / 64.00000 / 7.300', 'minecraft:the_nether FC: 0', 'Biome: minecraft:crimson_forest'], 2, 0xe0, false),
  );
  assert.deepEqual(info, { x: 12.5, y: 64, z: 7.3, dimension: 'the_nether', biome: 'crimson_forest' });
});

test('reads the panels of 26.4, with three shades of grey in one line', () => {
  const lines = [
    '80 fps T: inf (fifo) @165Hz',
    '         XYZ: 1591.813 / 64.38731 / 100458.619',
    '      Facing: east (Towards positive X) (-56.7 / 13.5)',
    '   Dimension: minecraft:overworld',
    'Minecraft 26.4.1 (26.4.1/vanilla)',
  ];
  const shade = (line: number, char: number, c: string) =>
    line === 0 || line === 4 || char <= lines[line].indexOf(':') ? 0xe0 : '/()'.includes(c) ? 0xd0 : 0xff;
  assert.deepEqual(readF3(render(lines, 2, shade, false)), {
    x: 1591.813,
    y: 64.38731,
    z: 100458.619,
    facing: 'east',
    yaw: -56.7,
    pitch: 13.5,
    dimension: 'overworld',
    gameVersion: '26.4.1',
  });
});

test('reads white HUD text and falls back to the Block line', () => {
  assert.deepEqual(readF3(render(['Block: 10 -20 30'], 3, 0xff, false)), { x: 10, y: -20, z: 30 });
});

test('returns null when there are no coordinates', () => {
  assert.equal(readF3(render(['Saved screenshot as 2026-08-30_12.55.13.png'], 3, 0xff, false)), null);
  assert.equal(parseF3(['Minecraft 26.1.2']), null);
  const look = parseF3(['XYZ: 1.5 / 2.0 / 3.5', 'Facing: north (Towards negative Z) (-154.8 / 23.7)'])!;
  assert.deepEqual([look.facing, look.yaw, look.pitch], ['north', -154.8, 23.7]);
  const target = (...lines: string[]) => parseF3(['XYZ: 1.5 / 2.0 / 3.5', ...lines])?.target;
  assert.equal(target('Targeted Block: 1, 2, 3', 'minecraft:deepslate_diamond_ore', '#minecraft:mineable/pickaxe'), 'diamond_ore');
  assert.equal(target('Targeted Entity', 'minecraft:creeper'), 'creeper');
  assert.equal(target('minecraft:stone', 'Biome: minecraft:plains', 'minecraft:overworld FC: 0', '#minecraft:coal_ore'), undefined);
});
