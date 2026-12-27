// Runs against the emulator: npm run test:rules
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-minelens',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(() => env.cleanup());

const shot = { id: 'a1', file: '2026-07-17_23.52.29.png', takenAt: 1, width: 1920, height: 1201, x: -12.345 };
const bytes = (n) => Bytes.fromUint8Array(new Uint8Array(n));
const as = (uid) => env.authenticatedContext(uid).firestore();

test('the owner can create, edit and delete their shots', async () => {
  const ref = doc(as('ana'), 'users/ana/shots/a1');
  await assertSucceeds(setDoc(ref, { ...shot, thumb: bytes(20_000) }));
  await assertSucceeds(updateDoc(ref, { favorite: true, note: 'spawner', editedAt: 5 }));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(deleteDoc(ref));
});

test('nobody else can read or write them', async () => {
  await assertSucceeds(setDoc(doc(as('ana'), 'users/ana/shots/a1'), shot));
  for (const db of [as('eva'), env.unauthenticatedContext().firestore()]) {
    await assertFails(getDoc(doc(db, 'users/ana/shots/a1')));
    await assertFails(setDoc(doc(db, 'users/ana/shots/a1'), shot));
    await assertFails(getDoc(doc(db, 'users/ana/images/a1')));
  }
});

test('malformed or oversized data is refused', async () => {
  const ref = doc(as('ana'), 'users/ana/shots/a1');
  await assertFails(setDoc(ref, { ...shot, extra: 1 }));
  await assertFails(setDoc(ref, { ...shot, id: 'other' }));
  await assertFails(setDoc(ref, { ...shot, note: 'x'.repeat(2001) }));
  await assertFails(setDoc(ref, { ...shot, thumb: bytes(100_001) }));
  await assertSucceeds(setDoc(doc(as('ana'), 'users/ana/images/a1'), { data: bytes(900_000) }));
  await assertFails(setDoc(doc(as('ana'), 'users/ana/images/a1'), { data: bytes(900_001) }));
  await assertFails(setDoc(doc(as('ana'), 'users/ana/images/a1'), { data: 'text' }));
  await assertFails(setDoc(doc(as('ana'), 'users/ana/other/a1'), { a: 1 }));
});
