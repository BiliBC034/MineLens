import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  type AlbumCloud,
  cleanEdit,
  guessLang,
  type Key,
  LANGS,
  leaveEverything,
  type Settings,
  type SharedWorlds,
  sharing,
  type Shot,
  type ShotEdit,
  type Status,
  translate,
  type World,
} from '@minelens/core';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  protocol,
  safeStorage,
  shell,
  Tray,
} from 'electron';
import { Albums } from './albums.ts';
import { setAutostart, startedHidden } from './autostart.ts';
import { Cloud, type Session, signInWithGoogle } from './cloud.ts';
import { findGameDirs } from './folders.ts';
import { GameWatcher } from './game.ts';
import { cloudCopy } from './images.ts';
import { Installer } from './installer.ts';
import { type Entry, Library } from './library.ts';
import { requestGoogleToken } from './link.ts';
import { DECIDER_FILES, sizeOf, WRITER_FILES } from './models.ts';
import { Pipeline, shared } from './pipeline.ts';
import { listSaves } from './saves.ts';
import { SHARING } from './sharing.ts';
import { selfTest } from './selftest.ts';
import { JsonFile } from './store.ts';
import { uninstall } from './uninstall.ts';
import { Updates } from './updates.ts';
import { Worlds } from './worlds.ts';

const testing = process.argv.includes('--self-test');
const leaving = process.argv.includes('--uninstall');
// Asking for the lock already hands our arguments to the copy that is running.
const alone = testing || app.requestSingleInstanceLock();

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'shot', privileges: { standard: true, secure: true } },
]);
app.setAppUserModelId('app.minelens.desktop');

const resources = app.isPackaged ? process.resourcesPath : path.join(import.meta.dirname, '..', 'vendor');
const uiDir = path.join(import.meta.dirname, 'ui');
const data = app.getPath('userData');

const config = new JsonFile(path.join(data, 'config.json'), {
  autostart: true,
  openWithGame: false,
  notify: true,
  /** null until the user has said whether they want descriptions, which need another model. */
  captions: null as boolean | null,
  autoUpdate: true,
  language: '' as Settings['language'] | '',
  /** Left by an update that restarts the app: whether to show the window, and until when that matters. */
  restart: { attended: false, until: 0 },
  gameDirs: [] as string[],
  session: '',
});
const library = new Library(path.join(data, 'library.json'));
const worlds = new Worlds(path.join(data, 'worlds.json'));
const thumbDir = path.join(data, 'thumbs');
const albums = new Albums(path.join(data, 'albums.json'), { library, worlds, thumb: (id) => path.join(thumbDir, `${id}.webp`) });
const language = () => config.data.language || guessLang(app.getPreferredSystemLanguages());
const t = (key: Key, vars?: Record<string, string | number>) => translate(language(), key, vars);

let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let cloud: Cloud | null = null;
let aiProgress = 0;
let downloading = false;
let aiError = '';
let quitting = false;

/** The decision model always; the describing one only if it is wanted. */
const wantedModels = () => (config.data.captions ? [...DECIDER_FILES, ...WRITER_FILES] : DECIDER_FILES);
const installer = new Installer({
  modelDir: path.join(data, 'models'),
  wanted: wantedModels,
  onProgress: (fraction) => {
    aiProgress = fraction;
    statusChanged();
  },
  onFile: () => pipeline.kick(),
});

const updates = new Updates(
  statusChanged,
  () => config.data.autoUpdate,
  () => !window && !game.isRunning && !pipeline.busy,
  (attended) => {
    config.data.restart = { attended, until: Date.now() + 5 * 60_000 };
    config.flush();
  },
);

const pipeline = new Pipeline({
  library,
  worlds,
  language,
  captions: () => config.data.captions === true,
  installer,
  binDir: path.join(resources, 'llama'),
  modelDir: path.join(data, 'models'),
  thumbDir,
  gameDirs: () => config.data.gameDirs,
  cloud: () => cloud,
  albums,
  onSignedOut: () => signOut(),
  onChange: statusChanged,
  onNewShot: (e) => {
    if (!config.data.notify || !Notification.isSupported()) return;
    const where = e.x === undefined ? t('ntNoCoords') : `${Math.floor(e.x)} / ${Math.floor(e.y!)} / ${Math.floor(e.z!)}`;
    const n = new Notification({ title: t('ntSaved'), body: where, icon: pipeline.thumb(e.id), silent: true });
    n.on('click', () => showWindow());
    n.show();
  },
});

