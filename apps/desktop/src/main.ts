import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Settings, Shot, ShotEdit, Status } from '@minelens/core';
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
import { setAutostart, startedHidden } from './autostart.ts';
import { Cloud, type Session, signInWithGoogle } from './cloud.ts';
import { GameWatcher } from './game.ts';
import { Installer } from './installer.ts';
import { type Entry, Library } from './library.ts';
import { requestGoogleToken } from './link.ts';
import { Pipeline, shared } from './pipeline.ts';
import { selfTest } from './selftest.ts';
import { JsonFile } from './store.ts';

const testing = process.argv.includes('--self-test');
if (!testing && !app.requestSingleInstanceLock()) app.exit();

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
  gameDirs: [] as string[],
  session: '',
});
const library = new Library(path.join(data, 'library.json'));

let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let cloud: Cloud | null = null;
let aiProgress = 0;
let downloading = false;
let aiError = '';
let quitting = false;

const installer = new Installer(path.join(data, 'models'), (fraction) => {
  aiProgress = fraction;
  statusChanged();
});

const pipeline = new Pipeline({
  library,
  installer,
  binDir: path.join(resources, 'llama'),
  modelDir: path.join(data, 'models'),
  thumbDir: path.join(data, 'thumbs'),
  gameDirs: () => config.data.gameDirs,
  cloud: () => cloud,
  onSignedOut: () => signOut(),
  onChange: statusChanged,
  onNewShot: (e) => {
    if (!config.data.notify || !Notification.isSupported()) return;
    const where = e.x === undefined ? 'Sin coordenadas en pantalla' : `${Math.floor(e.x)} / ${Math.floor(e.y!)} / ${Math.floor(e.z!)}`;
    const n = new Notification({ title: 'Captura guardada', body: where, icon: pipeline.thumb(e.id), silent: true });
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
      new Notification({ title: 'MineLens está en marcha', body: 'Guardaré cada captura que hagas con F2.', silent: true }).show();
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
  const { autostart, openWithGame, notify } = config.data;
  return {
    game: game.isRunning,
    busy: pipeline.busy,
    pending: pipeline.pending,
    error: aiError || pipeline.error,
    folders: pipeline.folders,
    ai: installer.isInstalled ? 'ready' : downloading ? 'downloading' : 'missing',
    aiProgress,
    account: cloud?.session.email ?? null,
    settings: { autostart, openWithGame, notify },
    version: app.getVersion(),
  };
}

const visible = (): Shot[] =>
  library
    .all()
    .filter((e) => !e.deleted)
    .map((e) => ({ ...shared(e), favorite: e.favorite, note: e.note, editedAt: e.editedAt }));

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
  tray?.setToolTip(game.isRunning ? 'MineLens: Minecraft abierto' : 'MineLens');
});
function statusChanged() {
  sendStatus();
}
library.on(
  'change',
  throttled(() => window?.webContents.send('shots-changed', visible())),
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
  library.resetSync();
  statusChanged();
}

async function installAi() {
  if (installer.isInstalled || downloading) return;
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
  protocol.handle('shot', (req) => {
    const url = new URL(req.url);
    const entry = library.get(url.pathname.slice(1));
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
handle('edit', (id: string, { favorite, note, deleted }: ShotEdit) => {
  const edit = Object.fromEntries(Object.entries({ favorite, note, deleted }).filter(([, v]) => v !== undefined));
  library.edit(id, edit);
  pipeline.kick();
});
handle('setting', (key: keyof Settings, value: boolean) => {
  if (!['autostart', 'openWithGame', 'notify'].includes(key)) return;
  config.data[key] = value === true;
  config.save();
  if (key === 'autostart') setAutostart(config.data.autostart);
  statusChanged();
});
handle('connect', async () => {
  const session = await signInWithGoogle(await requestGoogleToken((url) => void shell.openExternal(url)));
  library.resetSync();
  cloud = new Cloud(session);
  saveSession(session);
  showWindow();
  pipeline.kick();
  statusChanged();
});
handle('disconnect', signOut);
handle('installAi', () => void installAi());
handle('addFolder', async () => {
  const { filePaths } = await dialog.showOpenDialog({
    title: 'Elige la carpeta del juego o la de «screenshots»',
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
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir MineLens', click: () => showWindow() },
      { type: 'separator' },
      { label: 'Salir', click: () => app.quit() },
    ]),
  );
  tray.on('click', () => showWindow());
}

app.on('second-instance', (_e, argv) => {
  if (!argv.includes('--hidden')) showWindow();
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
  config.flush();
});

// Not a top-level await: Electron only becomes ready once this module has finished loading.
void app.whenReady().then(() => {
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
  serveFiles();
  restoreSession();
  createTray();
  setAutostart(config.data.autostart);
  if (!startedHidden()) showWindow();
  game.start();
  pipeline.scan();
  pipeline.kick();
  void installAi();
  // New instances, and changes made on the phone.
  setInterval(() => {
    pipeline.scan();
    if (cloud && (window || game.isRunning)) pipeline.kick();
  }, 5 * 60_000);
});
