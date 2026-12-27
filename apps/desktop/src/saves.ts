import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { SavedWorld } from '@minelens/core';
import { readNbt, type Tag } from './nbt.ts';

const at = (tag: Tag | undefined, ...keys: string[]): Tag | undefined => {
  let t = tag;
  for (const k of keys) t = t && typeof t === 'object' && !Array.isArray(t) ? t[k] : undefined;
  return t;
};

/** Name, seed and version of a single-player save. */
export async function readSave(dir: string): Promise<SavedWorld | null> {
  try {
    const level = readNbt(await fs.readFile(path.join(dir, 'level.dat')));
    const name = at(level, 'Data', 'LevelName');
    if (typeof name !== 'string') return null;
    // 1.16 and later, then the older place, then the separate file that 26.x uses.
    let seed = at(level, 'Data', 'WorldGenSettings', 'seed') ?? at(level, 'Data', 'RandomSeed');
    if (seed === undefined) {
      const settings = await fs.readFile(path.join(dir, 'data', 'minecraft', 'world_gen_settings.dat')).then(readNbt, () => undefined);
      seed = at(settings, 'data', 'seed') ?? at(settings, 'seed');
    }
    const version = at(level, 'Data', 'Version', 'Name');
    return {
      name,
      ...(typeof seed === 'bigint' && { seed: String(seed) }),
      ...(typeof version === 'string' && { version }),
    };
  } catch {
    return null;
  }
}

const savesOf = async (gameDir: string) => {
  const root = path.join(gameDir, 'saves');
  const names = await fs.readdir(root).catch(() => []);
  return names.map((n) => path.join(root, n));
};

export async function listSaves(gameDirs: string[]): Promise<SavedWorld[]> {
  const dirs = (await Promise.all(gameDirs.map(savesOf))).flat();
  const found = (await Promise.all(dirs.map(readSave))).filter((w) => w !== null);
  const unique = new Map(found.map((w) => [w.name, w]));
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** What the log says about where the player was at `time`. */
export function worldFromLog(log: string, day: Date, time: number): { world?: string; local: boolean } {
  let world: string | undefined;
  let local = false;
  for (const line of log.split('\n')) {
    const t = /^\[(\d\d):(\d\d):(\d\d)\]/.exec(line) ?? /^\[\S+ (\d\d):(\d\d):(\d\d)/.exec(line);
    if (t) {
      const when = new Date(day);
      when.setHours(Number(t[1]), Number(t[2]), Number(t[3]), 0);
      if (when.getTime() > time + 1000) break;
    }
    // Chat can contain anything, so it must not be able to pretend to be one of these.
    if (line.includes('[CHAT]')) continue;
    const server = /: Connecting to ([^,\s]+), (\d+)/.exec(line);
    if (server) {
      world = server[2] === '25565' ? server[1] : `${server[1]}:${server[2]}`;
      local = false;
    }
    const level = /'?ServerLevel\[(.+?)\]'?\/minecraft:/.exec(line);
    if (level) {
      world = level[1];
      local = true;
    }
    if (/: Starting integrated minecraft server/.test(line)) {
      world = undefined;
      local = true;
    }
    if (/: Stopping singleplayer server/.test(line)) {
      world = undefined;
      local = false;
    }
  }
  return { world, local };
}

/** The text of the log that was being written at `time`, if it is still there. */
async function logAt(dir: string, time: number): Promise<{ text: string; current: boolean } | undefined> {
  const latest = path.join(dir, 'latest.log');
  const stat = await fs.stat(latest).catch(() => null);
  const day = new Date(time);
  if (stat && stat.size < 50e6 && stat.mtimeMs >= time - 60_000 && stat.mtime.toDateString() === day.toDateString()) {
    const text = await fs.readFile(latest, 'utf8');
    if (covers(text, day, time, stat.mtimeMs)) return { text, current: true };
  }
  // Older sessions are kept as 2026-12-27-1.log.gz, named after the day they were in.
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const old = (await fs.readdir(dir).catch(() => [])).filter((f) => f.startsWith(`${date}-`) && f.endsWith('.log.gz'));
  for (const name of old) {
    const text = await fs.readFile(path.join(dir, name)).then((b) => gunzipSync(b, { maxOutputLength: 50e6 }).toString('utf8'), () => '');
    if (covers(text, day, time)) return { text, current: false };
  }
  return undefined;
}

function covers(log: string, day: Date, time: number, end?: number): boolean {
  const times = [...log.matchAll(/^\[(?:\S+ )?(\d\d):(\d\d):(\d\d)/gm)];
  if (!times.length) return false;
  const at = (m: RegExpExecArray | RegExpMatchArray) => new Date(day).setHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
  return at(times[0]) <= time + 1000 && (end ?? at(times.at(-1)!)) >= time - 60_000;
}

/** The world or server a screenshot was taken in, as long as the game keeps the log of that session. */
export async function worldFor(screenshot: string, takenAt: number): Promise<SavedWorld | undefined> {
  const gameDir = path.dirname(path.dirname(screenshot));
  try {
    const log = await logAt(path.join(gameDir, 'logs'), takenAt);
    if (!log) return undefined;
    const { world, local } = worldFromLog(log.text, new Date(takenAt), takenAt);
    if (!local) return world ? { name: world } : undefined;

    const dirs = await savesOf(gameDir);
    if (world) {
      const saves = await Promise.all(dirs.map(readSave));
      return saves.find((s) => s?.name === world) ?? { name: world };
    }
    if (!log.current) return undefined;
    // A reopened world is not named in the log until its first autosave, but opening it touches its lock.
    let open: { dir: string; time: number } | undefined;
    for (const dir of dirs) {
      const time = await fs.stat(path.join(dir, 'session.lock')).then((s) => s.mtimeMs, () => 0);
      if (time && time <= takenAt + 1000 && (!open || time > open.time)) open = { dir, time };
    }
    return open && ((await readSave(open.dir)) ?? undefined);
  } catch {
    return undefined;
  }
}
