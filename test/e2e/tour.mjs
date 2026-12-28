// Every button that the site, the phone and the desktop app have in common, pressed once and with its effect checked.
// `app` is who is trying: their page, their language (`t`), what their library says (`shots()`, `worlds()`), and what is
// different on each platform: how a picture is kept (`keep`), how a link is sent (`send`), and the `wheel`.
import assert from 'node:assert/strict';
import { biomeName, sightName } from '../../packages/core/src/index.ts';
import { cards, eventually, openCard, startAlbum, stored, tab } from './lib.mjs';

export const SEED = '8633425267723862481';
export const WORLDS = [
  { id: 'w', name: 'Survival', seed: SEED, version: '26.4.1', editedAt: 1 },
  { id: 'o', name: 'Creativo', editedAt: 1 },
];
/** From oldest to newest: `more` is what the computer worked out, and `edit` what its owner has said. */
export const PICTURES = [
  {
    at: [1648.5, 102, 100586.4], yaw: 146, pitch: 53, colour: [120, 180, 90], edit: { worldId: 'w' },
    more: { tags: { scene: { value: 'build', p: 0.8 } }, maybe: ['village', 'igloo'], maybeFinds: ['cow', 'pig'], caption: 'Una casa junto al río.' },
  },
  { at: [10.5, 60, 10.5], dimension: 'the_nether', colour: [120, 40, 40], edit: { worldId: 'w' }, more: { tags: { scene: { value: 'cave', p: 0.8 }, structure: { value: 'fortress', p: 0.9 } } } },
  { at: [1700, 70, 100600], colour: [60, 90, 160], edit: { worldId: 'w' } },
  { at: [1720, 70, 100640], colour: [60, 160, 160], edit: { worldId: 'w' } },
  { at: [300, 12, -40], colour: [70, 70, 75], edit: { worldId: 'o' }, more: { finds: [{ value: 'spawner', p: 0.8 }] } },
  { colour: [150, 60, 60] },
  { colour: [20, 120, 60] },
];

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const press = (scope, name) => button(scope, name).click();
/** The picture that is open, or the window that is. */
const dialog = (app) => app.page.locator('dialog[open]');
/** One of the pictures, as its owner's library has it now. */
const shot = async (app, find) => (await app.shots()).find(find);
const at = (x) => (s) => Math.floor(s.x) === x;

/** The link and its buttons, the same wherever there is one to give away. */
async function tryLink({ page, t, send }) {
  const link = page.getByLabel(t('link'), { exact: true });
  await link.focus();
  const url = await link.inputValue();
  await press(page, t('linkCopy'));
  await button(page, t('linkCopied')).waitFor();
  if (await button(page, t('linkSend')).count()) {
    await send(button(page, t('linkSend')), url);
  }
  return url;
}

export async function worlds(app) {
  const { page, t } = app;
  await tab(page, t('worlds'));
  const row = (name) => page.locator('.page li', { hasText: name });
  await press(page, t('addWorld'));
  await press(page, t('cancel'));
  assert.equal(await dialog(app).count(), 0);

  await press(page, t('addWorld'));
  await page.getByLabel(t('worldName')).fill('Nuevo');
  await page.getByLabel(t('seed'), { exact: false }).fill('-12');
  await page.getByLabel(t('version')).selectOption('1.20.1');
  await press(page, t('save'));
  const made = async () => (await app.worlds()).filter((w) => w.name === 'Nuevo' && !w.deleted).map((w) => [w.seed, w.version]);
  await eventually(made, [['-12', '1.20.1']]);
  await row('Nuevo').getByRole('button', { name: t('copySeed') }).click();
  await button(page, t('seedCopied')).waitFor();
  await row('Nuevo').getByRole('button', { name: t('edit') }).click();
  await press(page, t('deleteWorld'));
  await page.getByText(t('deleteWorldNote')).waitFor();
  await press(page, t('deleteWorld'));
  await eventually(made, []);

  await press(page, t('joinWorld'));
  await page.getByLabel(t('joinPaste')).fill('nada');
  await press(page, t('next'));
  await page.getByText(t('inviteInvalid')).waitFor();
  await press(page, t('cancel'));
  assert.equal(await dialog(app).count(), 0);
}

