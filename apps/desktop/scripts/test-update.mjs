// CI only: packages the same app as version 0.0.1, looking for updates on this machine instead of GitHub, installs it
// and waits for it to replace itself with the version that `npm run dist` left in release/.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';

if (!process.env.CI) throw new Error('Solo en CI: instalaría una versión vieja encima de la tuya.');

const root = path.join(import.meta.dirname, '..');
const release = path.join(root, 'release');
const old = path.join(root, 'release-old');
const { build, version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const PORT = 4599;

const config = path.join(root, 'old-version.json');
writeFileSync(
  config,
  JSON.stringify({
    ...build,
    directories: { output: 'release-old' },
    extraMetadata: { version: '0.0.1' },
    publish: [{ provider: 'generic', url: `http://127.0.0.1:${PORT}` }],
    linux: { ...build.linux, target: ['AppImage'] },
  }),
);
execSync('npx electron-builder --publish never --config old-version.json', { cwd: root, stdio: 'inherit' });

http
  .createServer((req, res) => {
    const file = path.join(release, path.basename(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!existsSync(file)) return res.writeHead(404).end();
    const { size } = statSync(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Number(range[2]) : size - 1;
    console.log(req.method, path.basename(file), req.headers.range ?? '');
    res.writeHead(range ? 206 : 200, {
      'content-length': end - start + 1,
      'accept-ranges': 'bytes',
      ...(range && { 'content-range': `bytes ${start}-${end}/${size}` }),
    });
    createReadStream(file, { start, end }).pipe(res);
  })
  .listen(PORT, '127.0.0.1');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
let current;
let running;

if (process.platform === 'win32') {
  const dir = path.join(process.env.LOCALAPPDATA, 'Programs', 'minelens-desktop');
  const exe = path.join(dir, 'MineLens.exe');
  execFileSync(path.join(old, 'MineLens-win.exe'), ['/S']);
  current = () => execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`], { encoding: 'utf8' }).trim();
  running = () => /MineLens\.exe/.test(execFileSync('tasklist', { encoding: 'utf8' }));
  spawn(exe, ['--hidden'], { detached: true, stdio: 'ignore' }).unref();
} else {
  const file = path.join(homedir(), 'MineLens.AppImage');
  execFileSync('cp', [path.join(old, 'MineLens-linux.AppImage'), file]);
  execFileSync('chmod', ['+x', file]);
  const wanted = hash(path.join(release, 'MineLens-linux.AppImage'));
  current = () => (existsSync(file) && hash(file) === wanted ? version : '0.0.1');
  running = () => /MineLens|minelens/.test(execFileSync('ps', ['-axo', 'comm'], { encoding: 'utf8' }));
  const env = { ...process.env, APPIMAGE_EXTRACT_AND_RUN: '1', ELECTRON_DISABLE_SANDBOX: '1' };
  spawn(file, ['--no-sandbox', '--hidden'], { detached: true, stdio: 'ignore', env }).unref();
}

console.log('Instalada la', current());
for (let i = 0; ; i++) {
  await wait(3000);
  let now = '';
  try {
    now = current();
  } catch {
    // Half way through: the program is being replaced.
  }
  if (now.startsWith(version)) break;
  if (i > 100) throw new Error(`Sigue en la ${now}`);
}
await wait(8000);
if (!running()) throw new Error('Se ha actualizado, pero no ha vuelto a arrancar.');
console.log(`Actualizada sola a la ${version} y en marcha.`);

// Leaves the machine quiet for the next test.
if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/IM', 'MineLens.exe']);
// The brackets keep pkill from matching this very command.
else execSync("pkill -KILL -f '[M]ineLens.AppImage'; pkill -KILL -x minelens; true", { shell: '/bin/bash' });
process.exit(0);
