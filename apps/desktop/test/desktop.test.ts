import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { decodeFields, encodeFields } from '../src/cloud.ts';
import { Engine } from '../src/engine.ts';
import { parseCommandLine } from '../src/game.ts';
import { readNbt } from '../src/nbt.ts';
import { listSaves, worldFor, worldFromLog } from '../src/saves.ts';
import { cleanCaption, knownOf, questionsFor, readOptions, weighStructure } from '../src/vision.ts';

test('finds the game folder in real-world command lines', () => {
  const vanilla = String.raw`"C:\Program Files\Java\javaw.exe" -Xmx4G net.minecraft.client.main.Main --username x --accessToken SECRET --gameDir C:\Users\Ana Pi\AppData\Roaming\.minecraft --assetsDir C:\a`;
  assert.deepEqual(parseCommandLine(vanilla), { gameDir: String.raw`C:\Users\Ana Pi\AppData\Roaming\.minecraft` });
  assert.deepEqual(parseCommandLine(String.raw`javaw.exe KnotClient --gameDir "D:\mis juegos\mc" --version 1`), {
    gameDir: String.raw`D:\mis juegos\mc`,
  });
  assert.deepEqual(parseCommandLine('java\0net.minecraft.client.main.Main\0--gameDir\0/home/ana/mi mc\0--version\x001\0'), {
    gameDir: '/home/ana/mi mc',
  });
  const prism = parseCommandLine('java -Djava.library.path=/home/ana/PrismLauncher/instances/Uno dos/natives org.prismlauncher.EntryPoint');
  assert.equal(prism?.gameDir, path.normalize('/home/ana/PrismLauncher/instances/Uno dos/.minecraft'));
});

test('ignores servers and other java programs', () => {
  assert.equal(parseCommandLine('java -jar server.jar nogui --gameDir /srv'), null);
  assert.equal(parseCommandLine('java -jar idea.jar'), null);
});

test('knows the world a screenshot was taken in, and is not fooled by chat', () => {
  const day = new Date(2026, 6, 17);
  const at = (h: number, m: number) => new Date(2026, 6, 17, h, m).getTime();
  const log = [
    "[10:00:00] [Server thread/INFO]: Saving chunks for level 'ServerLevel[pruebas]'/minecraft:overworld",
    '[11:00:00] [Render thread/INFO]: Stopping singleplayer server as player logged out',
    '[12:00:00] [Render thread/INFO]: Connecting to play.example.net, 25565',
    '[12:05:00] [Render thread/INFO]: [CHAT] <eva>: Connecting to evil.example, 1',
    '[13:00:00] [Render thread/INFO]: Connecting to 10.0.0.2, 25570',
  ].join('\n');
  assert.deepEqual(worldFromLog(log, day, at(10, 30)), { world: 'pruebas', local: true });
  assert.deepEqual(worldFromLog(log, day, at(11, 30)), { world: undefined, local: false });
  assert.deepEqual(worldFromLog(log, day, at(12, 30)), { world: 'play.example.net', local: false });
  assert.deepEqual(worldFromLog(log, day, at(13, 30)), { world: '10.0.0.2:25570', local: false });
});

/** Just enough of the NBT format to make a save. */
type Nbt = { [key: string]: Nbt | string | bigint };
function nbt(value: Nbt): Buffer {
  const text = (s: string) => {
    const b = Buffer.from(s);
    return Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]);
  };
  const payload = (v: Nbt | string | bigint): [number, Buffer] => {
    if (typeof v === 'string') return [8, text(v)];
    if (typeof v === 'bigint') {
      const b = Buffer.alloc(8);
      b.writeBigInt64BE(v);
      return [4, b];
    }
    const parts = Object.entries(v).map(([k, x]) => {
      const [type, body] = payload(x);
      return Buffer.concat([Buffer.from([type]), text(k), body]);
    });
    return [10, Buffer.concat([...parts, Buffer.from([0])])];
  };
  return gzipSync(Buffer.concat([Buffer.from([10, 0, 0]), payload(value)[1]]));
}

async function game() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'minelens-test-'));
  const write = async (file: string, data: string | Buffer) => {
    await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await fs.writeFile(path.join(dir, file), data);
  };
  return { dir, write };
}

