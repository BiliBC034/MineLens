import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Album,
  type SharedShot,
  type Shot,
  albumChanges,
  biomeColour,
  biomeName,
  codeIn,
  decisionLabel,
  findPlaces,
  findsOf,
  fingerprint,
  describeWrites,
  fromAlbum,
  inviteUrl,
  isPublicServer,
  isSight,
  mergeWorlds,
  newCode,
  sameWorld,
  sharedCopy,
  type World,
  withMark,
  worldIdFor,
} from '../src/index.ts';

const shot = (id: string, more: Partial<Shot> = {}): Shot => ({ id, file: 'a.png', takenAt: 1, width: 16, height: 9, worldId: 'w', ...more });
const album: Album = { id: 'A', name: 'x', owner: 'ana', members: { ana: 'Ana' }, code: 'c', editedAt: 1 };

test('an album gets my pictures of its world, and gives back those that leave it', () => {
  const worlds = [{ id: 'w', name: 'w', album: 'A', editedAt: 0 }, { id: 'v', name: 'v', editedAt: 0 }];
  const mine = [shot('new'), shot('same'), shot('edited', { note: 'b' }), shot('hidden', { private: true }), shot('moved', { worldId: 'v' }), shot('gone', { deleted: true })];
  const there = (s: Shot) => [s.id, { album: 'A', print: fingerprint(sharedCopy(s, 'me')) }] as const;
  const present = new Map([there(shot('same')), there(shot('edited', { note: 'a' })), there(shot('hidden')), there(shot('moved')), there(shot('gone'))]);
  const { put, drop } = albumChanges(mine, worlds, 'me', present);
  assert.deepEqual(put.map((p) => p.shot.id), ['new', 'edited']);
  assert.deepEqual(drop.map((d) => d.id), ['hidden', 'moved', 'gone']);
  assert.equal(albumChanges(mine, [], 'me', present).drop.length, 5);
});

test('others never get what only concerns me', () => {
  const copy = sharedCopy(shot('a', { world: 'mi.servidor', favorite: true, link: 'x', maybe: ['igloo'], editedAt: 3 }), 'me');
  for (const key of ['world', 'worldId', 'favorite', 'link', 'maybe', 'editedAt', 'private']) assert.ok(!(key in copy), key);
  assert.equal(fingerprint({ ...copy }), fingerprint(Object.fromEntries(Object.entries(copy).reverse()) as unknown as Shot));
});

test('a picture made to break the app does not', () => {
  const evil = {
    id: 'ana_1', by: 'ana', takenAt: 1e300, width: 'wide', height: -1, x: 'here', y: 1, z: 2, structure: 'constructor',
    tags: { constructor: { value: 'x', p: 1 }, scene: null, sky: { value: 'constructor', p: 1 }, structure: { value: '__proto__', p: 1 } },
    finds: [null, { value: 3 }, { value: 'toString', p: 1 }, { value: 'cow', p: 1 }], biome: 'constructor', note: { a: 1 }, worldId: 'other', by2: 1,
  } as unknown as SharedShot;
  const s = fromAlbum(evil, album, 'w');
  assert.doesNotThrow(() => new Date(s.takenAt).toISOString());
  assert.deepEqual([s.x, s.y, s.width, s.note, s.worldId, s.by?.name], [undefined, undefined, 1, undefined, 'w', 'Ana']);
  assert.deepEqual([findsOf(s), isSight(s.structure), Object.keys(s.tags!)], [['cow'], false, ['sky', 'structure']]);
  assert.equal(decisionLabel('sky', 'constructor', 'es'), 'constructor');
  assert.equal(biomeName('constructor', 'es'), 'constructor');
  assert.equal(biomeColour('constructor'), 0x808080);
  assert.deepEqual(findPlaces([s], []).map((p) => p.what), ['cow']);
});

