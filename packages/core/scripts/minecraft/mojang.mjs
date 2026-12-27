// What Mojang publishes about each version, and what it takes to read it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
// By default Node gives each address a quarter of a second, which is not always enough.
net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
async function get(url, tries = 4) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res;
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((r) => setTimeout(r, 5000));
    return get(url, tries - 1);
  }
}

/** The details of a release: the newest one, unless told which. */
export async function release(id) {
  const manifest = await (await get(MANIFEST)).json();
  const wanted = id || manifest.latest.release;
  const entry = manifest.versions.find((v) => v.id === wanted && v.type === 'release');
  if (!entry) throw new Error(`No hay ninguna versión publicada que se llame ${wanted}.`);
  return (await get(entry.url)).json();
}

async function download({ url, sha1 }, file) {
  if (existsSync(file)) return;
  const data = Buffer.from(await (await get(url)).arrayBuffer());
  if (createHash('sha1').update(data).digest('hex') !== sha1) throw new Error(`Descarga dañada: ${url}`);
  writeFileSync(file, data);
}

/** Downloads a version into `dir`, runs its data generator, and unpacks what the catalogues need. */
export async function unpack(details, dir, java) {
  mkdirSync(dir, { recursive: true });
  const at = (...p) => path.join(dir, ...p);
  await download(details.downloads.server, at('server.jar'));
  await download(details.downloads.client, at('client.jar'));
  await download(details.assetIndex, at('assets.json'));
  const spanish = JSON.parse(readFileSync(at('assets.json'), 'utf8')).objects['minecraft/lang/es_es.json'].hash;
  await download({ url: `https://resources.download.minecraft.net/${spanish.slice(0, 2)}/${spanish}`, sha1: spanish }, at('es_es.json'));
  if (!existsSync(at('out'))) {
    execFileSync(java, ['-DbundlerMainClass=net.minecraft.data.Main', '-jar', 'server.jar', '--reports', '--server', '--output', 'out'], { cwd: dir, stdio: 'ignore' });
  }
  execFileSync('unzip', ['-qo', 'client.jar', 'assets/minecraft/lang/en_us.json', 'assets/minecraft/textures/item/*_spawn_egg.png', 'assets/minecraft/textures/block/*_ore.png',
    'assets/minecraft/textures/colormap/grass.png', 'assets/minecraft/textures/font/ascii.png', 'net/minecraft/client/gui/components/debug/*', '-d', 'client'], { cwd: dir });
  return { out: at('out'), client: at('client'), spanish: at('es_es.json') };
}

/** The game's own answers about some seeds, or null when it can no longer be asked the way Truth.java does. */
export function ask(dir, java) {
  const jars = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name));
      else if (e.name.endsWith('.jar')) jars.push(path.join(d, e.name));
    }
  };
  walk(path.join(dir, 'versions'));
  walk(path.join(dir, 'libraries'));
  try {
    return execFileSync(java, ['-cp', jars.join(path.delimiter), path.join(import.meta.dirname, 'Truth.java'), '1500', '8633425267723862481', '42', '-7'], {
      cwd: dir,
      encoding: 'utf8',
      maxBuffer: 2 ** 28,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    console.error(String(e.stderr ?? e).split('\n').filter((l) => !/^(\[|WARNING)/.test(l)).slice(0, 8).join('\n'));
    return null;
  }
}