const game = new GameWatcher(
  ({ gameDir }) => {
    pipeline.gameSince ??= Date.now() - 5000;
    if (gameDir && path.isAbsolute(gameDir) && !config.data.gameDirs.includes(gameDir)) {
      config.data.gameDirs.push(gameDir);
      config.save();
    }
    pipeline.scan();
    if (config.data.openWithGame) showWindow(true);
    else if (config.data.notify && Notification.isSupported()) {
      new Notification({ title: t('ntRunning'), body: t('ntRunningText'), silent: true }).show();
    }
    setTimeout(statusChanged);
  },
  () => {
    pipeline.gameSince = null;
    pipeline.kick();
    setTimeout(statusChanged);
  },
);

function status(): Status {
  const { autostart, openWithGame, notify, autoUpdate } = config.data;
  const captions = config.data.captions === true;
  return {
    game: game.isRunning,
    busy: pipeline.busy,
    pending: pipeline.pending,
    unsynced: library.all().filter((e) => !e.deleted && !e.uploaded).length,
    error: aiError || pipeline.error,
    folders: pipeline.folders,
    ai: installer.isComplete ? 'ready' : downloading ? 'downloading' : 'missing',
    aiCanDecide: installer.has(DECIDER_FILES),
    aiCanWrite: captions && installer.has(WRITER_FILES),
    writer: { size: sizeOf(WRITER_FILES), onDisk: installer.hasSome(WRITER_FILES), offer: config.data.captions === null },
    aiProgress,
    aiSize: installer.size,
    account: cloud?.session.email ?? null,
    settings: { autostart, openWithGame, notify, captions, autoUpdate, language: language() },
    version: app.getVersion(),
    platform:
      process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : process.env.APPIMAGE ? 'appimage' : 'deb',
    update: updates.state,
  };
}

const visible = (): Shot[] => [
  ...library
    .all()
    .filter((e) => !e.deleted)
    .map((e) => ({ ...shared(e), ...cleanEdit(e), editedAt: e.editedAt })),
  ...albums.shots(),
];
const sharedWorlds = (): SharedWorlds => ({ me: cloud?.session.uid ?? '', albums: albums.all() });

/** What sharing needs, from this computer's own library. */
const albumCloud = (c: Cloud): AlbumCloud => ({
  uid: c.session.uid,
  apply: (writes) => c.apply(writes),
  read: (path) => c.read(path),
  shotsIn: (album, by) => c.shotsIn(album, by),
  linksOf: (uid) => c.linksOf(uid),
  worlds: async () => worlds.all(),
  saveWorld: async (w) => worlds.save(w),
  picture: async (s) => cloudCopy(fs.readFileSync(library.get(s.id)!.path)),
});

/** At most a few updates per second reach the window. */
function throttled(fn: () => void) {
  let timer: NodeJS.Timeout | undefined;
  return () => {
    timer ??= setTimeout(() => {
      timer = undefined;
      fn();
    }, 250);
  };
}
const sendStatus = throttled(() => {
  window?.webContents.send('status-changed', status());
  tray?.setToolTip(game.isRunning ? `MineLens: ${t('stPlaying')}` : 'MineLens');
});
function statusChanged() {
  sendStatus();
}
library.on(
  'change',
  throttled(() => window?.webContents.send('shots-changed', visible())),
);
worlds.on(
  'change',
  throttled(() => window?.webContents.send('worlds-changed', worlds.all())),
);
albums.on(
  'change',
  throttled(() => {
    window?.webContents.send('albums-changed', sharedWorlds());
    window?.webContents.send('shots-changed', visible());
  }),
);

function saveSession(session: Session | null) {
  // Without a system keyring the session only lasts until the app closes.
  config.data.session =
    session && safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(JSON.stringify(session)).toString('base64') : '';
  config.save();
}

