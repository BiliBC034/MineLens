import { Capacitor } from '@capacitor/core';

export const REPO = 'https://github.com/BiliBC034/MineLens';
export const DOWNLOADS = `${REPO}/releases/latest/download`;

export interface Release {
  version: string;
  apk: string;
}

/** On Android, the version published on GitHub if it is newer than the one installed. */
export async function newerApp(): Promise<Release | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { App } = await import('@capacitor/app');
    const { version } = await App.getInfo();
    const res = await fetch('https://api.github.com/repos/BiliBC034/MineLens/releases/latest');
    const latest = ((await res.json()) as { tag_name: string }).tag_name.replace(/^v/, '');
    const number = (v: string) => v.split('.').reduce((n, part) => n * 1000 + Number(part), 0);
    return number(latest) > number(version) ? { version: latest, apk: `${DOWNLOADS}/MineLens-android.apk` } : null;
  } catch {
    return null;
  }
}

export type Os = 'windows' | 'mac' | 'linux' | 'android' | 'ios';

export const FILES: { os: Exclude<Os, 'ios'>; name: string; file: string }[] = [
  { os: 'windows', name: 'Windows', file: 'MineLens-win.exe' },
  { os: 'mac', name: 'macOS (Apple Silicon)', file: 'MineLens-mac.dmg' },
  { os: 'linux', name: 'Linux (AppImage)', file: 'MineLens-linux.AppImage' },
  { os: 'linux', name: 'Linux (.deb)', file: 'MineLens-linux.deb' },
  { os: 'android', name: 'Android', file: 'MineLens-android.apk' },
];

export function currentOs(): Os {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  return /Mac/i.test(ua) ? 'mac' : 'linux';
}
