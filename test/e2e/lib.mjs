// What the end-to-end tests share: the site as it is published, two kinds of people, and the desktop app. Everything
// talks to the Firebase emulators, and never to the real project.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import playwright from 'playwright-core';
import { translate } from '../../packages/core/src/index.ts';
import { capture } from './captures.mjs';
import { Usage, recorder } from './controls.mjs';

export const ROOT = path.join(import.meta.dirname, '../..');
const BUILD = path.join(import.meta.dirname, '.build');
const SITE = 'https://minelens.bilibc.me';
const { FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST } = process.env;
if (!FIRESTORE_EMULATOR_HOST || !FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Only against the emulators: npm run test:e2e');
const EMULATORS = [`http://${FIRESTORE_EMULATOR_HOST}`, `http://${FIREBASE_AUTH_EMULATOR_HOST}`];

const redirect = ([firestore, auth]) => {
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) =>
    real(
      String(url)
        .replace('https://firestore.googleapis.com', firestore)
        .replace(/https:\/\/(identitytoolkit|securetoken)\.googleapis\.com/, `${auth}/$1.googleapis.com`),
      init,
    );
};
redirect(EMULATORS);
const { Cloud, signInWithGoogle } = await import('../../apps/desktop/src/cloud.ts');
const { decode, cloudCopy } = await import('../../apps/desktop/src/images.ts');
const { requestGoogleToken } = await import('../../apps/desktop/src/link.ts');

/* The site, with the headers and addresses that firebase.json gives it. */

const { hosting } = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
const CSP = hosting.headers[0].headers[0].value.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:*").replace('frame-src ', 'frame-src http://127.0.0.1:* ');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };

export async function site() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x').pathname;
    const file = path.join(BUILD, 'site', url === '/' || /^\/(privacidad|cookies|terminos)$/.test(url) ? 'index.html' : url);
    if (!file.startsWith(BUILD) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/* Small things that every test needs. */

/** What the interface says for a key, as `t('save')` does inside it. */
export const speak = (lang) => (key, vars) => translate(lang, key, vars);
export const t = speak('es');

/** Waits until something is so, and says what it was if it never is. A page that is loading again is not an answer yet. */
export async function eventually(read, wanted, message) {
  for (const end = Date.now() + 20_000; ; ) {
    try {
      assert.deepEqual(await read(), wanted, message);
      return;
    } catch (e) {
      const later = e instanceof assert.AssertionError || /context was destroyed/.test(e.message);
      if (!later || Date.now() > end) throw e;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

export const cards = (page) => page.locator('.gallery li');
export const openCard = (page, n) => page.locator('.gallery li button').nth(n).click();
export const tab = (page, name) => page.locator('header nav').getByRole('button', { name, exact: true }).click();

/* Browsers. */

/** Which one the site is tested with: `chromium`, which is the Chrome that is installed, `firefox` or `webkit`. */
export const BROWSER = process.env.E2E_BROWSER ?? 'chromium';
/** Everything that this run has shown and touched, on the site, in the desktop app and in the phone's. */
export const usage = { site: new Usage(), app: new Usage(), phone: new Usage() };

let browser;
export const openBrowser = async () =>
  (browser ??= await playwright[BROWSER].launch(BROWSER === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {}));
const open = new Set();
/** What is still open belongs to a test that has failed: what happened in it is kept, to be looked at afterwards. */
export async function closeBrowser() {
  let n = 0;
  for (const context of open) await context.tracing.stop({ path: path.join(BUILD, `traces/${BROWSER}-${++n}.zip`) }).catch(() => {});
  await browser?.close();
}

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, ...(BROWSER !== 'firefox' && { isMobile: true }) };

/** Playwright only sees some of the downloads of the other browsers, so there the page keeps what it would have saved. */
function keepDownloads() {
  const blobs = new Map();
  const real = URL.createObjectURL;
  URL.createObjectURL = (blob) => {
    const url = real.call(URL, blob);
    blobs.set(url, blob);
    return url;
  };
  const keep = async (link) => (window.kept = { name: link.download, bytes: [...new Uint8Array(await blobs.get(link.href).arrayBuffer())] });
  const { click } = HTMLAnchorElement.prototype;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) void keep(this);
    else click.call(this);
  };
  addEventListener('click', (e) => {
    const link = e.target.closest?.('a[download]');
    if (!link) return;
    e.preventDefault();
    void keep(link);
  });
}

/** Presses something that saves a file, and gives the file. */
export async function download(page, press) {
  if (BROWSER === 'chromium') {
    const [file] = await Promise.all([page.waitForEvent('download'), press()]);
    return { name: file.suggestedFilename(), bytes: Buffer.concat(await (await file.createReadStream()).toArray()) };
  }
  await page.evaluate(() => void (window.kept = undefined));
  await press();
  const file = await (await page.waitForFunction(() => window.kept)).jsonValue();
  return { ...file, bytes: Buffer.from(file.bytes) };
}

/** A browser of its own, that complains about every error in the page. */
export async function visitor(url, options = {}) {
  const context = await (await openBrowser()).newContext({ viewport: { width: 1240, height: 820 }, locale: 'es-ES', ...options });
  if (BROWSER === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.exposeBinding('controlUsed', (_, event, id) => usage.site.record(event, id));
  await context.addInitScript(recorder);
  await context.addInitScript(() => {
    // Phones have a menu to send things; here it only writes down what it was given.
    navigator.share = async (what) => void (window.shared = what);
    // Nobody has a mail program here, and some browsers would wait for one.
    addEventListener('click', (e) => e.target.closest?.('a[href^="mailto:"]') && e.preventDefault());
  });
  if (BROWSER !== 'chromium') await context.addInitScript(keepDownloads);
  await context.tracing.start({ screenshots: true, snapshots: true });
  open.add(context);
  const page = await context.newPage();
  const errors = watch(page);
  if (url) await page.goto(url);
  const close = async () => {
    open.delete(context);
    await context.close();
  };
  return { page, context, errors, close };
}

/**
 * What goes wrong in a page. A picture asked for just before leaving, the port of a computer that has finished, or the
 * statistics that Google's sign-in would like to send, and the site does not let it, do not count. Neither does what the
 * phone says when somebody closes the menu for sending, or when there was nothing to clean.
 */
export function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_CONNECTION_REFUSED|ERR_ABORTED|Cross-Origin-Opener-Policy|gen_204|Share canceled|'rmdir' failed/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

let people = 0;
/** Google's window, as the emulator shows it: a new account, or the one with the `email` given. */
export async function googleWindow(page, open, email) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), open()]);
  await popup.waitForLoadState();
  if (email) await popup.locator('.js-reuse-account', { hasText: email }).click();
  else {
    await popup.getByText('Add new account').click();
    // Its own button makes up names from a short list, and two people have ended up being the same one.
    await popup.locator('#email-input').fill(`persona-${process.pid}-${++people}@example.com`);
    await popup.locator('#sign-in').click();
  }
}

