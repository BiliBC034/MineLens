import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';

const ID = 'app.minelens.desktop';
const RECENTS = 'com.apple.LSSharedFileList.ApplicationRecentDocuments';

/** Everything the app has ever written on this computer, except the program itself. The game's folder is not ours. */
export function ownFiles(): string[] {
  const home = os.homedir();
  const data = app.getPath('userData');
  if (process.platform === 'darwin') {
    const library = path.join(home, 'Library');
    return [
      data,
      path.join(library, 'Caches', ID),
      path.join(library, 'Caches', 'minelens-desktop-updater'),
      path.join(library, 'HTTPStorages', ID),
      path.join(library, 'Logs', 'MineLens'),
      path.join(library, 'Preferences', `${ID}.plist`),
      path.join(library, 'Saved Application State', `${ID}.savedState`),
      path.join(library, 'Application Support', 'com.apple.sharedfilelist', RECENTS, `${ID}.sfl4`),
      path.join(library, 'Application Support', 'com.apple.sharedfilelist', RECENTS, `${ID}.sfl3`),
    ];
  }
  if (process.platform === 'win32') {
    return [data, path.join(process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'minelens-desktop-updater')];
  }
  const config = process.env.XDG_CONFIG_HOME ?? path.join(home, '.config');
  const cache = process.env.XDG_CACHE_HOME ?? path.join(home, '.cache');
  return [data, path.join(config, 'autostart', 'minelens.desktop'), path.join(cache, 'minelens-desktop-updater')];
}

/** The program's own files, where it is the user and not a package manager who put them there. */
function program(): string | null {
  if (!app.isPackaged) return null;
  if (process.platform === 'darwin') return path.resolve(process.execPath, '..', '..', '..');
  if (process.platform === 'linux') return process.env.APPIMAGE ?? null;
  return null;
}

/**
 * Removes the app and all its files. Chromium keeps writing to its folder until the very end, so a small shell script
 * waits for this process to finish and deletes everything then. On Windows that is the uninstaller's job.
 */
export function uninstall() {
  app.setLoginItemSettings({ openAtLogin: false });
  if (process.platform === 'win32') {
    const exe = path.join(path.dirname(process.execPath), 'Uninstall MineLens.exe');
    if (app.isPackaged && fs.existsSync(exe)) spawn(exe, ['/S', '/currentuser'], { detached: true, stdio: 'ignore' }).unref();
  } else {
    const own = program();
    const steps = [
      'pid=$1; shift',
      'while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done',
      ...(process.platform === 'darwin'
        ? [
            // Another copy that was just starting would hang once its files are gone.
            ...(own ? ['pkill -KILL -f "^$1/Contents/"'] : []),
            // macOS keeps the preferences in memory and would write the file again.
            `defaults delete ${ID} 2>/dev/null`,
            'sleep 1',
          ]
        : []),
      'rm -rf -- "$@"',
    ];
    const targets = [own, ...ownFiles()].filter((t) => t !== null);
    spawn('/bin/sh', ['-c', steps.join('\n'), 'sh', String(process.pid), ...targets], { detached: true, stdio: 'ignore' }).unref();
  }
  app.exit(0);
}
