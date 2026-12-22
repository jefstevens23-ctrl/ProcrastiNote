'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, selectText, confirm, visibleIds, until } = require('../support/app');
const { sampleLibrary } = require('../support/library');

test('editor: first card, formatting, both kinds of question and safe closing', { timeout: 90000 }, async () => {
  const app = await startApp();
  const { page } = app;
  const save = async () => {
    await page.keyboard.press('Meta+Enter');
    await page.waitForSelector('#editor', { state: 'hidden' });
  };
  const last = () => app.read().notes.at(-1);
  try {
    // ---------- First run ----------
    assert.equal(await page.textContent('.empty h2'), 'Start your knowledge library');
    await page.click('#empty-new');
    await page.waitForSelector('#editor[open]');
    assert.equal(await page.isVisible('.editor-answer'), false);

    // An empty card is not saved and says why.
    await page.click('#editor-save');
    assert.match(await page.textContent('#editor-error'), /Enter the content/);

    // ---------- A formatted reminder ----------
    await page.fill('#editor-topic', 'Value proposition');
    await page.press('#editor-topic', 'Enter'); // moves on to the content
    const text = 'VPM =\ndesigning and managing\n- for customer segments\n- in business models';
    await page.keyboard.type(text);
    await selectText(page, 0, 3);
    await page.click('[data-format="highlight"][data-color="pink"]');
    await page.click('[data-format="bigger"]');
    assert.equal(await page.getAttribute('[data-format="highlight"][data-color="pink"]', 'aria-pressed'), 'true');
    await selectText(page, 6, 15);
    await page.keyboard.press('Meta+b');
    await selectText(page, 20, 28);
    await page.keyboard.press('Meta+b');
    await page.keyboard.press('Meta+z'); // undo the last change only
    await page.click('#editor-labels [data-label="green"]');
    await page.waitForFunction(() => document.querySelector('#preview .popup-title')?.textContent === 'Value proposition');
    await page.waitForSelector('#preview .label-green');
    assert.equal(await page.locator('#preview .rt-item').count(), 2);
    await save();
    let note = last();
    assert.equal(note.title, 'Value proposition');
    assert.equal(note.text, text);
    assert.deepEqual(note.content.slice(0, 3), [{ t: 'VPM', hl: 'pink', s: 1 }, { t: ' =\n' }, { t: 'designing', b: true }]);
    assert.equal(note.content.length, 4);
    assert.equal(note.color, 'green');
    assert.equal(note.active, true);
    await page.waitForSelector('.card.is-selected'); // the new card is selected

    // ---------- Multiple choice ----------
    await page.keyboard.press('Meta+n');
    await page.click('#editor-type [data-value="question"]');
    await page.click('#editor-text');
    await page.keyboard.type('Capital of Australia?');
    await page.click('#editor-save');
    assert.match(await page.textContent('#editor-error'), /at least two options/);
    await page.locator('#editor-options .input').first().fill('Sydney');
    await page.locator('#editor-options .input').first().press('Enter');
    await page.keyboard.type('Canberra');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Melbourne');
    await page.keyboard.press('Enter'); // adds a fourth option
    assert.equal(await page.locator('#editor-options .option-row').count(), 4);
    await page.locator('#editor-options .radio').nth(1).check();
    await page.locator('#editor-options .icon-btn').nth(0).click(); // removes Sydney
    assert.equal(await page.locator('#editor-options .option-row.is-correct .input').inputValue(), 'Canberra');
    await save();
    note = last();
    assert.deepEqual(note.question, { mode: 'choice', options: ['Canberra', 'Melbourne'], correctIndex: 0 });

    // ---------- Typed answer ----------
    await page.keyboard.press('Meta+n');
    await page.click('#editor-type [data-value="question"]');
    await page.click('#editor-mode [data-value="input"]');
    assert.equal(await page.isVisible('#editor-options'), false);
    await page.click('#editor-text');
    await page.keyboard.type('Pi to two decimals?');
    await page.click('#editor-save');
    assert.match(await page.textContent('#editor-error'), /at least one correct answer/);
    await page.fill('#editor-answers', '3.14\n3,14');
    await save();
    assert.deepEqual(last().question, { mode: 'input', answers: ['3.14', '3,14'] });
    assert.equal((await visibleIds(page)).length, 3);

    // ---------- Editing keeps identity and statistics ----------
    const id = app.read().notes[0].id;
    await app.main((_, card) => { global.procrastinote.store.recordStat(card, 'shown'); }, id);
    await page.dblclick(`.card[data-id="${id}"]`);
    await page.waitForSelector('#editor[open]');
    await page.click('#editor-text');
    await page.keyboard.press('Meta+ArrowDown');
    await page.keyboard.type(' 🧠 more');
    await page.click('label:has(#editor-active), #editor-active');
    await save();
    note = app.note(id);
    assert.ok(note.text.endsWith('- in business models 🧠 more'));
    assert.deepEqual(note.content[0], { t: 'VPM', hl: 'pink', s: 1 });
    assert.equal(note.stats.shown, 1);
    assert.equal(note.active, false);

    // ---------- Unsaved changes are never lost by accident ----------
    await page.dblclick(`.card[data-id="${id}"]`);
    await page.waitForSelector('#editor[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#editor', { state: 'hidden' }); // nothing changed: closes right away
    await page.dblclick(`.card[data-id="${id}"]`);
    await page.fill('#editor-topic', 'Changed');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.confirm');
    await page.click('.confirm button[value="cancel"]');
    assert.equal(await page.inputValue('#editor-topic'), 'Changed');
    await app.main(() => { global.procrastinote.actions.openLibrary('new'); });
    assert.equal(await page.inputValue('#editor-topic'), 'Changed', 'the menu bar does not replace open work');
    await page.click('#editor-cancel');
    await confirm(page);
    await page.waitForSelector('#editor', { state: 'hidden' });
    assert.equal(app.note(id).title, 'Value proposition');

    // ---------- "New card" in the menu bar ----------
    await app.main(() => { global.procrastinote.actions.openLibrary('new'); });
    await page.waitForSelector('#editor[open]');
    assert.equal(await page.inputValue('#editor-topic'), '');

    // ---------- Closing the window with an unsaved card asks first ----------
    const closeWindow = () => app.main(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
    await page.fill('#editor-topic', 'Not saved yet');
    await closeWindow();
    await page.click('.confirm button[value="cancel"]');
    assert.equal(await page.inputValue('#editor-topic'), 'Not saved yet');
    await closeWindow();
    await app.closed(page, () => confirm(page));
    assert.equal(app.read().notes.length, 3);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});

test('editor: the preview is the same as the real pop-up', { timeout: 60000 }, async () => {
  const app = await startApp({ data: sampleLibrary() });
  const { page } = app;
  try {
    for (const id of ['elasticity', 'opportunity', 'derivative', 'quadratic']) {
      await page.dblclick(`.card[data-id="${id}"]`);
      await page.waitForSelector('#preview .popup');
      const describe = (root) => {
        const popup = document.querySelector(root);
        return { text: popup.textContent, width: popup.offsetWidth, height: popup.offsetHeight };
      };
      await page.waitForTimeout(80);
      const preview = await page.evaluate(describe, '#preview .popup');
      await page.click('#editor-cancel');
      await page.waitForSelector('#editor', { state: 'hidden' });
      const popup = await app.showCard(id);
      assert.deepEqual(await popup.evaluate(describe, '.popup'), preview, id);
      await app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes('/popup/')).forEach((w) => w.close()));
      await until(() => app.popups().length === 0, 'pop-up closed');
    }
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});