/** A computer that is signed in with a token of Google's, and uploads pictures. */
export async function uploader(token) {
  const session = await signInWithGoogle(token);
  const cloud = new Cloud(session);
  return {
    session,
    cloud,
    /** `more` is what the computer knows of each (world, tags…), and `edit` what the person has said about it. */
    async upload(pictures) {
      const ids = [];
      for (const { more, edit, ...picture } of pictures) {
        const png = await capture(picture);
        const { id, width, height, f3, thumb } = await decode(png);
        const takenAt = Date.UTC(2026, 0, 1, 12, ids.length);
        await cloud.upload({ id, file: `${id}.png`, takenAt, width, height, ...f3, ...more }, { thumb, image: await cloudCopy(png) });
        if (edit) await cloud.pushEdit(id, { ...edit, editedAt: Date.now() });
        ids.push(id);
      }
      return ids;
    },
  };
}

/** Somebody with an account, a browser and a computer. */
export async function person(url, options) {
  const visit = await visitor(undefined, options);
  const { page } = visit;
  // Through the site's own page for computers.
  const open = async (address) => {
    await page.goto(address.replace(SITE, url));
    await googleWindow(page, () => page.getByRole('button', { name: 'Conectar con Google' }).click());
  };
  const computer = await uploader(await requestGoogleToken((address) => void open(address).catch((e) => console.error(e)), 'es'));
  // The page that says so is the last one of the connection; leaving before would cut it short.
  await page.getByText('Ordenador conectado').waitFor();
  return {
    ...visit,
    ...computer,
    async enter() {
      await page.goto('about:blank');
      await page.goto(url);
      await page.locator('.shell').waitFor();
      const no = page.getByRole('button', { name: t('cookiesNo'), exact: true });
      if (await no.isVisible()) await no.click();
    },
  };
}