test('reads seeds that do not fit in a JavaScript number', () => {
  const tag = readNbt(nbt({ Data: { LevelName: 'ñandú', WorldGenSettings: { seed: -8633425267723862481n } } }));
  assert.deepEqual(tag, { Data: { LevelName: 'ñandú', WorldGenSettings: { seed: -8633425267723862481n } } });
});

test('finds the seed of saves from old and new versions, and skips broken ones', async () => {
  const { dir, write } = await game();
  await write('saves/viejo/level.dat', nbt({ Data: { LevelName: 'viejo', WorldGenSettings: { seed: 42n }, Version: { Name: '1.21.4' } } }));
  await write('saves/nuevo/level.dat', nbt({ Data: { LevelName: 'nuevo', Version: { Name: '26.4.1' } } }));
  await write('saves/nuevo/data/minecraft/world_gen_settings.dat', nbt({ data: { seed: 8633425267723862481n } }));
  await write('saves/roto/level.dat', 'nada');
  assert.deepEqual(await listSaves([dir]), [
    { name: 'nuevo', seed: '8633425267723862481', version: '26.4.1' },
    { name: 'viejo', seed: '42', version: '1.21.4' },
  ]);
  await fs.rm(dir, { recursive: true });
});

test('knows a world that was reopened and has not been named in the log yet', async () => {
  const { dir, write } = await game();
  const now = new Date();
  const clock = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  await write('saves/a/level.dat', nbt({ Data: { LevelName: 'A', WorldGenSettings: { seed: 1n } } }));
  await write('saves/a/session.lock', '');
  await write('saves/b/level.dat', nbt({ Data: { LevelName: 'B', WorldGenSettings: { seed: 2n } } }));
  await write('saves/b/session.lock', '');
  await fs.utimes(path.join(dir, 'saves/a/session.lock'), now, new Date(now.getTime() - 60_000));
  await write('logs/latest.log', `[${clock}] [Server thread/INFO]: Starting integrated minecraft server version 26.4.1\n`);
  const found = await worldFor(path.join(dir, 'screenshots', 'x.png'), now.getTime() + 500);
  assert.deepEqual(found, { name: 'B', seed: '2' });
  await fs.rm(dir, { recursive: true });
});

test('finds the world of an old picture in the log of its session', async () => {
  const { dir, write } = await game();
  const line = (time: string, text: string) => `[${time}] [Server thread/INFO]: ${text}\n`;
  await write('logs/2026-07-17-1.log.gz', gzipSync(line('10:00:00', 'Connecting to a.example, 25565') + line('11:00:00', 'x')));
  await write('logs/2026-07-17-2.log.gz', gzipSync(line('12:00:00', 'Connecting to b.example, 25565') + line('13:00:00', 'x')));
  const at = (h: number, m: number) => worldFor(path.join(dir, 'screenshots', 'x.png'), new Date(2026, 6, 17, h, m).getTime());
  assert.deepEqual(await at(10, 30), { name: 'a.example' });
  assert.deepEqual(await at(12, 30), { name: 'b.example' });
  assert.equal(await at(15, 0), undefined);
  await fs.rm(dir, { recursive: true });
});

