// Turns what the game's own data generator writes into the small tables that biomes.ts and seed.ts read.
//
//   java -DbundlerMainClass=net.minecraft.data.Main -jar server.jar --reports --server --output out   (for each version)
//   node packages/core/scripts/generate-worldgen.mjs 26.3=out-26.4.1 1.21=out-26.1.2
//
// Each table is named after the first version it is right for, newest first. Structures come from the newest.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const AXES = ['temperature', 'humidity', 'continentalness', 'erosion', 'weirdness'];
const range = (v) => (Array.isArray(v) ? v : [v, v]);

function overworld(dir) {
  const { biomes } = JSON.parse(readFileSync(path.join(dir, 'reports/biome_parameters/minecraft/overworld.json'), 'utf8'));
  // Seen from above, depth is 0: caves, and the copy of every surface biome one step further down, never win.
  const surface = biomes.filter((b) => range(b.parameters.depth)[0] === 0 && range(b.parameters.offset)[0] === 0);
  const bounds = AXES.map((a) => [...new Set(surface.flatMap((b) => range(b.parameters[a])))].sort((x, y) => x - y));
  const names = [...new Set(surface.map((b) => b.biome.replace('minecraft:', '')))].sort();
  const sizes = bounds.map((b) => b.length - 1);
  const cells = new Uint8Array(sizes.reduce((a, b) => a * b, 1)).fill(255);
  for (const b of surface) {
    const spans = AXES.map((a, i) => range(b.parameters[a]).map((v) => bounds[i].indexOf(v)));
    const id = names.indexOf(b.biome.replace('minecraft:', ''));
    const fill = (axis, index) => {
      if (axis === AXES.length) {
        if (cells[index] !== 255 && cells[index] !== id) throw new Error(`Dos biomas en la misma casilla: ${names[cells[index]]}, ${names[id]}`);
        cells[index] = id;
        return;
      }
      for (let i = spans[axis][0]; i < spans[axis][1]; i++) fill(axis + 1, index * sizes[axis] + i);
    };
    fill(0, 0);
  }
  if (cells.includes(255)) throw new Error('Hay casillas sin bioma.');

  // Runs of the same biome: count, id.
  const runs = [];
  for (let i = 0; i < cells.length; ) {
    let n = 1;
    while (n < 255 && cells[i + n] === cells[i]) n++;
    runs.push(n, cells[i]);
    i += n;
  }
  return { bounds, names, cells: Buffer.from(runs).toString('base64') };
}

function nether(dir) {
  const { biomes } = JSON.parse(readFileSync(path.join(dir, 'reports/biome_parameters/minecraft/nether.json'), 'utf8'));
  return biomes.map(({ biome, parameters: p }) => [biome.replace('minecraft:', ''), p.temperature, p.humidity, p.offset]);
}

/** Java's way of making a random source out of a name. */
const hash = (name) => {
  const h = createHash('md5').update(name).digest('hex');
  return `[0x${h.slice(0, 16)}n, 0x${h.slice(16)}n]`;
};

const versions = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [version, dir] = arg.split('=');
    return [version, { overworld: overworld(dir), nether: nether(dir) }];
  }),
);
const noises = ['temperature', 'vegetation', 'continentalness', 'erosion', 'ridge', 'offset'];
const octaves = Array.from({ length: 12 }, (_, i) => i - 11);
writeFileSync(
  path.join(import.meta.dirname, '../src/biome-tables.ts'),
  `// Made by scripts/generate-worldgen.mjs from the game's own reports. Do not edit by hand.

export interface BiomeTable {
  overworld: {
    /** Band limits of temperature, humidity, continentalness, erosion and weirdness. */
    bounds: number[][];
    names: string[];
    /** One biome per combination of bands: base64 of (count, index) pairs. */
    cells: string;
  };
  /** Name, temperature, humidity, offset. */
  nether: [string, number, number, number][];
}

/** By the first version each table is for, newest first. */
export const BIOME_TABLES: Record<string, BiomeTable> = ${JSON.stringify(versions, null, 1).replace(/\n\s+(?=[-\d"\]])/g, ' ')};

/** MD5 of the names the game seeds its noises with. */
export const NOISE_HASHES: Record<string, [bigint, bigint]> = {
${[...noises.map((n) => [n, hash(`minecraft:${n}`)]), ...octaves.map((o) => [`octave_${o}`, hash(`octave_${o}`)])].map(([k, v]) => `  '${k}': ${v},`).join('\n')}
};
`,
);

