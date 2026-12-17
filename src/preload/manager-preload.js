'use strict';

// Bridge between the manager window and the main process.

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = () => callback();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('procrastinote', {
  getStrings: () => ipcRenderer.invoke('app:strings'),
  getData: () => ipcRenderer.invoke('data:get'),
  saveNote: (note) => ipcRenderer.invoke('notes:save', note),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
  showNote: (id) => ipcRenderer.invoke('notes:show', id),
  setNotesActive: (ids, active) => ipcRenderer.invoke('notes:setActive', ids, active),
  moveNote: (id, folderId) => ipcRenderer.invoke('notes:move', id, folderId),
  saveFolder: (folder) => ipcRenderer.invoke('folders:save', folder),
  deleteFolder: (id) => ipcRenderer.invoke('folders:delete', id),
  setFolderActive: (id, active) => ipcRenderer.invoke('folders:setActive', id, active),
  soloFolder: (id) => ipcRenderer.invoke('folders:solo', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  onDataChanged: (callback) => subscribe('data:changed', callback),
  onSettingsChanged: (callback) => subscribe('settings:changed', callback)
});
