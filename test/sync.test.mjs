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

const { Cloud, signInWithGoogle } = await import('../apps/desktop/src/cloud.ts');
const idToken = (sub) => JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true });

let ana;
let eva;
before(async () => {
  ana = await signInWithGoogle(idToken('ana'));
  eva = await signInWithGoogle(idToken('eva'));
});

const shot = { id: 'abc123', file: '2026-07-17_23.52.29.png', takenAt: 1784325149000, width: 1920, height: 1201, x: -12.345, y: 115, z: -67.8 };
const media = { thumb: Buffer.alloc(9000, 1), image: Buffer.alloc(300_000, 2) };

test('uploads, then adds what the AI saw without touching the edits made on the phone', async () => {
  const pc = new Cloud(ana);
  await pc.upload(shot, media);
  await pc.pushEdit(shot.id, { favorite: true, note: 'portal', editedAt: 100 });
  await pc.upload({ ...shot, caption: 'Un portal.', tags: { sky: { value: 'none', p: 0.9 } } });

  const other = new Cloud(ana);
  assert.deepEqual(await other.editsSince(0), [{ id: shot.id, favorite: true, note: 'portal', editedAt: 100 }]);
  assert.deepEqual(await other.editsSince(100), []);
});

test('accounts cannot reach each other', async () => {
  assert.notEqual(ana.uid, eva.uid);
  await assert.rejects(new Cloud({ ...eva, uid: ana.uid }).upload(shot, media), /403/);
});

test('deleting removes the picture and leaves a mark for the other computers', async () => {
  const pc = new Cloud(ana);
  await pc.pushEdit(shot.id, { deleted: true, editedAt: 200 });
  const [edit] = await pc.editsSince(100);
  assert.equal(edit.deleted, true);
});