/** The world is offered to somebody else, who comes in and is shown out. The album stays open. */
export async function sharing(app, friend) {
  const { page, t } = app;
  await tab(page, t('worlds'));
  await page.locator('.page li', { hasText: 'Survival' }).getByRole('button', { name: t('share') }).click();
  await press(page, t('cancel'));
  await startAlbum(app, 'Survival', 'Ana');
  const first = await tryLink(app);
  await press(page, t('inviteRenew'));
  await eventually(async () => (await page.getByLabel(t('link'), { exact: true }).inputValue()) !== first, true);
  const link = await page.getByLabel(t('link'), { exact: true }).inputValue();
  await press(page, t('close'));

  await friend.join(link);
  await page.locator('.page li', { hasText: 'Survival' }).getByRole('button', { name: t('share') }).click();
  await press(page, t('memberOutWho', { n: 'Bru' }));
  await press(page, t('cancel'));
  await press(page, t('memberOutWho', { n: 'Bru' }));
  await press(page, t('memberOutYes'));
  // In the window: behind it, the world says something that sounds the same.
  await dialog(app).getByText(t('membersCount', { n: 1 }), { exact: true }).waitFor();
  await press(page, t('albumClose'));
  await press(page, t('cancel'));
  await press(page, t('close'));
}

export async function closeAlbum(app) {
  const { page, t } = app;
  await tab(page, t('worlds'));
  await page.locator('.page li', { hasText: 'Survival' }).getByRole('button', { name: t('share') }).click();
  await press(page, t('albumClose'));
  await press(page, t('albumCloseYes'));
  await eventually(async () => (await app.worlds()).filter((w) => w.album).length, 0);
}

/** Somebody else's invitation: the three answers to which world it is, one of their pictures, and the way out. */
export async function joining(app, link) {
  const { page, t } = app;
  await tab(page, t('worlds'));
  await press(page, t('joinWorld'));
  await page.getByLabel(t('joinPaste')).fill(link);
  await press(page, t('next'));
  await page.getByLabel(t('nickname')).fill('Ana');
  await page.getByLabel(t('joinNew')).check();
  await page.getByLabel(t('joinOther')).first().check();
  await page.getByLabel(t('joinOther')).last().selectOption({ label: 'Creativo' });
  await page.getByLabel(t('joinMatch', { w: 'Survival', n: 4 })).check();
  await press(page, t('join'));
  await page.getByText(t('albumWith', { n: 1 })).waitFor();

  await tab(page, t('captures'));
  await cards(page).filter({ hasText: 'Bru' }).getByRole('button').click();
  await page.getByText(t('takenBy', { n: 'Bru' })).waitFor();
  await press(page, t('doneMark'));
  await button(page, t('done')).waitFor();
  await press(page, t('close'));
  for (const [option, n] of [['mine', 7], ['theirs', 1], ['', 8]]) {
    await page.getByLabel(t('show'), { exact: true }).selectOption(option);
    await eventually(() => cards(page).count(), n, option);
  }

  await tab(page, t('worlds'));
  await page.locator('.page li', { hasText: 'Survival' }).getByRole('button', { name: t('share') }).click();
  await press(page, t('albumLeave'));
  await press(page, t('albumLeaveYes'));
  await tab(page, t('captures'));
  await eventually(() => cards(page).count(), 7);
}

