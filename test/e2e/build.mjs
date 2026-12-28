// The site and the desktop app for the end-to-end tests: the real code with its controls marked, and the site pointed
// at the emulators.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { markControls } from './controls.mjs';

const root = path.join(import.meta.dirname, '../..');
const out = path.join(import.meta.dirname, '.build');
fs.rmSync(out, { recursive: true, force: true });

/** The cookie notice only offers measuring once somebody answers for the data, so here somebody does. */
const testOwner = {
  name: 'test-owner',
  enforce: 'pre',
  transform: (code, id) =>
    id.endsWith('/lib/site.ts')
      ? code.replace(/OWNER = \{[^}]*\}/, "OWNER = { name: 'Persona de Prueba', email: 'prueba@example.com' }").replace(/MEASUREMENT_ID = '[^']*'/, "MEASUREMENT_ID = 'G-TEST12345'")
      : null,
};

const ui = (outDir, plugins) =>
  build({
    root: path.join(root, 'apps/ui'),
    configFile: path.join(root, 'apps/ui/vite.config.ts'),
    logLevel: 'warn',
    build: { outDir: path.join(out, outDir), emptyOutDir: true },
    plugins,
  });

process.env.VITE_EMULATORS = '1';
await ui('site', [markControls(), testOwner]);
delete process.env.VITE_EMULATORS;
await ui('ui', [markControls()]);
execFileSync(process.execPath, [path.join(root, 'apps/desktop/scripts/build.mjs'), path.join(out, 'app/dist'), path.join(out, 'ui')], { stdio: ['ignore', 'ignore', 'inherit'] });
fs.copyFileSync(path.join(root, 'apps/desktop/package.json'), path.join(out, 'app/package.json'));
