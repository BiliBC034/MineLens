import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = os.homedir();
const appData = process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming');
const support = path.join(home, 'Library', 'Application Support');
const share = process.env.XDG_DATA_HOME ?? path.join(home, '.local', 'share');
const flatpak = path.join(home, '.var', 'app');

function pick<T>(win: T, mac: T, linux: T): T {
  return process.platform === 'win32' ? win : process.platform === 'darwin' ? mac : linux;
}

/** Game folders that exist exactly once. */
const GAME_DIRS = pick(
  [path.join(appData, '.minecraft')],
  [path.join(support, 'minecraft')],
  [path.join(home, '.minecraft'), path.join(flatpak, 'com.mojang.Minecraft', '.minecraft')],
);

/** Folders whose children are one game folder (or instance) each. */
const INSTANCE_ROOTS = pick(
  [
    path.join(appData, 'PrismLauncher', 'instances'),
    path.join(appData, 'ModrinthApp', 'profiles'),
    path.join(appData, 'ATLauncher', 'instances'),
    path.join(home, 'curseforge', 'minecraft', 'Instances'),
  ],
  [
    path.join(support, 'PrismLauncher', 'instances'),
    path.join(support, 'ModrinthApp', 'profiles'),
    path.join(home, 'Documents', 'curseforge', 'minecraft', 'Instances'),
  ],
  [
    path.join(share, 'PrismLauncher', 'instances'),
    path.join(share, 'ModrinthApp', 'profiles'),
    path.join(flatpak, 'org.prismlauncher.PrismLauncher', 'data', 'PrismLauncher', 'instances'),
    path.join(flatpak, 'com.modrinth.ModrinthApp', 'data', 'ModrinthApp', 'profiles'),
    path.join(home, 'Documents', 'curseforge', 'minecraft', 'Instances'),
  ],
);

const isDir = (p: string) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** Every game folder of the launchers we know, plus the ones learnt from running games. */
export function findGameDirs(extraGameDirs: string[] = []): string[] {
  const games = [...GAME_DIRS, ...extraGameDirs];
  for (const root of INSTANCE_ROOTS) {
    if (!isDir(root)) continue;
    for (const name of fs.readdirSync(root)) {
      const dir = path.join(root, name);
      games.push(dir, path.join(dir, '.minecraft'), path.join(dir, 'minecraft'));
    }
  }
  return [...new Set(games.map((g) => path.resolve(g)).filter(isDir))];
}

export const findScreenshotFolders = (extraGameDirs: string[] = []) =>
  findGameDirs(extraGameDirs)
    .map((g) => path.join(g, 'screenshots'))
    .filter(isDir);
