// The desktop's REST client against the Auth and Firestore emulators, with the real rules: npm run test:rules
import assert from 'node:assert/strict';
import { before, test } from 'node:test';

const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST}`;
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const realFetch = globalThis.fetch;
globalThis.fetch = (url, init) =>
  realFetch(
    String(url)
      .replace('https://firestore.googleapis.com', FIRESTORE)
      .replace(/https:\/\/(identitytoolkit|securetoken)\.googleapis\.com/, `${AUTH}/$1.googleapis.com`)
      .replaceAll('minelens-f3d7d', process.env.GCLOUD_PROJECT),
    init && { ...init, body: init.body?.replaceAll('minelens-f3d7d', process.env.GCLOUD_PROJECT) },
  );

const { Cloud, SignedOutError, signInWithGoogle } = await import('../apps/desktop/src/cloud.ts');
const idToken = (sub) => JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true });

let ana;
let eva;
before(async () => {
  ana = await signInWithGoogle(idToken('ana'));
  eva = await signInWithGoogle(idToken('eva'));
});

const shot = { id: 'abc123', file: '2026-01-02_03.04.05.png', takenAt: 1767319445000, width: 1920, height: 1201, x: -12.345, y: 115, z: -67.8 };
const media = { thumb: Buffer.alloc(9000, 1), image: Buffer.alloc(300_000, 2) };

test('uploads, then adds what the AI saw without touching the edits made on the phone', async () => {
  const pc = new Cloud(ana);
  await pc.upload(shot, media);
  await pc.pushEdit(shot.id, { favorite: true, note: 'portal', editedAt: 100 });
  await pc.upload({ ...shot, caption: 'Un portal.', tags: { sky: { value: 'none', p: 0.9 } } });

  const other = new Cloud(ana);
  assert.deepEqual(await other.editsSince(0), [
    { id: shot.id, favorite: true, note: 'portal', editedAt: 100, x: shot.x, y: shot.y, z: shot.z },
  ]);
  assert.deepEqual(await other.editsSince(100), []);
});

test('worlds and corrections travel between computers', async () => {
  const pc = new Cloud(ana);
  await pc.pushWorld({ id: 'w1', name: 'pruebas', seed: '8633425267723862481', version: '26.4.1', editedAt: 150 });
  assert.deepEqual(await new Cloud(ana).worldsSince(0), [
    { id: 'w1', name: 'pruebas', seed: '8633425267723862481', version: '26.4.1', editedAt: 150 },
  ]);
  await pc.pushEdit(shot.id, { worldId: 'w1', structure: 'nether_portal', x: -12, y: 115, z: -68, editedAt: 160 });
  const [edit] = await pc.editsSince(100);
  assert.equal(edit.structure, 'nether_portal');
  assert.equal(edit.x, -12);
});

test('accounts cannot reach each other', async () => {
  assert.notEqual(ana.uid, eva.uid);
  await assert.rejects(new Cloud({ ...eva, uid: ana.uid }).upload(shot, media), /403/);
});

test('deleting removes the picture and leaves a mark for the other computers', async () => {
  const pc = new Cloud(ana);
  await pc.pushEdit(shot.id, { deleted: true, editedAt: 200 });
  const [edit] = await pc.editsSince(170);
  assert.equal(edit.deleted, true);
});

test('deleting the account leaves nothing in the cloud and signs every computer out', async () => {
  const session = await signInWithGoogle(idToken('ivo'));
  const pc = new Cloud(session);
  for (const id of ['s1', 's2']) await pc.upload({ ...shot, id }, media);
  await pc.pushWorld({ id: 'w1', name: 'pruebas', editedAt: 1 });
  await pc.deleteAccount();

  const admin = { headers: { authorization: 'Bearer owner' } };
  for (const what of ['shots', 'images', 'worlds']) {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/minelens-f3d7d/databases/(default)/documents/users/${session.uid}/${what}`, admin);
    assert.deepEqual(await res.json(), {}, what);
  }
  await assert.rejects(new Cloud(session).editsSince(0), SignedOutError);
  assert.equal((await new Cloud(ana).worldsSince(0)).length, 1);
});