function restoreSession() {
  if (!config.data.session || !safeStorage.isEncryptionAvailable()) return;
  try {
    cloud = new Cloud(JSON.parse(safeStorage.decryptString(Buffer.from(config.data.session, 'base64'))));
  } catch {
    saveSession(null);
  }
}

function signOut() {
  cloud = null;
  saveSession(null);
  albums.reset();
  library.resetSync();
  worlds.resetSync();
  statusChanged();
}

async function installAi() {
  if (installer.isComplete || downloading) return;
  downloading = true;
  aiError = '';
  statusChanged();
  try {
    await installer.install();
    pipeline.kick();
  } catch (e) {
    aiError = e instanceof Error ? e.message : String(e);
    setTimeout(() => void installAi(), 5 * 60_000);
  } finally {
    downloading = false;
    statusChanged();
  }
}

function captionsChanged() {
  installer.refresh();
  if (config.data.captions) {
    void installAi();
    pipeline.kick();
  } else {
    pipeline.stopWriter();
  }
}

function showWindow(inactive = false) {
  if (window) {
    if (window.isMinimized()) window.restore();
    if (inactive) window.showInactive();
    else window.show();
    return;
  }
  window = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 420,
    minHeight: 480,
    show: false,
    title: 'MineLens',
    icon: path.join(uiDir, 'icon-256.png'),
    backgroundColor: '#17161a',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(import.meta.dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
  });
  window.once('ready-to-show', () => (inactive ? window?.showInactive() : window?.show()));
  window.on('closed', () => (window = null));
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (e) => e.preventDefault());
  void window.loadURL('app://ui/index.html');
}

