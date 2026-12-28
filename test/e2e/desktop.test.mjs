// The desktop app, with its window: the first time it opens, the pictures it finds, and coming and going of accounts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { cards, closeBrowser, desktop, eventually, friend, googleWindow, newComputer, person, site, speak, stored, tab, usage, visitor } from './lib.mjs';
import { PICTURES as VARIED, WORLDS, everything } from './tour.mjs';

const PICTURES = {
  '2026-01-01_10.00.00': { at: [100.5, 64, -200.3], yaw: 90, colour: [100, 160, 90] },
  '2026-01-02_10.00.00': { at: [-55.1, 12, 300.7], dimension: 'the_nether', version: '1.20.1', colour: [120, 40, 40] },
  '2026-01-03_10.00.00': { colour: [40, 60, 120] },
};

let web;
before(async () => (web = await site()));
after(async () => {
  await closeBrowser();
  web.close();
});

test('the first time it asks about signing in, once, and works without an account', async (t) => {
  const computer = await newComputer(PICTURES);
  t.after(computer.remove);
  let app = await desktop(t, computer);
  const { page } = app;
  await page.getByRole('heading', { name: '¿Quieres iniciar sesión?' }).waitFor();
  // It covers everything, and Escape does not get rid of it.
  const covered = await page.evaluate(() => {
    const { width, height } = document.querySelector('dialog[open]').getBoundingClientRect();
    return width === innerWidth && height === innerHeight;
  });
  assert.ok(covered);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[open]').count(), 1);
  await page.getByRole('button', { name: 'Seguir sin cuenta' }).click();

  // The pictures that were already there, with what F3 says on them.
  await eventually(() => cards(page).count(), 3);
  assert.deepEqual((await page.locator('.gallery .coords').allInnerTexts()).sort(), ['-56 / 12 / 300', '100 / 64 / -201']);
  // The second model is offered, and refusing is remembered.
  await page.getByRole('button', { name: 'Ahora no' }).click();
  await eventually(() => page.locator('.offer').count(), 0);

  // A new one shows up by itself, and is not shared with anybody.
  await computer.take('2026-01-04_10.00.00', { at: [5, 70, 5], colour: [200, 200, 60] });
  await eventually(() => cards(page).count(), 4);
  await tab(page, 'Mundos');
  assert.equal(await page.getByRole('button', { name: 'Compartir' }).count(), 0);

  // The AI goes over them. The engine of the tests always says the same, but it gets to the picture.
  await tab(page, 'Capturas');
  await eventually(() => page.evaluate(() => window.minelens.status().then((s) => [s.pending, s.error])), [0, '']);
  const seen = await page.evaluate(() => window.minelens.shots().then((all) => all.map((s) => Boolean(s.tags?.scene && s.finds))));
  assert.deepEqual(seen, [true, true, true, true]);
  assert.deepEqual(app.errors, []);
  await app.close();

  app = await desktop(t, computer);
  await eventually(() => cards(app.page).count(), 4);
  assert.equal(await app.page.locator('dialog[open]').count(), 0);
  assert.equal(await app.page.locator('.offer').count(), 0);
  await app.close();
});

