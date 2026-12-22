'use strict';

// Window management: the library window and the floating recall pop-ups.

const path = require('path');
const { BrowserWindow, screen, app, nativeTheme } = require('electron');
const { randomPosition, clampToArea, libraryBounds } = require('./placement');
const { readWindowState, writeWindowState } = require('./window-state');

const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const PRELOAD_DIR = path.join(__dirname, '..', 'preload');

const LIBRARY_MINIMUM = { width: 780, height: 560 };
// Matches --bg in renderer/shared/tokens.css, to avoid a flash while loading.
const LIBRARY_BACKGROUND = { light: '#f5f6f9', dark: '#18181b' };

// Pop-up window sizes, including the transparent margin for the shadow.
const POPUP_MINIMUM = { width: 340, height: 140 };
const POPUP_MAX_WIDTH = 640;
const MAX_OPEN_POPUPS = 3;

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

/** `quiet` keeps windows from taking focus, for automated tests. */
function createWindowManager({ statePath, quiet = false }) {
  let library = null;
  let libraryReady = false;
  /** webContents id -> { win, cardId, placed } */
  const popups = new Map();

  // ---------- Library window ----------

  function currentWorkArea() {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  }

  function libraryBackground() {
    return nativeTheme.shouldUseDarkColors ? LIBRARY_BACKGROUND.dark : LIBRARY_BACKGROUND.light;
  }

  function revealLibrary() {
    if (quiet) {
      library.showInactive();
      return;
    }
    library.show();
    app.focus({ steal: true });
  }

  /** Opens the library; `route` can be 'new' (card editor) or 'settings'. */
  function openLibrary(route = '') {
    if (library && !library.isDestroyed()) {
      if (library.isMinimized()) library.restore();
      if (libraryReady) revealLibrary();
      if (route) {
        const navigate = () => notifyLibrary('navigate', route);
        if (libraryReady) navigate();
        else library.webContents.once('did-finish-load', navigate);
      }
      return library;
    }
    libraryReady = false;
    library = new BrowserWindow({
      ...libraryBounds(
        readWindowState(statePath),
        screen.getAllDisplays().map((display) => display.workArea),
        currentWorkArea(),
        LIBRARY_MINIMUM
      ),
      minWidth: LIBRARY_MINIMUM.width,
      minHeight: LIBRARY_MINIMUM.height,
      show: false,
      title: 'ProcrastiNote',
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 18, y: 19 },
      backgroundColor: libraryBackground(),
      webPreferences: secureWebPreferences('library-preload.js')
    });
    blockNavigation(library);
    library.loadFile(path.join(RENDERER_DIR, 'library', 'index.html'), route ? { hash: route } : undefined);
    library.once('ready-to-show', () => {
      libraryReady = true;
      revealLibrary();
    });
    // An unsaved card keeps the window open: show the question it asks.
    library.webContents.on('will-prevent-unload', () => revealLibrary());
    library.on('close', () => writeWindowState(statePath, library.getNormalBounds()));
    library.on('closed', () => {
      library = null;
    });
    return library;
  }

  function isLibrarySender(sender) {
    return Boolean(library && !library.isDestroyed() && library.webContents === sender);
  }

  function notifyLibrary(channel, payload) {
    if (library && !library.isDestroyed()) library.webContents.send(channel, payload);
  }

  nativeTheme.on('updated', () => {
    if (library && !library.isDestroyed()) library.setBackgroundColor(libraryBackground());
  });

  // ---------- Recall pop-ups ----------

  function findPopupByCard(cardId) {
    return [...popups.values()].find((p) => p.cardId === cardId) || null;
  }

  function showPopup(cardId) {
    const existing = findPopupByCard(cardId);
    if (existing) {
      existing.win.showInactive();
      existing.win.webContents.send('popup:attention');
      return existing.win;
    }

    const win = new BrowserWindow({
      ...POPUP_MINIMUM,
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
      // The pop-up appears without taking focus; the first click should
      // press a button right away instead of only activating the window.
      acceptFirstMouse: true,
      backgroundColor: '#00000000',
      title: 'ProcrastiNote',
      webPreferences: secureWebPreferences('popup-preload.js')
    });
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    blockNavigation(win);

    const id = win.webContents.id;
    popups.set(id, { win, cardId, placed: false });
    win.on('closed', () => popups.delete(id));
    win.loadFile(path.join(RENDERER_DIR, 'popup', 'index.html'));
    return win;
  }

  function popupForSender(sender) {
    return popups.get(sender.id) || null;
  }

  function clampSize(size, area) {
    const width = Math.ceil(Number(size && size.width) || POPUP_MINIMUM.width);
    const height = Math.ceil(Number(size && size.height) || POPUP_MINIMUM.height);
    return {
      width: Math.min(POPUP_MAX_WIDTH, area.width - 20, Math.max(POPUP_MINIMUM.width, width)),
      height: Math.min(area.height - 20, Math.max(POPUP_MINIMUM.height, height))
    };
  }

  /** First layout from the renderer: place at a random spot and show. */
  function placeAndShow(sender, requested) {
    const entry = popupForSender(sender);
    if (!entry) return;
    const area = currentWorkArea();
    const size = clampSize(requested, area);
    if (!entry.placed) {
      const others = [...popups.values()]
        .filter((p) => p !== entry && p.placed && !p.win.isDestroyed())
        .map((p) => p.win.getBounds());
      entry.win.setBounds({ ...randomPosition(area, size, others), ...size });
      entry.placed = true;
    }
    entry.win.showInactive();
  }

  function resizePopup(sender, requested) {
    const entry = popupForSender(sender);
    if (!entry || entry.win.isDestroyed()) return;
    const bounds = entry.win.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    entry.win.setBounds(clampToArea({ ...bounds, ...clampSize(requested, area) }, area));
  }

  function closePopup(sender) {
    const entry = popupForSender(sender);
    if (entry && !entry.win.isDestroyed()) entry.win.close();
  }

  function closePopupsForCard(cardId) {
    for (const entry of [...popups.values()]) {
      if (entry.cardId === cardId && !entry.win.isDestroyed()) entry.win.close();
    }
  }

  return {
    openLibrary,
    isLibrarySender,
    notifyLibrary,
    showPopup,
    popupForSender,
    placeAndShow,
    resizePopup,
    closePopup,
    closePopupsForCard,
    /** Height available to a pop-up on the current screen. */
    availablePopupHeight: () => currentWorkArea().height - 40,
    openPopupCount: () => popups.size,
    openCardIds: () => [...popups.values()].map((p) => p.cardId),
    MAX_OPEN_POPUPS
  };
}

module.exports = { createWindowManager };
