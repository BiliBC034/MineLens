// Puts llama.cpp's server for this platform in vendor/llama. Pinned build, checked against its published SHA-256.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BUILD = 'b13368';
const ASSETS = {
  'win32-x64': [`llama-${BUILD}-bin-win-cpu-x64.zip`, '6ddc1b22f4d41c191097cb1474e6ccc64d76f006c2b178cb04c61e64cddc103f'],
  'darwin-arm64': [`llama-${BUILD}-bin-macos-arm64.tar.gz`, '615d610946ca893197d29d6fe4fced29db4a65aafc06c6883617902cdf8b066c'],
  'linux-x64': [`llama-${BUILD}-bin-ubuntu-x64.tar.gz`, '20bc773e5520fd593df1cd7f51d9845f4b7e565296fbda940db739727358ba83'],
};

const platform = process.argv[2] ?? `${process.platform}-${process.arch}`;
const asset = ASSETS[platform];
if (!asset) throw new Error(`No hay motor de IA para ${platform}`);
const [name, sha256] = asset;

const out = path.join(import.meta.dirname, '..', 'vendor', 'llama');
const stamp = path.join(out, 'BUILD');
if (existsSync(stamp) && readFileSync(stamp, 'utf8') === name) process.exit(0);

const res = await fetch(`https://github.com/ggml-org/llama.cpp/releases/download/${BUILD}/${name}`);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const bytes = Buffer.from(await res.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error(`${name}: el hash no coincide`);

const tmp = mkdtempSync(path.join(tmpdir(), 'llama-'));
const archive = path.join(tmp, name);
writeFileSync(archive, bytes);
const files = path.join(tmp, 'files');
mkdirSync(files);
// Windows' own tar reads zip files; Git Bash's does not.
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
if (name.endsWith('.zip') && process.platform !== 'win32') execFileSync('unzip', ['-q', archive, '-d', files]);
else execFileSync(tar, ['-xf', archive, '-C', files]);

const inner = readdirSync(files);
const from = inner.length === 1 ? path.join(files, inner[0]) : files;
rmSync(out, { recursive: true, force: true });
// Only the server and its libraries: the command line tools are not used.
cpSync(from, out, {
  recursive: true,
  verbatimSymlinks: true,
  filter: (src) => {
    const base = path.basename(src);
    return src === from || /^llama-server(\.exe)?$|^LICENSE|\.(dll|metal)$|\.so(\.|$)|\.dylib$/.test(base);
  },
});
writeFileSync(stamp, name);
rmSync(tmp, { recursive: true, force: true });
console.log(`${name} -> ${out}`);
