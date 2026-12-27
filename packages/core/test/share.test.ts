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
  fromAlbum,
  inviteUrl,
  isSight,
  newCode,
  sharedCopy,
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
