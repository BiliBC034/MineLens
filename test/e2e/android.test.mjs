// The Android app, on a real phone or an emulator: the same buttons as everywhere else, and what only a phone has.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { cards, closeBrowser, eventually, friend, openCard, phone, site, speak, stored, tab, uploader, usage } from './lib.mjs';
import { PICTURES, WORLDS, everything } from './tour.mjs';

const t = speak('en');
let web;
let app;
before(async () => {
  web = await site();
  app = await phone();
});
after(async () => {
  await app?.close();
  await closeBrowser();
  web.close();
});

test('every button of the app does its job on Android', async () => {
  const { page } = app;
  await page.context().route('https://api.github.com/**', (route) => route.fulfill({ json: { tag_name: 'v99.0.0' }, headers: { 'access-control-allow-origin': '*' } }));
  // Before signing in: the languages, and the legal texts, which open in the browser.
  await page.getByRole('button', { name: 'Español' }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await app.leaves(/chrome|browser/i, page.getByRole('link', { name: t('legal_privacidad') }));

  // Somebody whose computer has already uploaded a few pictures.
  const computer = await uploader(JSON.stringify({ sub: 'phone', email: 'phone@example.com', email_verified: true }));
  for (const w of WORLDS) await computer.cloud.pushWorld(w);
  await computer.upload(PICTURES);
  const signIn = page.getByRole('button', { name: t('signInGoogle') });
  await signIn.click();
  await eventually(() => cards(page).count(), PICTURES.length);

  // The back button closes the picture, and does not leave the app.
  await openCard(page, 0);
  await page.locator('dialog[open]').waitFor();
  // Android learns a moment later that there is something to go back from. Nobody is that quick.
  await page.waitForTimeout(1000);
  await app.back();
  await eventually(() => page.locator('dialog[open]').count(), 0);
  assert.match(await app.inFront(), /^app\.minelens/);

  const { uid } = computer.session;
  const bru = await friend(web.url);
  await everything(
    {
      page,
      t,
      lang: 'en',
      shots: () => stored(`users/${uid}/shots`),
      worlds: () => stored(`users/${uid}/worlds`),
      async keep(picture) {
        await app.leaves(/[Cc]hooser/, picture.getByRole('button', { name: t('sendPicture') }));
        assert.match(await app.shell('run-as app.minelens ls cache/sent'), /\.webp/);
      },
      send: (button) => app.leaves(/[Cc]hooser/, button),
      wheel: (area) => area.dispatchEvent('wheel', { deltaY: 400, clientX: 200, clientY: 400 }),
    },
    bru,
  );
  await bru.close();

  const line = (key) => page.locator('.settings .line', { has: page.getByRole('heading', { name: t(key), exact: true }) });
  await tab(page, t('settings'));
  // Android cannot update the app by itself, so it says where the new one is.
  await app.leaves(/chrome|browser/i, page.getByRole('link', { name: t('updGet'), exact: true }));
  await tab(page, t('settings'));
  // Out, and in again.
  await page.getByRole('button', { name: t('signOut'), exact: true }).click();
  await signIn.click();
  await tab(page, t('settings'));
  for (const key of ['forget', 'deleteAccount']) {
    await line(key).getByRole('button', { name: t('delete') }).click();
    await line(key).getByRole('button', { name: t('cancel') }).click();
  }
  await line('forget').getByRole('button', { name: t('delete') }).click();
  await line('forget').getByRole('button', { name: t('forgetYes') }).click();
  await signIn.waitFor();
  await eventually(() => page.evaluate(() => localStorage.length), 0);
  assert.doesNotMatch(await app.shell('run-as app.minelens ls cache'), /sent/);
  await signIn.click();
  await tab(page, t('settings'));
  await line('deleteAccount').getByRole('button', { name: t('delete') }).click();
  await line('deleteAccount').getByRole('button', { name: t('deleteYes') }).click();
  await signIn.waitFor();
  for (const what of ['shots', 'images', 'worlds']) assert.deepEqual(await stored(`users/${uid}/${what}`), [], what);
  assert.deepEqual(app.errors, []);
});

test('nothing that was shown has been left untouched', () => {
  usage.phone.save('android');
  assert.deepEqual(usage.phone.missing(), []);
});
