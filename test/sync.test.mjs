// The desktop's REST client against the Auth and Firestore emulators, with the real rules: npm run test:rules
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
const { Albums } = await import('../apps/desktop/src/albums.ts');
const { Library } = await import('../apps/desktop/src/library.ts');
const { Worlds } = await import('../apps/desktop/src/worlds.ts');
const { codeIn, inviteUrl, leaveEverything, sharing, worldIdFor } = await import('../packages/core/src/index.ts');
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
  assert.deepEqual(edit, { id: shot.id, deleted: true, editedAt: 200 });
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/minelens-f3d7d/databases/(default)/documents/users/${ana.uid}/shots/${shot.id}`, { headers: { authorization: 'Bearer owner' } });
  assert.ok(!/portal|-12|thumb/.test(JSON.stringify((await res.json()).fields)));
});

/** Somebody's computer, without a window: a library, its worlds, and the albums they are in. */
function computer(session) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minelens-sync-'));
  const cloud = new Cloud(session);
  const library = new Library(path.join(dir, 'library.json'));
  const worlds = new Worlds(path.join(dir, 'worlds.json'));
  const thumb = (id) => path.join(dir, `${id}.webp`);
  const albums = new Albums(path.join(dir, 'albums.json'), { library, worlds, thumb });
  const io = {
    uid: session.uid,
    apply: (w) => cloud.apply(w),
    read: (p) => cloud.read(p),
    shotsIn: (a, by) => cloud.shotsIn(a, by),
    marksIn: (a) => cloud.marksIn(a),
    linksOf: (uid) => cloud.linksOf(uid),
    worlds: async () => worlds.all(),
    saveWorld: async (w) => worlds.save(w),
    picture: async () => media.image,
  };
  return {
    uid: session.uid,
    cloud,
    library,
    worlds,
    albums,
    io,
    share: sharing(io),
    async take(id, more = {}) {
      const entry = { ...shot, id, takenAt: 1, path: id, stamp: id, worldId: 'server', uploaded: 'full', ...more };
      fs.writeFileSync(thumb(id), media.thumb);
      await cloud.upload({ ...shot, id }, media);
      library.put(entry);
    },
    sync: () => albums.sync(cloud),
    seen: () => albums.shots().map((s) => `${s.by.name}:${s.id.split('_')[1].replace(/^0+/, '')}`).sort(),
  };
}
const id = (n) => String(n).padStart(20, '0');
/** Counts what a client writes from now on. */
function t(cloud) {
  let n = 0;
  const { apply } = cloud;
  cloud.apply = (w) => ((n += w.length), apply.call(cloud, w));
  return () => n;
}

test('several people fill one album, each with their own pictures', async () => {
  const [a, b, c] = await Promise.all(['alba', 'bru', 'carla'].map(async (name) => computer(await signInWithGoogle(idToken(name)))));
  a.worlds.save({ id: 'server', name: 'Survival', seed: '42', version: '26.4.1' });
  b.worlds.save({ id: 'server', name: 'el server de Alba' });
  await a.take(id(1), { note: 'aquí hay un spawner' });
  await a.take(id(2), { private: true });
  await b.take(id(3));
  await b.take(id(4), { worldId: 'otro' });

  await a.share.shareWorld(a.worlds.get('server'), 'Alba');
  await a.sync();
  const [album] = a.albums.all();
  assert.deepEqual([album.name, album.members], ['Survival', { [a.uid]: 'Alba' }]);

  // Nobody gets in, nor sees anything, without the invitation.
  await b.share.joinWorld('A'.repeat(22), 'Bru').then(() => assert.fail(), (e) => assert.equal(e.message, 'invite'));
  assert.equal(await b.cloud.read(`albums/${album.id}`), null);
  await assert.rejects(b.cloud.shotsIn(album.id), /403/);
  assert.equal(await b.cloud.read(`users/${a.uid}/images/${id(1)}`), null);
  await assert.rejects(b.cloud.apply([{ path: `albums/${album.id}`, data: { members: { [b.uid]: 'Bru' }, proof: 'x' }, mask: [['members', b.uid], ['proof']] }]), /403/);

  const code = codeIn(inviteUrl('https://example.com', album.code));
  assert.deepEqual([(await b.share.invitation(code)).name, (await b.share.invitation(code)).from], ['Survival', 'Alba']);
  await b.share.joinWorld(code, 'Bru', 'server');
  assert.deepEqual([b.worlds.get('server').name, b.worlds.get('server').seed], ['el server de Alba', '42']);
  await b.sync();
  await a.sync();
  assert.deepEqual([a.seen(), b.seen()], [['Bru:3'], ['Alba:1']]);
  const [hers] = b.albums.shots();
  assert.deepEqual([hers.worldId, hers.note, hers.by.id], ['server', 'aquí hay un spawner', a.uid]);

  // The large picture is read where its owner keeps it; the private one and those of other worlds are out of reach.
  assert.equal((await b.albums.picture(hers.id, b.cloud)).length, media.image.length);
  assert.equal(await b.cloud.read(`users/${a.uid}/images/${id(2)}`), null);
  assert.equal(await a.cloud.read(`users/${b.uid}/images/${id(4)}`), null);
  assert.equal(await b.cloud.read(`users/${a.uid}/shots/${id(1)}`), null);

  // Changes and withdrawals arrive; nothing is written again when nothing has changed.
  a.library.edit(id(1), { structure: 'mineshaft', found: ['spawner'] });
  await a.take(id(5));
  await a.sync();
  await b.sync();
  assert.deepEqual([b.seen(), b.albums.shots().find((s) => s.id.endsWith(id(1))).structure], [['Alba:1', 'Alba:5'], 'mineshaft']);
  const writes = t(a.cloud);
  await a.sync();
  assert.equal(writes(), 0);
  a.library.edit(id(5), { private: true });
  await a.sync();
  await b.sync();
  assert.deepEqual(b.seen(), ['Alba:1']);
  assert.equal(await b.cloud.read(`users/${a.uid}/images/${id(5)}`), null);

  // Nobody can pass for somebody else, nor touch what is not theirs, nor put anyone out.
  await assert.rejects(b.cloud.apply([{ path: `albums/${album.id}/shots/${a.uid}_${id(9)}`, data: { ...shot, id: `${a.uid}_${id(9)}`, by: a.uid }, stamp: true }]), /403/);
  await assert.rejects(b.cloud.apply([{ path: `albums/${album.id}/shots/${a.uid}_${id(1)}`, delete: true }]), /403/);
  await assert.rejects(b.cloud.apply([{ path: `albums/${album.id}`, data: {}, mask: [['members', a.uid]] }]), /403/);
  await assert.rejects(b.cloud.apply([{ path: `albums/${album.id}`, data: { owner: b.uid }, mask: [['owner']] }]), /403/);

  // A new invitation cancels the old one.
  await a.share.renewInvite(album);
  assert.equal(await c.share.invitation(code), null);
  await a.sync();
  await c.share.joinWorld(a.albums.all()[0].code, 'Carla');
  await c.sync();
  assert.deepEqual([c.seen(), c.worlds.all().map((w) => w.name)], [['Alba:1', 'Bru:3'], ['Survival']]);

  // The owner puts somebody out: their pictures go, and their computer finds out by itself.
  await a.share.leaveWorld(a.albums.all()[0], b.uid);
  for (const x of [a, b, c]) await x.sync();
  assert.deepEqual([a.seen(), b.seen(), c.seen()], [[], [], ['Alba:1']]);
  assert.deepEqual([b.worlds.get('server').album, b.albums.all(), b.library.get(id(3)).shared], [undefined, [], undefined]);
  await b.sync();
  assert.equal(await a.cloud.read(`users/${b.uid}/images/${id(3)}`), null);

  // One leaves, and then the album ends.
  await c.share.leaveWorld(c.albums.all()[0]);
  await a.sync();
  assert.deepEqual(Object.values(a.albums.all()[0].members), ['Alba']);
  await a.share.closeWorld(a.albums.all()[0]);
  await a.sync();
  assert.deepEqual([a.albums.all(), a.worlds.get('server').album, a.library.all().length], [[], undefined, 3]);
});

test('either of two people can say that a picture is done, whoever took it', async () => {
  const [a, b] = await Promise.all(['gala', 'hugo'].map(async (name) => computer(await signInWithGoogle(idToken(name)))));
  a.worlds.save({ id: 'server', name: 'play.example.org' });
  await a.take(id(1), { structure: 'igloo' });
  await a.share.shareWorld(a.worlds.get('server'), 'Gala');
  await a.sync();
  await b.share.joinWorld(a.albums.all()[0].code, 'Hugo');
  await b.sync();

  const theirs = () => b.albums.shots()[0];
  const mine = () => a.albums.marked(a.library.get(id(1)), a.uid);
  assert.ok(!theirs().done);
  await b.albums.mark([theirs()], true, b.cloud);
  assert.deepEqual([theirs().done, theirs().doneBy], [true, 'Hugo']);
  await a.sync();
  assert.deepEqual([mine().done, mine().doneBy, a.library.get(id(1)).done], [true, 'Hugo', true]);

  await a.albums.mark([mine()], false, a.cloud);
  await a.sync();
  await b.sync();
  assert.deepEqual([mine().done, theirs().done], [false, false]);

  // In somebody else's name, or about a picture that is not there, it cannot be done.
  const album = a.albums.all()[0].id;
  const mark = (more) => [{ path: `albums/${album}/done/${a.uid}_${id(1)}`, data: { id: `${a.uid}_${id(1)}`, done: true, by: b.uid, ...more }, stamp: true }];
  await assert.rejects(b.cloud.apply(mark({ by: a.uid })), /403/);
  await assert.rejects(b.cloud.apply(mark({ note: 'x' })), /403/);
  await assert.rejects(b.cloud.apply([{ path: `albums/${album}/done/${a.uid}_nope`, data: { id: `${a.uid}_nope`, done: true, by: b.uid }, stamp: true }]), /403/);

  // Without an album it is only mine, and works without the cloud too.
  await a.take(id(2), { worldId: 'otro' });
  await a.albums.mark([a.library.get(id(2))], true, null);
  assert.equal(a.library.get(id(2)).done, true);
  await a.share.closeWorld(a.albums.all()[0]);
  await a.sync();
  assert.deepEqual([await a.cloud.marksIn(album).catch((e) => e.message.slice(0, 3)), mine().done], ['403', false]);
});

test('a world joined before this computer finds the server is the same world, and its pictures go in the album', async () => {
  const [a, b] = await Promise.all(['ines', 'joan'].map(async (name) => computer(await signInWithGoogle(idToken(name)))));
  a.worlds.save({ id: worldIdFor('play.example.org'), name: 'play.example.org', seed: '42', version: '26.4.1' });
  await a.take(id(1), { worldId: undefined, world: 'play.example.org' });
  await a.share.shareWorld(a.worlds.all()[0], 'Ines');
  await a.sync();
  // Joins from the phone, with nothing yet on the account.
  await b.share.joinWorld(a.albums.all()[0].code, 'Joan');
  assert.equal(b.worlds.all()[0].id, worldIdFor('play.example.org'));
  await b.take(id(2), { worldId: undefined, world: 'play.example.org' });
  await b.sync();
  await a.sync();
  assert.deepEqual([a.seen(), b.seen(), b.worlds.all().length], [['Joan:2'], ['Ines:1'], 1]);

  // The owner corrects the version, and the album says so.
  a.worlds.save({ ...a.worlds.all()[0], version: '1.20.1' });
  await a.sync();
  await b.sync();
  assert.equal(b.albums.all()[0].version, '1.20.1');
});

test('a public link shows one picture, and nothing else, until it is withdrawn', async () => {
  const a = computer(await signInWithGoogle(idToken('dani')));
  await a.take(id(1), { structure: 'igloo', note: 'secreto', world: 'mi.servidor' });
  const mine = a.library.get(id(1));
  const code = await a.share.linkShot(mine, undefined, false);
  const url = `https://firestore.googleapis.com/v1/projects/minelens-f3d7d/databases/(default)/documents/links/`;
  const open = async (c) => (await fetch(url + c)).json();
  const { fields } = await open(code);
  assert.equal(fields.structure.stringValue, 'igloo');
  assert.ok(fields.data && !fields.x && !fields.note && !fields.world);
  assert.ok((await open(await a.share.linkShot(mine, undefined, true))).fields.x);
  assert.equal((await fetch(url.slice(0, -1))).status, 403);
  await a.share.unlinkShot({ ...mine, link: code });
  assert.equal((await open(code)).error.code, 404);
});