/** Somebody on the site to share things with: they have an album of their own, and come to other people's. */
export async function friend(url) {
  const bru = await person(url);
  const { page } = bru;
  return {
    ...bru,
    /** Starts one with a picture in it, and gives its invitation. */
    async album() {
      await bru.cloud.pushWorld({ id: 'b', name: 'Survival', seed: '8633425267723862481', version: '26.4.1', editedAt: 1 });
      await bru.upload([{ at: [40, 70, 40], colour: [10, 200, 120], more: { finds: [{ value: 'pig', p: 0.9 }] }, edit: { worldId: 'b' } }]);
      await bru.enter();
      const link = await startAlbum({ page, t }, 'Survival', 'Bru');
      // The picture follows, and a computer only looks every now and then.
      const { id } = (await stored('albums')).find((a) => a.owner === bru.session.uid);
      await eventually(async () => (await stored(`albums/${id}/shots`)).length, 1);
      return link;
    },
    async join(link) {
      await page.goto('about:blank');
      await page.goto(link.replace(/^https:\/\/[^/]+/, url));
      await page.getByLabel(t('nickname')).fill('Bru');
      await page.getByRole('button', { name: t('join'), exact: true }).click();
      await page.getByText(t('albumWith', { n: 1 })).first().waitFor();
    },
  };
}

/** Shares a world from its section, and gives the address that the others will open. */
export async function startAlbum({ page, t }, world, nickname) {
  await tab(page, t('worlds'));
  await page.locator('.page li', { hasText: world }).getByRole('button', { name: t('share') }).click();
  await page.getByLabel(t('nickname')).fill(nickname);
  await page.getByRole('button', { name: t('shareStart'), exact: true }).click();
  return page.getByLabel(t('link'), { exact: true }).inputValue();
}

