// Finds what a version of Minecraft has that our catalogues lack, and gives it a first entry: names, colours, dimension
// and where it is generated. How it looks, which is what the model needs to recognise it, still takes a person.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { STRUCTURE_TAGS, dataOf } from './worldgen.mjs';

const SRC = path.join(import.meta.dirname, '../../src');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const hex = (c) => c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** The commonest colour of a picture, and the one that stands out most from it. */
async function twoColours(file) {
  const { data } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const count = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const key = [data[i], data[i + 1], data[i + 2]].map((v) => v >> 3).join();
    const c = count.get(key) ?? { n: 0, sum: [0, 0, 0] };
    c.n++;
    for (let k = 0; k < 3; k++) c.sum[k] += data[i + k];
    count.set(key, c);
  }
  const colours = [...count.values()].map(({ n, sum }) => ({ n, c: sum.map((v) => v / n) })).sort((a, b) => b.n - a.n);
  if (!colours.length) return ['808080', '404040'];
  const [main] = colours;
  const apart = ({ n, c }) => Math.sqrt(n) * Math.hypot(...c.map((v, k) => v - main.c[k]));
  const other = colours.reduce((best, x) => (apart(x) > apart(best) ? x : best), main);
  return [hex(main.c), hex(other.c)];
}

/** What the game has of each kind. */
export function contents({ out, client }) {
  const lang = read(path.join(client, 'assets/minecraft/lang/en_us.json'));
  const ids = (pattern) => [...new Set(Object.keys(lang).flatMap((k) => pattern.exec(k)?.[1] ?? []))].sort();
  const data = dataOf(out);
  return {
    mobs: ids(/^item\.minecraft\.(\w+)_spawn_egg$/),
    ores: ids(/^block\.minecraft\.((?!deepslate_)\w+_ore)$/),
    biomes: data.list('worldgen/biome'),
    sets: data.list('worldgen/structure_set'),
  };
}

const title = (id) => id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** The longest beginning that the variants of a structure share: village_plains, village_desert → village. */
function commonName(ids) {
  let name = ids[0];
  while (!ids.every((id) => id === name || id.startsWith(`${name}_`))) name = name.slice(0, name.lastIndexOf('_'));
  return name;
}

