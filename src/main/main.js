'use strict';

// Main process: app lifecycle and the wiring between storage, pop-up timing,
// windows, the menu bar and IPC.

const path = require('path');
const { app, Menu, nativeTheme, powerMonitor, shell } = require('electron');
const { createStore } = require('./store');
const { createScheduler, pickNote } = require('./scheduler');
const { createWindowManager } = require('./windows');
const { createTray } = require('./tray');
const { registerIpc } = require('./ipc');
const { getStrings } = require('../shared/i18n');

app.setName('ProcrastiNote');

// Optional separate data folder, used by the automated tests.
const TEST_MODE = Boolean(process.env.PROCRASTINOTE_USER_DATA);
if (TEST_MODE) app.setPath('userData', path.resolve(process.env.PROCRASTINOTE_USER_DATA));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  start();
}

function start() {
  let store;
  let windows;
  let tray;
  let scheduler;
  let strings;
  let locale;
  let lastShownId = null;
  let screenLocked = false;
  let testOpenAtLogin = false;

  // ---------- Login item ----------

  function getOpenAtLogin() {
    if (TEST_MODE) return testOpenAtLogin;
    return app.getLoginItemSettings().openAtLogin;
  }

  function setOpenAtLogin(enabled) {
    if (TEST_MODE) testOpenAtLogin = Boolean(enabled);
    else app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  }

  // ---------- Pop-ups ----------

  function showCard(id) {
    const note = store.getNote(id);
    if (!note) return false;
    store.recordStat(note.id, 'shown');
    lastShownId = note.id;
    windows.showPopup(note.id);
    windows.notifyLibrary('data:changed');
    return true;
  }

  /** Shows a random active card right away. */
  function recallNow() {
    if (windows.openPopupCount() >= windows.MAX_OPEN_POPUPS) return false;
    const note = pickNote(store.eligibleNotes(), { excludeIds: windows.openCardIds(), lastId: lastShownId });
    return note ? showCard(note.id) : false;
  }

  // ---------- State shared with the menu bar and the library ----------

  function getStatus() {
    const settings = store.getSettings();
    return {
      paused: settings.paused,
      nextAt: scheduler.getNextAt(),
      cardCount: store.listNotes().length,
      eligibleCount: store.eligibleNotes().length,
      locale
    };
  }

  function getSettings() {
    return { ...store.getSettings(), openAtLogin: getOpenAtLogin(), dataPath: store.filePath };
  }

  /** Refreshes the menu bar and the status line in the library. */
  function refresh() {
    if (tray) tray.refresh();
    if (windows && scheduler) windows.notifyLibrary('status:changed', getStatus());
  }

  function saveSettings(input) {
    const { openAtLogin, ...rest } = input && typeof input === 'object' ? input : {};
    const before = store.getSettings();
    const after = store.saveSettings(rest);
    if (typeof openAtLogin === 'boolean' && openAtLogin !== getOpenAtLogin()) setOpenAtLogin(openAtLogin);
    if (after.appearance !== before.appearance) nativeTheme.themeSource = after.appearance;
    // Only a change in timing starts a new countdown to the next card.
    if (['minMinutes', 'maxMinutes', 'paused'].some((key) => after[key] !== before[key])) scheduler.reschedule();
    refresh();
    windows.notifyLibrary('settings:changed');
    return getSettings();
  }

  const actions = {
    refresh,
    showCard,
    recallNow,
    saveSettings,
    openLibrary: (route) => windows.openLibrary(route),
    setFolderActive: (id, active) => {
      store.setFolderActive(id, active);
      refresh();
      windows.notifyLibrary('data:changed');
    },
    revealData: () => {
      if (!TEST_MODE) shell.showItemInFolder(store.filePath);
    },
    quit: () => app.quit()
  };

  // ---------- Startup ----------

  function applicationMenu() {
    // Hidden for a menu bar app, but needed for copy/paste shortcuts.
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { role: 'windowMenu' }
    ]));
  }

  app.on('window-all-closed', () => {
    // Keep running in the menu bar.
  });

  app.on('second-instance', () => windows && windows.openLibrary());
  app.on('activate', () => windows && windows.openLibrary());

  app.whenReady().then(() => {
    if (app.dock) app.dock.hide();
    applicationMenu();

    locale = process.env.PROCRASTINOTE_LANG
      || (app.getPreferredSystemLanguages && app.getPreferredSystemLanguages()[0])
      || app.getLocale();
    strings = getStrings(locale);

    store = createStore(path.join(app.getPath('userData'), 'procrastinote-data.json'));
    store.load();
    nativeTheme.themeSource = store.getSettings().appearance;

    windows = createWindowManager({
      statePath: path.join(app.getPath('userData'), 'window-state.json'),
      quiet: TEST_MODE
    });

    scheduler = createScheduler({
      getSettings: () => store.getSettings(),
      onFire: () => {
        if (!screenLocked) recallNow();
      },
      onChange: refresh
    });

    tray = createTray({
      strings,
      state: () => ({
        ...getStatus(),
        folders: store.listFolders().filter((f) => !f.parentId),
        unfiledActive: store.getSettings().unfiledActive,
        openAtLogin: getOpenAtLogin()
      }),
      actions
    });

    registerIpc({ store, windows, actions, getStrings: () => strings, getStatus, getSettings });
    scheduler.start();

    powerMonitor.on('lock-screen', () => { screenLocked = true; });
    powerMonitor.on('unlock-screen', () => { screenLocked = false; });
    powerMonitor.on('resume', () => scheduler.reschedule());

    // First run: open the library so there is something to see.
    if (store.listNotes().length === 0) windows.openLibrary();

    if (TEST_MODE) {
      global.procrastinote = { store, scheduler, windows, actions, tray, getStatus };
    }
  });

  app.on('before-quit', () => {
    if (scheduler) scheduler.stop();
  });
}