/** With the world in an album, as `sharing` leaves it. */
export async function captures(app) {
  const { page, t, lang } = app;
  await tab(page, t('captures'));
  await eventually(() => cards(page).count(), 7);
  const by = (name) => page.locator('.filters').getByLabel(t(name), { exact: true });
  for (const [name, option, n] of [
    ['world', 'o', 1], ['world', '-', 2], ['world', '', 7], ['allDimensions', 'the_nether', 1], ['allDimensions', '', 7],
    ['allScenes', 'cave', 1], ['allScenes', '', 7], ['show', 'pending', 2], ['show', 'favorite', 0],
  ]) {
    await by(name).selectOption(option);
    await eventually(() => cards(page).count(), n, `${name} ${option}`);
  }
  await press(page, t('clearFilters'));
  await eventually(() => cards(page).count(), 7);
  await page.getByPlaceholder(t('searchHint')).fill('100586');
  await eventually(() => cards(page).count(), 1);
  await page.getByPlaceholder(t('searchHint')).fill('');
  await eventually(() => cards(page).count(), 7);

  await openCard(page, 6);
  const { id } = await shot(app, at(1648));
  const saved = (key) => async () => (await shot(app, (s) => s.id === id))[key];
  const here = page.locator('dialog .coords', { hasText: '1648 / 102 / 100586' });
  await press(page, t('previous'));
  await page.getByText('1720 / 70 / 100640').or(page.getByText('10 / 60 / 10')).first().waitFor();
  await press(page, t('next'));
  await here.waitFor();
  await page.keyboard.press('ArrowLeft');
  await here.waitFor({ state: 'detached' });
  await page.keyboard.press('ArrowRight');
  await here.waitFor();
  await press(dialog(app), `☆ ${t('favorite')}`);
  await eventually(saved('favorite'), true);

  // What the AI was not sure about, with one press each.
  await press(dialog(app), sightName('village')[lang]);
  await eventually(saved('structure'), 'village');
  await press(dialog(app), sightName('cow')[lang]);
  await eventually(saved('found'), ['cow']);
  // The lists, with the mouse and with the keyboard.
  await page.locator('#finds').fill('creeper');
  await dialog(app).getByRole('option', { name: 'Creeper' }).first().click();
  await eventually(saved('found'), ['cow', 'creeper']);
  await press(dialog(app), t('removeFind', { f: sightName('cow')[lang] }));
  await eventually(saved('found'), ['creeper']);
  await page.locator('#biome').fill(biomeName('desert', lang));
  await page.keyboard.press('Enter');
  await eventually(saved('biome'), 'desert');
  await press(dialog(app), t('doneMark'));
  await eventually(saved('done'), true);

  // Its world: a new one, and back.
  await page.locator('#world').selectOption('+');
  await press(dialog(app), t('cancel'));
  await page.locator('#world').selectOption('+');
  await page.locator('#world').fill('Aventura');
  await press(dialog(app), t('save'));
  await eventually(async () => (await app.worlds()).some((w) => w.name === 'Aventura'), true);
  const { id: adventure } = (await app.worlds()).find((w) => w.name === 'Aventura');
  await eventually(saved('worldId'), adventure);
  await page.locator('#world').selectOption('w');
  await eventually(saved('worldId'), 'w');

  // Its coordinates.
  await press(dialog(app), t('copyCoords'));
  await page.getByText(t('copied', { t: '1648 102 100586' })).waitFor();
  await press(dialog(app), t('copyTp'));
  await page.getByText(t('copied', { t: '/tp @s 1648 102 100586' })).waitFor();
  await press(dialog(app), t('editCoords'));
  await press(dialog(app), t('cancel'));
  const place = async (x, dimension) => {
    await press(dialog(app), t('editCoords'));
    const was = await dialog(app).getByLabel('X', { exact: true }).inputValue();
    await dialog(app).getByLabel('X', { exact: true }).fill(x);
    await dialog(app).getByLabel(t('allDimensions')).selectOption(dimension);
    await press(dialog(app), t('save'));
    await eventually(async () => [String(await saved('x')()), await saved('dimension')()], [x, dimension]);
    return was;
  };
  await place('0', 'the_end');
  assert.equal(await place('1648', 'overworld'), '0');

  await page.locator('#note').fill('junto a la puerta');
  await page.locator('#note').blur();
  await eventually(saved('note'), 'junto a la puerta');

  // Out of the album and in again, and a link for anybody.
  const inAlbum = dialog(app).getByLabel(t('inAlbum', { w: 'Survival' }));
  await inAlbum.uncheck();
  await eventually(saved('private'), true);
  await inAlbum.check();
  await eventually(saved('private'), false);
  await dialog(app).getByLabel(t('publicCoords')).check();
  await press(dialog(app), t('publicLink'));
  const url = await tryLink(app);
  const code = new URLSearchParams(url.split('?')[1]).get('c');
  await eventually(async () => (await stored('links')).filter((l) => l.$id === code).map((l) => Math.floor(l.x)), [1648]);
  await press(dialog(app), t('publicStop'));
  await button(dialog(app), t('publicLink')).waitFor();
  await eventually(async () => (await stored('links')).filter((l) => l.$id === code).length, 0);

  await app.keep(dialog(app));
  await press(dialog(app), t('remove'));
  await press(dialog(app), t('cancel'));
  await press(dialog(app), t('close'));

  // One without F3: its place typed in, and then the picture taken away.
  await openCard(page, 0);
  await press(dialog(app), t('addCoords'));
  for (const [axis, v] of [['X', '5'], ['Y', '70'], ['Z', '-5']]) await dialog(app).getByLabel(axis, { exact: true }).fill(v);
  await press(dialog(app), t('save'));
  await page.getByText('5 / 70 / -5').first().waitFor();
  await press(dialog(app), t('remove'));
  await press(dialog(app), t('removeYes'));
  await eventually(() => cards(page).count(), 6);
}