/** Entries for everything that is neither in `base`, what a person had already gone over, nor written by hand since. */
export async function describe(version, { out, client, spanish }, base, byHand) {
  const now = contents({ out, client });
  const [es, en] = [read(spanish), read(path.join(client, 'assets/minecraft/lang/en_us.json'))];
  const texture = (p) => path.join(client, 'assets/minecraft/textures', p);
  const { json, tag } = dataOf(out);
  const fresh = (kind, known) => now[kind].filter((id) => !base[kind].includes(id) && !known.includes(id));
  const name = (key) => ({ es: es[key] ?? en[key], en: en[key] });

  const where = {};
  for (const [file, dimension] of [['overworld', 'overworld'], ['nether', 'the_nether']]) {
    for (const b of read(path.join(out, `reports/biome_parameters/minecraft/${file}.json`)).biomes) where[b.biome.replace('minecraft:', '')] = dimension;
  }
  const dimensionOf = (biomes) => {
    const all = new Set(biomes.map((b) => where[b] ?? 'the_end'));
    return all.size === 1 ? [...all][0] : 'any';
  };

  const finds = {};
  for (const id of fresh('mobs', byHand.finds)) {
    finds[id] = { kind: 'mob', group: 'land', dimension: 'any', name: name(`entity.minecraft.${id}`), colours: await twoColours(texture(`item/${id}_spawn_egg.png`)) };
  }
  for (const id of fresh('ores', byHand.finds)) {
    const { es: block, en: english } = name(`block.minecraft.${id}`);
    finds[id] = { kind: 'ore', group: 'ore', dimension: 'any', name: { es: block.replace(/^Mena de (.)/, (_, c) => c.toUpperCase()), en: english }, colours: await twoColours(texture(`block/${id}.png`)) };
  }

  const grass = await sharp(texture('colormap/grass.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const biomes = {};
  for (const id of fresh('biomes', byHand.biomes)) {
    const b = json(`worldgen/biome/${id}`);
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const warm = clamp(b.temperature);
    const wet = clamp(b.downfall) * warm;
    const at = (Math.floor((1 - wet) * 255) * grass.info.width + Math.floor((1 - warm) * 255)) * 3;
    const water = /ocean|river|lake/.test(id) && b.effects?.water_color;
    const own = water || b.effects?.grass_color;
    const colour = typeof own === 'number' ? own.toString(16).padStart(6, '0') : typeof own === 'string' ? own.replace('#', '') : hex([...grass.data.subarray(at, at + 3)]);
    const { es: spanishName, en: english } = name(`biome.minecraft.${id}`);
    biomes[id] = [colour, spanishName, english];
  }

  const structures = {};
  const added = [];
  const done = Object.values(STRUCTURE_TAGS).map(([set]) => set);
  for (const set of now.sets.filter((s) => !base.sets.includes(s) && !done.includes(s))) {
    const variants = json(`worldgen/structure_set/${set}`).structures.map((s) => s.structure.replace('minecraft:', ''));
    const id = commonName(variants) || set;
    const details = variants.map((v) => json(`worldgen/structure/${v}`));
    const places = details.flatMap(({ biomes: b }) =>
      [b].flat().flatMap((x) => (x.startsWith('#') ? tag(x.replace('#minecraft:', '')) : [x.replace('minecraft:', '')])),
    );
    // Underground, the biome seen from above says nothing.
    const surface = details.every((d) => d.step === 'surface_structures');
    added.push({ id, set, biomes: surface ? places : undefined });
    if (byHand.structures.includes(id)) continue;
    structures[id] = {
      name: { es: title(id), en: title(id) },
      dimension: dimensionOf(places),
      since: version,
      // A question mark on a stone block, until somebody draws it.
      icon: ['4d4956 0 0 16 16', '7d7888 1 1 14 14', 'f4f1ec 5 3 6 2', 'f4f1ec 10 4 2 4', 'f4f1ec 7 7 4 2', 'f4f1ec 7 8 2 2', 'f4f1ec 7 11 2 2'],
    };
  }
  return { finds, biomes, structures, added };
}

const literal = (o) => JSON.stringify(o, null, 2);
export function writeContent({ finds, biomes, structures }) {
  writeFileSync(
    path.join(SRC, 'new-content.ts'),
    `// Made by scripts/minecraft: what Minecraft has added and nobody has described by hand yet. Do not edit: once something
// has its own entry in the catalogues, it leaves this file by itself.
import type { FindInfo } from './finds.ts';
import type { StructureInfo } from './structures.ts';

export const NEW_FINDS = ${literal(finds)} satisfies Record<string, FindInfo>;

export const NEW_STRUCTURES = ${literal(structures)} satisfies Record<string, StructureInfo>;

export const NEW_BIOMES: Record<string, [colour: string, es: string, en: string]> = ${literal(biomes)};
`,
  );
}

const digest = (parts) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest('hex').slice(0, 24);
};

/** Short summaries of what our code depends on, to know when it changes. */
export function fingerprints({ out, client }) {
  const files = (dir) =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name))
      .sort();
  const worldgen = ['noise', 'density_function', 'noise_settings', 'structure_set'].flatMap((d) => files(path.join(out, 'data/minecraft/worldgen', d)));
  const debug = files(path.join(client, 'net/minecraft/client/gui/components/debug'));
  // What F3 writes: every piece of text in its classes that looks like a label.
  const labels = debug.flatMap((f) => readFileSync(f, 'latin1').match(/[\x20-\x7e]{4,}/g) ?? []).filter((s) => /^[A-Z][\w /-]*:? ?$|%[.\d]*[sdf]/.test(s));
  return {
    worldgen: digest(worldgen.flatMap((f) => [path.relative(out, f), readFileSync(f)])),
    font: digest([readFileSync(path.join(client, 'assets/minecraft/textures/font/ascii.png'))]),
    f3: digest([...new Set(labels)].sort()),
  };
}
