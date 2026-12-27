import type { Shot, ShotEdit, World } from '@minelens/core';
import { firebaseConfig } from '@minelens/core/firebase';
import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  deleteUser,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  type Bytes,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { FORGET } from './forget.ts';
import type { Source } from './source.ts';

const app = initializeApp(firebaseConfig);
const native = Capacitor.isNativePlatform();

export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: native ? undefined : browserPopupRedirectResolver,
});

// The cache keeps thumbnails on the device, so each one is only downloaded (and billed) once.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (import.meta.env.VITE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9098');
  connectFirestoreEmulator(db, '127.0.0.1', 8089);
}

if (native) {
  // Back closes what is open, and leaves the app when nothing is.
  void import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : App.minimizeApp())),
  );
}

async function nativeCredential() {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  const { credential } = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
  if (!credential?.idToken) throw new Error('Google no ha devuelto la credencial.');
  return credential.idToken;
}

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/** Signs in and returns Google's own token, which the desktop app needs to open its session. */
export async function signInWithGoogle(): Promise<string | null> {
  if (native) {
    const idToken = await nativeCredential();
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    return idToken;
  }
  const result = await signInWithPopup(auth, googleProvider());
  return GoogleAuthProvider.credentialFromResult(result)?.idToken ?? null;
}

export async function leave() {
  if (native) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    await FirebaseAuthentication.signOut();
  }
  await signOut(auth);
}

/** Signs out and leaves nothing behind on this device. The rest happens on the way back in, when nothing is in use. */
export async function forget() {
  await leave();
  localStorage.setItem(FORGET, '1');
  location.reload();
}

/** Every picture and world in the cloud, then the account itself, then what this device remembers. */
export async function deleteAccount() {
  const user = auth.currentUser!;
  // Firebase only lets go of an account whose owner has just proved who they are.
  if (native) await reauthenticateWithCredential(user, GoogleAuthProvider.credential(await nativeCredential()));
  else await reauthenticateWithPopup(user, googleProvider());
  for (const name of ['shots', 'worlds']) {
    for (;;) {
      const { docs } = await getDocs(query(collection(db, 'users', user.uid, name), limit(200)));
      if (!docs.length) break;
      const batch = writeBatch(db);
      for (const d of docs) {
        batch.delete(d.ref);
        if (name === 'shots') batch.delete(doc(db, 'users', user.uid, 'images', d.id));
      }
      await batch.commit();
    }
  }
  await deleteUser(user);
  await forget();
}

type CloudShot = Shot & { thumb?: Bytes };

const toUrl = (bytes: Bytes) => URL.createObjectURL(new Blob([bytes.toUint8Array() as BlobPart], { type: 'image/webp' }));

export function cloudSource(uid: string): Source {
  const thumbs = new Map<string, string>();
  const images = new Map<string, string>();
  const shots = collection(db, 'users', uid, 'shots');
  const worlds = collection(db, 'users', uid, 'worlds');

  return {
    subscribe(onShots, onWorlds, onError) {
      const stopWorlds = onSnapshot(
        worlds,
        (snap) => onWorlds(snap.docs.map((d) => d.data() as World).filter((w) => !w.deleted)),
        (e) => onError(e.message),
      );
      const stopShots = onSnapshot(
        query(shots, orderBy('takenAt', 'desc')),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as CloudShot).filter((s) => !s.deleted);
          for (const s of list) if (s.thumb && !thumbs.has(s.id)) thumbs.set(s.id, toUrl(s.thumb));
          onShots(list.map(({ thumb: _, ...s }) => s));
        },
        (e) => onError(e.message),
      );
      return () => {
        stopWorlds();
        stopShots();
      };
    },
    thumb: (s) => thumbs.get(s.id) ?? '',
    async image(s) {
      const cached = images.get(s.id);
      if (cached) return cached;
      const snap = await getDoc(doc(db, 'users', uid, 'images', s.id));
      const data = snap.data()?.data as Bytes | undefined;
      if (!data) throw new Error('La imagen no está en la nube.');
      const url = toUrl(data);
      images.set(s.id, url);
      return url;
    },
    async edit(s: Shot, edit: ShotEdit) {
      const batch = writeBatch(db);
      batch.update(doc(shots, s.id), { ...edit, editedAt: Date.now() });
      if (edit.deleted) batch.delete(doc(db, 'users', uid, 'images', s.id));
      await batch.commit();
    },
    saveWorld(w: World) {
      const fields = Object.fromEntries(Object.entries({ ...w, editedAt: Date.now() }).filter(([, v]) => v !== undefined));
      return setDoc(doc(worlds, w.id), fields);
    },
  };
}
