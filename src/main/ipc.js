'use strict';

// IPC between the main process and the windows. Every channel checks that
// the request comes from the window it is meant for.

const { ipcMain } = require('electron');
const { checkAnswer, correctAnswerText } = require('./answers');

function registerIpc({ store, windows, actions, getStrings, getStatus, getSettings }) {
  const forLibrary = (handler) => (event, ...args) => {
    if (!windows.isLibrarySender(event.sender)) throw new Error('Unauthorized sender');
    return handler(...args);
  };
  const forPopup = (handler) => (event, ...args) => {
    const entry = windows.popupForSender(event.sender);
    if (!entry) throw new Error('Unauthorized sender');
    return handler(entry, event.sender, ...args);
  };
  /** Library change: run it, then refresh the menu bar and status. */
  const change = (handler) => forLibrary((...args) => {
    const result = handler(...args);
    actions.refresh();
    return result;
  });

  ipcMain.handle('app:strings', () => getStrings());

  // ---------- Library ----------

  ipcMain.handle('data:get', forLibrary(() => ({
    // Whether a card may pop up is decided here only, never in the interface.
    cards: store.listNotes().map((note) => ({ ...note, eligible: store.isEligible(note) })),
    folders: store.listFolders(),
    unfiledActive: store.getSettings().unfiledActive,
    status: getStatus()
  })));
  ipcMain.handle('status:get', forLibrary(() => getStatus()));

  ipcMain.handle('cards:save', change((card) => {
    const result = store.saveNote(card);
    if (result.note) windows.closePopupsForCard(result.note.id);
    return result.note ? { card: result.note } : result;
  }));
  ipcMain.handle('cards:delete', change((id) => {
    windows.closePopupsForCard(id);
    return store.deleteNote(id);
  }));
  ipcMain.handle('cards:setActive', change((ids, active) => store.setNotesActive(ids, active)));
  ipcMain.handle('cards:move', change((id, folderId) => store.moveNote(id, folderId)));
  ipcMain.handle('cards:show', forLibrary((id) => actions.showCard(id)));
  ipcMain.handle('cards:recall', forLibrary(() => actions.recallNow()));

  ipcMain.handle('folders:save', change((folder) => store.saveFolder(folder)));
  ipcMain.handle('folders:delete', change((id) => store.deleteFolder(id)));
  ipcMain.handle('folders:setActive', change((id, active) => store.setFolderActive(id, active)));
  ipcMain.handle('folders:solo', change((id) => store.soloFolder(id)));

  ipcMain.handle('settings:get', forLibrary(() => getSettings()));
  ipcMain.handle('settings:save', forLibrary((input) => actions.saveSettings(input)));
  ipcMain.handle('settings:revealData', forLibrary(() => actions.revealData()));

  // ---------- Pop-ups ----------

  ipcMain.handle('popup:get', forPopup((entry) => {
    const note = store.getNote(entry.cardId);
    if (!note) return null;
    const folder = note.folderId ? store.getRootFolder(note.folderId) : null;
    const card = {
      id: note.id,
      title: note.title,
      content: note.content,
      color: note.color,
      type: note.type,
      folderName: folder ? folder.name : ''
    };
    // The right answer stays in the main process until it is asked for.
    if (note.type === 'question') {
      card.question = { mode: note.question.mode };
      if (note.question.mode === 'choice') card.question.options = note.question.options;
    }
    return {
      card,
      reminderSeconds: store.getSettings().reminderSeconds,
      availableHeight: windows.availablePopupHeight()
    };
  }));
  ipcMain.handle('popup:ready', forPopup((entry, sender, size) => windows.placeAndShow(sender, size)));
  ipcMain.handle('popup:resize', forPopup((entry, sender, size) => windows.resizePopup(sender, size)));
  ipcMain.handle('popup:answer', forPopup((entry, sender, value) => {
    const note = store.getNote(entry.cardId);
    if (!note) return { correct: false };
    const correct = checkAnswer(note, value);
    store.recordStat(note.id, correct ? 'correct' : 'wrong');
    windows.notifyLibrary('data:changed');
    return { correct };
  }));
  ipcMain.handle('popup:reveal', forPopup((entry) => correctAnswerText(store.getNote(entry.cardId))));
  ipcMain.handle('popup:close', forPopup((entry, sender) => windows.closePopup(sender)));
}

module.exports = { registerIpc };