test('signing in, out and in again duplicates neither pictures nor worlds, and an album stays', async (t) => {
  const computer = await newComputer(PICTURES);
  t.after(computer.remove);
  const app = await desktop(t, computer);
  const { page } = app;
  const browser = await visitor();
  const window = browser.page;
  let email;
  const signIn = async (button) => {
    const address = await app.opens(() => button.click());
    await window.goto('about:blank');
    await window.goto(web.url + address);
    await googleWindow(window, () => window.getByRole('button', { name: 'Conectar con Google' }).click(), email);
    await window.getByText('Ordenador conectado').waitFor();
    await eventually(() => page.evaluate(() => window.minelens.status().then((s) => Boolean(s.account))), true);
    email = await page.evaluate(() => window.minelens.status().then((s) => s.account));
  };

  await signIn(page.getByRole('button', { name: 'Conectar con Google' }));
  await eventually(() => page.locator('dialog[open]').count(), 0);
  await eventually(() => page.evaluate(() => window.minelens.status().then((s) => [s.unsynced, s.busy, s.pending])), [0, '', 0]);
  await page.getByRole('button', { name: 'Ahora no' }).click();

  // A world made from a picture, with two of them, shared with somebody.
  await page.getByRole('button', { name: 'Seleccionar', exact: true }).click();
  for (const n of [0, 1]) await page.locator('.gallery li button').nth(n).click();
  await page.locator('#bulk-world').selectOption('+');
  await page.locator('#bulk-world').fill('Survival');
  await page.keyboard.press('Enter');
  await page.getByText('2 capturas cambiadas').waitFor();
  await page.keyboard.press('Escape');
  await tab(page, 'Mundos');
  await page.getByRole('button', { name: 'Compartir' }).click();
  await page.getByLabel('Tu nombre en el álbum').fill('Ana');
  await page.getByRole('button', { name: 'Crear el álbum' }).click();
  const link = await page.getByLabel('Enlace', { exact: true }).inputValue();
  await page.locator('dialog').getByRole('button', { name: 'Cerrar' }).click();
  const [album] = (await stored('albums')).filter((a) => a.name === 'Survival');
  const uid = album.owner;
  await eventually(async () => (await stored(`albums/${album.id}/shots`)).length, 2);

  // Somebody joins, adds one of theirs, and ticks off one of ours.
  const bru = await person(web.url);
  await bru.page.goto('about:blank');
  await bru.page.goto(link.replace(/^https:\/\/[^/]+/, web.url));
  await bru.page.getByLabel('Tu nombre en el álbum').fill('Bru');
  await bru.page.getByRole('button', { name: 'Unirme' }).click();
  await bru.page.getByText('Compartido con 1 persona').waitFor();
  const [theirs] = await stored(`users/${bru.session.uid}/worlds`);
  const [added] = await bru.upload([{ at: [1, 70, 1], colour: [10, 200, 200] }]);
  await bru.cloud.pushEdit(added, { worldId: theirs.id, editedAt: Date.now() });
  await eventually(async () => (await stored(`albums/${album.id}/shots`)).length, 3);
  await bru.cloud.apply([{ path: `albums/${album.id}/done/${uid}_${(await stored(`users/${uid}/shots`)).find((s) => s.worldId)?.id}`, data: { id: `${uid}_${(await stored(`users/${uid}/shots`)).find((s) => s.worldId)?.id}`, done: true, by: bru.session.uid }, stamp: true }]);

  const everything = async () => ({
    pictures: (await stored(`users/${uid}/shots`)).length,
    images: (await stored(`users/${uid}/images`)).length,
    worlds: (await stored(`users/${uid}/worlds`)).map((w) => [w.name, w.album]),
    shared: (await stored(`albums/${album.id}/shots`)).filter((s) => !s.deleted).length,
  });
  const wanted = { pictures: 3, images: 3, worlds: [['Survival', album.id]], shared: 3 };
  await eventually(everything, wanted);

  for (const round of ['first', 'second']) {
    await tab(page, 'Ajustes');
    await page.getByRole('button', { name: 'Desconectar' }).click();
    await page.getByRole('button', { name: 'Conectar con Google' }).waitFor();
    await tab(page, 'Capturas');
    // What is on this computer stays; what other people took goes.
    await eventually(() => cards(page).count(), 3, round);
    await tab(page, 'Ajustes');
    await signIn(page.getByRole('button', { name: 'Conectar con Google' }));
    await eventually(() => page.evaluate(() => window.minelens.albums().then((a) => a.albums.map((x) => Object.keys(x.members).length))), [2], round);
    await tab(page, 'Capturas');
    await eventually(() => cards(page).count(), 4, round);
    await eventually(() => page.locator('.gallery .done').count(), 1, round);
    assert.deepEqual(await everything(), wanted, round);
    await tab(page, 'Mundos');
    assert.deepEqual(await page.locator('.page li h2').allInnerTexts(), ['Survival'], round);
  }

  // Somebody else's large picture comes from their account.
  await tab(page, 'Capturas');
  await page.locator('.gallery li', { hasText: 'Bru' }).locator('button').click();
  await eventually(() => page.locator('.picture img').evaluate((i) => i.naturalWidth), 1280);
  await page.getByRole('button', { name: 'Marcar como hecho' }).count();
  assert.deepEqual(app.errors, []);
  await app.close();
  await bru.close();
  await browser.close();
});

