// The website, in a real browser: what people do, from beginning to end.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { inviteUrl, worldIdFor } from '../../packages/core/src/index.ts';
import { BROWSER, PHONE, cards, closeBrowser, download, eventually, friend, googleWindow, openCard as open, person, site, stored, t, tab, usage, visitor } from './lib.mjs';
import { PICTURES as VARIED, WORLDS, everything } from './tour.mjs';

const SEED = '8633425267723862481';
const SERVER = 'play.example.org';
const PICTURES = [
  { at: [1648.5, 102, 100586.4], yaw: 146, pitch: 53, colour: [120, 180, 90] },
  { at: [1627.4, 73, 100555.2], yaw: 144, colour: [60, 90, 160], more: { tags: { structure: { value: 'ruined_portal', p: 0.9 } } } },
  { at: [892.2, 14, 1793.5], colour: [70, 70, 75], more: { finds: [{ value: 'spawner', p: 0.8 }] } },
  { at: [-1445, 63, -9321], colour: [200, 220, 235], more: { finds: [{ value: 'polar_bear', p: 0.8 }] } },
  { colour: [150, 60, 60] },
];

let web;
before(async () => (web = await site()));
after(async () => {
  await closeBrowser();
  web.close();
});

const closePicture = (page) => page.getByRole('button', { name: 'Cerrar', exact: true }).first().click();

test('visitors read the site, choose about cookies, and nothing is measured before', async () => {
  const { page, context, errors, close } = await visitor();
  const google = [];
  await context.route(/googletagmanager|google-analytics/, (route) => {
    google.push(route.request().url());
    return route.fulfill({ contentType: 'text/javascript', body: "document.cookie = '_ga=1; path=/'" });
  });
  await page.goto(web.url);
  await page.locator('#cookies-title').waitFor();
  // Refusing weighs the same as accepting.
  const looks = await page.locator('.answers .btn').evaluateAll((all) =>
    all.map((b) => [Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height), getComputedStyle(b).backgroundColor].join()),
  );
  assert.equal(looks[0], looks[1]);
  assert.equal(google.length, 0);
  await page.getByRole('button', { name: 'Rechazar' }).click();
  await page.reload();
  await page.locator('h1').waitFor();
  assert.deepEqual([await page.locator('#cookies-title').count(), google.length, await page.evaluate(() => document.cookie)], [0, 0, '']);

  // One scrollbar, and not another inside.
  const scrollers = await page.evaluate(() =>
    [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && (e === document.documentElement || /auto|scroll/.test(getComputedStyle(e).overflowY))).length,
  );
  assert.equal(scrollers, 1);

  for (const [link, title] of [['Privacidad', 'Política de privacidad'], ['Términos y aviso legal', 'Términos de uso y aviso legal'], ['Cookies', 'Política de cookies']]) {
    await page.getByRole('link', { name: link, exact: true }).click();
    await page.getByRole('heading', { level: 1, name: title }).waitFor();
  }
  await page.getByRole('button', { name: 'Aceptar' }).click();
  await eventually(() => google.length, 1);
  await page.getByRole('button', { name: 'Rechazar' }).click();
  await eventually(() => page.evaluate(() => document.cookie), '');
  assert.deepEqual(errors, []);
  await close();
});