export async function several(app) {
  const { page, t, lang } = app;
  await tab(page, t('captures'));
  const bar = page.getByRole('region', { name: t('selection') });
  const both = (key) => async () => [(await shot(app, at(1700)))[key], (await shot(app, at(1720)))[key]];
  await press(page, t('select'));
  await openCard(page, 1);
  await press(bar, t('selectAll', { n: 6 }));
  await bar.getByText(t('selected', { n: 6 })).waitFor();
  // Only the two that have nothing on them stay ticked.
  for (const n of [0, 1, 4, 5]) await openCard(page, n);
  await bar.getByText(t('selected', { n: 2 })).waitFor();
  const done = () => bar.getByText(t('bulkDone', { n: 2 })).waitFor();

  await page.locator('#bulk-structure').fill(sightName('igloo')[lang]);
  await bar.locator('[role=option]').first().click();
  await eventually(both('structure'), ['igloo', 'igloo']);
  await page.locator('#bulk-finds').fill(sightName('spawner')[lang]);
  await bar.locator('[role=option]').first().click();
  await eventually(both('found'), [['spawner'], ['spawner']]);
  await press(bar, `☆ ${t('favorite')}`);
  await eventually(both('favorite'), [true, true]);
  await press(bar, `★ ${t('bulkUnstar')}`);
  await eventually(both('favorite'), [false, false]);
  await press(bar, t('doneMark'));
  await eventually(both('done'), [true, true]);
  await press(bar, t('bulkUndone'));
  await eventually(both('done'), [false, false]);
  await press(bar, t('bulkHide'));
  await eventually(both('private'), [true, true]);
  await press(bar, t('bulkShare'));
  await eventually(both('private'), [false, false]);
  await page.locator('#bulk-world').selectOption('o');
  await eventually(both('worldId'), ['o', 'o']);
  await page.locator('#bulk-world').selectOption('w');
  await eventually(both('worldId'), ['w', 'w']);
  await done();
  // As they were, for the map.
  await page.locator('#bulk-structure').fill(t('noStructure'));
  await bar.locator('[role=option]').first().click();
  await eventually(both('structure'), ['none', 'none']);
  await press(bar, t('remove'));
  await press(bar, t('cancel'));
  await press(bar, t('close'));
  await eventually(() => bar.count(), 0);
  for (const n of [2, 3]) {
    await openCard(page, n);
    await press(dialog(app), t('removeFind', { f: sightName('spawner')[lang] }));
    await press(dialog(app), t('close'));
  }
  await eventually(both('found'), [[], []]);

  // Another one, all the way.
  await press(page, t('select'));
  await openCard(page, 0);
  await press(bar, t('remove'));
  await press(bar, t('bulkRemoveYes', { n: 1 }));
  await eventually(() => cards(page).count(), 5);
}

export async function finds(app) {
  const { page, t, lang } = app;
  await tab(page, t('structures'));
  const row = page.locator('.page section', { hasText: sightName('fortress')[lang] }).locator('li');
  await page.locator('.page > select').selectOption('w');
  await press(row, t('doneMark'));
  await eventually(async () => (await shot(app, at(10))).done, true);
  await press(row, t('done'));
  await eventually(async () => (await shot(app, at(10))).done, false);
  await row.locator('.thumb').click();
  await dialog(app).getByText('10 / 60 / 10').waitFor();
  await press(dialog(app), t('close'));
  // A place in the Nether opens the map there, with its card.
  await press(row, t('seeOnMap'));
  await page.locator('.card').getByRole('heading', { name: sightName('fortress')[lang] }).waitFor();
}

