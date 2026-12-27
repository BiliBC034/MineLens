import { cpSync, rmSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = path.join(import.meta.dirname, '..');
const out = path.join(root, 'dist');
rmSync(out, { recursive: true, force: true });

const shared = { bundle: true, platform: 'node', target: 'node24', external: ['electron', 'sharp'], logLevel: 'info' };
await build({ ...shared, entryPoints: [path.join(root, 'src/main.ts')], format: 'esm', outfile: path.join(out, 'main.js') });
await build({ ...shared, entryPoints: [path.join(root, 'src/preload.ts')], format: 'cjs', outfile: path.join(out, 'preload.cjs') });
cpSync(path.join(root, '../ui/dist'), path.join(out, 'ui'), { recursive: true });
