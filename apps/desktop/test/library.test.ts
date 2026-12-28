import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import { worldIdFor } from '@minelens/core';
import { type Entry, Library } from '../src/library.ts';
import { Worlds } from '../src/worlds.ts';

/** One that is kept in a folder of its own, which goes away with the test, once what was still to be written is written. */
function kept<T extends { flush(): void }>(t: TestContext, Kind: new (file: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minelens-test-'));
  const it = new Kind(path.join(dir, 'kept.json'));
  t.after(() => {
    it.flush();
    fs.rmSync(dir, { recursive: true });
  });
  return it;
}
const entry = (more: Partial<Entry> = {}): Entry => ({ id: 'a', file: 'a.png', takenAt: 1, width: 1, height: 1, path: 'a', stamp: 'a', ...more });

test('of two edits the newest wins, and what only this computer had is kept and sent back', (t) => {
  const library = kept(t, Library);
  library.put(entry());
  library.edit('a', { note: 'here', favorite: true });
  const mine = library.get('a')!.editedAt!;

  library.merge('a', { note: 'older' }, mine - 1);
  assert.equal(library.get('a')!.note, 'here');

  library.merge('a', { note: 'from the phone' }, mine + 1);
  assert.deepEqual([library.get('a')!.note, library.get('a')!.favorite, library.get('a')!.editPending], ['from the phone', true, true]);

  // Nothing of its own left to say: it is as the cloud has it.
  library.patch('a', { editPending: false });
  library.merge('a', { note: 'again', favorite: false }, Date.now() + 1000);
  assert.deepEqual([library.get('a')!.note, library.get('a')!.editPending], ['again', false]);
});

test('finding a server never takes back what a person did with that world', (t) => {
  const worlds = kept(t, Worlds);
  const id = worldIdFor('play.example.org');
  worlds.detect({ name: 'play.example.org', version: '1.21.7' });
  // It was joined to an album on the phone before this computer had ever signed in.
  worlds.merge({ id, name: 'Our server', seed: '42', album: 'A', editedAt: 5000 });
  assert.deepEqual([worlds.get(id)!.name, worlds.get(id)!.album, worlds.get(id)!.version], ['Our server', 'A', '1.21.7']);
  assert.equal(worlds.pending().length, 1, 'the version it found is worth telling');
  worlds.pushed(worlds.get(id)!);
  worlds.detect({ name: 'play.example.org', version: '26.1' });
  assert.deepEqual([worlds.get(id)!.version, worlds.pending().length], ['1.21.7', 0]);
});

test('signing out leaves the albums behind, but not the worlds', (t) => {
  const worlds = kept(t, Worlds);
  worlds.save({ id: 'a', name: 'Shared', album: 'A', editedAt: 0 });
  worlds.save({ id: 'b', name: 'Mine', editedAt: 0 });
  worlds.resetSync();
  assert.deepEqual(worlds.all().map((w) => [w.name, w.album]), [['Shared', undefined], ['Mine', undefined]]);
  // The same account again: the cloud says that it is still in the album.
  worlds.merge({ id: 'a', name: 'Shared', album: 'A', editedAt: 9 });
  assert.equal(worlds.get('a')!.album, 'A');
});
