'use strict';

// Starts the real app with a temporary data folder and offers shortcuts for
// the tests. APP_PATH tests a packaged app instead of the sources, e.g.
// out/ProcrastiNote-darwin-arm64/ProcrastiNote.app/Contents/MacOS/ProcrastiNote

const fs = require('fs');
const os = require('os');
const path = require('path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');

async function until(check, message, timeout = 10000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (Date.now() > deadline) throw new Error(`Timed out: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

async function startApp({ data = null, lang = 'en', size = [1280, 820], library = true, args = [] } = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'procrastinote-e2e-'));
  const dataFile = path.join(userData, 'procrastinote-data.json');
  if (data) fs.writeFileSync(dataFile, JSON.stringify(data));

  const app = await electron.launch({
    ...(process.env.APP_PATH ? { executablePath: path.resolve(process.env.APP_PATH), args } : { args: ['.', ...args] }),
    cwd: ROOT,
    colorScheme: null, // the app decides on light or dark itself
    env: { ...process.env, PROCRASTINOTE_USER_DATA: userData, PROCRASTINOTE_LANG: lang }
  });
  const errors = [];
  const watch = (page) => {
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  };
  app.windows().forEach(watch);
  app.on('window', watch);
  await until(() => app.evaluate(() => Boolean(global.procrastinote)), 'app start');

  const main = (fn, arg) => app.evaluate(fn, arg);
  const isPopup = (page) => !page.isClosed() && page.url().includes('/popup/');
  const isLibrary = (page) => !page.isClosed() && page.url().includes('/library/');

  const context = {
    app, main, dataFile, errors, userData,
    read: () => JSON.parse(fs.readFileSync(dataFile, 'utf8')),
    note: (id) => context.read().notes.find((n) => n.id === id),
    eligible: () => main(() => global.procrastinote.store.eligibleNotes().map((n) => n.id).sort()),
    popups: () => app.windows().filter(isPopup),

    async openLibrary(route) {
      await main((_, r) => { global.procrastinote.actions.openLibrary(r); }, route);
      const page = await until(() => app.windows().find(isLibrary), 'library window');
      await page.waitForSelector('.summary, .empty');
      return page;
    },
    async resize(width, height) {
      // macOS keeps a window within the screen, so ask for the real size.
      const actual = await main(({ BrowserWindow }, s) => {
        const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/library/'));
        win.setContentSize(...s);
        return win.getContentSize();
      }, [width, height]);
      await context.page.waitForFunction(([w, h]) => window.innerWidth === w && window.innerHeight === h, actual);
    },
    /** Runs `trigger` and waits for the pop-up it opens. */
    async popup(trigger) {
      const known = new Set(app.windows());
      await trigger();
      const page = await until(() => app.windows().find((w) => isPopup(w) && !known.has(w)), 'pop-up');
      await page.waitForSelector('.popup.is-open');
      return page;
    },
    showCard: (id) => context.popup(() => main((_, cardId) => { global.procrastinote.actions.showCard(cardId); }, id)),
    async closed(page, action) {
      const gone = page.isClosed() ? Promise.resolve() : page.waitForEvent('close');
      await action();
      await gone;
    },
    popupWindow: () => main(({ BrowserWindow, screen }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/popup/'));
      return {
        bounds: win.getBounds(),
        workArea: screen.getDisplayMatching(win.getBounds()).workArea,
        alwaysOnTop: win.isAlwaysOnTop(),
        allWorkspaces: win.isVisibleOnAllWorkspaces(),
        visible: win.isVisible(),
        focused: win.isFocused()
      };
    }),
    async stop() {
      await app.close();
      fs.rmSync(userData, { recursive: true, force: true });
    }
  };
  if (library) {
    context.page = await context.openLibrary();
    await context.resize(...size);
  }
  return context;
}

/** Selects characters [start, end) in the card editor. */
async function selectText(page, start, end) {
  await page.evaluate(([from, to]) => {
    const root = document.getElementById('editor-text');
    const a = window.RichText.positionAt(root, from);
    const b = window.RichText.positionAt(root, to);
    root.focus();
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  }, [start, end]);
}

/** Chooses an item in the open context menu. */
const menuItem = (page, id) => page.click(`.menu [data-id="${id}"]`);
const confirm = (page) => page.click('.confirm button[value="confirm"]');
const visibleIds = (page) => page.$$eval('#collection [data-id]', (nodes) => nodes.map((n) => n.dataset.id));
const scope = (page, name) => page.click(`.nav-row[data-scope="${name}"] .nav-link`);

module.exports = { startApp, until, selectText, menuItem, confirm, visibleIds, scope };
