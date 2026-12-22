'use strict';

// Main process: app lifecycle, menu bar, storage, pop-up timing and IPC.

const path = require('path');
const { app, ipcMain, Menu, powerMonitor } = require('electron');
const { createStore } = require('./store');
const { createScheduler, pickNote } = require('./scheduler');
const { createWindowManager } = require('./windows');
const { createTray } = require('./tray');
const { checkAnswer, correctAnswerText } = require('./answers');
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
    refreshUi();
  }

  // ---------- Pop-ups ----------

  function showNote(noteId) {
    const note = store.getNote(noteId);
    if (!note) return false;
    store.recordStat(note.id, 'shown');
    lastShownId = note.id;
    windows.showPostit(note.id);
    windows.notifyManager('data:changed');
    return true;
  }

  function showRandomNote() {
    if (windows.openPostitCount() >= windows.MAX_OPEN_POSTITS) return false;
    const note = pickNote(store.eligibleNotes(), { excludeIds: windows.openNoteIds(), lastId: lastShownId });
    return note ? showNote(note.id) : false;
  }

  function onScheduledPopup() {
    if (screenLocked) return;
    showRandomNote();
  }

  // ---------- UI state ----------

  function refreshUi() {
    if (tray) tray.refresh();
  }

  /** After a change from the menu bar or a pop-up: update every view. */
  function changed() {
    refreshUi();
    if (windows) windows.notifyManager('data:changed');
  }

  function settingsPayload() {
    return {
      ...store.getSettings(),
      openAtLogin: getOpenAtLogin(),
      dataPath: store.filePath
    };
  }

  function applicationMenu() {
    // Hidden for a menu bar app, but needed for copy/paste shortcuts.
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { role: 'windowMenu' }
    ]));
  }

  // ---------- IPC ----------

  function registerIpc() {
    const forManager = (handler) => (event, ...args) => {
      if (!windows.isManagerSender(event.sender)) throw new Error('Unauthorized sender');
      return handler(...args);
    };
    const forPostit = (handler) => (event, ...args) => {
      const entry = windows.postitForSender(event.sender);
      if (!entry) throw new Error('Unauthorized sender');
      return handler(entry, event.sender, ...args);
    };

    ipcMain.handle('app:strings', () => strings);

    // Manager window
    ipcMain.handle('data:get', forManager(() => ({
      notes: store.listNotes(),
      folders: store.listFolders(),
      unfiledActive: store.getSettings().unfiledActive
    })));
    ipcMain.handle('notes:save', forManager((note) => {
      const result = store.saveNote(note);
      if (result.note) {
        windows.closePostitsForNote(result.note.id);
        refreshUi();
      }
      return result;
    }));
    ipcMain.handle('notes:delete', forManager((id) => {
      windows.closePostitsForNote(id);
      const removed = store.deleteNote(id);
      refreshUi();
      return removed;
    }));
    ipcMain.handle('notes:show', forManager((id) => showNote(id)));
    ipcMain.handle('notes:setActive', forManager((ids, active) => {
      store.setNotesActive(ids, active);
      refreshUi();
      return true;
    }));
    ipcMain.handle('notes:move', forManager((id, folderId) => {
      const moved = store.moveNote(id, folderId);
      refreshUi();
      return moved;
    }));
    ipcMain.handle('folders:save', forManager((folder) => {
      const result = store.saveFolder(folder);
      refreshUi();
      return result;
    }));
    ipcMain.handle('folders:delete', forManager((id) => {
      const removed = store.deleteFolder(id);
      refreshUi();
      return removed;
    }));
    ipcMain.handle('folders:setActive', forManager((id, active) => {
      const ok = store.setFolderActive(id, active);
      refreshUi();
      return ok;
    }));
    ipcMain.handle('folders:solo', forManager((id) => {
      const ok = store.soloFolder(id);
      refreshUi();
      return ok;
    }));
    ipcMain.handle('settings:get', forManager(() => settingsPayload()));
    ipcMain.handle('settings:save', forManager((input) => {
      const { openAtLogin, ...rest } = input || {};
      store.saveSettings(rest);
      if (typeof openAtLogin === 'boolean' && openAtLogin !== getOpenAtLogin()) {
        setOpenAtLogin(openAtLogin);
      }
      scheduler.reschedule();
      return settingsPayload();
    }));

    // Post-it pop-ups
    ipcMain.handle('postit:get', forPostit((entry) => {
      const note = store.getNote(entry.noteId);
      if (!note) return null;
      const folder = note.folderId ? store.getRootFolder(note.folderId) : null;
      const view = {
        id: note.id,
        title: note.title,
        content: note.content,
        color: note.color,
        type: note.type,
        folderName: folder ? folder.name : ''
      };
      if (note.type === 'question') {
        view.question = { mode: note.question.mode };
        if (note.question.mode === 'choice') view.question.options = note.question.options;
      }
      return {
        note: view,
        reminderSeconds: store.getSettings().reminderSeconds,
        maxHeight: windows.maxPostitHeight()
      };
    }));
    ipcMain.handle('postit:ready', forPostit((entry, sender, size) => windows.placeAndShow(sender, size)));
    ipcMain.handle('postit:resize', forPostit((entry, sender, size) => windows.resizePostit(sender, size)));
    ipcMain.handle('postit:answer', forPostit((entry, sender, value) => {
      const note = store.getNote(entry.noteId);
      if (!note) return { correct: false };
      const correct = checkAnswer(note, value);
      store.recordStat(note.id, correct ? 'correct' : 'wrong');
      windows.notifyManager('data:changed');
      return { correct };
    }));
    ipcMain.handle('postit:reveal', forPostit((entry) => correctAnswerText(store.getNote(entry.noteId))));
    ipcMain.handle('postit:close', forPostit((entry, sender) => windows.closePostit(sender)));
  }

  // ---------- Startup ----------

  app.on('window-all-closed', () => {
    // Keep running in the menu bar.
  });

  app.on('second-instance', () => windows && windows.openManager());
  app.on('activate', () => windows && windows.openManager());

  app.whenReady().then(() => {
    if (app.dock) app.dock.hide();
    applicationMenu();

    locale = (app.getPreferredSystemLanguages && app.getPreferredSystemLanguages()[0]) || app.getLocale();
    strings = getStrings(process.env.PROCRASTINOTE_LANG || locale);

    store = createStore(path.join(app.getPath('userData'), 'procrastinote-data.json'));
    store.load();
    windows = createWindowManager();

    scheduler = createScheduler({
      getSettings: () => store.getSettings(),
      onFire: onScheduledPopup,
      onChange: refreshUi
    });

    tray = createTray({
      strings,
      state: () => ({
        nextAt: scheduler.getNextAt(),
        paused: store.getSettings().paused,
        noteCount: store.listNotes().length,
        eligibleCount: store.eligibleNotes().length,
        folders: store.listFolders().filter((f) => !f.parentId),
        unfiledActive: store.getSettings().unfiledActive,
        openAtLogin: getOpenAtLogin(),
        locale
      }),
      actions: {
        openManager: () => windows.openManager(),
        showNow: () => showRandomNote(),
        setPaused: (paused) => {
          store.saveSettings({ paused });
          scheduler.reschedule();
          windows.notifyManager('settings:changed');
        },
        setFolderActive: (id, active) => {
          store.setFolderActive(id, active);
          changed();
        },
        setOpenAtLogin: (enabled) => {
          setOpenAtLogin(enabled);
          windows.notifyManager('settings:changed');
        },
        quit: () => app.quit()
      }
    });

    registerIpc();
    scheduler.start();

    powerMonitor.on('lock-screen', () => { screenLocked = true; });
    powerMonitor.on('unlock-screen', () => { screenLocked = false; });
    powerMonitor.on('resume', () => scheduler.reschedule());

    // First run: open the manager so there is something to see.
    if (store.listNotes().length === 0) windows.openManager();

    if (TEST_MODE) {
      global.procrastinote = { store, scheduler, windows, showRandomNote, showNote };
    }
  });

  app.on('before-quit', () => {
    if (scheduler) scheduler.stop();
  });
}