test('invitations are read however they are pasted', () => {
  const code = newCode();
  assert.match(code, /^[\w-]{22}$/);
  assert.notEqual(code, newCode());
  for (const text of [code, ` ${inviteUrl('https://minelens.example', code)}\n`]) assert.equal(codeIn(text), code);
  for (const text of ['', 'hola', 'https://minelens.example/#/unirse', `${code}/../x`]) assert.equal(codeIn(text), null);
});

const world = (id: string, more: Partial<World> = {}): World => ({ id, name: 'play.example.org', editedAt: 1, ...more });

test('the same world written down twice is noticed, and different ones are left alone', () => {
  const [a, b] = [world('a', { seed: '42' }), world('b', { seed: '42' })];
  assert.ok(sameWorld(a, b));
  assert.ok(sameWorld(a, { ...b, name: 'Survival' }), 'the seed is enough');
  assert.ok(sameWorld({ ...a, seed: undefined }, { ...b, name: ' Play.Example.org:25565' }), 'so is the name when a seed is missing');
  assert.ok(!sameWorld(a, { ...b, seed: '43' }), 'not with another seed');
  assert.ok(!sameWorld({ ...a, album: 'x' }, { ...b, album: 'y' }), 'nor in two albums');
  assert.ok(!sameWorld(a, a) && !sameWorld(a, { ...b, deleted: true }));
  assert.ok(!sameWorld(world('a', { name: 'uno' }), world('b', { name: 'dos' })));
});

test('two worlds become the one that new pictures go to, with the best of both', () => {
  const server = worldIdFor('play.example.org');
  // What really happened: one made by joining an album, and another that the computer found by itself.
  const joined = world('joined', { seed: '42', version: '26.4.1', album: 'A' });
  const found = world(server, { version: '1.21.7' });
  const shots = [shot('1', { world: 'play.example.org', worldId: undefined }), shot('2', { worldId: 'joined' }), shot('3', { worldId: 'v' }), shot('theirs', { worldId: 'joined', by: { id: 'x', name: 'X' } })];
  for (const [a, b] of [[joined, found], [found, joined]]) {
    const { keep, drop, move } = mergeWorlds(a, b, shots);
    assert.deepEqual([keep.id, keep.seed, keep.version, keep.album], [server, '42', '1.21.7', 'A']);
    assert.deepEqual([drop.id, drop.deleted, drop.album], ['joined', true, undefined]);
    assert.deepEqual(move.map((s) => s.id), ['2']);
  }
  // Without a detected one, the album stays, and then the fuller.
  assert.equal(mergeWorlds(world('a'), world('b', { album: 'A' }), []).keep.id, 'b');
  assert.equal(mergeWorlds(world('a'), world('b'), [shot('1', { worldId: 'b' })]).keep.id, 'b');
});

test('only the address of a server for everybody gives a world its id', () => {
  for (const yes of ['play.example.org', 'mc.example.com:25566', '85.12.3.4']) assert.ok(isPublicServer(yes), yes);
  for (const no of ['Survival', 'New World', '192.168.1.20', '10.0.0.2:25565', '172.16.0.3', '127.0.0.1', 'pc.local', 'localhost', '']) assert.ok(!isPublicServer(no), no);
});

test('what an album says about a picture being done counts more than its owner', () => {
  const mark = (done: boolean) => ({ id: 'x', done, by: 'ana' });
  assert.deepEqual([withMark(shot('a'), mark(true), album).done, withMark(shot('a'), mark(true), album).doneBy], [true, 'Ana']);
  assert.equal(withMark(shot('a', { done: true }), mark(false), album).done, false);
  assert.equal(withMark(shot('a', { done: true }), undefined, album).done, true);
  assert.equal(withMark(shot('a'), { id: 'x', done: 'yes', by: 'nobody' } as never, album).done, false);
});

test('an album follows the name, seed and version of its owner’s world', () => {
  assert.deepEqual(describeWrites({ ...album, seed: '1' }, { id: 'w', name: 'x', seed: '1', editedAt: 0 }), []);
  assert.equal(describeWrites(album, { id: 'w', name: 'x', version: '1.20.1', editedAt: 0 }).length, 1);
});
