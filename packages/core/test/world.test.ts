import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STRUCTURES,
  type Shot,
  type World,
  biomeMap,
  biomeName,
  checkSeed,
  chunkbaseUrl,
  cleanEdit,
  findPlaces,
  oldest,
  guessLang,
  nearestCandidate,
  parseSeed,
  possibleStructures,
  Explored,
  FINDS,
  type SightId,
  biomeOf,
  biomesSeen,
  glimpseOf,
  glimpses,
  findsOf,
  possibleFinds,
  sightSvg,
  structureOf,
  worldIdFor,
  worldIdOf,
} from '../src/index.ts';

const SEED = 8633425267723862481n;

test('places structures where the game does', () => {
  // Seen in the game itself, on 26.1.2 and 26.4.1, with this seed.
  const real: [string, number, number, number][] = [
    ['jungle_pyramid', -156, 371, 12],
    ['desert_pyramid', -823, 2122, 18],
    ['igloo', -678, 5441, 7],
    ['mansion', 756, 1772, 5],
    ['monument', 767, 1147, 21],
    ['shipwreck', -1886, 5692, 11],
    ['end_city', 1314, 385, 23],
    ['swamp_hut', -1722, -1943, 14],
    ['ruined_portal', 1627, 100555, 5],
    ['abandoned_camp', 1591, 100458, 21],
    ['bastion_remnant', -840, -1009, 29],
    ['fortress', -933, -1230, 6],
  ];
  for (const [id, x, z, distance] of real) {
    const match = nearestCandidate(id, SEED, x, z);
    assert.ok(match && Math.abs(match.distance - distance) <= 1, `${id}: ${match?.distance}`);
  }
  assert.equal(nearestCandidate('bastion_remnant', SEED, -933, -1230), null);
  assert.equal(nearestCandidate('stronghold', SEED, 0, 0), null);
});

