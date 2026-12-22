'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, sanitizeNote, sanitizeSettings, DEFAULT_SETTINGS } = require('../../src/main/store');

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'procrastinote-test-'));
  return path.join(dir, 'data.json');
}

test('sanitizeNote validates reminders and questions', () => {
  assert.equal(sanitizeNote({ text: '  ' }).error, 'errTextRequired');
  const { note } = sanitizeNote({ text: 'a\r\nb', color: 'purple', type: 'x' });
  assert.equal(note.text, 'a\nb');
  assert.equal(note.color, 'none');
  assert.equal(note.type, 'reminder');
  assert.equal(note.question, undefined);

  assert.equal(sanitizeNote({ text: 'q', type: 'question', question: { mode: 'choice', options: ['a', ''], correctIndex: 0 } }).error, 'errOptions');
  assert.equal(sanitizeNote({ text: 'q', type: 'question', question: { mode: 'input', answers: '\n \n' } }).error, 'errAnswer');
});

test('sanitizeNote drops empty options and keeps the right answer', () => {
  const { note } = sanitizeNote({
    text: 'q',
    type: 'question',
    question: { mode: 'choice', options: ['', 'x', ' ', 'y', 'z'], correctIndex: 3 }
  });
  assert.deepEqual(note.question, { mode: 'choice', options: ['x', 'y', 'z'], correctIndex: 1 });
});

test('sanitizeSettings keeps max >= min and clamps values', () => {
  const s = sanitizeSettings({ minMinutes: 30, maxMinutes: 10, reminderSeconds: 1 });
  assert.equal(s.minMinutes, 30);
  assert.equal(s.maxMinutes, 30);
  assert.equal(s.reminderSeconds, 5);
  assert.deepEqual(sanitizeSettings(null), { ...DEFAULT_SETTINGS });
});

test('appearance falls back to the system theme and keeps valid choices', () => {
  assert.equal(sanitizeSettings({}).appearance, 'system');
  assert.equal(sanitizeSettings({ appearance: 'dark' }).appearance, 'dark');
  assert.equal(sanitizeSettings({ appearance: 'neon' }, { ...DEFAULT_SETTINGS, appearance: 'light' }).appearance, 'light');
});

test('store saves, updates, records stats, deletes and reloads', () => {
  const file = tempFile();
  const store = createStore(file);
  store.load();
  assert.deepEqual(store.listNotes(), []);

  const { note } = store.saveNote({ text: 'F = m·a', color: 'blue' });
  assert.ok(note.id);
  store.saveNote({ id: note.id, text: 'F = m · a', color: 'green' });
  store.recordStat(note.id, 'shown');
  store.saveSettings({ minMinutes: 5, maxMinutes: 10 });

  const reloaded = createStore(file);
  reloaded.load();
  const [saved] = reloaded.listNotes();
  assert.equal(saved.id, note.id);
  assert.equal(saved.text, 'F = m · a');
  assert.equal(saved.color, 'green');
  assert.equal(saved.stats.shown, 1);
  assert.equal(reloaded.getSettings().minMinutes, 5);

  assert.equal(reloaded.deleteNote(note.id), true);
  assert.equal(reloaded.listNotes().length, 0);
});

test('store keeps a copy of an unreadable data file', () => {
  const file = tempFile();
  fs.writeFileSync(file, '{ not json');
  const store = createStore(file);
  store.load();
  assert.deepEqual(store.listNotes(), []);
  const copies = fs.readdirSync(path.dirname(file)).filter((f) => f.includes('.corrupt-'));
  assert.equal(copies.length, 1);
});