test('one’s own pictures: find them, correct them, tick them off, change several', async () => {
  const ana = await person(web.url);
  const { page, session } = ana;
  await ana.cloud.pushWorld({ id: 'w', name: 'Survival', seed: SEED, version: '26.4.1', editedAt: 1 });
  const ids = await ana.upload(PICTURES.map((p) => ({ ...p, more: { ...p.more, world: undefined } })));
  await ana.enter();
  await eventually(() => cards(page).count(), 5);
  const saved = async (n) => (await stored(`users/${session.uid}/shots`)).find((s) => s.id === ids[n]);

  // Newest first, so the last one uploaded is the first card.
  await open(page, 4);
  await page.locator('#structure').fill('aldé');
  await page.keyboard.press('Enter');
  await page.locator('#finds').fill('diam');
  await page.keyboard.press('Enter');
  await page.locator('#finds').fill('creeper');
  await page.keyboard.press('Enter');
  await page.locator('#world').selectOption({ label: 'Survival' });
  await eventually(async () => (({ structure, found, worldId }) => ({ structure, found, worldId }))(await saved(0)), { structure: 'village', found: ['diamond_ore', 'creeper'], worldId: 'w' });
  // With a seed and a place, the biome comes by itself.
  await eventually(() => page.locator('#biome').inputValue(), 'Llanura');
  await page.getByRole('button', { name: 'Marcar como hecho' }).click();
  await eventually(async () => (await saved(0)).done, true);
  // Escape closes the list first, and the picture after.
  await page.locator('#structure').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[open]').count(), 1);
  await closePicture(page);

  const show = page.getByLabel('Mostrar');
  for (const [option, n] of [['Hechas', 1], ['Pendientes', 3], ['Solo con coordenadas', 4], ['Todas', 5]]) {
    await show.selectOption({ label: option });
    await eventually(() => cards(page).count(), n, option);
  }
  for (const [words, n] of [['diamante', 1], ['oso polar', 1], ['llanura', 1], ['nada de esto', 0], ['', 5]]) {
    await page.getByPlaceholder(/Busca/).fill(words);
    await eventually(() => cards(page).count(), n, words);
  }

  // Several at once.
  await page.getByRole('button', { name: 'Seleccionar', exact: true }).click();
  await open(page, 0);
  await page.locator('.gallery li button').nth(3).click({ modifiers: ['Shift'] });
  await open(page, 1);
  await page.locator('.count', { hasText: '3 seleccionadas' }).waitFor();
  await page.locator('#bulk-world').selectOption({ label: 'Mundo nuevo…' });
  await page.locator('#bulk-world').fill('Con amigos');
  await page.keyboard.press('Enter');
  await eventually(async () => (await stored(`users/${session.uid}/worlds`)).map((w) => w.name).sort(), ['Con amigos', 'Survival']);
  const friends = (await stored(`users/${session.uid}/worlds`)).find((w) => w.name === 'Con amigos').id;
  await eventually(async () => (await stored(`users/${session.uid}/shots`)).filter((s) => s.worldId === friends).length, 3);
  await page.keyboard.press('Escape');

  // Removing leaves nothing about the picture. Its button does not move when the large picture arrives.
  await open(page, 0);
  const remove = page.getByRole('button', { name: 'Quitar de MineLens' });
  const place = (await remove.boundingBox()).x;
  await eventually(() => page.locator('.picture img').evaluate((i) => i.naturalWidth), 1280);
  assert.equal((await remove.boundingBox()).x, place);
  await remove.click();
  await page.getByRole('button', { name: 'Sí, quitarla' }).click();
  await eventually(() => cards(page).count(), 4);
  await eventually(async () => Object.keys(await saved(4)).sort(), ['$id', 'deleted', 'editedAt', 'file', 'height', 'id', 'takenAt', 'width']);
  await eventually(async () => (await stored(`users/${session.uid}/images`)).length, 4);
  assert.deepEqual(ana.errors, []);
  await ana.close();
});

