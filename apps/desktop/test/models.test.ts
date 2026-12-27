import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { Installer } from '../src/installer.ts';
import { Library } from '../src/library.ts';
import { DECIDER_FILES, type ModelFile, WRITER_FILES } from '../src/models.ts';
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
  name: WRITER_FILES.concat(DECIDER_FILES)[Number(name)].name,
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

test('downloads the decision model first, and stops the other when nobody wants it', async (t) => {
  const dir = await temp();
  const web = store(t);
  const [writer, decider] = [model('0'), model('2')];
  let wanted = [decider, writer];
  const progress: number[] = [];
  const files: boolean[] = [];
  const installer: Installer = new Installer({
    modelDir: dir,
    wanted: () => wanted,
    onProgress: (p) => progress.push(p),
    onFile: () => files.push(installer.has([decider])),
  });

  web.pauseAt = '0';
  const done = installer.install();
  await until(() => web.requests.length === 2 && installer.hasSome([writer]));
  assert.deepEqual(web.requests, ['2@0', '0@0']);
  assert.deepEqual(files, [true]);
  assert.equal(installer.isComplete, false);

  // Descriptions are turned off half way through.
  wanted = [decider];
  installer.refresh();
  await done;
  assert.equal(installer.isComplete, true);
  assert.equal(installer.has([writer]), false);
  assert.equal(installer.hasSome([writer]), true);

  // Turned on again: it goes on from where it was.
  wanted = [decider, writer];
  web.pauseAt = '';
  await installer.install();
  assert.match(web.requests[2], /^0@[1-9]/);
  assert.equal(installer.isComplete, true);
  assert.ok(progress.every((p) => p >= 0 && p <= 1) && progress.at(-1)! > 0.99);

  await installer.remove([writer]);
  assert.equal(installer.hasSome([writer]), false);
  assert.equal(installer.has([decider]), true);
  await fs.rm(dir, { recursive: true });
});

test('never keeps a damaged model', async (t) => {
  const dir = await temp();
  const web = store(t);
  const file = model('1');
  const installer = new Installer({ modelDir: dir, wanted: () => [file], onProgress: () => {}, onFile: () => {} });
  web.corrupt = '1';
  await assert.rejects(installer.install());
  assert.equal(installer.hasSome([file]), false);
  web.corrupt = '';
  await installer.install();
  assert.equal(installer.has([file]), true);
  await fs.rm(dir, { recursive: true });
});

/** Speaks like llama-server: always picks the second option, and describes slowly when there is a `slow` file. */
const FAKE_ENGINE = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), http = require('http');
const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
fs.appendFileSync(path.join(__dirname, 'started'), path.basename(arg('-m')) + '\\n');
http.createServer((req, res) => {
  const send = (o) => res.end(JSON.stringify(o));
  if (req.url === '/health') return send({});
  if (req.url === '/props') return send({ media_marker: '<m>' });
  req.resume().on('end', () => {
    if (req.url === '/completion') return send({ completion_probabilities: [{ top_logprobs: [{ token: 'B', logprob: -0.01 }] }] });
    fs.appendFileSync(path.join(__dirname, 'asked'), 'x');
    const answer = () => send({ choices: [{ message: { content: 'Una casa.' } }] });
    const slow = () => (fs.existsSync(path.join(__dirname, 'slow')) ? setTimeout(slow, 20) : answer());
    slow();
  });
}).listen(Number(arg('--port')), '127.0.0.1');
`;

test('descriptions can be turned off, even while one is being written', { skip: process.platform === 'win32' }, async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const dir = await temp();
  await fs.writeFile(path.join(dir, 'llama-server'), FAKE_ENGINE, { mode: 0o755 });
  const shots = path.join(dir, 'game', 'screenshots');
  await fs.mkdir(shots, { recursive: true });
  const picture = (name: string, colour: string) =>
    sharp({ create: { width: 320, height: 200, channels: 3, background: colour } }).png().toFile(path.join(shots, name));
  await picture('2026-01-02_03.04.05.png', '#345');

  const library = new Library(path.join(dir, 'library.json'));
  let captions = false;
  const pipeline = new Pipeline({
    library,
    worlds: new Worlds(path.join(dir, 'worlds.json')),
    installer: { has: () => true },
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
  const started = async () => (await fs.readFile(path.join(dir, 'started'), 'utf8')).trim().split('\n');
  const mine = () => library.all().filter((e) => e.path.startsWith(shots));
  const idle = () => !pipeline.busy && !pipeline.pending;

  // Off: it is tagged, and the describing model is never even loaded.
  pipeline.scan();
  await until(() => mine().length === 1 && mine()[0].tags !== undefined && idle());
  assert.equal(mine()[0].caption, undefined);
  assert.ok(!(await started()).includes(WRITER_FILES[0].name));

  // On: the pictures that were waiting get theirs.
  captions = true;
  pipeline.kick();
  await until(() => mine()[0].caption !== undefined && idle());
  assert.equal(mine()[0].caption, 'Una casa.');

  // Off in the middle of one: it is not an error, and nothing is left half done.
  await fs.writeFile(path.join(dir, 'slow'), '');
  await picture('2026-01-02_03.04.06.png', '#543');
  pipeline.scan();
  const asked = () => fs.readFile(path.join(dir, 'asked'), 'utf8').then((x) => x.length);
  while ((await asked()) < 2) await wait(20);
  captions = false;
  pipeline.stopWriter();
  await until(idle);
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(mine().filter((e) => e.caption).length, 1);

  // And on again.
  await fs.rm(path.join(dir, 'slow'));
  captions = true;
  pipeline.kick();
  await until(() => mine().every((e) => e.caption) && idle());
  pipeline.stop();
  await wait(500);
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
  const pipeline = new Pipeline({
    library,
    worlds: new Worlds(path.join(dir, 'worlds.json')),
    installer: { has: () => true },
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
  await fs.rm(dir, { recursive: true });
});
