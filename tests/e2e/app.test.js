'use strict';

// End-to-end test: starts the real app with a temporary data folder,
// creates post-its through the manager window and checks the pop-ups.
// Run with: npm run test:e2e
//   SCREENSHOTS=1  refreshes docs/screenshots
//   APP_PATH=...   tests a packaged app binary instead of the sources, e.g.
//                  out/ProcrastiNote-darwin-arm64/ProcrastiNote.app/Contents/MacOS/ProcrastiNote

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const takeShots = process.env.SCREENSHOTS === '1';

const isPostit = (page) => page.url().includes('/postit/');
const isManager = (page) => page.url().includes('/manager/');

async function waitForPostit(app, known = new Set()) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const page = app.windows().find((w) => isPostit(w) && !known.has(w));
    if (page) {
      await page.waitForLoadState('domcontentloaded');
      await page.waitForSelector('#postit:not([hidden])');
      return page;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('No post-it pop-up appeared');
}

async function shot(page, name, options = {}) {
  if (!takeShots) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), ...options });
}

/** Selects characters [start, end) of the rich text editor. */
async function selectText(manager, start, end) {
  await manager.evaluate(([from, to]) => {
    const root = document.getElementById('f-text');
    const a = window.RichText.positionAt(root, from);
    const b = window.RichText.positionAt(root, to);
    root.focus();
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }, [start, end]);
}

async function createNote(manager, { title, text, color, type, mode, options, correct, answers, folder, formats = [], shotName }) {
  await manager.click('#new-note');
  await manager.waitForSelector('#editor[open]');
  if (title) await manager.fill('#f-title', title);
  await manager.click('#f-text');
  await manager.keyboard.type(text);
  for (const { start, end, action } of formats) {
    await selectText(manager, start, end);
    await manager.click(`#toolbar ${action}`);
  }
  if (color) await manager.click(`#f-colors .swatch.color-${color}`);
  if (folder !== undefined) await manager.selectOption('#f-folder', { label: folder });
  if (type === 'question') {
    await manager.click('input[name="type"][value="question"] + span');
    if (mode === 'input') {
      await manager.click('input[name="mode"][value="input"] + span');
      await manager.fill('#f-answers', answers.join('\n'));
    } else {
      while ((await manager.locator('#f-options .option-row').count()) < options.length) {
        await manager.click('#add-option');
      }
      const inputs = manager.locator('#f-options input[type="text"]');
      for (let i = 0; i < options.length; i++) await inputs.nth(i).fill(options[i]);
      await manager.locator('#f-options input[type="radio"]').nth(correct).check();
    }
  }
  if (shotName) {
    await manager.waitForTimeout(300);
    await shot(manager, shotName);
  }
  await manager.click('#editor-save');
  await manager.waitForSelector('#editor', { state: 'hidden' });
}

async function addFolder(manager, name) {
  await manager.click('#add-folder');
  const input = manager.locator('.rename-input');
  await input.waitFor();
  await input.fill(name);
  await input.press('Enter');
  await manager.waitForSelector(`.nav-item:has-text("${name}")`);
}

