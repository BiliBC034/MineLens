import fs from 'node:fs/promises';
import path from 'node:path';

/** The world or server a log was in at `time`, from the game's own log. */
export function worldFromLog(log: string, day: Date, time: number): string | undefined {
  let world: string | undefined;
  for (const line of log.split('\n')) {
    const at = /^\[(\d\d):(\d\d):(\d\d)\]/.exec(line) ?? /^\[\S+ (\d\d):(\d\d):(\d\d)/.exec(line);
    if (at) {
      const t = new Date(day);
      t.setHours(Number(at[1]), Number(at[2]), Number(at[3]), 0);
      if (t.getTime() > time + 1000) break;
    }
    // Chat can contain anything, so it must not be able to pretend to be one of these.
    if (line.includes('[CHAT]')) continue;
    const server = /: Connecting to ([^,\s]+), (\d+)/.exec(line);
    if (server) world = server[2] === '25565' ? server[1] : `${server[1]}:${server[2]}`;
    const level = /'?ServerLevel\[(.+?)\]'?\/minecraft:/.exec(line);
    if (level) world = level[1];
    if (/: Stopping singleplayer server|: Starting integrated minecraft server/.test(line)) world = undefined;
  }
  return world;
}

/** Only answers for screenshots taken during the session that `latest.log` covers. */
export async function worldFor(screenshot: string, takenAt: number): Promise<string | undefined> {
  const file = path.join(path.dirname(path.dirname(screenshot)), 'logs', 'latest.log');
  try {
    const stat = await fs.stat(file);
    const day = new Date(takenAt);
    if (stat.mtimeMs < takenAt - 60_000 || stat.mtimeMs - takenAt > 12 * 3600_000) return undefined;
    if (stat.mtime.toDateString() !== day.toDateString() || stat.size > 50e6) return undefined;
    return worldFromLog(await fs.readFile(file, 'utf8'), day, takenAt);
  } catch {
    return undefined;
  }
}