/** What a computer would have after a while: the AI has looked at everything, and its owner has said a few things. */
function lived(computer) {
  const file = path.join(computer.home, 'data/library.json');
  const library = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entries = Object.values(library.shots).sort((a, b) => a.takenAt - b.takenAt);
  assert.equal(entries.length, VARIED.length);
  for (const [i, entry] of entries.entries()) {
    const { more, edit } = VARIED[i];
    for (const key of ['tags', 'maybe', 'finds', 'maybeFinds', 'caption']) delete entry[key];
    Object.assign(entry, more, edit);
  }
  fs.writeFileSync(file, JSON.stringify(library));
  fs.writeFileSync(path.join(computer.home, 'data/worlds.json'), JSON.stringify({ worlds: Object.fromEntries(WORLDS.map((w) => [w.id, w])) }));
}

test('every button of the app does its job in its window', async (it) => {
  const t = speak('en');
  const names = VARIED.map((_, i) => `2026-01-0${i + 1}_10.00.00`);
  const computer = await newComputer(Object.fromEntries(VARIED.map((p, i) => [names[i], p])));
  computer.save('Mi isla', -42n, '1.21.7');
  it.after(computer.remove);
  let app = await desktop(it, computer, 'en');
  await app.page.getByRole('button', { name: t('welcomeSkip') }).click();
  await eventually(() => app.page.evaluate(() => window.minelens.status().then((s) => [s.pending, s.busy])), [0, '']);
  await app.close();
  lived(computer);

  app = await desktop(it, computer, 'en');
  const { page } = app;
  const status = (key) => () => page.evaluate((k) => window.minelens.status().then((s) => (k in s ? s[k] : s.settings[k])), key);
  const line = (text) => page.locator('.settings .line', { hasText: text });
  /** Presses a switch once it shows what there is, and waits until it is saved. */
  const flip = async (text, key, to) => {
    const it = line(t(text)).getByRole('switch');
    await eventually(() => it.isChecked(), !to);
    await it.click();
    await eventually(status(key), to);
  };
  // Descriptions, from the offer: every picture gets one, and they can be turned off.
  await page.getByRole('button', { name: t('offerYes') }).click();
  await eventually(() => page.evaluate(() => window.minelens.shots().then((all) => all.every((s) => s.caption))), true);
  await tab(page, t('settings'));
  await flip('setCaptions', 'captions', false);

  // The account, through the browser.
  const browser = await visitor(undefined, { locale: 'en-US' });
  const signIn = async (button, action, email) => {
    const address = await app.opens(() => button.click());
    await browser.page.goto('about:blank');
    await browser.page.goto(web.url + address);
    await googleWindow(browser.page, () => browser.page.getByRole('button', { name: t(action) }).click(), email);
  };
  await signIn(page.getByRole('button', { name: t('connect') }), 'connect');
  await eventually(async () => Boolean(await status('account')()), true);
  const email = await status('account')();

  const bru = await friend(web.url);
  await eventually(status('unsynced'), 0);
  await everything(
    {
      page,
      t,
      lang: 'en',
      shots: () => page.evaluate(() => window.minelens.shots().then((all) => all.filter((s) => !s.by))),
      worlds: () => page.evaluate(() => window.minelens.worlds()),
      async keep(picture) {
        await picture.getByRole('button', { name: t('showFile') }).click();
        await eventually(async () => (await app.outside()).revealed, [path.join(computer.game, 'screenshots', `${names[0]}.png`)]);
      },
      wheel: (area) => area.dispatchEvent('wheel', { deltaY: 400, clientX: 200, clientY: 400 }),
    },
    bru,
  );

  // The seed of one's own worlds does not have to be typed.
  await tab(page, t('worlds'));
  await page.getByRole('button', { name: t('addWorld') }).click();
  await page.getByLabel(t('fromSaves')).selectOption('Mi isla');
  await page.getByRole('button', { name: t('save'), exact: true }).click();
  await eventually(() => page.evaluate(() => window.minelens.worlds().then((all) => all.filter((w) => w.name === 'Mi isla').map((w) => [w.seed, w.version]))), [['-42', '1.21.7']]);

  // Everything in the settings that only a computer has.
  await tab(page, t('settings'));
  for (const [text, key] of [['setAutostart', 'autostart'], ['setOpen', 'openWithGame'], ['setNotify', 'notify']]) {
    const was = await status(key)();
    await flip(text, key, !was);
    await flip(text, key, was);
  }
  const instance = path.join(computer.home, 'elsewhere');
  fs.mkdirSync(path.join(instance, 'screenshots'), { recursive: true });
  await app.choosing(path.join(instance, 'screenshots'));
  await page.getByRole('button', { name: t('addFolder') }).click();
  await page.getByText(path.join(instance, 'screenshots'), { exact: true }).waitFor();

  // There are no updates without installing, so here the window is told that there is one.
  const real = await page.evaluate(() => window.minelens.status());
  const pretend = (more) => app.electron.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].webContents.send('status-changed', s), { ...real, ...more });
  await app.electron.evaluate(({ ipcMain }) => {
    globalThis.asked = [];
    for (const name of ['installUpdate', 'installAi', 'setting']) {
      ipcMain.removeHandler(name);
      ipcMain.handle(name, (_, ...what) => void globalThis.asked.push([name, ...what]));
    }
  });
  const asked = () => app.electron.evaluate(() => globalThis.asked.splice(0));
  for (const [update, name] of [[{ status: 'ready', version: '9.9.9' }, 'updNow'], [{ status: 'available', version: '9.9.9' }, 'updInstall']]) {
    await pretend({ platform: 'windows', update });
    await page.getByRole('button', { name: t(name), exact: true }).click();
    await eventually(asked, [['installUpdate']]);
  }
  await line(t('setAutoUpdate')).getByRole('switch').click();
  await eventually(asked, [['setting', 'autoUpdate', !real.settings.autoUpdate]]);
  const url = 'https://github.com/BiliBC034/MineLens/releases/tag/v9.9.9';
  await pretend({ platform: 'mac', update: { status: 'available', version: '9.9.9', url } });
  assert.equal(await app.opens(() => page.getByRole('link', { name: t('updGet'), exact: true }).click()), url);
  await pretend({ ai: 'missing' });
  await page.getByRole('button', { name: t('download'), exact: true }).click();
  await eventually(asked, [['installAi']]);
  assert.match(await app.opens(() => page.locator('.settings').getByRole('link', { name: t('legal_privacidad') }).click()), /^\/privacidad/);

  // The account goes, and with it everything in the cloud; what is on the computer stays.
  const account = page.locator('.settings .line', { has: page.getByRole('heading', { name: t('deleteAccount'), exact: true }) });
  const { me } = await page.evaluate(() => window.minelens.albums());
  await eventually(async () => (await stored(`users/${me}/shots`)).filter((s) => !s.deleted).length, 5);
  await account.getByRole('button', { name: t('delete') }).click();
  await account.getByRole('button', { name: t('cancel') }).click();
  await account.getByRole('button', { name: t('delete') }).click();
  await signIn(account.getByRole('button', { name: t('deleteYes') }), 'signInGoogle', email);
  await eventually(status('account'), null);
  await page.getByRole('button', { name: t('connect') }).waitFor();
  for (const what of ['shots', 'images', 'worlds']) await eventually(() => stored(`users/${me}/${what}`), [], what);
  await eventually(() => page.evaluate(() => window.minelens.shots().then((all) => all.length)), 5);

  // And in the end, the app itself.
  await tab(page, t('settings'));
  await page.getByRole('button', { name: t('uninstall') }).click();
  await page.getByRole('button', { name: t('cancel') }).click();
  await page.getByRole('button', { name: t('uninstall') }).click();
  assert.deepEqual(app.errors, []);
  await page.getByRole('button', { name: t('uninstallYes') }).click();
  await app.gone;
  // On Windows that is the installer's job, and here nothing was installed.
  if (process.platform !== 'win32') await eventually(() => fs.existsSync(path.join(computer.home, 'data')), false);
  assert.equal(fs.readdirSync(path.join(computer.game, 'screenshots')).length, VARIED.length);
  await bru.close();
  await browser.close();
});

test('nothing that was shown has been left untouched', () => {
  usage.app.save('desktop');
  assert.deepEqual(usage.app.missing(), []);
});
