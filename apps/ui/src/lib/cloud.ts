import {
  type Album,
  type AlbumCloud,
  type Mark,
  type Present,
  type PublicShot,
  type SharedShot,
  type Shot,
  type ShotEdit,
  type World,
  type Write,
  albumChanges,
  cleanAlbum,
  describeWrites,
  doneWrites,
  dropWrites,
  fingerprint,
  fromAlbum,
  fromLink,
  hideWrites,
  leaveEverything,
  ownId,
  putWrites,
  removed,
  sharedId,
  sharing,
  withMark,
  worldIdOf,
} from '@minelens/core';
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
  Bytes,
  collection,
  connectFirestoreEmulator,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { protect as protectApp } from './app-check.ts';
import { FORGET } from './forget.ts';
import { forgetSent } from './send.ts';
import type { Source } from './source.ts';
import { Zip } from './zip.ts';

const app = initializeApp(firebaseConfig);
const native = Capacitor.isNativePlatform();

/** Before anything is asked of the cloud. See `app-check.ts`. */
export const protect = () => protectApp(app).catch(console.error);

export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: native ? undefined : browserPopupRedirectResolver,
});

// The cache keeps thumbnails on the device, so each one is only downloaded (and billed) once.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (import.meta.env.VITE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8089);
}

if (native) {
  // Back closes what is open, and leaves the app when nothing is.
  void import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : App.minimizeApp())),
  );
}

async function nativeCredential() {
  // The tests have nobody to choose an account on the phone, and the emulator believes what it is told.
  if (import.meta.env.VITE_EMULATORS) return JSON.stringify({ sub: 'phone', email: 'phone@example.com', email_verified: true });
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
  // Not waited for: a window that opens late is taken for an advertisement. Choosing an account takes longer.
  void protect();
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
  await forgetSent();
  localStorage.setItem(FORGET, '1');
  location.reload();
}

/** Everything we keep about somebody, in a file that is theirs to take elsewhere. `onProgress` goes from 0 to 1. */
export async function takeout(onProgress: (done: number) => void): Promise<Blob> {
  const user = auth.currentUser!;
  const all = async <T>(path: string) => (await getDocs(collection(db, path))).docs.map((d) => d.data() as T);
  const shots = (await all<CloudShot>(`users/${user.uid}/shots`)).filter((s) => !s.deleted);
  const worlds = (await all<World>(`users/${user.uid}/worlds`)).filter((w) => !w.deleted);
  const albums = (await Promise.all(worlds.map((w) => w.album && read<Album>(`albums/${w.album}`)))).filter((a) => a);
  const { displayName, email, photoURL, metadata } = user;
  const zip = new Zip();
  const about = {
    account: { name: displayName, email, photo: photoURL, created: metadata.creationTime, lastSignIn: metadata.lastSignInTime },
    worlds,
    albums,
    screenshots: shots.map(({ thumb: _, ...s }) => ({ ...s, image: `images/${s.id}.webp` })),
  };
  zip.add('minelens.json', new TextEncoder().encode(JSON.stringify(about, null, 2)));
  for (const [i, s] of shots.entries()) {
    const image = await read<{ data?: Bytes }>(`users/${user.uid}/images/${s.id}`);
    if (image?.data) zip.add(`images/${s.id}.webp`, image.data.toUint8Array());
    onProgress((i + 1) / shots.length);
  }
  return zip.finish();
}

/** Every picture and world in the cloud, then the account itself, then what this device remembers. */
export async function deleteAccount() {
  const user = auth.currentUser!;
  // Firebase only lets go of an account whose owner has just proved who they are.
  if (native) await reauthenticateWithCredential(user, GoogleAuthProvider.credential(await nativeCredential()));
  else await reauthenticateWithPopup(user, googleProvider());
  await leaveEverything(albumCloud(user.uid));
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
type CloudShared = SharedShot & { thumb?: Bytes; at?: unknown };

const toUrl = (bytes: Bytes) => URL.createObjectURL(new Blob([bytes.toUint8Array() as BlobPart], { type: 'image/webp' }));
const denied = (e: unknown) => (e as { code?: string }).code === 'permission-denied';

/** What the rules let us see at a path, if anything. */
async function read<T>(path: string): Promise<T | null> {
  try {
    return ((await getDoc(doc(db, path))).data() as T | undefined) ?? null;
  } catch (e) {
    if (denied(e)) return null;
    throw e;
  }
}

/** The same changes that the desktop app sends over REST. */
async function apply(writes: Write[]) {
  for (let i = 0; i < writes.length; i += 100) {
    const batch = writeBatch(db);
    for (const w of writes.slice(i, i + 100)) {
      const ref = doc(db, w.path);
      if ('delete' in w) {
        batch.delete(ref);
        continue;
      }
      const data: Record<string, unknown> = Object.fromEntries(
        Object.entries(w.data)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, v instanceof Uint8Array ? Bytes.fromUint8Array(v) : v]),
      );
      for (const [first, second] of w.mask ?? []) {
        // A field that is in the mask and has no value is to be emptied.
        if (second === undefined) data[first] ??= deleteField();
        else data[first] = { [second]: deleteField(), ...(data[first] as object) };
      }
      if (w.stamp) data.at = serverTimestamp();
      if (w.mask) batch.set(ref, data, { mergeFields: [...w.mask, ...(w.stamp ? [['at']] : [])].map((path) => new FieldPath(...path)) });
      else batch.set(ref, data);
    }
    await batch.commit();
  }
}

