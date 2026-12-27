import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import type { ChatResponse } from '../src/engine.ts';
import { decodeFields, encodeFields } from '../src/cloud.ts';
import { parseCommandLine } from '../src/game.ts';
import { cleanCaption, pickOption } from '../src/vision.ts';
import { worldFromLog } from '../src/world.ts';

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
  assert.equal(worldFromLog(log, day, at(10, 30)), 'pruebas');
  assert.equal(worldFromLog(log, day, at(11, 30)), undefined);
  assert.equal(worldFromLog(log, day, at(12, 30)), 'play.example.net');
  assert.equal(worldFromLog(log, day, at(13, 30)), '10.0.0.2:25570');
});

test('turns letter probabilities into a decision', () => {
  const answer = (top: [string, number][]) =>
    ({
      choices: [
        {
          message: { content: '' },
          logprobs: { content: [{ token: '', top_logprobs: top.map(([token, p]) => ({ token, logprob: Math.log(p) })) }] },
        },
      ],
    }) as ChatResponse;
  const d = pickOption(answer([['B', 0.8], ['A', 0.1], ['Z', 0.1]]), ['day', 'night']);
  assert.equal(d.value, 'night');
  assert.ok(d.p > 0.8 && d.p < 0.9);
  assert.throws(() => pickOption(answer([['Z', 1]]), ['day', 'night']));
});

test('tidies captions', () => {
  assert.equal(cleanCaption('Un mundo de bloques con torres azules. Y más cosas.'), 'Torres azules.');
  assert.equal(cleanCaption('Se observa una torre, un lago, y un cort'), 'Una torre, un lago.');
  assert.equal(cleanCaption(''), '');
});

test('Firestore values survive a round trip', () => {
  const value = { a: 1, b: -12.345, c: 'x', d: true, tags: { sky: { value: 'day', p: 0.9 } } };
  assert.deepEqual(decodeFields(encodeFields({ ...value, gone: undefined })), value);
});