test('knows the biomes of a seed, in every dimension', () => {
  // Read from the chunks that the game itself saved, on 26.1.2 and 26.4.1.
  const real: [string, string, number, number, string][] = [
    ['26.1.2', 'the_nether', -212, -1280, 'nether_wastes'],
    ['26.1.2', 'overworld', -1244, 5760, 'plains'],
    ['26.1.2', 'overworld', -832, -932, 'deep_ocean'],
    ['26.1.2', 'the_end', 1168, 432, 'small_end_islands'],
    ['26.1.2', 'the_nether', -660, -1272, 'warped_forest'],
    ['26.1.2', 'overworld', -1552, 1464, 'badlands'],
    ['26.1.2', 'the_end', 304, 180, 'the_end'],
    ['26.1.2', 'overworld', -1720, -1752, 'swamp'],
    ['26.1.2', 'the_nether', -832, -1148, 'crimson_forest'],
    ['26.1.2', 'overworld', -1664, 2852, 'desert'],
    ['26.1.2', 'overworld', 688, 1924, 'sparse_jungle'],
    ['26.1.2', 'overworld', -1312, 5152, 'cold_ocean'],
    ['26.1.2', 'overworld', -1248, 1524, 'eroded_badlands'],
    ['26.1.2', 'overworld', -1244, 6088, 'taiga'],
    ['26.1.2', 'overworld', -1424, 5276, 'deep_cold_ocean'],
    ['26.1.2', 'overworld', -904, -5060, 'river'],
    ['26.1.2', 'overworld', -1336, 5960, 'forest'],
    ['26.1.2', 'overworld', 832, 996, 'lukewarm_ocean'],
    ['26.1.2', 'the_end', 1392, 460, 'end_midlands'],
    ['26.1.2', 'overworld', -724, 5440, 'snowy_taiga'],
    ['26.1.2', 'overworld', -812, 5556, 'snowy_plains'],
    ['26.1.2', 'overworld', -1044, -5268, 'warm_ocean'],
    ['26.1.2', 'the_end', 1356, 396, 'end_highlands'],
    ['26.1.2', 'overworld', -1480, -9496, 'snowy_beach'],
    ['26.1.2', 'overworld', -1544, -9496, 'frozen_ocean'],
    ['26.1.2', 'overworld', -1552, -9440, 'stony_shore'],
    ['26.1.2', 'the_end', 1288, 444, 'end_barrens'],
    ['26.1.2', 'overworld', 804, 776, 'deep_lukewarm_ocean'],
    ['26.1.2', 'overworld', 240, -264, 'birch_forest'],
    ['26.1.2', 'overworld', -984, -3664, 'dark_forest'],
    ['26.1.2', 'overworld', -1560, -9240, 'ice_spikes'],
    ['26.1.2', 'overworld', -204, 488, 'bamboo_jungle'],
    ['26.1.2', 'overworld', -1980, 5508, 'ocean'],
    ['26.1.2', 'overworld', 292, 876, 'savanna'],
    ['26.1.2', 'overworld', -980, -3576, 'pale_garden'],
    ['26.1.2', 'overworld', -1400, 1628, 'wooded_badlands'],
    ['26.1.2', 'overworld', -904, -4936, 'beach'],
    ['26.1.2', 'overworld', 728, 1968, 'windswept_savanna'],
    ['26.1.2', 'overworld', -64, 524, 'jungle'],
    ['26.1.2', 'overworld', -1032, 6144, 'old_growth_spruce_taiga'],
    ['26.1.2', 'overworld', -1596, -9212, 'snowy_slopes'],
    ['26.1.2', 'overworld', -856, -3620, 'meadow'],
    ['26.1.2', 'overworld', -1844, -1724, 'windswept_hills'],
    ['26.1.2', 'overworld', -672, -836, 'mushroom_fields'],
    ['26.1.2', 'the_nether', -1208, -1068, 'basalt_deltas'],
    ['26.1.2', 'the_nether', -1024, -1460, 'soul_sand_valley'],
    ['26.1.2', 'overworld', -668, 5340, 'frozen_river'],
    ['26.1.2', 'overworld', -344, 488, 'mangrove_swamp'],
    ['26.4.1', 'overworld', 1640, 100600, 'savanna'],
    ['26.4.1', 'overworld', 1816, 100584, 'plains'],
    ['26.4.1', 'overworld', 1704, 100600, 'river'],
    ['26.4.1', 'overworld', 1832, 100680, 'forest'],
    ['26.4.1', 'overworld', 1544, 100360, 'lukewarm_ocean'],
    ['26.4.1', 'overworld', 1592, 100392, 'beach'],
  ];
  for (const [version, dimension, x, z, biome] of real) {
    const map = biomeMap(SEED, dimension, version)!;
    assert.equal(map.names[map.at(x, z)], biome, `${version} ${dimension} ${x} ${z}`);
  }
  // What came with each version is not there before it.
  const has = (version: string, biome: string) => biomeMap(SEED, 'overworld', version)!.names.includes(biome);
  assert.deepEqual(['1.18.2', '1.19.4', '1.20.1', '1.21.1', '1.21.4'].map((v) => ['mangrove_swamp', 'cherry_grove', 'pale_garden'].filter((b) => has(v, b)).length), [0, 1, 2, 2, 3]);
  assert.equal(oldest(['26.4.1', undefined, '1.20.1', '1.21.7']), '1.20.1');
  assert.equal(oldest([undefined]), undefined);
  assert.equal(biomeMap(SEED, 'overworld', '1.12.2'), null);
  assert.equal(biomeMap(SEED, 'twilight_forest', '26.4.1'), null);
});

test('a structure needs a biome where the game puts it', () => {
  const world: World = { id: 'w', name: 'w', seed: String(SEED), version: '26.1.2', editedAt: 0 };
  // The grid leaves room for an igloo right here, but this is a jungle.
  assert.ok(nearestCandidate('igloo', SEED, -156, 371));
  assert.equal(checkSeed('igloo', world, 'overworld', -156, 371), null);
  assert.ok(checkSeed('jungle_pyramid', world, 'overworld', -156, 371));
});

