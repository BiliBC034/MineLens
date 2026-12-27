// CI only: installs the packaged app for real, uses it, uninstalls it and looks for anything left behind.
// It deletes MineLens' data, so it refuses to run on a computer that somebody uses.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

if (!process.env.CI) throw new Error('Solo en CI: borraría tus datos de MineLens.');

const release = path.join(import.meta.dirname, '..', 'release');
const home = homedir();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, ok, seconds = 60) => {
  for (let i = 0; i < seconds * 2; i++) {
    if (await ok()) return;
    await wait(500);
  }
  throw new Error(`No ha pasado a tiempo: ${what}`);
};
const run = (exe, args, options) => execFileSync(exe, args, { encoding: 'utf8', ...options });

/** Every path under the usual places whose name is ours. */
function leftovers(roots) {
  const found = [];
  const look = (dir, depth) => {
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (/minelens/i.test(e.name)) found.push(full);
      else if (e.isDirectory() && depth > 0) look(full, depth - 1);
    }
  };
  for (const r of roots) look(r, 4);
  return found;
}

// A game folder with a screenshot: the one thing that must survive.
const game = {
  win32: path.join(process.env.APPDATA ?? '', '.minecraft'),
  darwin: path.join(home, 'Library', 'Application Support', 'minecraft'),
  linux: path.join(home, '.minecraft'),
}[process.platform];
const { default: sharp } = await import('sharp');
const shot = path.join(game, 'screenshots', '2026-01-01_00.00.00.png');
mkdirSync(path.dirname(shot), { recursive: true });
writeFileSync(shot, await sharp({ create: { width: 640, height: 360, channels: 3, background: '#456' } }).png().toBuffer());

let roots;
let data;
let start;
let remove;
let program;

if (process.platform === 'win32') {
  const { APPDATA, LOCALAPPDATA } = process.env;
  roots = [APPDATA, LOCALAPPDATA, path.join(home, 'Desktop')];
  data = path.join(APPDATA, 'MineLens');
  program = path.join(LOCALAPPDATA, 'Programs', 'minelens-desktop');
  run(path.join(release, 'MineLens-win.exe'), ['/S']);
  await until('instalar', () => existsSync(path.join(program, 'Uninstall MineLens.exe')));
  start = () => spawn(path.join(program, 'MineLens.exe'), ['--hidden'], { detached: true, stdio: 'ignore' }).unref();
  remove = () => run(path.join(program, 'Uninstall MineLens.exe'), ['/S', '/currentuser']);
} else if (process.platform === 'darwin') {
  roots = [path.join(home, 'Library'), '/Applications'];
  data = path.join(home, 'Library', 'Application Support', 'MineLens');
  program = '/Applications/MineLens.app';
  run('cp', ['-R', path.join(release, 'mac-arm64', 'MineLens.app'), program]);
  const exe = path.join(program, 'Contents', 'MacOS', 'MineLens');
  start = () => spawn(exe, ['--hidden'], { detached: true, stdio: 'ignore' }).unref();
  remove = () => spawn(exe, ['--uninstall'], { detached: true, stdio: 'ignore' }).unref();
} else {
  roots = [home];
  data = path.join(home, '.config', 'MineLens');
  program = path.join(home, 'MineLens.AppImage');
  run('cp', [path.join(release, 'MineLens-linux.AppImage'), program]);
  run('chmod', ['+x', program]);
  const env = { ...process.env, APPIMAGE_EXTRACT_AND_RUN: '1' };
  start = () => spawn(program, ['--no-sandbox', '--hidden'], { detached: true, stdio: 'ignore', env }).unref();
  remove = () => spawn(program, ['--no-sandbox', '--uninstall'], { detached: true, stdio: 'ignore', env }).unref();
}

start();
await until('que la app guarde sus datos', () => existsSync(path.join(data, 'library.json')) && existsSync(path.join(data, 'thumbs')));
await until('que empiece a bajar los modelos', () => existsSync(path.join(data, 'models')));
await wait(5000);
console.log('Mientras está instalada:', leftovers(roots));
if (process.platform === 'win32') {
  // As if a notification had been shown, which a CI machine never does.
  const key = 'HKCU\\Software\\Classes\\CLSID\\{0A0A0A0A-1111-2222-3333-444444444444}\\LocalServer32';
  run('reg', ['add', key, '/ve', '/d', path.join(program, 'MineLens.exe'), '/f']);
}

// The app is still running, like when a person uninstalls it.
remove();
await until('borrar los datos', () => !existsSync(data));
await until('borrar el programa', () => !existsSync(program)).catch((e) => {
  if (process.platform === 'win32') {
    console.log(readdirSync(program, { recursive: true }).slice(0, 40).join('\n'));
    console.log(run('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | ? { $_.CommandLine -match 'minelens' } | % { \"$($_.ProcessId) $($_.CommandLine)\" }"]));
  }
  throw e;
});
await wait(4000);

// The runner keeps its own folders with the repository's name.
const runner = path.resolve(process.env.GITHUB_WORKSPACE ?? '.', '..', '..');
const left = leftovers(roots).filter((f) => !f.startsWith(runner));
if (process.platform === 'win32') {
  // Windows' own history of what was once installed.
  const system = /AppListBackup|CloudStore|UserAssist|AppCompat|\\Search\\/i;
  for (const root of ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion', 'HKCU\\Software\\Classes']) {
    let out = '';
    try {
      out = run('reg', ['query', root, '/s', '/f', 'minelens'], { maxBuffer: 64e6 });
    } catch {
      // `reg` fails when it finds nothing, which is the point.
    }
    let key = '';
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith('HKEY')) key = line;
      if (/minelens/i.test(line) && !system.test(key) && !/MineLens-win\.exe/.test(line)) left.push(line === key ? key : `${key} ->${line}`);
    }
  }
}
if (left.length) throw new Error(`Han quedado restos:\n${left.join('\n')}`);
if (!existsSync(shot)) throw new Error('¡Se ha borrado una captura del juego!');
const alive = process.platform === 'win32' ? run('tasklist', []) : run('ps', ['-axo', 'command']);
const still = alive.split('\n').filter((l) => /MineLens(\.exe|\.app|\.AppImage| Helper)|llama-server/.test(l));
if (still.length) throw new Error(`Siguen en marcha:\n${still.join('\n')}`);
console.log('Desinstalada sin restos, y las capturas del juego siguen en su sitio.');
