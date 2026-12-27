import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';

const HIDDEN = '--hidden';

export const startedHidden = () =>
  process.argv.includes(HIDDEN) ||
  (process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin);

/** Starts the app in the tray when the computer starts, so that it is there when the game opens. */
export function setAutostart(on: boolean) {
  if (!app.isPackaged) return;
  if (process.platform !== 'linux') {
    app.setLoginItemSettings({ openAtLogin: on, args: [HIDDEN] });
    return;
  }
  const file = path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'), 'autostart', 'minelens.desktop');
  if (!on) {
    fs.rmSync(file, { force: true });
    return;
  }
  const exe = process.env.APPIMAGE ?? process.execPath;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    `[Desktop Entry]\nType=Application\nName=MineLens\nExec="${exe}" ${HIDDEN}\nX-GNOME-Autostart-enabled=true\n`,
  );
}