test('each section keeps its own place, and is in the middle of the screen', async () => {
  const ana = await person(web.url, { viewport: { width: 1600, height: 500 } });
  const { page } = ana;
  await ana.cloud.pushWorld({ id: 'w', name: 'Survival', seed: SEED, version: '26.4.1', editedAt: 1 });
  await ana.upload(Array.from({ length: 24 }, (_, i) => ({ at: [i * 900, 70, 0], colour: [i * 9, 100, 80], more: { finds: [{ value: ['cow', 'pig', 'spawner', 'creeper'][i % 4], p: 0.9 }] } })));
  await ana.enter();
  await eventually(() => cards(page).count(), 24);
  const main = page.locator('main');
  const top = () => main.evaluate((m) => Math.round(m.scrollTop));
  await main.evaluate((m) => m.scrollTo(0, 400));
  await tab(page, 'Hallazgos');
  await eventually(top, 0);
  await main.evaluate((m) => m.scrollTo(0, 150));
  await tab(page, 'Capturas');
  await eventually(top, 400);
  await tab(page, 'Hallazgos');
  await eventually(top, 150);

  for (const [section, block] of [['Hallazgos', '.page'], ['Mundos', '.page'], ['Ajustes', '.settings']]) {
    await tab(page, section);
    const [left, right] = await page.locator(block).evaluate((e) => {
      const [a, b] = [e.getBoundingClientRect(), e.closest('main').getBoundingClientRect()];
      return [a.left - b.left, b.left + e.closest('main').clientWidth - a.right];
    });
    assert.ok(left > 100 && Math.abs(left - right) <= 1, `${section}: ${left} / ${right}`);
  }
  assert.equal(await page.getByText(/chunkbase/i).count(), 0);
  assert.deepEqual(ana.errors, []);
  await ana.close();
});

test('pressing twice selects no text, and what is worth copying can still be selected', async () => {
  const ana = await person(web.url);
  const { page } = ana;
  for (const w of WORLDS) await ana.cloud.pushWorld(w);
  await ana.upload(VARIED);
  await ana.enter();
  const selected = async (what) => {
    // Near where it starts: some are as wide as the page.
    await what.dblclick({ position: { x: 8, y: 10 } });
    const text = await page.evaluate(() => getSelection().toString().trim());
    await page.evaluate(() => getSelection().removeAllRanges());
    return text;
  };
  await eventually(() => cards(page).count(), VARIED.length);
  await open(page, 3);
  assert.notEqual(await selected(page.locator('dialog .coords')), '');
  for (const name of ['next', 'previous']) assert.equal(await selected(page.getByRole('button', { name: t(name), exact: true })), '', name);
  for (const what of [page.locator('dialog h3').first(), page.locator('dialog .dim').last(), page.locator('.fields label').first()]) {
    if (!(await what.evaluate((e) => Boolean(e.closest('.copyable'))))) assert.equal(await selected(what), '');
  }
  await closePicture(page);
  await tab(page, 'Mundos');
  const survival = page.locator('.page li', { hasText: 'Survival' });
  assert.equal(await selected(survival.locator('.seed')), SEED);
  assert.equal(await selected(survival.locator('h2')), 'Survival');
  assert.equal(await selected(page.locator('.intro p')), '');
  await tab(page, 'Mapa');
  assert.equal(await selected(page.getByRole('button', { name: t('zoomIn') })), '');
  await page.goto(`${web.url}/privacidad`);
  assert.notEqual(await selected(page.locator('main p').first()), '');
  await ana.close();
});

test('what somebody is typing survives the news that arrive meanwhile', async () => {
  const ana = await person(web.url);
  const { page } = ana;
  const [id] = await ana.upload([VARIED[0]]);
  await ana.enter();
  await open(page, 0);
  await page.locator('#note').fill('a medio escr');
  await page.getByRole('button', { name: t('editCoords') }).click();
  await page.getByLabel('X', { exact: true }).fill('77');
  await page.getByRole('button', { name: t('remove'), exact: true }).click();
  // The computer finishes its description, and a phone adds something.
  await ana.cloud.pushEdit(id, { favorite: true, editedAt: Date.now() });
  await page.getByRole('button', { name: `★ ${t('favorite')}` }).waitFor();
  assert.equal(await page.locator('#note').inputValue(), 'a medio escr');
  assert.equal(await page.getByLabel('X', { exact: true }).inputValue(), '77');
  assert.equal(await page.getByRole('button', { name: t('removeYes') }).count(), 1);
  await ana.close();
});

