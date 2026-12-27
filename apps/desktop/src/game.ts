import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface Game {
  pid: number;
  gameDir?: string;
}

/**
 * Tells whether a java command line is the Minecraft client, and where its game folder is.
 * The command line also carries the player's access token: never log it, store it or return it.
 */
export function parseCommandLine(cmd: string): { gameDir?: string } | null {
  const client =
    /net\.minecraft\.client\.main\.Main|KnotClient|--gameDir|org\.prismlauncher\.EntryPoint|org\.multimc\.EntryPoint|com\.moonsworth\.lunar|net\.badlion/i;
  if (!client.test(cmd) || /\bnogui\b/.test(cmd)) return null;
  const arg = /--gameDir[= ]"([^"]+)"|"--gameDir=([^"]+)"|"--gameDir" "([^"]+)"|--gameDir[=\s\0]([^\0]+?)(?=\0|\s--|\s*$)/.exec(cmd);
  const dir = arg?.slice(1).find(Boolean);
  if (dir) return { gameDir: dir };
  // Prism passes the arguments through stdin, but its library path sits inside the instance.
  const instance = /-Djava\.library\.path=([^\0"]*?[\\/]instances[\\/][^\\/"\0]+)[\\/]/.exec(cmd);
  if (instance) return { gameDir: path.join(instance[1], '.minecraft') };
  return {};
}

type JavaProcess = { pid: number; command: () => Promise<string> };

async function javaProcesses(): Promise<JavaProcess[]> {
  if (process.platform === 'win32') {
    const { stdout } = await run('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8e6 });
    return [...stdout.matchAll(/^"javaw?\.exe","(\d+)"/gim)].map((m) => ({
      pid: Number(m[1]),
      command: async () => {
        const script = `(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(m[1])}").CommandLine`;
        const out = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true });
        return out.stdout;
      },
    }));
  }
  if (process.platform === 'darwin') {
    const { stdout } = await run('ps', ['-axww', '-o', 'pid=,command='], { maxBuffer: 8e6 });
    return stdout
      .split('\n')
      .map((l) => /^\s*(\d+)\s+(.*java.*)$/.exec(l))
      .filter((m) => m !== null)
      .map((m) => ({ pid: Number(m[1]), command: async () => m[2] }));
  }
  const pids = (await fs.readdir('/proc')).filter((d) => /^\d+$/.test(d));
  const found = await Promise.all(
    pids.map(async (pid) => {
      const comm = await fs.readFile(`/proc/${pid}/comm`, 'utf8').catch(() => '');
      if (!/^java/.test(comm)) return null;
      return { pid: Number(pid), command: () => fs.readFile(`/proc/${pid}/cmdline`, 'utf8') };
    }),
  );
  return found.filter((p) => p !== null);
}

/** Polls for the Minecraft client. A command line is only read once per process. */
export class GameWatcher {
  private known = new Map<number, Game | null>();
  private timer?: NodeJS.Timeout;
  private running = false;

  private onStart: (game: Game) => void;
  private onStop: () => void;

  constructor(
    onStart: (game: Game) => void,
    onStop: () => void,
  ) {
    this.onStart = onStart;
    this.onStop = onStop;
  }

  get isRunning() {
    return this.running;
  }

  start(intervalMs = 5000) {
    const tick = async () => {
      await this.poll().catch(() => {});
      this.timer = setTimeout(tick, intervalMs);
    };
    void tick();
  }

  stop() {
    clearTimeout(this.timer);
  }

  async poll() {
    const procs = await javaProcesses();
    const alive = new Set(procs.map((p) => p.pid));
    for (const pid of this.known.keys()) if (!alive.has(pid)) this.known.delete(pid);
    for (const p of procs) {
      if (this.known.has(p.pid)) continue;
      const info = parseCommandLine(await p.command().catch(() => ''));
      const game = info && { pid: p.pid, ...info };
      this.known.set(p.pid, game);
      if (game) this.onStart(game);
    }
    const now = [...this.known.values()].some(Boolean);
    if (this.running && !now) this.onStop();
    this.running = now;
  }
}
