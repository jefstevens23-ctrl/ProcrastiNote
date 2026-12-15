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

async function createNote(manager, { text, color, type, mode, options, correct, answers }) {
  await manager.click('#new-note');
  await manager.waitForSelector('#editor[open]');
  await manager.fill('#f-text', text);
  if (color) await manager.click(`#f-colors .swatch.color-${color}`);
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
  if (takeShots && type === 'question' && mode !== 'input') await shot(manager, 'editor.png');
  await manager.click('#editor-save');
  await manager.waitForSelector('#editor', { state: 'hidden' });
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

    // Create three post-its: a reminder and both kinds of question.
    await createNote(manager, { text: 'Wet van Ohm\nU = R · I', color: 'yellow' });
    await createNote(manager, {
      text: 'Afgeleide van sin(x)?',
      color: 'pink',
      type: 'question',
      options: ['−cos(x)', 'cos(x)', 'tan(x)'],
      correct: 1
    });
    await createNote(manager, {
      text: 'Hoeveel is π\nop twee decimalen?',
      color: 'blue',
      type: 'question',
      mode: 'input',
      answers: ['3,14']
    });
    await createNote(manager, { text: 'Mitose: één cel deelt zich in twee genetisch identieke dochtercellen.', color: 'green' });
    await manager.waitForFunction(() => document.querySelectorAll('#board .card').length === 4);
    await shot(manager, 'manager.png');

    // Everything is stored in the local JSON file.
    const stored = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    assert.equal(stored.notes.length, 4);
    assert.deepEqual(stored.notes[1].question, { mode: 'choice', options: ['−cos(x)', 'cos(x)', 'tan(x)'], correctIndex: 1 });
    assert.deepEqual(stored.notes[2].question, { mode: 'input', answers: ['3,14'] });
    const [reminder, choice, typed] = stored.notes;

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

    // Reminder: "keep showing" stops the countdown, "got it" closes it.
    let page = await show(reminder.id);
    await shot(page, 'popup-reminder.png', { omitBackground: true });
    await page.click('text=Langer tonen');
    assert.equal(await page.locator('#timer').isHidden(), true);
    let closed = page.waitForEvent('close');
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
    const stats = JSON.parse(fs.readFileSync(dataFile, 'utf8')).notes.map((n) => n.stats);
    assert.deepEqual(stats[1], { shown: stats[1].shown, correct: 1, wrong: 1 });
    assert.deepEqual(stats[2], { shown: stats[2].shown, correct: 1, wrong: 2 });

    // Settings screen.
    await manager.click('.tab[data-view="settings"]');
    await manager.waitForSelector('#view-settings:not([hidden])');
    assert.equal(await manager.inputValue('#s-min'), '15');
    assert.equal(await manager.inputValue('#s-max'), '45');

    // Deleting a post-it.
    await manager.click('.tab[data-view="notes"]');
    manager.once('dialog', (d) => d.accept());
    await manager.locator(`.card[data-id="${reminder.id}"] .card-tools .danger`).click({ force: true });
    await manager.waitForFunction(() => document.querySelectorAll('#board .card').length === 3);
    assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).notes.length, 3);

    assert.deepEqual(errors, []);
  } finally {
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