test('the map: a click tells the biome, dragging does not, and what is done can be hidden', async () => {
  const ana = await person(web.url);
  const { page } = ana;
  await ana.cloud.pushWorld({ id: worldIdFor(SERVER), name: SERVER, seed: SEED, version: '26.4.1', editedAt: 1 });
  await ana.upload(PICTURES.slice(0, 2).map((p) => ({ ...p, more: { ...p.more, world: SERVER } })));
  await ana.enter();
  await cards(page).first().waitFor();
  await tab(page, 'Mapa');
  const area = page.locator('.area');
  await area.waitFor();
  assert.equal(await page.getByText(/chunkbase/i).count(), 0);
  const { x, y, width, height } = await area.boundingBox();
  const at = [x + width * 0.25, y + height * 0.7];
  await page.mouse.click(...at);
  await page.locator('.asked').waitFor();
  assert.match(await page.locator('.asked').innerText(), /\p{L}{3,}[\s\S]*X -?\d+/u);
  await page.mouse.click(...at);
  await eventually(() => page.locator('.asked').count(), 0);
  await page.mouse.move(...at);
  await page.mouse.down();
  await page.mouse.move(at[0] + 80, at[1], { steps: 5 });
  await page.mouse.move(...at, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.locator('.asked').count(), 0);

  await page.locator('.biomes select').selectOption('seen');
  await page.getByText(/^Llevas \d+$/).waitFor();
  await page.locator('.pin').click();
  await page.locator('.card').getByRole('button', { name: 'Marcar como hecho' }).click();
  await page.locator('.pin.done').waitFor();
  await page.locator('.legend').getByRole('button', { name: 'Hechos' }).click();
  await eventually(() => page.locator('.pin').count(), 0);
  assert.deepEqual(ana.errors, []);
  await ana.close();
});

test('two people share a world: an invitation, everybody’s pictures, and who has been where', async () => {
  const [ana, bru] = [await person(web.url), await person(web.url)];
  for (const [who, name] of [[ana, 'Ana'], [bru, 'Bru']]) who.name = name;
  await ana.cloud.pushWorld({ id: 'w', name: SERVER, seed: SEED, version: '26.4.1', editedAt: 1 });
  await ana.upload(PICTURES.slice(0, 2).map((p) => ({ ...p, more: { ...p.more, world: undefined, tags: { structure: { value: 'ruined_portal', p: 0.9 } } }, edit: { note: 'cuidado con la lava' } })));
  for (const s of await stored(`users/${ana.session.uid}/shots`)) await ana.cloud.pushEdit(s.id, { worldId: 'w', note: s.note, editedAt: Date.now() });
  // Bru has already played there, and the computer found it by itself.
  await bru.cloud.pushWorld({ id: worldIdFor(SERVER), name: SERVER, version: '1.21.7', editedAt: 1 });
  await bru.upload([{ ...PICTURES[2], more: { ...PICTURES[2].more, world: SERVER } }]);

  await ana.enter();
  await tab(ana.page, 'Mundos');
  await ana.page.getByRole('button', { name: 'Compartir' }).click();
  await ana.page.getByLabel('Tu nombre en el álbum').fill('Ana');
  await ana.page.getByRole('button', { name: 'Crear el álbum' }).click();
  const link = await ana.page.getByLabel('Enlace', { exact: true }).inputValue();
  await ana.page.locator('dialog').getByRole('button', { name: 'Cerrar' }).click();

  await bru.page.goto('about:blank');
  await bru.page.goto(link.replace(/^https:\/\/[^/]+/, web.url));
  await bru.page.getByText('Ana te invita').waitFor();
  // It notices that it is the same server, and says how many pictures would go in.
  const match = bru.page.getByLabel(`Es «${SERVER}», que ya tienes con 1 captura`);
  assert.equal(await match.isChecked(), true);
  await bru.page.getByLabel('Tu nombre en el álbum').fill('Bru');
  await bru.page.getByRole('button', { name: 'Unirme' }).click();
  await bru.page.getByText('Compartido con 1 persona').waitFor();
  await eventually(async () => (await stored(`users/${bru.session.uid}/worlds`)).length, 1);

  for (const who of [ana, bru]) {
    await tab(who.page, 'Capturas');
    await eventually(() => cards(who.page).count(), 3, who.name);
  }
  // Bru opens one of Ana's: the large picture is there, and it can be ticked off but not edited.
  await bru.page.locator('.gallery li', { hasText: 'Ana' }).first().locator('button').click();
  await bru.page.getByText('Captura de Ana').waitFor();
  await bru.page.getByText('cuidado con la lava').waitFor();
  await eventually(() => bru.page.locator('.picture img').evaluate((i) => i.naturalWidth), 1280);
  assert.equal(await bru.page.locator('#structure').count(), 0);
  await bru.page.getByRole('button', { name: 'Marcar como hecho' }).click();
  await eventually(() => ana.page.locator('.gallery .done').count(), 1);
  await closePicture(bru.page);
  await ana.page.locator('.gallery li:has(.done) button').click();
  await ana.page.getByText('por Bru').waitFor();
  await ana.page.getByRole('button', { name: 'Hecho', exact: true }).click();
  await eventually(() => bru.page.locator('.gallery .done').count(), 0);
  await closePicture(ana.page);

  // Bru leaves, and takes along what was Bru's.
  await tab(bru.page, 'Mundos');
  await bru.page.getByRole('button', { name: 'Compartir' }).click();
  await bru.page.getByRole('button', { name: 'Salir del álbum' }).click();
  await bru.page.getByRole('button', { name: 'Sí, salir' }).click();
  await eventually(() => cards(ana.page).count(), 2);
  await tab(bru.page, 'Capturas');
  await eventually(() => cards(bru.page).count(), 1);
  for (const who of [ana, bru]) assert.deepEqual(who.errors, []);
  await ana.close();
  await bru.close();
});