function serveFiles() {
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(uiDir, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(uiDir + path.sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // shot://thumb/<id> and shot://full/<id>: only files the library knows can be read.
  protocol.handle('shot', async (req) => {
    const url = new URL(req.url);
    const id = url.pathname.slice(1);
    const entry = library.get(id);
    if (!entry && albums.has(id)) {
      const picture = url.host === 'full' && cloud ? await albums.picture(id, cloud).catch(() => null) : null;
      if (picture) return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/webp' } });
      return url.host === 'thumb' && fs.existsSync(pipeline.thumb(id)) ? net.fetch(pathToFileURL(pipeline.thumb(id)).toString()) : new Response(null, { status: 404 });
    }
    const file = entry && (url.host === 'full' && fs.existsSync(entry.path) ? entry.path : pipeline.thumb(entry.id));
    if (!file || !fs.existsSync(file)) return new Response(null, { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function handle<A extends unknown[]>(name: string, fn: (...args: A) => unknown) {
  ipcMain.handle(name, (e, ...args) => {
    if (!e.senderFrame?.url.startsWith('app://ui/')) throw new Error('forbidden');
    return fn(...(args as A));
  });
}

handle('shots', visible);
handle('status', status);
handle('worlds', () => worlds.all());
handle('albums', sharedWorlds);
handle('edit', (id: string, edit: ShotEdit) => {
  library.edit(id, cleanEdit(edit));
  pipeline.kick();
});
handle('saveWorld', ({ id, name, seed, version, deleted }: World) => {
  worlds.save({ id, name, seed, version, deleted, album: worlds.get(id)?.album, editedAt: 0 });
  pipeline.kick();
});
handle('localWorlds', () => listSaves(findGameDirs(config.data.gameDirs)));
handle('setting', (key: keyof Settings, value: Settings[keyof Settings]) => {
  if (key === 'language') {
    if (typeof value !== 'string' || !(value in LANGS)) return;
    config.data.language = value;
    createTrayMenu();
  } else if (['autostart', 'openWithGame', 'notify', 'captions', 'autoUpdate'].includes(key)) {
    config.data[key] = value === true;
    if (key === 'autostart') setAutostart(config.data.autostart);
    if (key === 'captions') captionsChanged();
    if (key === 'autoUpdate') updates.check();
  }
  config.save();
  statusChanged();
});
handle('connect', async () => {
  const session = await signInWithGoogle(await requestGoogleToken((url) => void shell.openExternal(url), language()));
  library.resetSync();
  worlds.resetSync();
  cloud = new Cloud(session);
  saveSession(session);
  // The window can offer to share from now on.
  albums.emit('change');
  showWindow();
  pipeline.kick();
  statusChanged();
});
handle('disconnect', signOut);
handle('deleteAccount', async () => {
  if (!cloud) return;
  const { uid } = cloud.session;
  const session = await signInWithGoogle(await requestGoogleToken((url) => void shell.openExternal(url), language(), 'delete'));
  if (session.uid !== uid) throw new Error(t('deleteOther'));
  // Signed out first, so that nothing is uploaded while it is being deleted.
  signOut();
  const old = new Cloud(session);
  await leaveEverything({ ...albumCloud(old), worlds: async () => (await old.worldsSince(0)).filter((w) => !w.deleted) });
  await old.deleteAccount();
  showWindow();
});
for (const name of SHARING) {
  handle(name, async (...args: unknown[]) => {
    if (!cloud) throw new Error('signed out');
    const result = await (sharing(albumCloud(cloud))[name] as (...args: unknown[]) => Promise<unknown>)(...args);
    pipeline.kick();
    return result;
  });
}
handle('installAi', () => void installAi());
handle('removeWriter', async () => {
  if (config.data.captions) return;
  pipeline.stopWriter();
  await installer.remove(WRITER_FILES);
  statusChanged();
});
handle('installUpdate', () => updates.install(true));
handle('uninstall', leave);
handle('addFolder', async () => {
  const { filePaths } = await dialog.showOpenDialog({
    title: t('pickFolder'),
    properties: ['openDirectory', 'showHiddenFiles'],
  });
  if (!filePaths[0]) return;
  const dir = path.basename(filePaths[0]) === 'screenshots' ? path.dirname(filePaths[0]) : filePaths[0];
  if (!config.data.gameDirs.includes(dir)) config.data.gameDirs.push(dir);
  config.save();
  pipeline.scan();
  statusChanged();
});
handle('reveal', (id: string) => {
  const entry: Entry | undefined = library.get(id);
  if (entry) shell.showItemInFolder(entry.path);
});

function createTray() {
  const icon = nativeImage.createFromPath(path.join(uiDir, 'icon-256.png')).resize({ width: 18, height: 18 });
  tray = new Tray(icon);
  tray.setToolTip('MineLens');
  createTrayMenu();
  tray.on('click', () => showWindow());
}

function leave() {
  quitting = true;
  pipeline.stop();
  uninstall();
}

function createTrayMenu() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: t('trayOpen'), click: () => showWindow() },
      { type: 'separator' },
      { label: t('trayQuit'), click: () => app.quit() },
    ]),
  );
}

app.on('second-instance', (_e, argv) => {
  if (argv.includes('--uninstall')) leave();
  else if (!argv.includes('--hidden')) showWindow();
});
app.on('activate', () => showWindow());
// Closing the window leaves the app in the tray, waiting for the game.
app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  if (quitting) return;
  quitting = true;
  game.stop();
  pipeline.stop();
  library.flush();
  worlds.flush();
  albums.flush();
  config.flush();
});

// Not a top-level await: Electron only becomes ready once this module has finished loading.
void app.whenReady().then(() => {
  // Only here: macOS ignores an exit that comes before the app is ready, and the process would stay behind.
  if (!alone) {
    app.exit(0);
    return;
  }
  if (testing) {
    selfTest(path.join(resources, 'llama')).then(
      () => app.exit(0),
      (e) => {
        console.error(e);
        app.exit(1);
      },
    );
    return;
  }
  if (leaving) {
    leave();
    return;
  }
  serveFiles();
  restoreSession();
  createTray();
  setAutostart(config.data.autostart);
  const { restart } = config.data;
  const updated = restart.until > Date.now();
  if (updated ? restart.attended : !startedHidden()) showWindow();
  if (restart.until) {
    config.data.restart = { attended: false, until: 0 };
    config.save();
  }
  game.start();
  pipeline.scan();
  pipeline.kick();
  void installAi();
  updates.start();
  // New instances, and changes made on the phone.
  setInterval(() => {
    pipeline.scan();
    if (cloud && (window || game.isRunning)) pipeline.kick();
  }, 5 * 60_000);
  // With an album open, what the others add should not take long to show up.
  setInterval(() => {
    if (cloud && window && albums.all().length) pipeline.kick();
  }, 45_000);
});
