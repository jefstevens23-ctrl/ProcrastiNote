'use strict';

// Bridge between the library window and the main process.

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

function subscribe(channel) {
  return (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('procrastinote', {
  getStrings: invoke('app:strings'),
  getData: invoke('data:get'),
  getStatus: invoke('status:get'),

  saveCard: invoke('cards:save'),
  deleteCard: invoke('cards:delete'),
  setCardsActive: invoke('cards:setActive'),
  moveCard: invoke('cards:move'),
  showCard: invoke('cards:show'),
  recallNow: invoke('cards:recall'),

  saveFolder: invoke('folders:save'),
  deleteFolder: invoke('folders:delete'),
  setFolderActive: invoke('folders:setActive'),
  soloFolder: invoke('folders:solo'),

  getSettings: invoke('settings:get'),
  saveSettings: invoke('settings:save'),
  revealData: invoke('settings:revealData'),

  onDataChanged: subscribe('data:changed'),
  onStatusChanged: subscribe('status:changed'),
  onSettingsChanged: subscribe('settings:changed'),
  onNavigate: subscribe('navigate')
});
