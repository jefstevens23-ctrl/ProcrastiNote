'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, UNFILED } = require('../../src/main/store');

function tempFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'procrastinote-folders-')), 'data.json');
}

test('older data files are upgraded and backed up', () => {
  const file = tempFile();
  const old = {
    version: 1,
    notes: [{ id: 'n1', text: 'Oude post-it', color: 'pink', type: 'reminder', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', stats: { shown: 3, correct: 0, wrong: 0 } }],
    settings: { minMinutes: 10, maxMinutes: 20, reminderSeconds: 30, paused: false }
  };
  fs.writeFileSync(file, JSON.stringify(old));
  const store = createStore(file);
  store.load();
  const [note] = store.listNotes();
  assert.equal(note.id, 'n1');
  assert.equal(note.title, '');
  assert.deepEqual(note.content, [{ t: 'Oude post-it' }]);
  assert.equal(note.active, true);
  assert.equal(note.folderId, null);
  assert.equal(note.stats.shown, 3);
  assert.equal(note.updatedAt, '2026-01-02T00:00:00.000Z');
  assert.equal(store.getSettings().minMinutes, 10);
  assert.ok(fs.existsSync(file.replace(/\.json$/, '.v1-backup.json')));
});

test('formatted content and topic are stored', () => {
  const store = createStore(tempFile());
  store.load();
  const { note } = store.saveNote({ title: '  Blue   Ocean ', content: [{ t: 'ERRC', hl: 'yellow', s: 1 }, { t: '\n* Elimineren' }] });
  assert.equal(note.title, 'Blue Ocean');
  assert.equal(note.text, 'ERRC\n* Elimineren');
  assert.deepEqual(note.content[0], { t: 'ERRC', hl: 'yellow', s: 1 });
  assert.equal(store.saveNote({ content: [{ t: '   ' }] }).error, 'errTextRequired');
});

test('folders: create, rename, move notes, delete keeps notes', () => {
  const store = createStore(tempFile());
  store.load();
  assert.equal(store.saveFolder({ name: '  ' }).error, 'errFolderName');
  const { folder } = store.saveFolder({ name: 'Strategie' });
  store.saveFolder({ id: folder.id, name: 'Strategisch management' });
  assert.equal(store.listFolders()[0].name, 'Strategisch management');

  const { note } = store.saveNote({ text: 'VPM', folderId: folder.id });
  assert.equal(note.folderId, folder.id);
  assert.equal(store.saveNote({ text: 'x', folderId: 'does-not-exist' }).note.folderId, null);

  store.moveNote(note.id, null);
  assert.equal(store.getNote(note.id).folderId, null);
  store.moveNote(note.id, folder.id);

  store.deleteFolder(folder.id);
  assert.equal(store.listFolders().length, 0);
  assert.equal(store.getNote(note.id).folderId, null);
});

test('only active notes in active folders are eligible for pop-ups', () => {
  const store = createStore(tempFile());
  store.load();
  const exam = store.saveFolder({ name: 'Examen 1' }).folder;
  const other = store.saveFolder({ name: 'Examen 2' }).folder;
  const a = store.saveNote({ text: 'a', folderId: exam.id }).note;
  const b = store.saveNote({ text: 'b', folderId: other.id }).note;
  const c = store.saveNote({ text: 'c' }).note;
  const ids = () => store.eligibleNotes().map((n) => n.id).sort();

  assert.deepEqual(ids(), [a.id, b.id, c.id].sort());

  store.setNotesActive([b.id], false);
  assert.deepEqual(ids(), [a.id, c.id].sort());

  store.setFolderActive(exam.id, false);
  assert.deepEqual(ids(), [c.id]);

  store.soloFolder(other.id);
  assert.deepEqual(ids(), []); // the only note there is paused
  store.setNotesActive([b.id], true);
  assert.deepEqual(ids(), [b.id]);

  store.soloFolder(UNFILED);
  assert.deepEqual(ids(), [c.id]);
  assert.equal(store.getSettings().unfiledActive, true);

  // Editing a note keeps its status unless the editor changes it.
  store.saveNote({ id: b.id, text: 'b2' });
  assert.equal(store.getNote(b.id).active, true);
  assert.equal(store.getNote(b.id).folderId, other.id);
});

test('subfolders organise post-its but pop-ups follow the top-level folder', () => {
  const file = tempFile();
  const store = createStore(file);
  store.load();
  const vpm = store.saveFolder({ name: 'VPM' }).folder;
  const other = store.saveFolder({ name: 'Statistiek' }).folder;
  const hc1 = store.saveFolder({ name: 'hc1', parentId: vpm.id }).folder;
  assert.equal(vpm.parentId, null);
  assert.equal(hc1.parentId, vpm.id);

  // One level deep; a folder with subfolders cannot become a subfolder.
  assert.equal(store.saveFolder({ name: 'x', parentId: hc1.id }).folder.parentId, null);
  assert.equal(store.saveFolder({ id: vpm.id, name: 'VPM', parentId: other.id }).folder.parentId, null);
  assert.equal(store.saveFolder({ id: hc1.id, name: 'HC 1' }).folder.parentId, vpm.id);

  const note = store.saveNote({ text: 'a', folderId: hc1.id }).note;
  assert.equal(store.getRootFolder(hc1.id).name, 'VPM');
  assert.equal(store.isEligible(note), true);

  // Subfolders cannot be switched themselves.
  assert.equal(store.setFolderActive(hc1.id, false), false);
  assert.equal(store.soloFolder(hc1.id), false);
  assert.equal(store.isEligible(note), true);
  store.setFolderActive(vpm.id, false);
  assert.equal(store.isEligible(note), false);
  store.soloFolder(vpm.id);
  assert.equal(store.isEligible(note), true);

  const reloaded = createStore(file);
  reloaded.load();
  assert.equal(reloaded.listFolders().find((f) => f.id === hc1.id).parentId, vpm.id);
  assert.equal(reloaded.getNote(note.id).folderId, hc1.id);
});

test('deleting folders with subfolders never deletes post-its', () => {
  const store = createStore(tempFile());
  store.load();
  const vpm = store.saveFolder({ name: 'VPM' }).folder;
  const hc1 = store.saveFolder({ name: 'hc1', parentId: vpm.id }).folder;
  const hc2 = store.saveFolder({ name: 'hc2', parentId: vpm.id }).folder;
  const a = store.saveNote({ text: 'a', folderId: hc1.id }).note;
  const b = store.saveNote({ text: 'b', folderId: hc2.id }).note;

  store.deleteFolder(hc1.id);
  assert.equal(store.getNote(a.id).folderId, vpm.id);

  store.deleteFolder(vpm.id);
  assert.deepEqual(store.listFolders(), []);
  assert.equal(store.getNote(a.id).folderId, null);
  assert.equal(store.getNote(b.id).folderId, null);
});