// Structures: our name, the game's set, and which of its has_structure tags say where it may start. No tags means that
// the biome seen from above does not decide it.
const STRUCTURES = {
  abandoned_camp: ['abandoned_camp', /^abandoned_camp_/],
  ancient_city: ['ancient_cities'],
  buried_treasure: ['buried_treasures', /^buried_treasure$/],
  desert_pyramid: ['desert_pyramids', /^desert_pyramid$/],
  end_city: ['end_cities', /^end_city$/],
  igloo: ['igloos', /^igloo$/],
  jungle_pyramid: ['jungle_temples', /^jungle_temple$/],
  mineshaft: ['mineshafts'],
  fortress: ['nether_complexes', /^nether_fortress$/],
  bastion_remnant: ['nether_complexes', /^bastion_remnant$/],
  nether_fossil: ['nether_fossils', /^nether_fossil$/],
  monument: ['ocean_monuments', /^ocean_monument$/],
  ocean_ruin: ['ocean_ruins', /^ocean_ruin_/],
  pillager_outpost: ['pillager_outposts', /^pillager_outpost$/],
  ruined_portal: ['ruined_portals'],
  shipwreck: ['shipwrecks', /^shipwreck/],
  swamp_hut: ['swamp_huts', /^swamp_hut$/],
  trail_ruins: ['trail_ruins', /^trail_ruins$/],
  trial_chambers: ['trial_chambers'],
  village: ['villages', /^village_/],
  mansion: ['woodland_mansions', /^woodland_mansion$/],
};
const newest = path.join(process.argv[2].split('=')[1], 'data/minecraft');
const json = (file) => JSON.parse(readFileSync(path.join(newest, `${file}.json`), 'utf8'));
const tag = (name) =>
  json(`tags/worldgen/biome/${name}`).values.flatMap((v) => {
    const id = typeof v === 'string' ? v : v.id;
    return id.startsWith('#') ? tag(id.replace('#minecraft:', '')) : [id.replace('minecraft:', '')];
  });
const tags = readdirSync(path.join(newest, 'tags/worldgen/biome/has_structure')).map((f) => f.replace('.json', ''));

const lines = Object.entries(STRUCTURES).map(([id, [set, where]]) => {
  const p = json(`worldgen/structure_set/${set}`).placement;
  const fields = [
    `spacing: ${p.spacing}`,
    `separation: ${p.separation}`,
    `salt: ${p.salt}`,
    p.spread_type === 'triangular' && 'triangular: true',
    p.frequency && `frequency: ${p.frequency}, reduction: '${p.frequency_reduction_method}'`,
    where && `biomes: [${[...new Set(tags.filter((t) => where.test(t)).flatMap((t) => tag(`has_structure/${t}`)))].sort().map((b) => `'${b}'`).join(', ')}]`,
  ];
  return `  ${id}: { ${fields.filter(Boolean).join(', ')} },`;
});
writeFileSync(
  path.join(import.meta.dirname, '../src/structure-sets.ts'),
  `// Made by scripts/generate-worldgen.mjs from the game's own data. Do not edit by hand.

export interface StructureSet {
  spacing: number;
  separation: number;
  salt: number;
  triangular?: boolean;
  frequency?: number;
  reduction?: 'legacy_type_1' | 'legacy_type_2' | 'legacy_type_3';
  /** Biomes it may start in, when that depends on the biome seen from above. */
  biomes?: string[];
}

/** Strongholds are not here: they follow rings, not a grid. */
export const STRUCTURE_SETS: Record<string, StructureSet> = {
${lines.join('\n')}
};
`,
);
