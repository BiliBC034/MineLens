import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { Installer } from '../src/installer.ts';
import { Library } from '../src/library.ts';
import { MODEL_FILES, type ModelFile } from '../src/models.ts';
import { Pipeline } from '../src/pipeline.ts';
import { Worlds } from '../src/worlds.ts';

const temp = () => fs.mkdtemp(path.join(os.tmpdir(), 'minelens-test-'));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean) {
  for (let i = 0; i < 500; i++) {
    if (ok()) return;
    await wait(20);
  }
  throw new Error('timeout');
}

const content = (name: string) => Buffer.from(name.repeat(50_000));
const model = (name: string): ModelFile => ({
  name: MODEL_FILES[Number(name)].name,
  url: `https://models.test/${name}`,
  size: content(name).length,
  sha256: createHash('sha256').update(content(name)).digest('hex'),
});

/** A model store that hands each file out in pieces, and can be paused half way. */
function store(t: { after: (fn: () => void) => void }) {
  const real = globalThis.fetch;
  t.after(() => (globalThis.fetch = real));
  const state = { requests: [] as string[], pauseAt: '', corrupt: '' };
  globalThis.fetch = async (url, init) => {
    const name = String(url).split('/').pop()!;
    const range = Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get('range') ?? '')?.[1] ?? 0);
    state.requests.push(`${name}@${range}`);
    const body = Buffer.from(content(name).subarray(range));
    if (state.corrupt === name) body[0] ^= 1;
    const stream = new ReadableStream({
      async start(c) {
        c.enqueue(body.subarray(0, body.length / 2));
        while (state.pauseAt === name && !init?.signal?.aborted) await wait(5);
        if (init?.signal?.aborted) return c.error(init.signal.reason);
        c.enqueue(body.subarray(body.length / 2));
        c.close();
      },
    });
    return new Response(stream, { status: range ? 206 : 200 });
  };
  return state;
}

test('goes on with a download where it was left, and clears away what older versions used', async (t) => {
  const dir = await temp();
  const web = store(t);
  const files = [model('0'), model('1')];
  const progress: number[] = [];
  const make = () => new Installer({ modelDir: dir, files, onProgress: (p) => progress.push(p) });
  const names = async () => (await fs.readdir(dir)).sort();
  await fs.writeFile(path.join(dir, 'Qwen3.5-0.8B-Q8_0.gguf'), 'old');
  // As the computer leaves it when it is switched off half way.
  await fs.writeFile(path.join(dir, `${files[1].name}.part`), content('1').subarray(0, 20_000));

  const installer = make();
  installer.tidy();
  assert.deepEqual(await names(), [`${files[1].name}.part`]);
  assert.equal(installer.isComplete, false);
  assert.equal(installer.size, files[0].size + files[1].size);
  await installer.install();
  assert.deepEqual(web.requests, ['0@0', '1@20000']);
  assert.equal(installer.isComplete, true);
  assert.deepEqual(await names(), files.map((f) => f.name).sort());
  assert.ok(progress.every((p) => p >= 0 && p <= 1) && progress.at(-1)! > 0.99);
  await make().install();
  assert.equal(web.requests.length, 2);
  await fs.rm(dir, { recursive: true });
});

test('never keeps a damaged model', async (t) => {
  const dir = await temp();
  const web = store(t);
  const installer = new Installer({ modelDir: dir, files: [model('1')], onProgress: () => {} });
  web.corrupt = '1';
  await assert.rejects(installer.install());
  assert.deepEqual(await fs.readdir(dir), []);
  web.corrupt = '';
  await installer.install();
  assert.equal(installer.isComplete, true);
  await fs.rm(dir, { recursive: true });
});

