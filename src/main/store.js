'use strict';

// Local JSON storage for post-its and settings.
// The file lives in the app's user-data folder; nothing leaves the device.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const COLORS = ['yellow', 'pink', 'blue', 'green', 'orange'];
const TYPES = ['reminder', 'question'];
const MODES = ['choice', 'input'];
const MAX_TEXT = 2000;
const MAX_OPTIONS = 6;

const DEFAULT_SETTINGS = Object.freeze({
  minMinutes: 15,
  maxMinutes: 45,
  reminderSeconds: 30,
  paused: false
});

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanString(value, max = MAX_TEXT) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').slice(0, max) : '';
}

function sanitizeSettings(input, base = DEFAULT_SETTINGS) {
  const src = input && typeof input === 'object' ? input : {};
  // Intervals below one minute are allowed in the file (useful for testing);
  // the settings screen enforces a minimum of one minute.
  const minMinutes = clampNumber(src.minMinutes, 0.01, 24 * 60, base.minMinutes);
  let maxMinutes = clampNumber(src.maxMinutes, 0.01, 24 * 60, base.maxMinutes);
  if (maxMinutes < minMinutes) maxMinutes = minMinutes;
  return {
    minMinutes,
    maxMinutes,
    reminderSeconds: Math.round(clampNumber(src.reminderSeconds, 5, 600, base.reminderSeconds)),
    paused: typeof src.paused === 'boolean' ? src.paused : base.paused
  };
}

/**
 * Validates a note coming from the interface. Returns { note } or { error }.
 * `existing` carries over id, timestamps and statistics when editing.
 */
function sanitizeNote(input, existing) {
  const src = input && typeof input === 'object' ? input : {};
  const text = cleanString(src.text).trim();
  if (!text) return { error: 'errTextRequired' };

  const now = new Date().toISOString();
  const note = {
    id: existing ? existing.id : crypto.randomUUID(),
    text,
    color: COLORS.includes(src.color) ? src.color : 'yellow',
    type: TYPES.includes(src.type) ? src.type : 'reminder',
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
    stats: existing && existing.stats
      ? { ...existing.stats }
      : { shown: 0, correct: 0, wrong: 0 }
  };

  if (note.type === 'question') {
    const q = src.question && typeof src.question === 'object' ? src.question : {};
    const mode = MODES.includes(q.mode) ? q.mode : 'choice';
    if (mode === 'choice') {
      const raw = Array.isArray(q.options) ? q.options.slice(0, MAX_OPTIONS) : [];
      const options = [];
      let correctIndex = -1;
      raw.forEach((opt, i) => {
        const value = cleanString(opt, 300).trim();
        if (!value) return;
        if (i === Number(q.correctIndex)) correctIndex = options.length;
        options.push(value);
      });
      if (options.length < 2 || correctIndex < 0) return { error: 'errOptions' };
      note.question = { mode, options, correctIndex };
    } else {
      const answers = (Array.isArray(q.answers) ? q.answers : cleanString(q.answers).split('\n'))
        .map((a) => cleanString(a, 300).trim())
        .filter(Boolean)
        .slice(0, 20);
      if (answers.length === 0) return { error: 'errAnswer' };
      note.question = { mode, answers };
    }
  }

  return { note };
}

function createStore(filePath) {
  let data = { version: 1, notes: [], settings: { ...DEFAULT_SETTINGS } };

  function load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const notes = Array.isArray(parsed.notes) ? parsed.notes : [];
      data = {
        version: 1,
        notes: notes
          .map((n) => {
            const result = sanitizeNote(n, n && n.id ? n : null);
            if (!result.note) return null;
            // Keep stored timestamps when loading.
            if (typeof n.updatedAt === 'string') result.note.updatedAt = n.updatedAt;
            return result.note;
          })
          .filter(Boolean),
        settings: sanitizeSettings(parsed.settings)
      };
    } catch (err) {
      if (err.code !== 'ENOENT') {
        // Keep a copy of an unreadable file instead of silently overwriting it.
        try {
          fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`);
        } catch (_) { /* ignore */ }
      }
    }
    return data;
  }

  function persist() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  function listNotes() {
    return data.notes.map((n) => structuredClone(n));
  }

  function getNote(id) {
    const n = data.notes.find((x) => x.id === id);
    return n ? structuredClone(n) : null;
  }

  function saveNote(input) {
    const existing = input && input.id ? data.notes.find((n) => n.id === input.id) : null;
    const result = sanitizeNote(input, existing || null);
    if (result.error) return result;
    if (existing) {
      data.notes[data.notes.indexOf(existing)] = result.note;
    } else {
      data.notes.push(result.note);
    }
    persist();
    return { note: structuredClone(result.note) };
  }

  function deleteNote(id) {
    const before = data.notes.length;
    data.notes = data.notes.filter((n) => n.id !== id);
    if (data.notes.length !== before) persist();
    return before !== data.notes.length;
  }

  function recordStat(id, key) {
    const n = data.notes.find((x) => x.id === id);
    if (!n || !['shown', 'correct', 'wrong'].includes(key)) return;
    n.stats[key] = (n.stats[key] || 0) + 1;
    persist();
  }

  function getSettings() {
    return { ...data.settings };
  }

  function saveSettings(input) {
    data.settings = sanitizeSettings({ ...data.settings, ...input }, data.settings);
    persist();
    return getSettings();
  }

  return {
    filePath,
    load,
    listNotes,
    getNote,
    saveNote,
    deleteNote,
    recordStat,
    getSettings,
    saveSettings
  };
}

module.exports = {
  createStore,
  sanitizeNote,
  sanitizeSettings,
  COLORS,
  DEFAULT_SETTINGS
};
