import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const IDLE_MS = 90_000;

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer().on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });

/** Runs one model with llama.cpp, only while there are pictures to look at. */
export class Engine {
  private child?: ChildProcess;
  private url = '';
  private key = '';
  private starting?: Promise<void>;
  private idle?: NodeJS.Timeout;

  private binDir: string;
  private model: string;
  private vision: string;

  constructor(
    binDir: string,
    model: string,
    vision: string,
  ) {
    this.binDir = binDir;
    this.model = model;
    this.vision = vision;
  }

  private async start() {
    const exe = path.join(this.binDir, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
    const port = await freePort();
    this.key = randomBytes(24).toString('hex');
    this.url = `http://127.0.0.1:${port}`;
    // The game comes first: a third of the cores, below normal priority.
    const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 3)));
    const child = spawn(
      exe,
      ['-m', this.model, '--mmproj', this.vision, '--host', '127.0.0.1', '--port', String(port), '-c', '4096', '-np', '1',
        '-t', String(threads), '--jinja', '--reasoning-budget', '0', '--no-webui'],
      { cwd: this.binDir, stdio: 'ignore', windowsHide: true, env: { ...process.env, LLAMA_API_KEY: this.key } },
    );
    this.child = child;
    let gone = false;
    child.on('error', () => (gone = true));
    child.on('exit', () => {
      gone = true;
      if (this.child === child) this.child = undefined;
    });
    if (child.pid) {
      try {
        os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
      } catch {
        // Not allowed on some systems; it only means a little less headroom for the game.
      }
    }
    for (let i = 0; i < 240; i++) {
      if (gone) throw new Error('El motor de IA no ha podido arrancar.');
      const ok = await fetch(`${this.url}/health`).then((r) => r.ok, () => false);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 500));
    }
    this.stop();
    throw new Error('El motor de IA tarda demasiado en arrancar.');
  }

  async chat(body: object): Promise<ChatResponse> {
    clearTimeout(this.idle);
    if (!this.child) this.starting ??= this.start().finally(() => (this.starting = undefined));
    await this.starting;
    try {
      const res = await fetch(`${this.url}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) throw new Error(`Motor de IA: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return (await res.json()) as ChatResponse;
    } finally {
      clearTimeout(this.idle);
      this.idle = setTimeout(() => this.stop(), IDLE_MS);
    }
  }

  stop() {
    clearTimeout(this.idle);
    this.child?.kill();
    this.child = undefined;
  }
}

export interface ChatResponse {
  choices: {
    message: { content: string };
    logprobs?: { content: { token: string; top_logprobs: { token: string; logprob: number }[] }[] };
  }[];
}
