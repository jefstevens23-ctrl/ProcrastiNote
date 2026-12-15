'use strict';

// Window management: the manager window and the floating post-it pop-ups.

const path = require('path');
const { BrowserWindow, screen, app } = require('electron');
const { randomPosition, clampToArea } = require('./placement');

const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const PRELOAD_DIR = path.join(__dirname, '..', 'preload');

const POSTIT_WIDTH = 340;
const POSTIT_MIN_HEIGHT = 340;
const POSTIT_MAX_HEIGHT = 600;
const MAX_OPEN_POSTITS = 3;

const secureWebPreferences = (preload) => ({
  preload: path.join(PRELOAD_DIR, preload),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: false
});

function blockNavigation(win) {
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function createWindowManager() {
  let managerWin = null;
  /** webContents id -> { win, noteId } */
  const postits = new Map();

  // ---------- Manager window ----------

  function openManager() {
    if (managerWin && !managerWin.isDestroyed()) {
      if (managerWin.isMinimized()) managerWin.restore();
      managerWin.show();
      managerWin.focus();
      app.focus({ steal: true });
      return managerWin;
    }
    managerWin = new BrowserWindow({
      width: 1060,
      height: 740,
      minWidth: 780,
      minHeight: 560,
      show: false,
      title: 'ProcrastiNote',
      titleBarStyle: 'hiddenInset',
      backgroundColor: '#f6f1e7',
      webPreferences: secureWebPreferences('manager-preload.js')
    });
    blockNavigation(managerWin);
    managerWin.loadFile(path.join(RENDERER_DIR, 'manager', 'index.html'));
    managerWin.once('ready-to-show', () => {
      managerWin.show();
      app.focus({ steal: true });
    });
    managerWin.on('closed', () => {
      managerWin = null;
    });
    return managerWin;
  }

  function isManagerSender(sender) {
    return Boolean(managerWin && !managerWin.isDestroyed() && managerWin.webContents === sender);
  }

  function notifyManager(channel, payload) {
    if (managerWin && !managerWin.isDestroyed()) {
      managerWin.webContents.send(channel, payload);
    }
  }

  // ---------- Post-it pop-ups ----------

  function openPostitCount() {
    return postits.size;
  }

  function openNoteIds() {
    return [...postits.values()].map((p) => p.noteId);
  }

  function findPostitByNote(noteId) {
    return [...postits.values()].find((p) => p.noteId === noteId) || null;
  }

  function showPostit(noteId) {
    const existing = findPostitByNote(noteId);
    if (existing) {
      existing.win.showInactive();
      existing.win.webContents.send('postit:attention');
      return existing.win;
    }

    const win = new BrowserWindow({
      width: POSTIT_WIDTH,
      height: POSTIT_MIN_HEIGHT,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      roundedCorners: false,
      backgroundColor: '#00000000',
      title: 'ProcrastiNote',
      webPreferences: secureWebPreferences('postit-preload.js')
    });
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    blockNavigation(win);

    const id = win.webContents.id;
    postits.set(id, { win, noteId, placed: false });
    win.on('closed', () => postits.delete(id));
    win.loadFile(path.join(RENDERER_DIR, 'postit', 'index.html'));
    return win;
  }

  function postitForSender(sender) {
    return postits.get(sender.id) || null;
  }

  function currentWorkArea() {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  }

  function clampHeight(height) {
    const h = Math.ceil(Number(height) || POSTIT_MIN_HEIGHT);
    return Math.min(POSTIT_MAX_HEIGHT, Math.max(POSTIT_MIN_HEIGHT, h));
  }

  /** First layout from the renderer: place at a random spot and show. */
  function placeAndShow(sender, height) {
    const entry = postitForSender(sender);
    if (!entry) return;
    const size = { width: POSTIT_WIDTH, height: clampHeight(height) };
    if (!entry.placed) {
      const others = [...postits.values()]
        .filter((p) => p !== entry && p.placed && !p.win.isDestroyed())
        .map((p) => p.win.getBounds());
      const pos = randomPosition(currentWorkArea(), size, others);
      entry.win.setBounds({ ...pos, ...size });
      entry.placed = true;
    }
    entry.win.showInactive();
  }

  function resizePostit(sender, height) {
    const entry = postitForSender(sender);
    if (!entry || entry.win.isDestroyed()) return;
    const bounds = entry.win.getBounds();
    const next = { ...bounds, height: clampHeight(height) };
    const area = screen.getDisplayMatching(bounds).workArea;
    entry.win.setBounds(clampToArea(next, area));
  }

  function closePostit(sender) {
    const entry = postitForSender(sender);
    if (entry && !entry.win.isDestroyed()) entry.win.close();
  }

  function closePostitsForNote(noteId) {
    for (const entry of postits.values()) {
      if (entry.noteId === noteId && !entry.win.isDestroyed()) entry.win.close();
    }
  }

  return {
    openManager,
    isManagerSender,
    notifyManager,
    showPostit,
    postitForSender,
    placeAndShow,
    resizePostit,
    closePostit,
    closePostitsForNote,
    openPostitCount,
    openNoteIds,
    MAX_OPEN_POSTITS
  };
}

module.exports = { createWindowManager };