test('understands seeds the way the game does', () => {
  assert.equal(parseSeed(' -4530634556500121041 '), -4530634556500121041n);
  assert.equal(parseSeed('hola'), 3208380n);
  assert.equal(parseSeed('99999999999999999999'), BigInt('99999999999999999999'.split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 0)));
  assert.equal(parseSeed('  '), null);
});

const shot = (id: string, more: Partial<Shot>): Shot => ({ id, file: `${id}.png`, takenAt: 0, width: 1, height: 1, ...more });
const seen = (value: string) => ({ tags: { structure: { value, p: 0.8 } } });

test('what the user says wins over the model', () => {
  assert.equal(structureOf(shot('a', seen('igloo'))), 'igloo');
  assert.equal(structureOf(shot('a', { ...seen('igloo'), structure: 'village' })), 'village');
  assert.equal(structureOf(shot('a', { ...seen('igloo'), structure: 'none' })), undefined);
  const model = { target: 'diamond_ore', finds: [{ value: 'cow', p: 0.9 }, { value: 'diamond_ore', p: 0.6 }, { value: 'unicorn', p: 1 }] };
  assert.deepEqual(findsOf(shot('a', model)), ['diamond_ore', 'cow']);
  assert.deepEqual(findsOf(shot('a', { ...model, found: ['pig'] })), ['pig']);
  assert.deepEqual(findsOf(shot('a', { ...model, found: [] })), []);
  const world: World = { id: 'w', name: 'w', seed: String(SEED), version: '26.1.2', editedAt: 0 };
  const here = { x: -667.4, y: 63, z: 5340.2, dimension: 'overworld' };
  assert.equal(biomeOf(shot('a', here), world), 'frozen_river');
  assert.equal(biomeOf(shot('a', { ...here, biome: 'desert' }), world), 'desert');
  assert.equal(biomeOf(shot('a', { ...here, biome: '' }), world), 'frozen_river');
  assert.equal(biomeOf(shot('a', here)), undefined);
  assert.equal(worldIdOf(shot('a', { world: 'pruebas' })), worldIdFor('pruebas'));
  assert.equal(worldIdOf(shot('a', { world: 'pruebas', worldId: 'mine' })), 'mine');
  assert.equal(worldIdOf(shot('a', { world: 'pruebas', worldId: '' })), undefined);
});

test('several pictures of one structure are one place, pinned where the seed puts it', () => {
  const world: World = { id: 'w', name: 'w', seed: String(SEED), editedAt: 0 };
  const at = (x: number, z: number) => ({ worldId: 'w', dimension: 'overworld', x, y: 65, z });
  const places = findPlaces(
    [
      shot('near', { ...seen('swamp_hut'), ...at(-1722, -1943), takenAt: 1 }),
      shot('far', { ...seen('swamp_hut'), ...at(-1704, -1937), takenAt: 2 }),
      shot('elsewhere', { ...seen('swamp_hut'), ...at(9000, 9000), takenAt: 3 }),
      shot('other world', { ...seen('swamp_hut'), ...at(-1722, -1943), worldId: 'v', takenAt: 4 }),
      shot('no coordinates', { ...seen('igloo'), worldId: 'w' }),
      shot('nothing', at(0, 0)),
    ],
    [world],
  );
  assert.deepEqual(places.map((p) => p.shots.map((s) => s.id)), [['other world'], ['elsewhere'], ['far', 'near'], ['no coordinates']]);
  const hut = places[2];
  assert.ok(hut.seed && hut.x === hut.seed.x && hut.z === hut.seed.z);
  assert.equal(places[1].seed, null);
  assert.equal(places[0].seed, undefined);
});

