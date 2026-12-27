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
  /** Off while the game runs: the graphics card is busy, and a stutter is worse than a wait. */
  useGpu = true;
  /** Set when the graphics card let us down, so that it is not tried again until the app restarts. */
  private static gpuFailed = false;
  private onGpu = false;
  private closed = false;
  /** Counts the times it was stopped on purpose, to tell that apart from a crash. */
  private stops = 0;
  private child?: ChildProcess;
  private url = '';
  private key = '';
  /** Where the engine expects the picture in a raw prompt; it makes up a new one each time it starts. */
  private marker = '';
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
    if (this.closed) throw new Error('closed');
    const { stops } = this;
    if (this.useGpu && !Engine.gpuFailed) {
      try {
        await this.launch(true);
        return;
      } catch (e) {
        if (this.stops !== stops) throw e;
        console.error(e);
        Engine.gpuFailed = true;
      }
    }
    await this.launch(false);
  }

  private async launch(gpu: boolean) {
    const { stops } = this;
    this.onGpu = gpu;
    const exe = path.join(this.binDir, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
    const port = await freePort();
    if (this.stops !== stops) throw new Error('stopped');
    this.key = randomBytes(24).toString('hex');
    this.url = `http://127.0.0.1:${port}`;
    // The game comes first: a third of the cores, below normal priority.
    const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 3)));
    const child = spawn(
      exe,
      ['-m', this.model, '--mmproj', this.vision, '--host', '127.0.0.1', '--port', String(port), '-c', '4096', '-np', '1',
        // Unless told otherwise, it keeps up to 8 GB of pictures it has already seen, and no picture is seen twice.
        '--cache-ram', '0',
        '-t', String(threads), '--jinja', '--reasoning-budget', '0', '--no-webui',
        ...(gpu ? [] : ['--device', 'none', '--gpu-layers', '0', '--no-mmproj-offload'])],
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
      if (ok) {
        const props = await fetch(`${this.url}/props`, { headers: { authorization: `Bearer ${this.key}` } });
        this.marker = ((await props.json()) as { media_marker?: string }).media_marker ?? '<__media__>';
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    this.stop();
    throw new Error('El motor de IA tarda demasiado en arrancar.');
  }

  chat(body: object): Promise<ChatResponse> {
    return this.post('/v1/chat/completions', body);
  }

  /**
   * Probabilities of the next token after a raw prompt. `{image}` marks where the picture goes. The engine keeps what
   * it has already read, so asking again with a longer prompt only costs the new words.
   */
  async nextToken(prompt: string, jpeg: Buffer): Promise<Map<string, number>> {
    const res = await this.post<CompletionResponse>('/completion', () => ({
      prompt: { prompt_string: prompt.replace('{image}', this.marker), multimodal_data: [jpeg.toString('base64')] },
      n_predict: 1,
      temperature: 0,
      n_probs: 100,
      cache_prompt: true,
    }));
    return new Map(res.completion_probabilities[0]?.top_logprobs.map((t) => [t.token, Math.exp(t.logprob)]));
  }

  private async post<T>(path: string, body: object | (() => object)): Promise<T> {
    clearTimeout(this.idle);
    if (this.child && this.onGpu && !this.useGpu) this.stop();
    const { stops } = this;
    if (!this.child) this.starting ??= this.start().finally(() => (this.starting = undefined));
    await this.starting;
    try {
      const res = await fetch(this.url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
        body: JSON.stringify(typeof body === 'function' ? body() : body),
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) throw new Error(`Motor de IA: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return (await res.json()) as T;
    } catch (e) {
      // Out of video memory, a driver that resets… the next attempt goes to the processor.
      if (this.onGpu && this.stops === stops) Engine.gpuFailed = true;
      throw e;
    } finally {
      clearTimeout(this.idle);
      this.idle = setTimeout(() => this.stop(), IDLE_MS);
    }
  }

  stop() {
    this.stops++;
    clearTimeout(this.idle);
    // It has nothing to save, and while it loads a model it would not listen to a polite request.
    this.child?.kill('SIGKILL');
    this.child = undefined;
  }

  /** For good: the app is closing, and nothing may start the engine again behind its back. */
  close() {
    this.closed = true;
    this.stop();
  }
}

export interface ChatResponse {
  choices: { message: { content: string } }[];
}

interface CompletionResponse {
  completion_probabilities: { top_logprobs: { token: string; logprob: number }[] }[];
}