/** Speaks like llama-server: always picks the second option, and writes down what it is asked to describe. */
const FAKE_ENGINE = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), http = require('http');
const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
http.createServer((req, res) => {
  const send = (o) => res.end(JSON.stringify(o));
  if (req.url === '/health') return send({});
  if (req.url === '/props') return send({ media_marker: '<m>' });
  let body = '';
  req.on('data', (d) => (body += d)).on('end', () => {
    if (req.url === '/completion') return send({ completion_probabilities: [{ top_logprobs: [{ token: 'B', logprob: -0.01 }] }] });
    const [system, user] = JSON.parse(body).messages;
    fs.appendFileSync(path.join(__dirname, 'asked'), JSON.stringify([system.content, user.content[1].text]) + '\\n');
    send({ choices: [{ message: { content: 'Una casa.' } }] });
  });
}).listen(Number(arg('--port')), '127.0.0.1');
`;

test('descriptions: only if wanted, once the game is closed, and again when what is known changes', { skip: process.platform === 'win32' }, async (t) => {
  const dir = await temp();
  await fs.writeFile(path.join(dir, 'llama-server'), FAKE_ENGINE, { mode: 0o755 });
  const shots = path.join(dir, 'game', 'screenshots');
  await fs.mkdir(shots, { recursive: true });
  await sharp({ create: { width: 320, height: 200, channels: 3, background: '#345' } }).png().toFile(path.join(shots, '2026-01-02_03.04.05.png'));

  const library = new Library(path.join(dir, 'library.json'));
  const worlds = new Worlds(path.join(dir, 'worlds.json'));
  let captions = false;
  const pipeline = new Pipeline({
    library,
    worlds,
    installer: { isComplete: true },
    binDir: dir,
    modelDir: dir,
    thumbDir: path.join(dir, 'thumbs'),
    gameDirs: () => [path.join(dir, 'game')],
    language: () => 'es',
    captions: () => captions,
    cloud: () => null,
    onSignedOut: () => {},
    onChange: () => {},
    onNewShot: () => {},
  });
  // Also when something fails: a forgotten engine would keep the whole test run from ending.
  t.after(() => pipeline.stop());
  const asked = async () => (await fs.readFile(path.join(dir, 'asked'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as [string, string]);
  const mine = () => library.all().find((e) => e.path.startsWith(shots))!;
  const idle = () => !pipeline.busy && !pipeline.pending;

  pipeline.scan();
  await until(() => mine()?.finds !== undefined && idle());
  assert.equal(mine().caption, undefined);
  assert.deepEqual(await asked(), []);

  // While somebody plays, the computer is theirs.
  captions = true;
  pipeline.gameSince = 1;
  pipeline.kick();
  await wait(300);
  assert.equal(mine().caption, undefined);
  pipeline.gameSince = null;
  pipeline.kick();
  await until(() => mine().caption !== undefined && idle());
  assert.equal(mine().caption, 'Una casa.');
  assert.match((await asked())[0][0], /Minecraft/);

  // Once is enough, until its owner says what it really is.
  pipeline.kick();
  await wait(200);
  assert.equal((await asked()).length, 1);
  library.edit(mine().id, { structure: 'igloo', found: ['polar_bear'] });
  pipeline.kick();
  while ((await asked()).length < 2) await wait(20);
  await until(idle);
  assert.match((await asked())[1][1], /la estructura es: Iglú; se ve: Oso polar/);

  // The ones from before 0.7 are written again.
  library.patch(mine().id, { caption: 'Un mundo de bloques.', captioned: true });
  pipeline.kick();
  await until(() => mine().caption === 'Una casa.' && idle());
  pipeline.stop();
  await wait(300);
  // What is still to be written would bring the folder back.
  library.flush();
  worlds.flush();
  await fs.rm(dir, { recursive: true });
});

test('ores and mobs wait for the game to close', { skip: process.platform === 'win32' }, async (t) => {
  const dir = await temp();
  await fs.writeFile(path.join(dir, 'llama-server'), FAKE_ENGINE, { mode: 0o755 });
  const shots = path.join(dir, 'game', 'screenshots');
  await fs.mkdir(shots, { recursive: true });
  const file = path.join(shots, '2026-01-02_03.04.05.png');
  await sharp({ create: { width: 320, height: 200, channels: 3, background: '#456' } }).png().toFile(file);
  const library = new Library(path.join(dir, 'library.json'));
  const worlds = new Worlds(path.join(dir, 'worlds.json'));
  const pipeline = new Pipeline({
    library,
    worlds,
    installer: { isComplete: true },
    binDir: dir,
    modelDir: dir,
    thumbDir: path.join(dir, 'thumbs'),
    gameDirs: () => [path.join(dir, 'game')],
    language: () => 'es',
    captions: () => false,
    cloud: () => null,
    onSignedOut: () => {},
    onChange: () => {},
    onNewShot: () => {},
  });
  t.after(() => pipeline.stop());
  const mine = () => library.all().find((e) => e.path === file);

  pipeline.gameSince = 1;
  pipeline.scan();
  await until(() => mine()?.tags !== undefined && !pipeline.busy);
  assert.equal(mine()!.finds, undefined);

  pipeline.gameSince = null;
  pipeline.kick();
  await until(() => mine()!.finds !== undefined && !pipeline.busy);
  assert.equal(pipeline.pending, 0);
  assert.ok(mine()!.finds!.some((f) => f.value === 'spawner'));
  pipeline.stop();
  await wait(300);
  // What is still to be written would bring the folder back.
  library.flush();
  worlds.flush();
  await fs.rm(dir, { recursive: true });
});
