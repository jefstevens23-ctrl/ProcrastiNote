'use strict';

// Menu bar icon and its menu.

const path = require('path');
const { Tray, Menu, nativeImage } = require('electron');
const { format } = require('../shared/i18n');

const ICON_PATH = path.join(__dirname, '..', '..', 'assets', 'trayTemplate.png');

function formatTime(timestamp, locale) {
  return new Date(timestamp).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

/**
 * `state()` returns { nextAt, paused, cardCount, eligibleCount, folders,
 *   unfiledActive, openAtLogin, locale }.
 * `actions` holds the callbacks for the menu items.
 */
function createTray({ strings, state, actions }) {
  const image = nativeImage.createFromPath(ICON_PATH);
  image.setTemplateImage(true);
  const tray = new Tray(image);
  tray.setToolTip(strings.appName);

  function statusLabel(s) {
    if (s.cardCount === 0) return strings.statusEmpty;
    if (s.paused) return strings.statusPaused;
    if (s.eligibleCount === 0) return strings.statusNoneActive;
    if (s.nextAt) return format(strings.statusNext, { time: formatTime(s.nextAt, s.locale) });
    return strings.appName;
  }

  function folderItems(s) {
    if (!s.folders.length) return [];
    const item = (id, label, checked) => ({
      label,
      type: 'checkbox',
      checked,
      click: (entry) => actions.setFolderActive(id, entry.checked)
    });
    return [{
      label: strings.trayFolders,
      submenu: [
        ...s.folders.map((f) => item(f.id, f.name, f.active)),
        { type: 'separator' },
        item('unfiled', strings.noFolder, s.unfiledActive)
      ]
    }];
  }

  function template(s) {
    return [
      { label: statusLabel(s), enabled: false },
      { type: 'separator' },
      { label: strings.trayRecall, enabled: s.eligibleCount > 0, click: () => actions.recallNow() },
      { label: strings.trayPause, type: 'checkbox', checked: s.paused, click: (item) => actions.saveSettings({ paused: item.checked }) },
      ...folderItems(s),
      { type: 'separator' },
      { label: strings.trayOpen, click: () => actions.openLibrary() },
      { label: strings.trayNewCard, click: () => actions.openLibrary('new') },
      { label: strings.traySettings, click: () => actions.openLibrary('settings') },
      { type: 'separator' },
      { label: strings.settingsLogin, type: 'checkbox', checked: s.openAtLogin, click: (item) => actions.saveSettings({ openAtLogin: item.checked }) },
      { label: strings.trayQuit, accelerator: 'Command+Q', click: () => actions.quit() }
    ];
  }

  let menu;
  function refresh() {
    menu = Menu.buildFromTemplate(template(state()));
    tray.setContextMenu(menu);
  }

  refresh();
  return { tray, refresh, getMenu: () => menu };
}

module.exports = { createTray };
