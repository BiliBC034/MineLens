import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STRUCTURES,
  type Shot,
  type World,
  chunkbaseUrl,
  cleanEdit,
  findPlaces,
  guessLang,
  nearestCandidate,
  parseSeed,
  possibleStructures,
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

test('small things that would be annoying to get wrong', () => {
  assert.ok(!possibleStructures('overworld', '1.21.4').includes('abandoned_camp'));
  assert.ok(possibleStructures('the_nether').includes('nether_portal'));
  assert.equal(guessLang(['ca-ES', 'en']), 'es');
  assert.equal(guessLang(['fr-FR']), 'en');
  assert.deepEqual(cleanEdit({ note: 'x', path: '/etc' } as object), { note: 'x' });
  const url = chunkbaseUrl({ id: 'w', name: 'w', seed: '-1', version: '26.4.1', editedAt: 0 }, 'the_nether', 10.4, -3);
  assert.equal(url, 'https://www.chunkbase.com/apps/seed-map#seed=-1&platform=java_26_4&dimension=nether&x=10&z=-3&zoom=0.5');
  for (const [id, s] of Object.entries(STRUCTURES)) assert.ok(s.name.es && s.name.en && s.icon.length > 5, id);
});