test('somebody with the same server twice is asked, and then their pictures go in the album', async () => {
  const [ana, bru] = [await person(web.url), await person(web.url)];
  await ana.cloud.pushWorld({ id: worldIdFor(SERVER), name: SERVER, seed: SEED, version: '26.1.2', editedAt: 1 });
  await ana.upload([{ ...PICTURES[0], more: { world: SERVER } }]);
  await ana.enter();
  await tab(ana.page, 'Mundos');
  await ana.page.getByRole('button', { name: 'Compartir' }).click();
  await ana.page.getByLabel('Tu nombre en el álbum').fill('Ana');
  await ana.page.getByRole('button', { name: 'Crear el álbum' }).click();
  await ana.page.getByLabel('Enlace', { exact: true }).waitFor();
  const [album] = (await stored('albums')).filter((a) => a.owner === ana.session.uid);

  // As version 0.6 left it: in the album through an empty world, and the pictures in another.
  await bru.cloud.apply([{ path: `albums/${album.id}`, data: { members: { [bru.session.uid]: 'Bru' }, proof: album.code, editedAt: 1 }, mask: [['members', bru.session.uid], ['proof'], ['editedAt']] }]);
  await bru.cloud.pushWorld({ id: 'joined', name: SERVER, seed: SEED, version: '26.4.1', album: album.id, editedAt: 1 });
  await bru.cloud.pushWorld({ id: worldIdFor(SERVER), name: SERVER, seed: SEED, version: '1.21.7', editedAt: 1 });
  await bru.upload([1, 2].map((n) => ({ ...PICTURES[n], more: { ...PICTURES[n].more, world: SERVER } })));
  await bru.enter();
  await bru.page.getByText(`Tienes «${SERVER}» dos veces`).waitFor();
  await bru.page.getByText('2 capturas tuyas entrarán en el álbum y las verá Ana').waitFor();
  await eventually(async () => (await stored(`albums/${album.id}/shots`)).length, 1);

  await bru.page.getByRole('button', { name: 'Unirlos y añadir mis capturas' }).click();
  await eventually(async () => (await stored(`users/${bru.session.uid}/worlds`)).filter((w) => !w.deleted).map((w) => [w.id, w.album, w.version]), [[worldIdFor(SERVER), album.id, '1.21.7']]);
  await eventually(async () => (await stored(`albums/${album.id}/shots`)).length, 3);
  await ana.page.locator('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await tab(ana.page, 'Capturas');
  await eventually(() => cards(ana.page).count(), 3);
  assert.equal(await bru.page.locator('#same-world').count(), 0);
  for (const who of [ana, bru]) assert.deepEqual(who.errors, []);
  await ana.close();
  await bru.close();
});

test('worlds that are different stay apart, and it is not asked again', async () => {
  const ana = await person(web.url);
  for (const id of ['a', 'b']) await ana.cloud.pushWorld({ id, name: `Mundo ${id}`, seed: SEED, editedAt: 1 });
  await ana.enter();
  await ana.page.getByRole('button', { name: 'Son distintos' }).click();
  await ana.page.reload();
  await ana.page.locator('.shell').waitFor();
  await tab(ana.page, 'Mundos');
  await ana.page.getByRole('heading', { name: 'Mundo b' }).waitFor();
  assert.equal(await ana.page.locator('#same-world').count(), 0);
  await ana.close();
});

test('a public link, everything in a file, and the end of the account', async () => {
  const ana = await person(web.url);
  const { page, session } = ana;
  await ana.upload([{ ...PICTURES[1], edit: { note: 'secreto' } }]);
  await ana.enter();
  await cards(page).first().waitFor();
  await open(page, 0);
  await page.getByRole('button', { name: 'Crear un enlace' }).click();
  const link = (await page.getByLabel('Enlace', { exact: true }).inputValue()).replace(/^https:\/\/[^/]+/, web.url);
  const stranger = await visitor(link);
  await stranger.page.getByText('Portal en ruinas').waitFor();
  assert.doesNotMatch(await stranger.page.locator('main').innerText(), /1627|secreto/);
  assert.match(await stranger.page.getByRole('link', { name: t('report') }).getAttribute('href'), /^mailto:/);
  await stranger.page.getByRole('link', { name: t('report') }).click();
  for (const out of [stranger.page.locator('.logo'), stranger.page.getByRole('link', { name: t('publicAd') })]) {
    await out.click();
    await stranger.page.locator('.landing').waitFor();
    await stranger.page.goto('about:blank');
    await stranger.page.goto(link);
    await stranger.page.getByText('Portal en ruinas').waitFor();
  }
  await page.getByRole('button', { name: 'Quitar el enlace' }).click();
  await page.getByRole('button', { name: 'Crear un enlace' }).waitFor();
  await stranger.page.reload();
  await stranger.page.getByText('Esta captura ya no está').waitFor();
  await stranger.close();
  await closePicture(page);

  await tab(page, 'Ajustes');
  const file = await download(page, () => page.getByRole('button', { name: 'Descargar', exact: true }).click());
  const zip = file.bytes.toString('latin1');
  assert.ok(zip.startsWith('PK') && zip.includes('minelens.json') && zip.includes('secreto') && zip.includes('.webp'));

  await page.getByRole('button', { name: 'Borrar', exact: true }).last().click();
  await googleWindow(page, () => page.getByRole('button', { name: 'Sí, borrar mi cuenta' }).click(), session.email);
  await page.locator('.landing').waitFor();
  for (const what of ['shots', 'images', 'worlds']) assert.deepEqual(await stored(`users/${session.uid}/${what}`), [], what);
  assert.deepEqual(ana.errors, []);
  await ana.close();
});

test('on a phone nothing sticks out, and a long press starts choosing', async () => {
  const ana = await person(web.url, PHONE);
  const { page, context } = ana;
  await ana.cloud.pushWorld({ id: 'w', name: 'Survival', seed: SEED, version: '26.4.1', editedAt: 1 });
  await ana.upload(PICTURES);
  await ana.enter();
  await eventually(() => cards(page).count(), 5);
  for (const section of ['Capturas', 'Hallazgos', 'Mapa', 'Mundos', 'Ajustes']) {
    await tab(page, section);
    await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]), [390, 390], section);
  }
  // Playwright has no fingers of its own, but Chrome lends them.
  if (BROWSER !== 'chromium') return ana.close();
  await tab(page, 'Capturas');
  const cdp = await context.newCDPSession(page);
  const { x, y, width, height } = await page.locator('.gallery li button').first().boundingBox();
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ x: x + width / 2, y: y + height / 2 }]);
  await page.waitForTimeout(700);
  await touch('touchEnd', []);
  await page.getByText('1 seleccionada').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.deepEqual(ana.errors, []);
  await ana.close();
});