/** Everything under a path, as the owner of the project would see it. */
export async function stored(where) {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/minelens-f3d7d/databases/(default)/documents/${where}?pageSize=300`, {
    headers: { authorization: 'Bearer owner' },
  });
  const plain = (v) => ('arrayValue' in v ? (v.arrayValue.values ?? []).map(plain) : 'mapValue' in v ? fields(v.mapValue) : Object.values(v)[0]);
  const fields = (d) => Object.fromEntries(Object.entries(d.fields ?? {}).map(([k, v]) => [k, plain(v)]));
  return ((await res.json()).documents ?? []).map((d) => ({ $id: d.name.split('/').at(-1), ...fields(d) }));
}

/* The desktop app. */

/** Where Minecraft keeps its things under somebody's own folder. */
const GAME = { win32: 'AppData/Roaming/.minecraft', darwin: 'Library/Application Support/minecraft' }[process.platform] ?? '.minecraft';

/** A computer with Minecraft, and nothing of MineLens yet but the models, which nobody is going to download here. */
export async function newComputer(pictures) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'minelens-e2e-'));
  const { MODEL_FILES } = await import('../../apps/desktop/src/models.ts');
  const models = path.join(home, 'data/models');
  fs.mkdirSync(models, { recursive: true });
  for (const { name, size } of MODEL_FILES) {
    // Of the right size, and nothing in them.
    fs.writeFileSync(path.join(models, name), '');
    fs.truncateSync(path.join(models, name), size);
  }
  const game = path.join(home, GAME);
  const shots = path.join(game, 'screenshots');
  fs.mkdirSync(shots, { recursive: true });
  const take = async (name, picture) => fs.writeFileSync(path.join(shots, `${name}.png`), await capture(picture));
  for (const [name, picture] of Object.entries(pictures)) await take(name, picture);
  /** A world of one's own, with the little of `level.dat` that the app looks at. */
  const save = (name, seed, version) => {
    const text = (s) => Buffer.concat([Buffer.from([s.length >> 8, s.length & 255]), Buffer.from(s)]);
    const tag = (type, key, ...value) => Buffer.concat([Buffer.from([type]), text(key), ...value]);
    const long = Buffer.alloc(8);
    long.writeBigInt64BE(seed);
    const [compound, string, end] = [10, 8, Buffer.from([0])];
    const level = tag(compound, '', tag(compound, 'Data', tag(string, 'LevelName', text(name)), tag(4, 'RandomSeed', long), tag(compound, 'Version', tag(string, 'Name', text(version)), end), end), end);
    fs.mkdirSync(path.join(game, 'saves', name), { recursive: true });
    fs.writeFileSync(path.join(game, 'saves', name, 'level.dat'), gzipSync(level));
  };
  const running = [];
  /** Whatever happens in the test, no window may stay open, or the run would never end. */
  const remove = async () => {
    for (const close of running) await close();
    // Windows takes a moment to let go of the files of a program that has just ended.
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  };
  return { home, game, take, save, running, remove };
}

/** A window that something else covers stops drawing, and then nothing in it can be pressed. */
const AWAKE = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
/** Asking for the keychain of a Mac opens a window that nobody is there to answer. */
const KEYCHAIN = process.platform === 'darwin' ? ['--use-mock-keychain'] : [];

export async function desktop({ home, running }, lang = 'es') {
  // Each system says in its own way which language it is in, so the first time it is told as if it had been chosen.
  const config = path.join(home, 'data/config.json');
  if (!fs.existsSync(config)) fs.writeFileSync(config, JSON.stringify({ language: lang }));
  const electron = await playwright._electron.launch({
    // Says where the program is, and downloads it if it is not there yet.
    executablePath: createRequire(import.meta.url)('electron'),
    args: ['-r', path.join(import.meta.dirname, 'computer.cjs'), ...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.join(BUILD, 'app'), `--user-data-dir=${path.join(home, 'data')}`, ...AWAKE, ...KEYCHAIN],
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      APPDATA: path.join(home, 'AppData/Roaming'),
      LOCALAPPDATA: path.join(home, 'AppData/Local'),
      XDG_CONFIG_HOME: path.join(home, '.config'),
      XDG_DATA_HOME: path.join(home, '.local/share'),
      XDG_CACHE_HOME: path.join(home, '.cache'),
      E2E_FIRESTORE: EMULATORS[0],
      E2E_AUTH: EMULATORS[1],
    },
  });
  const program = electron.process();
  let ended = false;
  const gone = new Promise((done) => program.once('exit', () => done((ended = true))));
  const close = async () => {
    if (ended) return;
    const late = setTimeout(() => program.kill('SIGKILL'), 10_000);
    await electron.close().catch(() => {});
    await gone;
    clearTimeout(late);
  };
  running.push(close);
  await electron.context().exposeBinding('controlUsed', (_, event, id) => usage.app.record(event, id));
  const page = await electron.firstWindow();
  await page.evaluate(recorder);
  const errors = watch(page);
  const outside = () => electron.evaluate(() => globalThis.outside);
  return {
    page,
    electron,
    errors,
    gone,
    outside,
    /** The folder that the person will choose the next time they are asked for one. */
    choosing: (folder) => electron.evaluate((_, f) => void (globalThis.outside.folder = f), folder),
    /** Presses something that sends the person to their browser, and says where. */
    async opens(press) {
      const before = (await outside()).opened.length;
      await press();
      for (;;) {
        const url = (await outside()).opened[before];
        if (url) return url.replace(SITE, '');
        await page.waitForTimeout(50);
      }
    },
    close,
  };
}

/* The Android app. */

const PACKAGE = 'app.minelens';

/** The app on the phone or emulator that is plugged in, just installed. */
export async function phone() {
  const [device] = await playwright._android.devices();
  if (!device) throw new Error('There is no Android device: start an emulator first');
  const shell = async (command) => (await device.shell(command)).toString();
  const adb = (...args) => execFileSync('adb', ['-s', device.serial(), ...args], { stdio: 'pipe' });
  // The emulators of this computer, as if they were on the phone.
  for (const { port } of EMULATORS.map((e) => new URL(e))) adb('reverse', `tcp:${port}`, `tcp:${port}`);
  await shell(`pm uninstall ${PACKAGE}`);
  adb('install', '-r', path.join(BUILD, 'app.apk'));
  const start = () => shell(`am start -W -n ${PACKAGE}/.MainActivity`);
  await start();
  const view = await device.webView({ pkg: PACKAGE });
  const page = await view.page();
  await page.context().exposeBinding('controlUsed', (_, event, id) => usage.phone.record(event, id));
  await page.context().addInitScript(recorder);
  await page.evaluate(recorder);
  /** What is in front of the person now, which may be another app. */
  const inFront = async () => /topResumedActivity=.*? (\S+\/\S+)/.exec(await shell('dumpsys activity activities'))?.[1] ?? '';
  return {
    page,
    errors: watch(page),
    shell,
    start,
    back: () => shell('input keyevent KEYCODE_BACK'),
    inFront,
    /** Presses what takes the person to another app, waits until it is in front, and comes back from it. */
    async leaves(what, pressed) {
      // It never finishes: the page stops while something else is in front.
      pressed.click({ timeout: 0 }).catch(() => {});
      await eventually(async () => what.test(await inFront()), true, String(what));
      const menu = what.source.includes('hooser');
      // A browser that is still opening would come back to the front by itself.
      if (menu) await shell('input keyevent KEYCODE_BACK');
      else await shell(`am force-stop ${(await inFront()).split('/')[0]}`);
      if (!menu) await start();
      await eventually(async () => (await inFront()).startsWith(PACKAGE), true);
      // Playwright goes on waiting for a page that has opened in the browser.
      if (!menu) await page.reload();
    },
    close: () => device.close(),
  };
}