/** Goes on from where `finds` leaves the map. */
export async function map(app) {
  const { page, t, lang } = app;
  const card = page.locator('.card');
  await press(card, t('doneMark'));
  await page.locator('.pin.done').waitFor();
  await card.locator('.strip button').click();
  await dialog(app).getByText('10 / 60 / 10').waitFor();
  await press(dialog(app), t('close'));
  await press(card, t('close'));
  assert.equal(await card.count(), 0);
  await page.locator('.legend').getByRole('button', { name: t('mapDone') }).click();
  await eventually(() => page.locator('.pin').count(), 0);
  await page.locator('.legend').getByRole('button', { name: t('mapDone') }).click();
  await page.locator('.legend').getByRole('button', { name: sightName('fortress')[lang] }).click();
  await eventually(() => page.locator('.pin').count(), 0);
  await page.locator('.legend').getByRole('button', { name: sightName('fortress')[lang] }).click();
  await page.locator('.pin').click();
  await card.waitFor();
  await press(card, t('close'));

  await press(page, 'Overworld');
  await page.getByLabel(t('biomes')).selectOption('off');
  assert.equal(await page.locator('.area canvas').count(), 0);
  await page.getByLabel(t('biomes')).selectOption('all');
  await page.locator('.area canvas').waitFor();

  // How far the first line of the grid is from the next one says how close the map is.
  const scale = () => page.locator('.area .grid text').first().evaluate((_, __) => {
    const [a, b] = [...document.querySelectorAll('.area .grid text')].map((e) => [Number(e.textContent.slice(2)), Number(e.getAttribute('x'))]);
    return Math.round(1000 * Math.abs((b[0] - a[0]) / (b[1] - a[1])));
  });
  const start = await scale();
  // Phones have no room for these two, and fingers do it.
  if (await button(page, t('zoomOut')).isVisible()) {
    await press(page, t('zoomOut'));
    await eventually(async () => (await scale()) > start, true);
    await press(page, t('zoomIn'));
    await eventually(scale, start);
  }
  await app.wheel(page.locator('.area'));
  await eventually(async () => (await scale()) !== start, true);
  await press(page, t('fitAll'));

  const pictures = page.locator('.area .shot');
  await pictures.first().waitFor();
  await page.locator('.legend').getByRole('button', { name: t('otherShots') }).click();
  await eventually(() => pictures.count(), 0);
  await page.locator('.legend').getByRole('button', { name: t('otherShots') }).click();
  // A bunch of them comes apart; a single one opens.
  for (let i = 0; i < 12 && !(await dialog(app).count()); i++) {
    await pictures.first().click();
    await page.waitForTimeout(80);
  }
  await press(dialog(app), t('close'));

  // A world without a seed says where to put it.
  await page.locator('.bar').getByLabel(t('world'), { exact: true }).selectOption('o');
  await press(page, t('biomesNeedSeed'));
  await button(page, t('addWorld')).waitFor();
}

/** Two worlds with one seed: the question, and both answers. */
export async function twice(app) {
  const { page, t } = app;
  await tab(page, t('worlds'));
  const add = async (name, seed) => {
    await press(page, t('addWorld'));
    await page.getByLabel(t('worldName')).fill(name);
    await page.getByLabel(t('seed'), { exact: false }).fill(seed);
    await press(page, t('save'));
    await page.locator('.page li h2', { hasText: name }).waitFor();
    await eventually(() => dialog(app).count(), 0);
  };
  await add('Isla A', '777');
  await add('Isla B', '777');
  await press(page, t('sameNo'));
  await eventually(() => page.locator('#same-world').count(), 0);
  await add('Monte A', '888');
  await add('Monte B', '888');
  await press(page, t('sameYes'));
  await eventually(async () => (await app.worlds()).filter((w) => /^Monte/.test(w.name) && !w.deleted).length, 1);
  await eventually(async () => (await app.worlds()).filter((w) => /^Isla/.test(w.name) && !w.deleted).length, 2);
}

export async function language(app) {
  const { page, lang } = app;
  await tab(page, app.t('settings'));
  const heading = page.locator('.settings h2').first();
  const before = await heading.innerText();
  await press(page, lang === 'es' ? 'English' : 'Español');
  await eventually(async () => (await heading.innerText()) !== before, true);
  await press(page, lang === 'es' ? 'Español' : 'English');
  await eventually(() => heading.innerText(), before);
}

/** From beginning to end. `friend` is somebody on the site, with an album of their own to join. */
export async function everything(app, friend) {
  await worlds(app);
  await joining(app, await friend.album());
  await sharing(app, friend);
  await captures(app);
  await several(app);
  await finds(app);
  await map(app);
  await closeAlbum(app);
  await twice(app);
  await language(app);
}