test('closing while the engine starts leaves nothing running', { skip: process.platform === 'win32' }, async () => {
  const { dir, write } = await game();
  // Stands for an engine that is still loading: it answers nobody and ignores polite requests to stop.
  await write('llama-server', `#!/bin/sh\necho $$ >> "${dir}/pids"\ntrap '' TERM\nwhile :; do sleep 0.1; done\n`);
  await fs.chmod(path.join(dir, 'llama-server'), 0o755);
  const engine = new Engine(dir, 'model', 'vision');
  const asked = assert.rejects(engine.chat({}));
  const pids = async () => (await fs.readFile(path.join(dir, 'pids'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map(Number);
  while (!(await pids()).length) await new Promise((r) => setTimeout(r, 20));
  engine.close();
  await asked;
  await assert.rejects(engine.chat({}));
  const all = await pids();
  assert.equal(all.length, 1);
  assert.throws(() => process.kill(all[0], 0));
  await fs.rm(dir, { recursive: true });
});

test('turns symbol probabilities into calibrated odds', () => {
  const [best, second] = readOptions(new Map([['B', 0.81], ['A', 0.09], ['zz', 0.1]]), ['day', 'night']);
  assert.equal(best.value, 'night');
  assert.ok(best.p > 0.6 && best.p < 0.81, String(best.p));
  assert.ok(Math.abs(best.p + second.p - 1) < 1e-9);
  assert.throws(() => readOptions(new Map([['Z', 1]]), ['day', 'night']));
});

test('only asks about structures that can be there', () => {
  const ids = (shot: object) => questionsFor({ ...SHOT, ...shot })[0].options.map(([id]) => id);
  assert.ok(ids({ dimension: 'the_end' }).includes('end_city') && !ids({ dimension: 'the_end' }).includes('village'));
  assert.ok(ids({ gameVersion: '26.4.1' }).includes('abandoned_camp'));
  assert.ok(!ids({ gameVersion: '26.1.2' }).includes('abandoned_camp'));
  assert.ok(!questionsFor({ ...SHOT, dimension: 'overworld' }).some((q) => q.key === 'dimension'));
});

const SHOT = { id: 'a', file: 'a.png', takenAt: 0, width: 1, height: 1 };

test('the seed settles what the model doubts, and what it cannot be', () => {
  // A real witch hut: seed 8633425267723862481, seen from 19 blocks away.
  const seen = [
    { value: 'none', p: 0.35 },
    { value: 'igloo', p: 0.33 },
    { value: 'swamp_hut', p: 0.32 },
  ];
  const there = { ...SHOT, x: -1704, y: 83, z: -1937 };
  const world = { id: 'w', name: 'w', seed: '8633425267723862481', editedAt: 0 };
  assert.deepEqual(weighStructure(seen, there), { maybe: ['igloo', 'swamp_hut'] });
  assert.equal(weighStructure(seen, there, world).sure?.value, 'swamp_hut');
  assert.equal(weighStructure(seen, SHOT, world).sure, undefined);
});

test('tidies captions', () => {
  assert.equal(cleanCaption('Un mundo de bloques con torres azules. Y más cosas.'), 'Torres azules.');
  assert.equal(cleanCaption('Se observa una torre, un lago, y un cort'), 'Una torre, un lago.');
  assert.equal(cleanCaption('The image shows a tall tower. It is blue.'), 'A tall tower.');
  assert.equal(cleanCaption('Un túnel oscuro con arena en un mundo de Minecraft.'), 'Un túnel oscuro con arena.');
  assert.equal(cleanCaption('A cow by a lake in Minecraft.'), 'A cow by a lake.');
  assert.equal(cleanCaption(''), '');
});

test('Firestore values survive a round trip', () => {
  const value = { a: 1, b: -12.345, c: 'x', d: true, list: ['a', 'b'], tags: { sky: { value: 'day', p: 0.9 } } };
  assert.deepEqual(decodeFields(encodeFields({ ...value, gone: undefined })), value);
});

test('the describing model is told what is known, and nothing that cannot be seen', () => {
  const shot = { id: 'a', file: '', takenAt: 0, width: 0, height: 0 };
  const said = (value: string) => ({ value, p: 0.9 });
  assert.deepEqual(knownOf(shot, 'es'), []);
  assert.deepEqual(knownOf({ ...shot, y: 90, dimension: 'overworld', biome: 'jungle', tags: { structure: said('jungle_pyramid'), sky: said('day'), place: said('forest') } }, 'es'), [
    'la estructura es: Templo de la jungla',
    'bioma: Jungla',
    'es de día',
  ]);
  // Deep down there is neither sky nor jungle, whatever is above.
  assert.deepEqual(knownOf({ ...shot, y: -30, dimension: 'overworld', biome: 'jungle', tags: { sky: said('night') }, finds: [said('diamond_ore')] }, 'en'), ['in view: Diamond ore']);
  // What its owner says wins.
  assert.deepEqual(knownOf({ ...shot, dimension: 'the_nether', structure: 'none', found: [], tags: { structure: said('fortress') }, finds: [said('blaze')] }, 'en'), ['it is in the Nether']);
});
