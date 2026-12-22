'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, menuItem, confirm, visibleIds, scope, until } = require('../support/app');
const { sampleLibrary } = require('../support/library');

test('folders: create, rename, nest, move, pause and delete', { timeout: 90000 }, async () => {
  const app = await startApp({ data: sampleLibrary() });
  const { page } = app;
  const row = (id) => page.locator(`.nav-row[data-scope="${id}"]`);
  const openMenu = async (id) => {
    await row(id).hover();
    await row(id).locator('[data-action="more"]').click();
  };
  const typeName = async (name) => {
    await page.waitForSelector('.rename:focus');
    await page.fill('.rename', name);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.rename', { state: 'detached' });
    return until(() => app.read().folders.find((f) => f.name === name), `folder ${name}`);
  };
  try {
    // ---------- Creating and renaming ----------
    await page.click('#add-folder');
    const history = await typeName('History');
    assert.equal(history.parentId, null);
    assert.equal(await page.textContent('.toolbar-title'), 'History');
    assert.equal(await page.textContent('.empty h2'), 'This folder is empty');

    await page.click('#add-subfolder');
    const ten = await typeName('Week 10');
    await openMenu(history.id);
    await menuItem(page, 'subfolder');
    const other = await typeName('Week 3');
    assert.equal(ten.parentId, history.id);
    await row(other.id).locator('.nav-link').dblclick();
    const two = await typeName('Week 2');
    assert.equal(two.id, other.id);
    const names = () => page.$$eval('.nav-row.is-sub .nav-name', (n) => n.map((x) => x.textContent));
    assert.deepEqual(await names(), ['Chapter 1', 'Chapter 2', 'Week 2', 'Week 10']);

    // Escape keeps the old name.
    await openMenu(two.id);
    assert.equal(await page.locator('.menu [data-id="solo"]').count(), 0, 'subfolders have no pop-up settings');
    await menuItem(page, 'rename');
    await page.waitForSelector('.rename:focus');
    await page.fill('.rename', 'Nope');
    await app.showCard('quadratic'); // a pop-up in the meantime does not interrupt typing
    await until(() => page.evaluate(() => document.querySelector('.status-text').textContent.length > 0), 'status');
    assert.equal(await page.inputValue('.rename'), 'Nope');
    await page.focus('.rename');
    await page.keyboard.press('Escape');
    await until(async () => (await names()).includes('Week 2'), 'old name kept');

    // ---------- Dragging cards ----------
    await scope(page, 'all');
    await page.dragAndDrop('.card[data-id="osmosis"]', `.nav-row[data-scope="${two.id}"]`);
    await until(() => app.note('osmosis').folderId === two.id, 'dropped on subfolder');
    await page.keyboard.press('Meta+2');
    await page.dragAndDrop('tr[data-id="mitosis"]', `.nav-row[data-scope="${history.id}"]`);
    await until(() => app.note('mitosis').folderId === history.id, 'dropped from the list');
    await page.keyboard.press('Meta+1');

    // The folder shows all its cards, its own first and then per subfolder.
    await scope(page, history.id);
    assert.deepEqual(await visibleIds(page), ['mitosis', 'osmosis']);
    assert.deepEqual(await page.$$eval('.group-title button', (n) => n.map((x) => x.textContent)), ['Week 2']);
    await page.click('.group-title button');
    assert.equal(await page.textContent('.toolbar-title'), 'History › Week 2');

    // Collapsing selects the parent and is remembered.
    await row(history.id).locator('.chevron').click();
    assert.equal(await page.textContent('.toolbar-title'), 'History');
    assert.deepEqual(await names(), ['Chapter 1', 'Chapter 2']);
    await page.reload();
    await page.waitForSelector('.summary');
    assert.deepEqual(await names(), ['Chapter 1', 'Chapter 2']);
    await row(history.id).locator('.chevron').click();

    // ---------- What may pop up ----------
    const everything = ['derivative', 'elasticity', 'mitosis', 'opportunity', 'osmosis', 'quadratic'];
    assert.deepEqual(await app.eligible(), everything);
    await row('economics').hover();
    await row('economics').locator('[data-action="toggle"]').click();
    await page.waitForSelector('.nav-row[data-scope="economics"].is-paused');
    await page.waitForSelector('.nav-row[data-scope="eco-1"].is-paused');
    assert.deepEqual(await app.eligible(), ['derivative', 'mitosis', 'osmosis', 'quadratic']);

    await openMenu('maths');
    await menuItem(page, 'solo');
    await page.waitForSelector('.nav-row[data-scope="unfiled"].is-paused');
    assert.deepEqual(await app.eligible(), ['derivative', 'quadratic']);
    assert.equal(app.read().settings.unfiledActive, false);

    await scope(page, 'spanish');
    await page.click('.summary-switch');
    await page.waitForSelector('.nav-row[data-scope="spanish"]:not(.is-paused)');
    assert.deepEqual(await app.eligible(), ['derivative', 'quadratic', 'ser']);

    // The menu bar follows, and changes there reach the window.
    const trayFolders = () => app.main(() => global.procrastinote.tray.getMenu().items
      .find((i) => i.label === 'Active Folders').submenu.items.filter((i) => i.type === 'checkbox').map((i) => [i.label, i.checked]));
    assert.deepEqual(await trayFolders(), [['Economics', false], ['Biology', false], ['Mathematics', true], ['Spanish', true], ['History', false], ['No folder', false]]);
    await app.main(() => global.procrastinote.tray.getMenu().items.find((i) => i.label === 'Active Folders').submenu.items[0].click());
    await page.waitForSelector('.nav-row[data-scope="economics"]:not(.is-paused)');

    // ---------- Deleting never deletes cards ----------
    await openMenu(two.id);
    await menuItem(page, 'delete');
    await confirm(page);
    await until(() => app.note('osmosis').folderId === history.id, 'card moved to parent');
    await openMenu(history.id);
    await menuItem(page, 'delete');
    assert.match(await page.textContent('.confirm p'), /subfolders are deleted too/);
    await confirm(page);
    await until(() => app.note('osmosis').folderId === null && app.note('mitosis').folderId === null, 'cards kept');
    assert.equal(app.read().notes.length, 8);
    assert.equal(app.read().folders.some((f) => f.id === ten.id), false);
    await scope(page, 'unfiled');
    assert.deepEqual((await visibleIds(page)).sort(), ['mitosis', 'osmosis']);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});