test('ProcrastiNote end to end', { timeout: 120000 }, async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'procrastinote-e2e-'));
  const dataFile = path.join(userData, 'procrastinote-data.json');
  const app = await electron.launch({
    ...(process.env.APP_PATH ? { executablePath: path.resolve(process.env.APP_PATH), args: [] } : { args: ['.'] }),
    cwd: ROOT,
    env: { ...process.env, PROCRASTINOTE_USER_DATA: userData, PROCRASTINOTE_LANG: process.env.PROCRASTINOTE_LANG || 'nl' }
  });
  const errors = [];

  try {
    // First start without post-its opens the manager window.
    const manager = await app.firstWindow();
    manager.on('pageerror', (e) => errors.push(e.message));
    assert.ok(isManager(manager));
    await manager.waitForSelector('#empty:not([hidden])');

    // Folders.
    await addFolder(manager, 'Strategie');
    await addFolder(manager, 'Wiskunde');
    await manager.click('.nav-item[data-group="all"]');

    // A formatted reminder, both kinds of question and an unfiled note.
    const vpmText = 'VPM =\nsystematisch ontwerpen en managen van waardeproposities\n* afgestemd op klantsegmenten\n* vertaald naar businessmodellen';
    await createNote(manager, {
      title: 'Value Proposition Management',
      text: vpmText,
      color: 'yellow',
      folder: 'Strategie',
      formats: [
        { start: 0, end: 3, action: '[data-color="pink"]' },
        { start: 0, end: 3, action: '[data-action="bigger"]' },
        { start: 6, end: 19, action: '[data-action="bold"]' }
      ],
      shotName: 'editor.png'
    });
    await createNote(manager, {
      text: 'Afgeleide van sin(x)?',
      color: 'pink',
      folder: 'Wiskunde',
      type: 'question',
      options: ['−cos(x)', 'cos(x)', 'tan(x)'],
      correct: 1
    });
    await createNote(manager, {
      text: 'Hoeveel is π\nop twee decimalen?',
      color: 'blue',
      folder: 'Wiskunde',
      type: 'question',
      mode: 'input',
      answers: ['3,14']
    });
    await createNote(manager, { text: 'Mitose: één cel deelt zich in twee genetisch identieke dochtercellen.', color: 'green' });
    await manager.waitForFunction(() => document.querySelectorAll('#board .card').length === 4);

    // Everything is stored in the local JSON file, formatting included.
    const stored = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    assert.equal(stored.notes.length, 4);
    assert.equal(stored.folders.length, 2);
    const [strategie, wiskunde] = stored.folders;
    const [reminder, choice, typed, mitose] = stored.notes;
    assert.equal(reminder.title, 'Value Proposition Management');
    assert.equal(reminder.text, vpmText);
    assert.deepEqual(reminder.content[0], { t: 'VPM', hl: 'pink', s: 1 });
    assert.deepEqual(reminder.content[2], { t: 'systematisch ', b: true });
    assert.equal(reminder.folderId, strategie.id);
    assert.equal(choice.folderId, wiskunde.id);
    assert.equal(mitose.folderId, null);
    assert.deepEqual(choice.question, { mode: 'choice', options: ['−cos(x)', 'cos(x)', 'tan(x)'], correctIndex: 1 });
    assert.deepEqual(typed.question, { mode: 'input', answers: ['3,14'] });

    // Pausing folders and single post-its decides what may pop up.
    const eligible = () => app.evaluate(() => global.procrastinote.store.eligibleNotes().map((n) => n.text.slice(0, 4)).sort());
    const switchOf = (group) => manager.locator(`.nav-item[data-group="${group}"] .switch`);

    await switchOf(strategie.id).click();
    assert.deepEqual(await eligible(), ['Afge', 'Hoev', 'Mito']);

    await manager.locator('.folder-row', { has: manager.locator(`[data-group="${wiskunde.id}"]`) }).locator('.more').click();
    await manager.click('#folder-menu [data-menu="solo"]');
    await manager.waitForSelector(`.nav-item[data-group="unfiled"].paused`);
    assert.deepEqual(await eligible(), ['Afge', 'Hoev']);

    await manager.click(`.nav-item[data-group="${wiskunde.id}"]`);
    await manager.waitForFunction(() => document.querySelectorAll('#board .card').length === 2);
    await manager.hover(`.card[data-id="${typed.id}"]`);
    await manager.click(`.card[data-id="${typed.id}"] .card-tools button:nth-child(2)`);
    await manager.waitForSelector(`.card[data-id="${typed.id}"].is-paused`);
    assert.deepEqual(await eligible(), ['Afge']);

    await manager.click('#activate-all');
    await manager.waitForSelector(`.card[data-id="${typed.id}"]:not(.is-paused)`);
    await switchOf(strategie.id).click();
    await switchOf('unfiled').click();
    await manager.waitForSelector(`.nav-item[data-group="unfiled"]:not(.paused)`);
    assert.deepEqual(await eligible(), ['Afge', 'Hoev', 'Mito', 'VPM ']);

    // Overview screenshot: one paused note, all folders visible.
    await manager.click('.nav-item[data-group="all"]');
    await manager.hover(`.card[data-id="${mitose.id}"]`);
    await manager.click(`.card[data-id="${mitose.id}"] .card-tools button:nth-child(2)`);
    await manager.waitForSelector(`.card[data-id="${mitose.id}"].is-paused`);
    await manager.mouse.move(5, 300);
    await manager.waitForTimeout(300);
    await shot(manager, 'manager.png');
    await manager.hover(`.card[data-id="${mitose.id}"]`);
    await manager.click(`.card[data-id="${mitose.id}"] .card-tools button:nth-child(2)`);
    await manager.waitForSelector(`.card[data-id="${mitose.id}"]:not(.is-paused)`);

    // Dragging a post-it onto a folder moves it.
    await manager.dragAndDrop(`.card[data-id="${mitose.id}"]`, `.nav-item[data-group="${strategie.id}"]`);
    await manager.waitForFunction((id) => {
      const badge = document.querySelector(`.card[data-id="${id}"] .paper-badge`);
      return badge && badge.textContent.includes('Strategie');
    }, mitose.id);
    assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).notes[3].folderId, strategie.id);

    // Subfolders: created from the board and from the menu, sorted naturally.
    const nameNewFolder = async (name) => {
      const input = manager.locator('.rename-input');
      await input.waitFor();
      await input.fill(name);
      await input.press('Enter');
      await manager.waitForSelector(`.folder-row.sub .nav-item:has-text("${name}")`);
    };
    const readData = () => JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    const rowOf = (id) => manager.locator('.folder-row', { has: manager.locator(`[data-group="${id}"]`) });
    const openMenu = async (id) => {
      await rowOf(id).hover();
      await rowOf(id).locator('.more').click();
    };
    const beforeSubfolders = await eligible();
    await manager.click(`.nav-item[data-group="${strategie.id}"]`);
    await manager.click('#add-subfolder');
    await nameNewFolder('hc10');
    await openMenu(strategie.id);
    await manager.click('#folder-menu [data-menu="subfolder"]');
    await nameNewFolder('hc3');
    const hc10 = readData().folders.find((f) => f.name === 'hc10');
    const hc2 = readData().folders.find((f) => f.name === 'hc3');
    assert.equal(hc10.parentId, strategie.id);
    assert.equal(hc2.parentId, strategie.id);

    // Double-clicking renames; subfolders have no switch of their own.
    await manager.dblclick(`.nav-item[data-group="${hc2.id}"] .nav-name`);
    await nameNewFolder('hc2');
    assert.deepEqual(await manager.locator('.folder-row.sub .nav-name').allTextContents(), ['hc2', 'hc10']);
    assert.equal(await manager.locator('.folder-row.sub .switch').count(), 0);
    await openMenu(hc2.id);
    assert.equal(await manager.locator('#folder-menu [data-menu="solo"]').isVisible(), false);
    assert.equal(await manager.locator('#folder-menu [data-menu="subfolder"]').isVisible(), false);
    await manager.keyboard.press('Escape');

    // The parent shows everything, grouped per subfolder.
    await manager.click(`.nav-item[data-group="${strategie.id}"]`);
    await manager.dragAndDrop(`.card[data-id="${reminder.id}"]`, `.nav-item[data-group="${hc2.id}"]`);
    await manager.waitForSelector('.board-section:has-text("hc2")');
    await manager.dragAndDrop(`.card[data-id="${mitose.id}"]`, `.nav-item[data-group="${hc10.id}"]`);
    await manager.waitForSelector('.board-section:has-text("hc10")');
    assert.equal(await manager.locator('#board .card').count(), 2);
    assert.equal(readData().notes[0].folderId, hc2.id);
    await manager.mouse.move(5, 500);
    await manager.waitForTimeout(300);
    await shot(manager, 'folders.png');

    // The folder list in the editor offers subfolders; the preview shows the parent.
    await manager.click(`.nav-item[data-group="${hc2.id}"]`);
    await manager.waitForFunction(() => document.querySelectorAll('#board .card').length === 1);
    await manager.click('#new-note');
    assert.equal(await manager.inputValue('#f-folder'), hc2.id);
    assert.deepEqual(await manager.locator('#f-folder option').allTextContents(),
      ['Zonder map', 'Strategie', 'Strategie › hc2', 'Strategie › hc10', 'Wiskunde']);
    await manager.waitForFunction(() => document.getElementById('preview-badge').textContent === 'Herinnering · Strategie');
    await manager.click('#editor-cancel');

    // Collapsing hides the subfolders and selects the parent.
    await rowOf(strategie.id).locator('.chevron').click();
    assert.equal(await manager.locator('.folder-row.sub').count(), 0);
    assert.equal(await manager.textContent('#board-title'), 'Strategie');
    await rowOf(strategie.id).locator('.chevron').click();
    assert.equal(await manager.locator('.folder-row.sub').count(), 2);

    // Pop-ups: nothing changes, and pausing the parent pauses its subfolders.
    assert.deepEqual(await eligible(), beforeSubfolders);
    await switchOf(strategie.id).click();
    await manager.waitForSelector(`.nav-item[data-group="${hc2.id}"].paused`);
    assert.deepEqual(await eligible(), ['Afge', 'Hoev']);
    await switchOf(strategie.id).click();
    await manager.waitForSelector(`.nav-item[data-group="${hc2.id}"]:not(.paused)`);

    // Deleting a subfolder moves its post-its to the parent.
    manager.once('dialog', (d) => d.accept());
    await openMenu(hc10.id);
    await manager.click('#folder-menu [data-menu="delete"]');
    await manager.waitForFunction(() => document.querySelectorAll('.folder-row.sub').length === 1);
    assert.equal(readData().notes[3].folderId, strategie.id);
    await manager.click('.nav-item[data-group="all"]');

    // Use a very short interval so the scheduler fires a pop-up by itself.
    await app.evaluate(() => {
      const { store, scheduler } = global.procrastinote;
      store.saveSettings({ minMinutes: 0.02, maxMinutes: 0.04 });
      scheduler.reschedule();
    });
    const scheduled = await waitForPostit(app);
    const props = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/postit/'));
      return {
        alwaysOnTop: win.isAlwaysOnTop(),
        visible: win.isVisible(),
        allWorkspaces: win.isVisibleOnAllWorkspaces(),
        bounds: win.getBounds()
      };
    });
    assert.equal(props.alwaysOnTop, true);
    assert.equal(props.visible, true);
    assert.equal(props.allWorkspaces, true);
    assert.ok(props.bounds.width <= 400 && props.bounds.height <= 600, 'pop-up is small');

    // Back to normal timing, then close every pop-up.
    await app.evaluate(() => {
      const { store, scheduler } = global.procrastinote;
      store.saveSettings({ minMinutes: 15, maxMinutes: 45 });
      scheduler.reschedule();
    });
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes('/postit/')).forEach((w) => w.close());
    });
    await scheduled.waitForEvent('close').catch(() => {});
    const restored = JSON.parse(fs.readFileSync(dataFile, 'utf8')).settings;
    assert.equal(restored.minMinutes, 15);
    assert.equal(restored.maxMinutes, 45);

    const show = async (id) => {
      const known = new Set(app.windows());
      await app.evaluate((_, noteId) => global.procrastinote.showNote(noteId), id);
      const page = await waitForPostit(app, known);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.waitForTimeout(1000); // entrance animation
      return page;
    };

    // A long post-it grows into a larger square instead of shrinking the text.
    const longId = await app.evaluate(() => global.procrastinote.store.saveNote({
      title: 'Blue Ocean Strategy',
      content: [{ t: 'Strategie die zich richt op nieuwe markten in plaats van te concurreren in verzadigde markten. '.repeat(5) + '\n* Elimineren\n* Reduceren\n* Verhogen\n* Creëren' }]
    }).note.id);
    let page = await show(longId);
    const longBounds = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/postit/')).getBounds());
    assert.ok(longBounds.width > 400, `long note window is wider (${longBounds.width})`);
    assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('text')).fontSize) >= 18));
    await shot(page, 'popup-long.png', { omitBackground: true });
    let closed = page.waitForEvent('close');
    await page.click('text=Begrepen');
    await closed;

    // Reminder: "keep showing" stops the countdown, "got it" closes it.
    page = await show(reminder.id);
    assert.equal(await page.locator('.paper-title').textContent(), 'Value Proposition Management');
    assert.equal(await page.locator('.rt-hl-pink.rt-s1').textContent(), 'VPM');
    assert.equal(await page.locator('.rt-item').count(), 2);
    assert.equal(await page.locator('#badge').textContent(), 'Herinnering · Strategie');
    await shot(page, 'popup-reminder.png', { omitBackground: true });
    await page.click('text=Langer tonen');
    assert.equal(await page.locator('#timer').isHidden(), true);
    closed = page.waitForEvent('close');
    await page.click('text=Begrepen');
    await closed;

    // Multiple choice: a wrong option keeps the note, the right one closes it.
    page = await show(choice.id);
    await shot(page, 'popup-choice.png', { omitBackground: true });
    await page.click('.option:has-text("tan(x)")');
    await page.waitForSelector('.feedback:not(:empty)');
    assert.equal(page.isClosed(), false);
    closed = page.waitForEvent('close');
    await page.click('.option[data-index="1"]');
    await closed;

    // Typed answer: wrong twice shows the hint, a decimal point is accepted.
    page = await show(typed.id);
    await page.fill('.answer-input', '3,15');
    await page.click('button[type="submit"]');
    await page.waitForSelector('.feedback:not(:empty)');
    await page.fill('.answer-input', '3');
    await page.click('button[type="submit"]');
    await page.waitForSelector('#reveal');
    await page.click('#reveal');
    await page.waitForSelector('.hint');
    assert.match(await page.textContent('.hint'), /3,14/);
    await page.waitForTimeout(500);
    await shot(page, 'popup-input.png', { omitBackground: true });
    closed = page.waitForEvent('close');
    await page.fill('.answer-input', '3.14');
    await page.click('button[type="submit"]');
    await closed;

    // Statistics were recorded.
    const statsOf = (id) => JSON.parse(fs.readFileSync(dataFile, 'utf8')).notes.find((n) => n.id === id).stats;
    assert.deepEqual({ ...statsOf(choice.id), shown: 0 }, { shown: 0, correct: 1, wrong: 1 });
    assert.deepEqual({ ...statsOf(typed.id), shown: 0 }, { shown: 0, correct: 1, wrong: 2 });

    // Settings screen.
    await manager.click('.tab[data-view="settings"]');
    await manager.waitForSelector('#view-settings:not([hidden])');
    assert.equal(await manager.inputValue('#s-min'), '15');
    assert.equal(await manager.inputValue('#s-max'), '45');

    // Deleting a post-it.
    await manager.click('.tab[data-view="notes"]');
    await manager.click('.nav-item[data-group="all"]');
    const before = await manager.locator('#board .card').count();
    manager.once('dialog', (d) => d.accept());
    await manager.locator(`.card[data-id="${reminder.id}"] .card-tools .danger`).click({ force: true });
    await manager.waitForFunction((n) => document.querySelectorAll('#board .card').length === n, before - 1);
    assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).notes.length, before - 1);

    // Deleting a folder keeps its post-its.
    manager.once('dialog', (d) => d.accept());
    await manager.locator('.folder-row', { has: manager.locator(`[data-group="${wiskunde.id}"]`) }).locator('.more').click();
    await manager.click('#folder-menu [data-menu="delete"]');
    await manager.waitForFunction(() => document.querySelectorAll('.folder-row:not(.sub) .nav-item').length === 2);
    const afterFolderDelete = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    assert.equal(afterFolderDelete.folders.filter((f) => !f.parentId).length, 1);
    assert.equal(afterFolderDelete.notes.find((n) => n.id === choice.id).folderId, null);

    assert.deepEqual(errors, []);
  } finally {
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