test('an invitation that is not valid says so', async () => {
  const ana = await person(web.url);
  await ana.page.goto('about:blank');
  await ana.page.goto(inviteUrl(web.url, 'A'.repeat(22)));
  await ana.page.getByText('Esta invitación no es válida').waitFor();
  await ana.close();
});

for (const [where, options] of [['a computer', {}], ['a phone', PHONE]]) {
  test(`every button of the app does its job on ${where}`, async () => {
    const [ana, bru] = [await person(web.url, options), await friend(web.url)];
    const { page, session } = ana;
    for (const w of WORLDS) await ana.cloud.pushWorld(w);
    await ana.upload(VARIED);
    await ana.enter();
    await everything(
      {
        page,
        t,
        lang: 'es',
        shots: () => stored(`users/${session.uid}/shots`),
        worlds: () => stored(`users/${session.uid}/worlds`),
        async keep(picture) {
          const file = await download(page, () => picture.getByRole('link', { name: t('download') }).click());
          assert.match(file.name, /\.webp$/);
          assert.equal(file.bytes.toString('latin1', 8, 12), 'WEBP');
        },
        async send(button, url) {
          await button.click();
          assert.deepEqual(await page.evaluate(() => window.shared), { url });
        },
        wheel: (area) => area.dispatchEvent('wheel', { deltaY: 400, clientX: 200, clientY: 400 }),
      },
      bru,
    );

    // What only the site has: the data one can take or delete, and the way out.
    const settings = page.locator('.settings');
    const line = (key) => settings.locator('.line', { has: page.getByRole('heading', { name: t(key), exact: true }) });
    await tab(page, t('settings'));
    assert.equal((await download(page, () => line('takeout').getByRole('button').click())).name, 'minelens.zip');
    await line('cookiesSetting').getByRole('button', { name: t('cookiesYes') }).click();
    await line('cookiesSetting').getByRole('button', { name: t('cookiesNo') }).click();
    for (const key of ['forget', 'deleteAccount']) {
      await line(key).getByRole('button', { name: t('delete') }).click();
      await line(key).getByRole('button', { name: t('cancel') }).click();
      await line(key).getByRole('button', { name: t('delete') }).waitFor();
    }
    await settings.getByRole('button', { name: t('signOut'), exact: true }).click();
    await page.locator('.landing').waitFor();
    const again = () => page.locator('dialog').getByRole('button', { name: t('signInGoogle') }).click();
    await page.getByRole('button', { name: t('signIn') }).first().click();
    await googleWindow(page, again, session.email);
    await tab(page, t('settings'));
    await line('forget').getByRole('button', { name: t('delete') }).click();
    await line('forget').getByRole('button', { name: t('forgetYes') }).click();
    await page.locator('.landing').waitFor();
    await eventually(() => page.evaluate(() => localStorage.length), 0);
    for (const who of [ana, bru]) assert.deepEqual(who.errors, []);
    await ana.close();
    await bru.close();
  });
}

