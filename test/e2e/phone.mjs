// The Android app for the end-to-end tests: the same code as the site for them, inside the real app.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '../..');
const android = path.join(root, 'apps/mobile/android');
const dist = path.join(root, 'apps/ui/dist');
const run = (command, args, options) => execFileSync(command, args, { stdio: 'inherit', cwd: root, ...options });

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(import.meta.dirname, '.build/site'), dist, { recursive: true });
try {
  run('npm', ['run', 'sync', '-w', 'apps/mobile']);
} finally {
  // Nobody should publish this one by mistake.
  fs.rmSync(dist, { recursive: true, force: true });
}
// An old version, so that the app says that there is a newer one.
run('./gradlew', ['assembleDebug', '--console=plain', '-q'], { cwd: android, env: { ...process.env, VERSION_NAME: '0.0.1' } });
fs.copyFileSync(path.join(android, 'app/build/outputs/apk/debug/app-debug.apk'), path.join(import.meta.dirname, '.build/app.apk'));
