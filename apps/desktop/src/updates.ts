import type { UpdateState } from '@minelens/core';
import { app, net } from 'electron';
import updater from 'electron-updater';

const RELEASES = 'https://github.com/BiliBC034/MineLens/releases';
const CHECK_EVERY = 4 * 3600_000;

/** Unsigned Mac apps cannot replace themselves, and a .deb belongs to the system: there we only tell. */
const canInstall = () => process.platform === 'win32' || (process.platform === 'linux' && Boolean(process.env.APPIMAGE));

export const isNewer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/** Looks for new versions in GitHub's releases, and installs them when nobody is looking. */
export class Updates {
  state: UpdateState = { status: 'none' };
  private onChange: () => void;
  private isIdle: () => boolean;
  private onRestart: (attended: boolean) => void;

  /** `onRestart` is told whether somebody asked for it, so the new version knows if it should show itself. */
  constructor(onChange: () => void, isIdle: () => boolean, onRestart: (attended: boolean) => void) {
    this.onChange = onChange;
    this.isIdle = isIdle;
    this.onRestart = onRestart;
  }

  start() {
    if (!app.isPackaged) return;
    const { autoUpdater } = updater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => this.set({ status: 'downloading', version: i.version }));
    autoUpdater.on('update-downloaded', (i) => this.set({ status: 'ready', version: i.version }));
    autoUpdater.on('error', () => {
      if (this.state.status === 'downloading') this.set({ status: 'none' });
    });
    const check = () => {
      if (this.state.status === 'ready') return;
      void (canInstall() ? autoUpdater.checkForUpdates() : this.look()).catch(() => {});
    };
    setTimeout(check, 20_000);
    setInterval(check, CHECK_EVERY);
    // The app lives in the tray for days, so waiting for it to quit could take forever.
    setInterval(() => {
      if (this.isIdle()) this.install(false);
    }, 30_000);
  }

  install(attended: boolean) {
    if (this.state.status !== 'ready') return;
    this.onRestart(attended);
    updater.autoUpdater.quitAndInstall(true, true);
  }

  private async look() {
    const res = await net.fetch('https://api.github.com/repos/BiliBC034/MineLens/releases/latest');
    if (!res.ok) return;
    const { tag_name } = (await res.json()) as { tag_name: string };
    const version = tag_name.replace(/^v/, '');
    if (isNewer(version, app.getVersion())) this.set({ status: 'available', version, url: `${RELEASES}/tag/${tag_name}` });
  }

  private set(state: UpdateState) {
    this.state = state;
    this.onChange();
  }
}