test('every link and button of the public pages goes where it says', async () => {
  const { page, context, close } = await visitor();
  const outside = [];
  await context.route(/github\.com|googletagmanager/, (route) => {
    outside.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await page.goto(web.url);
  await page.getByRole('link', { name: t('cookiesMore') }).click();
  await page.getByRole('heading', { level: 1, name: 'Política de cookies' }).waitFor();
  await page.locator('.logo').click();
  await page.locator('.landing').waitFor();
  await page.locator('section', { has: page.locator('#cookies-title') }).getByRole('button', { name: t('cookiesYes') }).click();
  await eventually(() => page.locator('#cookies-title').count(), 0);

  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('heading', { name: 'Never lose a place again' }).waitFor();
  await page.getByRole('button', { name: 'Español' }).click();
  await page.getByRole('link', { name: t('heroOthers') }).click();
  await eventually(() => page.locator('#download').evaluate((e) => Math.abs(e.getBoundingClientRect().top) < innerHeight), true);
  const downloads = page.locator('.landing a[href*="/releases/latest/download/"]');
  const files = await downloads.evaluateAll((all) => all.map((a) => a.href));
  assert.equal(new Set(files).size, 5);
  for (let i = 0; i < files.length; i++) {
    await downloads.nth(i).click();
    await eventually(() => outside.at(-1), files[i]);
  }
  await page.getByRole('link', { name: t('sourceCode') }).click();
  await eventually(() => outside.at(-1), 'https://github.com/BiliBC034/MineLens');
  // What reCAPTCHA asks to be told, which opens apart.
  await context.route(/policies\.google\.com/, (route) => route.fulfill({ body: 'Google' }));
  await page.locator('.landing').getByRole('button', { name: t('signIn'), exact: true }).first().click();
  for (const name of [t('legal_privacidad'), t('recaptchaTerms')]) {
    const [google] = await Promise.all([page.waitForEvent('popup'), page.locator('dialog p', { hasText: 'reCAPTCHA' }).getByRole('link', { name, exact: true }).click()]);
    assert.match(google.url(), /^https:\/\/policies\.google\.com\//);
    await google.close();
  }
  await page.locator('dialog[open]').getByRole('button', { name: t('close') }).click();
  for (const n of [0, 1]) {
    await page.locator('.landing').getByRole('button', { name: t('signIn'), exact: true }).nth(n).click();
    await page.locator('dialog[open]').getByRole('button', { name: t('close') }).click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
  }

  // The legal texts: every link in them is either ours and there, or somebody else's over https.
  for (const where of ['privacidad', 'cookies', 'terminos']) {
    await page.goto(`${web.url}/${where}`);
    const links = await page.locator('main a').evaluateAll((all) => all.map((a) => a.href));
    for (const link of links) {
      if (link.startsWith(web.url)) assert.equal((await fetch(link)).status, 200, link);
      else assert.match(link, /^(https:\/\/|mailto:)/, link);
    }
  }
  await page.goto(`${web.url}/privacidad`);
  const inText = page.locator('main a[data-control^="Legal.svelte"]:not(.logo)').first();
  const where = await inText.getAttribute('href');
  await context.route(where, (route) => route.fulfill({ status: 204 }));
  await inText.click();
  await page.locator('main a[href*="cookies"], main a[href*="terminos"]').last().click();
  await page.waitForURL(/cookies|terminos/);

  // A link that nobody has given away.
  await page.goto('about:blank');
  await page.goto(`${web.url}/#/captura?c=${'A'.repeat(22)}`);
  await page.getByText(t('publicGone')).waitFor();
  await page.locator('main').getByRole('link', { name: 'MineLens' }).last().click();
  await page.locator('.landing').waitFor();
  await close();

  // Phones for which there is no app are offered the site itself.
  const phone = await visitor(web.url, { ...PHONE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1' });
  await phone.page.getByRole('button', { name: t('cookiesNo') }).click();
  await phone.page.locator('.hero').getByRole('button', { name: t('signInGoogle') }).click();
  await phone.page.locator('dialog[open]').waitFor();
  await phone.close();
});

test('nothing that was shown has been left untouched', () => {
  usage.site.save(BROWSER);
  assert.deepEqual(usage.site.missing(), []);
});
