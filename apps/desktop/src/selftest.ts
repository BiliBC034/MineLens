import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { GameWatcher } from './game.ts';
import { decode } from './images.ts';

/** `MineLens --self-test`: checks in CI that the packaged app has its native parts and can use them. */
export async function selfTest(binDir: string) {
  const png = await sharp({ create: { width: 640, height: 400, channels: 3, background: '#234' } }).png().toBuffer();
  const { width, thumb } = await decode(png);
  if (width !== 640 || !thumb.length) throw new Error('sharp');

  const exe = path.join(binDir, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
  const { stdout, stderr } = await promisify(execFile)(exe, ['--version'], { cwd: binDir });
  if (!/version/.test(stdout + stderr)) throw new Error('llama-server');

  await new GameWatcher(
    () => {},
    () => {},
  ).poll();
}