const withoutBlanks = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const saveWorld = (uid: string, w: World) => setDoc(doc(db, 'users', uid, 'worlds', w.id), withoutBlanks({ ...w, editedAt: Date.now() }));
const idsOf = async (path: string, by?: string) =>
  (await getDocs(by ? query(collection(db, path), where('by', '==', by)) : collection(db, path))).docs.map((d) => d.id);

const albumCloud = (uid: string): AlbumCloud => ({
  uid,
  apply,
  read,
  shotsIn: (album, by) => idsOf(`albums/${album}/shots`, by),
  marksIn: (album) => idsOf(`albums/${album}/done`),
  linksOf: (by) => idsOf('links', by),
  worlds: async () => (await getDocs(collection(db, 'users', uid, 'worlds'))).docs.map((d) => d.data() as World).filter((w) => !w.deleted),
  saveWorld: (w) => saveWorld(uid, w),
  async picture(s) {
    const image = await read<{ data?: Bytes }>(`users/${uid}/images/${s.id}`);
    if (!image?.data) throw new Error('La imagen no está en la nube.');
    return image.data.toUint8Array();
  },
});

/** A picture that somebody has made public. Nobody needs an account to see it. */
export async function publicShot(code: string): Promise<(PublicShot & { url: string }) | null> {
  await protect();
  const found = await read<Omit<PublicShot, 'data'> & { data: Bytes }>(`links/${code}`);
  return found && { ...fromLink({ ...found, data: new Uint8Array() }), url: toUrl(found.data) };
}

/** An album being listened to. */
interface Open {
  album?: Album;
  shots: CloudShared[];
  marks: Map<string, Mark>;
  marksFresh: boolean;
  /** Whether `shots` is what the server has, and not only what this device remembered. */
  fresh: boolean;
  stop: () => void;
}