test('whoever deletes their account also leaves the albums and takes down their links', async () => {
  const [a, b] = await Promise.all(['eloi', 'fina'].map(async (name) => computer(await signInWithGoogle(idToken(name)))));
  a.worlds.save({ id: 'server', name: 'Survival' });
  await a.take(id(1));
  await a.share.shareWorld(a.worlds.get('server'), 'Eloi');
  await a.sync();
  await b.share.joinWorld(a.albums.all()[0].code, 'Fina', undefined);
  await b.take(id(2), { worldId: b.worlds.all()[0].id });
  await b.share.linkShot(b.library.get(id(2)), undefined, true);
  await b.sync();
  await a.sync();
  assert.deepEqual(a.seen(), ['Fina:2']);
  await leaveEverything(b.io);
  await b.cloud.deleteAccount();
  await a.sync();
  assert.deepEqual([a.seen(), Object.values(a.albums.all()[0].members)], [[], ['Eloi']]);
  assert.deepEqual(await a.cloud.linksOf(a.uid), []);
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

/** The whole desktop app but the window: it imports, uploads and downloads like the real one. The AI is not there. */
async function app(session, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minelens-app-'))) {
  const { Pipeline } = await import('../apps/desktop/src/pipeline.ts');
  const library = new Library(path.join(dir, 'library.json'));
  const worlds = new Worlds(path.join(dir, 'worlds.json'));
  const thumbDir = path.join(dir, 'thumbs');
  const albums = new Albums(path.join(dir, 'albums.json'), { library, worlds, thumb: (x) => path.join(thumbDir, `${x}.webp`) });
  const state = { cloud: session && new Cloud(session) };
  const pipeline = new Pipeline({
    library, worlds, albums, thumbDir, binDir: dir, modelDir: dir, language: () => 'es', captions: () => false, installer: { has: () => false },
    gameDirs: () => [path.join(dir, 'game')], cloud: () => state.cloud, onSignedOut: () => {}, onChange: () => {}, onNewShot: () => {},
  });
  const settle = async () => {
    pipeline.kick();
    do await new Promise((r) => setTimeout(r, 50));
    while (pipeline.busy || pipeline.running);
    assert.equal(pipeline.error, '');
  };
  return {
    dir, library, worlds, albums, pipeline, settle,
    signOut() {
      state.cloud = null;
      albums.reset();
      library.resetSync();
      worlds.resetSync();
    },
    async signIn(next) {
      state.cloud = new Cloud(next);
      await settle();
    },
  };
}
const inCloud = async (session) => {
  const get = async (what) => ((await (await fetch(`https://firestore.googleapis.com/v1/projects/minelens-f3d7d/databases/(default)/documents/users/${session.uid}/${what}?pageSize=300`, { headers: { authorization: 'Bearer owner' } })).json()).documents ?? []);
  const [shots, images, worlds] = await Promise.all(['shots', 'images', 'worlds'].map(get));
  const field = (d, f) => Object.values(d.fields[f] ?? { x: undefined })[0];
  return { shots: shots.length, images: images.length, worlds: worlds.map((d) => [field(d, 'name'), field(d, 'album') !== undefined]).sort(), notes: shots.map((d) => field(d, 'note')).filter(Boolean) };
};

test('signing out and in again duplicates nothing, loses nothing, and keeps the album', async (t) => {
  const { default: sharp } = await import('sharp');
  const session = await signInWithGoogle(idToken('kira'));
  const a = await app(null);
  t.after(() => a.pipeline.stop());
  const shots = path.join(a.dir, 'game', 'screenshots');
  fs.mkdirSync(shots, { recursive: true });
  for (const n of [1, 2, 3]) await sharp({ create: { width: 64, height: 40, channels: 3, background: { r: n * 40, g: 90, b: 20 } } }).png().toFile(path.join(shots, `2026-01-0${n}_10.00.00.png`));
  a.pipeline.scan();
  await a.settle();
  const [first, second] = a.library.all().map((e) => e.id);
  a.worlds.save({ id: 'mio', name: 'Mi mundo' });
  a.worlds.save({ id: 'casa', name: 'Casa' });
  for (const e of a.library.all()) a.library.edit(e.id, { worldId: 'mio' });

  await a.signIn(session);
  const before = await inCloud(session);
  assert.deepEqual(before, { shots: 3, images: 3, worlds: [['Casa', false], ['Mi mundo', false]], notes: [] });

  const io = { ...computer(session).io, worlds: async () => a.worlds.all(), saveWorld: async (w) => a.worlds.save(w) };
  await sharing(io).shareWorld(a.worlds.get('mio'), 'Kira');
  await a.settle();
  const album = a.worlds.get('mio').album;
  assert.equal((await new Cloud(session).shotsIn(album)).length, 3);

  // Out, and something changes on the phone meanwhile.
  a.library.edit(first, { note: 'del ordenador' });
  await a.settle();
  a.signOut();
  assert.deepEqual([a.library.all().length, a.worlds.all().length, a.albums.all().length], [3, 2, 0]);
  await new Promise((r) => setTimeout(r, 5));
  await new Cloud(session).pushEdit(first, { note: 'del móvil', editedAt: Date.now() });
  await new Cloud(session).pushEdit(second, { note: 'otra del móvil', editedAt: Date.now() });

  for (let i = 0; i < 2; i++) {
    await a.signIn(session);
    await a.settle();
    const now = await inCloud(session);
    assert.deepEqual([now.shots, now.images, now.worlds], [3, 3, [['Casa', false], ['Mi mundo', true]]]);
    assert.deepEqual(now.notes.sort(), ['del móvil', 'otra del móvil']);
    assert.deepEqual([a.library.all().length, a.worlds.all().length, a.worlds.get('mio').album, a.albums.all().length], [3, 2, album, 1]);
    assert.equal((await new Cloud(session).shotsIn(album)).length, 3);
    a.signOut();
  }

  // Another account on the same computer gets the pictures, but not the album of the first; which is still there after.
  const other = await signInWithGoogle(idToken('leo'));
  await a.signIn(other);
  await a.settle();
  const theirs = await inCloud(other);
  assert.deepEqual([theirs.shots, theirs.worlds], [3, [['Casa', false], ['Mi mundo', false]]]);
  a.signOut();
  await a.signIn(session);
  await a.settle();
  assert.deepEqual((await inCloud(session)).worlds, [['Casa', false], ['Mi mundo', true]]);
  assert.equal(a.worlds.get('mio').album, album);

  // And opening the app again, from what it left on disk.
  for (const x of [a.library, a.worlds, a.albums]) x.flush();
  a.pipeline.stop();
  const again = await app(session, a.dir);
  t.after(() => again.pipeline.stop());
  again.pipeline.scan();
  await again.settle();
  assert.deepEqual([again.library.all().length, again.worlds.all().length, (await inCloud(session)).shots], [3, 2, 3]);
});
