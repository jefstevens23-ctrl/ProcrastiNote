'use strict';

// Menu bar icon and its menu.

const path = require('path');
const { Tray, Menu, nativeImage } = require('electron');
const { format } = require('../shared/i18n');

const ICON_PATH = path.join(__dirname, '..', '..', 'assets', 'trayTemplate.png');

function formatTime(timestamp, locale) {
  return new Date(timestamp).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/**
 * `state()` returns { nextAt, paused, noteCount, eligibleCount, folders,
 *   unfiledActive, openAtLogin, locale }.
 * `actions` holds the callbacks for the menu items.
 */
function createTray({ strings, state, actions }) {
  const image = nativeImage.createFromPath(ICON_PATH);
  image.setTemplateImage(true);
  const tray = new Tray(image);
  tray.setToolTip(strings.appName);

  function statusLabel(s) {
    if (s.noteCount === 0) return strings.trayNextEmpty;
    if (s.paused) return strings.trayNextPaused;
    if (s.eligibleCount === 0) return strings.trayNextNoneActive;
    if (s.nextAt) return format(strings.trayNext, { time: formatTime(s.nextAt, s.locale) });
    return strings.appName;
  }

  function refresh() {
    const s = state();
    const menu = Menu.buildFromTemplate([
      { label: statusLabel(s), enabled: false },
      { type: 'separator' },
      { label: strings.trayManage, click: actions.openManager },
      { label: strings.trayShowNow, enabled: s.eligibleCount > 0, click: actions.showNow },
      { label: strings.trayPause, type: 'checkbox', checked: s.paused, click: (item) => actions.setPaused(item.checked) },
      ...(s.folders.length
        ? [{
            label: strings.trayFolders,
            submenu: [
              ...s.folders.map((f) => ({
                label: f.name,
                type: 'checkbox',
                checked: f.active,
                click: (item) => actions.setFolderActive(f.id, item.checked)
              })),
              { type: 'separator' },
              {
                label: strings.noFolder,
                type: 'checkbox',
                checked: s.unfiledActive,
                click: (item) => actions.setFolderActive('unfiled', item.checked)
              }
            ]
          }]
        : []),
      { type: 'separator' },
      { label: strings.trayLogin, type: 'checkbox', checked: s.openAtLogin, click: (item) => actions.setOpenAtLogin(item.checked) },
      { type: 'separator' },
      { label: strings.trayQuit, accelerator: 'Command+Q', click: actions.quit }
    ]);
    tray.setContextMenu(menu);
  }

  refresh();
  return { tray, refresh };
}

module.exports = { createTray };
