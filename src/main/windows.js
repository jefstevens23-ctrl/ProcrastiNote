'use strict';

// Window management: the manager window and the floating post-it pop-ups.

const path = require('path');
const { BrowserWindow, screen, app } = require('electron');
const { randomPosition, clampToArea } = require('./placement');

const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const PRELOAD_DIR = path.join(__dirname, '..', 'preload');

// Pop-up window sizes; the note itself grows with its content.
const POSTIT_MIN_SIZE = 340;
const POSTIT_MAX_WIDTH = 640;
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
    // Open large: most of the screen, so long notes are comfortable to edit.
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    managerWin = new BrowserWindow({
      width: Math.max(1060, Math.round(area.width * 0.86)),
      height: Math.max(740, Math.round(area.height * 0.9)),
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
      width: POSTIT_MIN_SIZE,
      height: POSTIT_MIN_SIZE,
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

  /** Tallest pop-up window that fits on the current screen. */
  function maxPostitHeight() {
    return Math.max(POSTIT_MIN_SIZE, currentWorkArea().height - 40);
  }

  function clampSize(size, area) {
    const src = size && typeof size === 'object' ? size : { height: size };
    const width = Math.ceil(Number(src.width) || POSTIT_MIN_SIZE);
    const height = Math.ceil(Number(src.height) || POSTIT_MIN_SIZE);
    return {
      width: Math.min(POSTIT_MAX_WIDTH, area.width - 20, Math.max(POSTIT_MIN_SIZE, width)),
      height: Math.min(area.height - 20, Math.max(POSTIT_MIN_SIZE, height))
    };
  }

  /** First layout from the renderer: place at a random spot and show. */
  function placeAndShow(sender, requested) {
    const entry = postitForSender(sender);
    if (!entry) return;
    const area = currentWorkArea();
    const size = clampSize(requested, area);
    if (!entry.placed) {
      const others = [...postits.values()]
        .filter((p) => p !== entry && p.placed && !p.win.isDestroyed())
        .map((p) => p.win.getBounds());
      const pos = randomPosition(area, size, others);
      entry.win.setBounds({ ...pos, ...size });
      entry.placed = true;
    }
    entry.win.showInactive();
  }

  function resizePostit(sender, requested) {
    const entry = postitForSender(sender);
    if (!entry || entry.win.isDestroyed()) return;
    const bounds = entry.win.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    entry.win.setBounds(clampToArea({ ...bounds, ...clampSize(requested, area) }, area));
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
    maxPostitHeight,
    openPostitCount,
    openNoteIds,
    MAX_OPEN_POSTITS
  };
}

module.exports = { createWindowManager };
