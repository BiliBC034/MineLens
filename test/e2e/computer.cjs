// Loaded by Electron before the app: the parts of a computer that a test cannot have for real. The cloud is the
// emulators, the AI engine always gives the same answer, and whatever would open outside the window is written down.
const childProcess = require('node:child_process');
const { syncBuiltinESMExports } = require('node:module');
const path = require('node:path');
const { dialog, shell } = require('electron');

const real = globalThis.fetch;
globalThis.fetch = (url, init) =>
  real(
    String(url)
      .replace('https://firestore.googleapis.com', process.env.E2E_FIRESTORE)
      .replace(/https:\/\/(identitytoolkit|securetoken)\.googleapis\.com/, `${process.env.E2E_AUTH}/$1.googleapis.com`),
    init,
  );

const { spawn } = childProcess;
childProcess.spawn = (command, args, options) =>
  /^llama-server/.test(path.basename(command))
    ? spawn(process.execPath, [path.join(__dirname, 'engine.cjs'), ...args], { ...options, cwd: __dirname, env: { ...options.env, ELECTRON_RUN_AS_NODE: '1' } })
    : spawn(command, args, options);
syncBuiltinESMExports();

const outside = (globalThis.outside = { opened: [], revealed: [], folder: '' });
shell.openExternal = async (url) => void outside.opened.push(url);
shell.showItemInFolder = (file) => void outside.revealed.push(file);
dialog.showOpenDialog = async () => ({ canceled: !outside.folder, filePaths: outside.folder ? [outside.folder] : [] });