test('a picture shows the ground ahead of the player, with all its biomes', () => {
  const at = { x: 0, y: 70, z: 0, dimension: 'overworld', width: 1920, height: 1080 };
  const north = glimpseOf(shot('a', { ...at, yaw: 180, pitch: 0 }))!;
  assert.ok(glimpses(north, 0, -200) && glimpses(north, 100, -150) && glimpses(north, 0, 30));
  assert.ok(!glimpses(north, 0, 200) && !glimpses(north, 200, -20) && !glimpses(north, 0, -400));
  const west = glimpseOf(shot('a', { ...at, facing: 'west' }))!;
  assert.ok(glimpses(west, -200, 0) && !glimpses(west, 200, 0));
  // Straight down from high up, and in a cave, only what is close.
  assert.ok(glimpseOf(shot('a', { ...at, y: 160, yaw: 0, pitch: 90 }))!.far < 80);
  assert.equal(glimpseOf(shot('a', { ...at, y: -40, yaw: 0 }))!.far, 0);
  assert.equal(glimpseOf(shot('a', { ...at, yaw: 0, tags: { sky: { value: 'none', p: 1 } } }))!.far, 0);
  assert.equal(glimpseOf(shot('a', {})), null);

  const world: World = { id: 'w', name: 'w', seed: String(SEED), version: '26.4.1', editedAt: 0 };
  const seen = biomesSeen(shot('a', { ...at, x: 1648, y: 102, z: 100586, yaw: 146, pitch: 53 }), world);
  assert.ok(seen.includes('savanna') && seen.includes('plains'), String(seen));
  assert.deepEqual(biomesSeen(shot('a', at)), []);

  // Seeing a bit of a biome uncovers all of that patch, but not another patch of the same biome, nor its neighbours.
  const map = biomeMap(SEED, 'overworld', '26.4.1')!;
  const savanna = map.names.indexOf('savanna');
  const found = Explored.from([{ x: 1640, z: 100600, near: 12, far: 0, angle: 0, half: 0 }], map);
  assert.equal(found.size, 1);
  assert.ok(found.has(1640, 100600, savanna) && found.has(1545, 100458, savanna));
  assert.ok(!found.has(1816, 100584, map.names.indexOf('plains')));
});

test('one picture can pin several things', () => {
  const at = (x: number, z: number) => ({ dimension: 'overworld', x, y: -50, z });
  const places = findPlaces(
    [
      shot('a', { ...seen('mineshaft'), ...at(0, 0), found: ['spawner', 'cave_spider'], takenAt: 2 }),
      shot('b', { ...at(10, 5), found: ['spawner'], takenAt: 1 }),
      shot('c', { ...at(40, 0), found: ['spawner'] }),
    ],
    [],
  );
  assert.deepEqual(places.map((p) => [p.what, p.shots.length]), [['mineshaft', 1], ['spawner', 2], ['cave_spider', 1], ['spawner', 1]]);
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
});

test('small things that would be annoying to get wrong', () => {
  assert.ok(!possibleStructures('overworld', '1.21.4').includes('abandoned_camp'));
  assert.ok(possibleStructures('the_nether').includes('nether_portal'));
  assert.equal(guessLang(['ca-ES', 'en']), 'es');
  assert.equal(guessLang(['fr-FR']), 'en');
  assert.deepEqual(cleanEdit({ note: 'x', path: '/etc' } as object), { note: 'x' });
  const url = chunkbaseUrl({ id: 'w', name: 'w', seed: '-1', version: '26.4.1', editedAt: 0 }, 'the_nether', 10.4, -3);
  assert.equal(url, 'https://www.chunkbase.com/apps/seed-map#seed=-1&platform=java_26_4&dimension=nether&x=10&z=-3&zoom=0.5');
  for (const d of ['overworld', 'the_nether', 'the_end']) for (const b of biomeMap(1n, d, '26.4.1')!.names) assert.notEqual(biomeName(b, 'es'), b);
  // One letter per option, and the model mixes up capitals and small letters.
  for (const group of ['block', 'ore', 'land', 'water', 'people', 'monster'] as const) for (const d of ['overworld', 'the_nether', 'the_end', undefined]) assert.ok(possibleFinds(group, d).length <= 25, group);
  assert.ok(Object.values(FINDS).filter((f) => f.kind === 'mob').length >= 89);
  for (const id of [...Object.keys(STRUCTURES), ...Object.keys(FINDS)]) assert.match(sightSvg(id as SightId), /^<svg.*<rect.*<\/svg>$/);
  for (const [id, s] of Object.entries(STRUCTURES)) assert.ok(s.name.es && s.name.en && s.icon.length > 5, id);
});
