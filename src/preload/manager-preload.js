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
  listNotes: () => ipcRenderer.invoke('notes:list'),
  saveNote: (note) => ipcRenderer.invoke('notes:save', note),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
  showNote: (id) => ipcRenderer.invoke('notes:show', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  onNotesChanged: (callback) => subscribe('notes:changed', callback),
  onSettingsChanged: (callback) => subscribe('settings:changed', callback)
});