export function cloudSource(uid: string): Source {
  const thumbs = new Map<string, string>();
  const images = new Map<string, string>();
  const shots = collection(db, 'users', uid, 'shots');
  const worlds = collection(db, 'users', uid, 'worlds');
  const io = albumCloud(uid);
  const open = new Map<string, Open>();
  let myWorlds: World[] = [];

  /** Each album I am in, with the world of mine that it is. Only one, or its pictures would be there twice. */
  function shared(): { world: World; here: Open; album: Album }[] {
    const found = new Map<string, { world: World; here: Open; album: Album }>();
    for (const world of myWorlds) {
      const here = open.get(world.album ?? '');
      if (here?.album && !found.has(here.album.id)) found.set(here.album.id, { world, here, album: here.album });
    }
    return [...found.values()];
  }
  const albumOf = (s: Shot) => (s.private ? undefined : open.get(myWorlds.find((w) => w.id === worldIdOf(s))?.album ?? ''));

  async function markDone(list: Shot[], done: boolean) {
    // Only what is already in an album can be marked there; the rest takes it along when it goes in.
    const writes = list.flatMap((s) => {
      const here = albumOf(s);
      const id = s.by ? s.id : sharedId(uid, s.id);
      return here?.album && here.shots.some((x) => x.id === id && !x.deleted) ? doneWrites(here.album.id, id, done, uid) : [];
    });
    await apply(writes);
    await editAll(list.filter((s) => !s.by).map((s): [Shot, ShotEdit] => [s, { done }]));
  }

  async function editAll(edits: [Shot, ShotEdit][]) {
    for (let i = 0; i < edits.length; i += 100) {
      const batch = writeBatch(db);
      for (const [s, edit] of edits.slice(i, i + 100)) {
        if (edit.deleted) {
          batch.set(doc(shots, s.id), removed(s.id, Date.now()));
          batch.delete(doc(db, 'users', uid, 'images', s.id));
          if (s.link) batch.delete(doc(db, 'links', s.link));
        } else {
          batch.update(doc(shots, s.id), { ...edit, editedAt: Date.now() });
        }
      }
      await batch.commit();
    }
  }

  return {
    ...sharing(io),
    subscribe(on) {
      let mine: CloudShot[] | undefined;
      let fresh = false;
      let timer = 0;
      const keepThumb = (s: { id: string; thumb?: Bytes }) => s.thumb && !thumbs.has(s.id) && thumbs.set(s.id, toUrl(s.thumb));

      function show() {
        if (!mine) return;
        const theirs = shared().flatMap(({ world, here, album }) =>
          here.shots
            .filter((s) => s.by !== uid && !s.deleted)
            .map(({ thumb: _, at: __, ...s }) => withMark(fromAlbum(s, album, world.id), here.marks.get(s.id), album)),
        );
        const own = mine.map(({ thumb: _, ...s }): Shot => {
          const here = albumOf(s);
          return here?.album ? withMark(s, here.marks.get(sharedId(uid, s.id)), here.album) : s;
        });
        on.shots([...own, ...theirs]);
        on.albums({ me: uid, albums: [...open.values()].flatMap((o) => (o.album ? [o.album] : [])) });
        clearTimeout(timer);
        timer = window.setTimeout(() => void contribute().catch((e) => denied(e) || on.error(String(e))), 1500);
      }

      /** Gives each album my pictures of its world as they are now. The desktop app does the same; whoever gets there first. */
      async function contribute() {
        if (!fresh || !mine || [...open.values()].some((o) => !o.fresh || !o.album)) return;
        const present = new Map<string, Present>();
        for (const [album, { shots }] of open) {
          for (const { by, thumb: _, at: __, ...s } of shots) if (by === uid && !s.deleted) present.set(ownId(s.id), { album, print: fingerprint(s) });
        }
        for (const { world, album } of shared()) if (album.owner === uid) await apply(describeWrites(album, world));
        // My own pictures keep what the album says about them, even if it ends.
        const marked = mine.flatMap((s): [Shot, ShotEdit][] => {
          const here = albumOf(s);
          // What this device remembers may be older than what the picture itself says.
          const mark = here?.marksFresh ? here.marks.get(sharedId(uid, s.id)) : undefined;
          return mark && mark.done !== Boolean(s.done) ? [[s, { done: mark.done }]] : [];
        });
        if (marked.length) return editAll(marked);
        const { put, drop } = albumChanges(mine, myWorlds, uid, present);
        await apply(drop.flatMap(({ id, album }) => [...dropWrites(id, album, uid), ...(mine!.some((s) => s.id === id) ? hideWrites(id, uid) : [])]));
        await apply(put.flatMap(({ shot, album }) => {
          const { thumb } = shot as CloudShot;
          return thumb ? putWrites(shot, album, uid, thumb.toUint8Array()) : [];
        }));
      }

      function listen(id: string) {
        const here: Open = { shots: [], marks: new Map(), marksFresh: false, fresh: false, stop: () => {} };
        open.set(id, here);
        const over = (e: unknown) => {
          here.stop();
          open.delete(id);
          // It has been closed, or I am no longer in it. The world and my pictures of it are still mine.
          if (denied(e)) for (const w of myWorlds) if (w.album === id) void saveWorld(uid, { ...w, album: undefined });
          show();
        };
        const stops = [
          onSnapshot(doc(db, 'albums', id), (d) => ((here.album = d.exists() ? cleanAlbum(d.data() as Album) : undefined), show()), over),
          onSnapshot(
            collection(db, 'albums', id, 'shots'),
            (snap) => {
              here.shots = snap.docs.map((d) => d.data({ serverTimestamps: 'none' }) as CloudShared);
              here.fresh ||= !snap.metadata.fromCache;
              here.shots.forEach(keepThumb);
              show();
            },
            over,
          ),
          onSnapshot(
            collection(db, 'albums', id, 'done'),
            (snap) => {
              here.marks = new Map(snap.docs.map((d) => [d.id, d.data() as Mark]));
              here.marksFresh ||= !snap.metadata.fromCache;
              show();
            },
            // An album from before there were marks is still an album.
            () => {},
          ),
        ];
        here.stop = () => stops.forEach((stop) => stop());
      }

      const stopWorlds = onSnapshot(
        worlds,
        (snap) => {
          myWorlds = snap.docs.map((d) => d.data() as World).filter((w) => !w.deleted);
          const wanted = new Set(myWorlds.flatMap((w) => (w.album ? [w.album] : [])));
          for (const [id, o] of open) if (!wanted.has(id)) (o.stop(), open.delete(id));
          for (const id of wanted) if (!open.has(id)) listen(id);
          on.worlds(myWorlds);
          show();
        },
        (e) => on.error(e.message),
      );
      const stopShots = onSnapshot(
        query(shots, orderBy('takenAt', 'desc')),
        (snap) => {
          mine = snap.docs.map((d) => d.data() as CloudShot).filter((s) => !s.deleted);
          fresh ||= !snap.metadata.fromCache;
          mine.forEach(keepThumb);
          show();
        },
        (e) => on.error(e.message),
      );
      return () => {
        clearTimeout(timer);
        stopWorlds();
        stopShots();
        for (const o of open.values()) o.stop();
        open.clear();
      };
    },
    thumb: (s) => thumbs.get(s.id) ?? '',
    async image(s) {
      const cached = images.get(s.id);
      if (cached) return cached;
      // Other people's large pictures stay with them.
      const image = await read<{ data?: Bytes }>(s.by ? `users/${s.by.id}/images/${ownId(s.id)}` : `users/${uid}/images/${s.id}`);
      if (!image?.data) throw new Error('La imagen no está en la nube.');
      const url = toUrl(image.data);
      images.set(s.id, url);
      return url;
    },
    edit: (s, edit) => editAll([[s, edit]]),
    markDone,
    editAll,
    saveWorld: (w) => saveWorld(uid, w),
  };
}
