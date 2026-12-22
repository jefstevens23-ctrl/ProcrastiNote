'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, menuItem, confirm, visibleIds, scope, until } = require('../support/app');
const { sampleLibrary } = require('../support/library');

test('library: views, search, filters, order, details and actions', { timeout: 90000 }, async () => {
  const app = await startApp({ data: sampleLibrary() });
  const { page } = app;
  try {
    // ---------- Card and list view show the same cards ----------
    const cards = await visibleIds(page);
    assert.deepEqual(cards, ['elasticity', 'mitosis', 'opportunity', 'derivative', 'osmosis', 'quadratic', 'market', 'ser']);
    await page.keyboard.press('Meta+2');
    await page.waitForSelector('.list');
    assert.deepEqual(await visibleIds(page), cards);
    assert.equal(await page.textContent('tr[data-id="opportunity"] .row-name'), 'Opportunity cost');
    assert.equal(await page.textContent('tr[data-id="mitosis"] .col-result'), '14/18');
    assert.equal(await page.getAttribute('tr[data-id="ser"] .status', 'data-status'), 'folder-paused');
    assert.equal(await page.getAttribute('tr[data-id="market"] .status', 'data-status'), 'paused');

    // ---------- Sorting by column, in both directions ----------
    await page.click('th.col-shown button');
    assert.equal((await visibleIds(page))[0], 'quadratic');
    assert.equal(await page.getAttribute('th.col-shown', 'aria-sort'), 'descending');
    await page.click('th.col-shown button');
    assert.equal((await visibleIds(page))[0], 'market');
    await page.click('th.col-title button');
    assert.equal((await visibleIds(page))[0], 'mitosis');
    const sorted = await visibleIds(page);
    await page.click('#view [data-value="cards"]');
    await page.waitForSelector('.card');
    assert.deepEqual(await visibleIds(page), sorted, 'both views share the order');
    await page.click('#sort');
    await menuItem(page, 'updated');
    assert.deepEqual(await visibleIds(page), cards);

    // ---------- Search and filters ----------
    await page.keyboard.press('Meta+f');
    await page.keyboard.type('metaphase');
    await page.waitForFunction(() => document.querySelectorAll('#collection [data-id]').length === 1);
    assert.deepEqual(await visibleIds(page), ['mitosis']);
    await page.fill('#search', 'nothing like this');
    await page.waitForSelector('.empty');
    await page.click('#clear-search');
    assert.equal(await page.inputValue('#search'), '');
    assert.equal((await visibleIds(page)).length, 8);
    await page.click('#filter');
    await menuItem(page, 'type-question');
    assert.deepEqual(await visibleIds(page), ['mitosis', 'derivative']);
    assert.equal(await page.getAttribute('#filter', 'aria-pressed'), 'true');
    await page.click('#filter');
    await menuItem(page, 'label-green');
    assert.deepEqual(await visibleIds(page), ['mitosis']);
    await page.click('.chip >> nth=0');
    await page.click('.chip >> nth=0');
    assert.equal((await visibleIds(page)).length, 8);

    // ---------- Sidebar scopes and counts ----------
    const count = (name) => page.textContent(`.nav-row[data-scope="${name}"] .nav-count`);
    assert.deepEqual([await count('all'), await count('active'), await count('paused')], ['8', '6', '2']);
    await scope(page, 'paused');
    assert.deepEqual(await visibleIds(page), ['market', 'ser']);
    await scope(page, 'active');
    assert.equal((await visibleIds(page)).length, 6);
    await scope(page, 'all');

    // ---------- Details ----------
    assert.equal(await page.isVisible('#detail'), false);
    await page.click('.card[data-id="mitosis"]');
    await page.waitForSelector('#detail .detail-title');
    assert.equal(await page.textContent('.detail-title'), 'Cell division');
    assert.match(await page.textContent('#detail-body'), /line up in the middle/);
    assert.equal(await page.textContent('.detail-answers .is-correct'), 'Metaphase');
    assert.deepEqual(await page.$$eval('.figure strong', (n) => n.map((x) => x.textContent)), ['18', '14', '4']);
    assert.match(await page.textContent('.accuracy'), /78%/);

    await page.click('label:has(#detail-active)');
    await page.waitForSelector('.card[data-id="mitosis"].is-paused');
    assert.equal(app.note('mitosis').active, false);
    assert.equal(await count('active'), '5');
    await page.click('label:has(#detail-active)');
    await page.waitForSelector('.card[data-id="mitosis"]:not(.is-paused)');

    await page.selectOption('#detail-folder', { label: 'Economics › Chapter 1' });
    await until(() => app.note('mitosis').folderId === 'eco-1', 'card moved');
    const popup = await app.popup(() => page.click('.detail-actions [data-action="show"]'));
    assert.equal(await popup.textContent('.popup-category'), 'Economics');
    await until(async () => (await page.textContent('.figure strong')) === '19', 'statistics follow');

    // Long text scrolls inside the panel; the actions stay in view.
    await page.click('.card[data-id="elasticity"]');
    const layout = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return { scroll: box('.detail-scroll').bottom, actions: box('.detail-actions').top, end: box('.detail-actions').bottom, window: window.innerHeight };
    });
    assert.ok(layout.scroll <= layout.actions + 1 && layout.end <= layout.window + 1);
    assert.equal(await page.locator('#detail-body .rt-hl-yellow').count(), 1);
    assert.equal(await page.locator('#detail-body .rt-item').count(), 2);

    // ---------- Keyboard ----------
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#detail'), false);
    await page.focus('.card[data-id="elasticity"]');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'mitosis');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'mitosis');
    await page.keyboard.press('Space');
    assert.equal(await page.isVisible('#detail'), true);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#editor[open]');
    assert.equal(await page.inputValue('#editor-topic'), 'Cell division');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#editor', { state: 'hidden' });

    // A double click edits the clicked card and does not open the panel.
    await page.click('#close-detail');
    await page.dblclick('.card[data-id="osmosis"]');
    await page.waitForSelector('#editor[open]');
    assert.equal(await page.inputValue('#editor-topic'), 'Osmosis');
    await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#detail'), false);
    await page.click('#editor-cancel');

    // ---------- Context menu, moving and deleting ----------
    await page.click('.card[data-id="osmosis"]', { button: 'right' });
    await menuItem(page, 'move');
    await menuItem(page, 'move-maths');
    await until(() => app.note('osmosis').folderId === 'maths', 'card moved from menu');
    await page.click('.card[data-id="osmosis"] .card-more');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter'); // third item: pause
    await until(() => app.note('osmosis').active === false, 'paused from menu with the keyboard');

    await page.focus('.card[data-id="osmosis"]');
    await page.keyboard.press('Meta+Backspace');
    await page.waitForSelector('.confirm');
    await page.keyboard.press('Enter'); // "Cancel" has the focus
    await page.waitForSelector('.confirm', { state: 'detached' });
    assert.ok(app.note('osmosis'));
    if (!(await page.isVisible('#detail'))) await page.keyboard.press('Meta+i');
    await page.click('.detail-actions [data-action="delete"]');
    await confirm(page);
    await until(() => !app.note('osmosis'), 'card deleted');
    assert.equal((await visibleIds(page)).includes('osmosis'), false);

    // ---------- Pause and activate everything in view ----------
    await scope(page, 'maths');
    await page.click('#pause-all');
    await until(() => ['derivative', 'quadratic'].every((id) => app.note(id).active === false), 'all paused');
    assert.equal(app.note('elasticity').active, true);
    await page.click('#activate-all');
    await until(() => ['derivative', 'quadratic'].every((id) => app.note(id).active), 'all active');

    // ---------- View preferences survive closing the window ----------
    await page.keyboard.press('Meta+2');
    await app.closed(page, () => app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/library/')).close()));
    const again = await app.openLibrary();
    assert.equal(await again.locator('.list').count(), 1);
    assert.deepEqual(await again.evaluate(() => [window.innerWidth, window.innerHeight]), [1280, 820]);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});

test('library: hundreds of cards stay fast, with the same result in both views', { timeout: 60000 }, async () => {
  const data = sampleLibrary();
  const base = data.notes;
  data.notes = Array.from({ length: 600 }, (_, i) => ({ ...base[i % base.length], id: `card-${i}`, title: `Card ${i}` }));
  const app = await startApp({ data });
  const { page } = app;
  try {
    const measure = (view) => page.evaluate((v) => new Promise((resolve) => {
      const start = performance.now();
      document.querySelector(`#view [data-value="${v}"]`).click();
      requestAnimationFrame(() => setTimeout(() => resolve([performance.now() - start, document.querySelectorAll('#collection [data-id]').length])));
    }), view);
    const [listTime, listCount] = await measure('list');
    const [cardTime, cardCount] = await measure('cards');
    assert.deepEqual([listCount, cardCount], [600, 600]);
    assert.ok(listTime < 1500 && cardTime < 1500, `list ${Math.round(listTime)} ms, cards ${Math.round(cardTime)} ms`);
    console.log(`600 cards: list ${Math.round(listTime)} ms, cards ${Math.round(cardTime)} ms`);
    await page.fill('#search', 'card 599');
    await page.waitForFunction(() => document.querySelectorAll('#collection [data-id]').length === 1);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});
