'use strict';

// Local JSON storage for cards, folders and settings.
// The file lives in the app's user-data folder; nothing leaves the device.
// In the data file and in this module a card is called a "note"; that name is
// kept so existing data files stay compatible.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RichText = require('../shared/richtext');

const VERSION = 2;
// Card labels. "none" is the default for new cards.
const COLORS = ['none', 'yellow', 'pink', 'blue', 'green', 'orange'];
const APPEARANCES = ['system', 'light', 'dark'];
const TYPES = ['reminder', 'question'];
const MODES = ['choice', 'input'];
const MAX_TITLE = 120;
const MAX_FOLDER_NAME = 60;
const MAX_OPTIONS = 6;
const UNFILED = 'unfiled';

const DEFAULT_SETTINGS = Object.freeze({
  minMinutes: 15,
  maxMinutes: 45,
  reminderSeconds: 30,
  paused: false,
  unfiledActive: true,
  appearance: 'system'
});

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanString(value, max) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').slice(0, max) : '';
}

function oneLine(value, max) {
  return cleanString(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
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
    paused: typeof src.paused === 'boolean' ? src.paused : base.paused,
    unfiledActive: typeof src.unfiledActive === 'boolean' ? src.unfiledActive : base.unfiledActive,
    appearance: APPEARANCES.includes(src.appearance) ? src.appearance : base.appearance
  };
}

/**
 * Validates a folder. A folder may sit inside a top-level folder
 * (`rootIds`); folders are nested one level deep.
 */
function sanitizeFolder(input, existing, rootIds = []) {
  const src = input && typeof input === 'object' ? input : {};
  const name = oneLine(src.name, MAX_FOLDER_NAME);
  if (!name) return { error: 'errFolderName' };
  const id = existing ? existing.id : (typeof src.id === 'string' && src.id ? src.id : crypto.randomUUID());
  const parentId = src.parentId === undefined && existing ? existing.parentId : src.parentId;
  return {
    folder: {
      id,
      name,
      parentId: parentId !== id && rootIds.includes(parentId) ? parentId : null,
      active: typeof src.active === 'boolean' ? src.active : (existing ? existing.active : true),
      createdAt: existing ? existing.createdAt : (typeof src.createdAt === 'string' ? src.createdAt : new Date().toISOString())
    }
  };
}

/**
 * Validates a note coming from the interface or the data file.
 * Returns { note } or { error }. `existing` carries over id, timestamps,
 * statistics and status when editing. `folderIds` lists valid folders.
 */
function sanitizeNote(input, existing, folderIds = null) {
  const src = input && typeof input === 'object' ? input : {};

  // Formatted content; older data only has plain text.
  const content = RichText.trimRuns(
    RichText.sanitizeRuns(Array.isArray(src.content) ? src.content : RichText.runsFromText(cleanString(src.text, RichText.MAX_LENGTH)))
  );
  const text = RichText.runsToText(content);
  if (!text.trim()) return { error: 'errTextRequired' };

  let folderId = src.folderId === undefined && existing ? existing.folderId : src.folderId;
  if (typeof folderId !== 'string' || !folderId || (folderIds && !folderIds.includes(folderId))) folderId = null;

  const now = new Date().toISOString();
  const note = {
    id: existing ? existing.id : crypto.randomUUID(),
    title: oneLine(src.title, MAX_TITLE),
    text,
    content,
    color: COLORS.includes(src.color) ? src.color : 'none',
    type: TYPES.includes(src.type) ? src.type : 'reminder',
    folderId,
    active: typeof src.active === 'boolean' ? src.active : (existing ? existing.active !== false : true),
    createdAt: existing && existing.createdAt ? existing.createdAt : now,
    updatedAt: now,
    stats: existing && existing.stats
      ? { shown: existing.stats.shown || 0, correct: existing.stats.correct || 0, wrong: existing.stats.wrong || 0 }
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
      const answers = (Array.isArray(q.answers) ? q.answers : cleanString(q.answers, 2000).split('\n'))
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
  let data = { version: VERSION, notes: [], folders: [], settings: { ...DEFAULT_SETTINGS } };

  function load() {
    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      return data; // first run
    }
    try {
      const parsed = JSON.parse(raw);
      if ((parsed.version || 1) < VERSION) {
        // Keep a copy of the older file before it is upgraded.
        const backup = `${filePath.replace(/\.json$/, '')}.v${parsed.version || 1}-backup.json`;
        if (!fs.existsSync(backup)) fs.writeFileSync(backup, raw, 'utf8');
      }
      const rawFolders = Array.isArray(parsed.folders) ? parsed.folders : [];
      const rootIds = rawFolders.filter((f) => f && f.id && !f.parentId).map((f) => f.id);
      const folders = rawFolders
        .map((f) => sanitizeFolder(f, f && f.id ? f : null, rootIds).folder)
        .filter(Boolean);
      const folderIds = folders.map((f) => f.id);
      const notes = (Array.isArray(parsed.notes) ? parsed.notes : [])
        .map((n) => {
          const result = sanitizeNote(n, n && n.id ? n : null, folderIds);
          if (!result.note) return null;
          if (typeof n.updatedAt === 'string') result.note.updatedAt = n.updatedAt;
          return result.note;
        })
        .filter(Boolean);
      data = { version: VERSION, notes, folders, settings: sanitizeSettings(parsed.settings) };
    } catch (err) {
      // Keep a copy of an unreadable file instead of silently overwriting it.
      try {
        fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`);
      } catch (_) { /* ignore */ }
    }
    return data;
  }

  function persist() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  const clone = (x) => structuredClone(x);
  const findNote = (id) => data.notes.find((n) => n.id === id) || null;
  const findFolder = (id) => data.folders.find((f) => f.id === id) || null;

  /** The top-level folder a folder belongs to (itself when not nested). */
  function findRoot(id) {
    const f = findFolder(id);
    return f && f.parentId ? findFolder(f.parentId) || f : f;
  }

  // ---------- Notes ----------

  function listNotes() {
    return data.notes.map(clone);
  }

  function getNote(id) {
    const n = findNote(id);
    return n ? clone(n) : null;
  }

  function saveNote(input) {
    const existing = input && input.id ? findNote(input.id) : null;
    const result = sanitizeNote(input, existing, data.folders.map((f) => f.id));
    if (result.error) return result;
    if (existing) data.notes[data.notes.indexOf(existing)] = result.note;
    else data.notes.push(result.note);
    persist();
    return { note: clone(result.note) };
  }

  function deleteNote(id) {
    const before = data.notes.length;
    data.notes = data.notes.filter((n) => n.id !== id);
    if (data.notes.length !== before) persist();
    return before !== data.notes.length;
  }

  function setNotesActive(ids, active) {
    let changed = false;
    for (const id of [].concat(ids)) {
      const n = findNote(id);
      if (n && n.active !== Boolean(active)) {
        n.active = Boolean(active);
        changed = true;
      }
    }
    if (changed) persist();
    return changed;
  }

  function moveNote(id, folderId) {
    const n = findNote(id);
    if (!n) return false;
    n.folderId = folderId && findFolder(folderId) ? folderId : null;
    persist();
    return true;
  }

  function recordStat(id, key) {
    const n = findNote(id);
    if (!n || !['shown', 'correct', 'wrong'].includes(key)) return;
    n.stats[key] = (n.stats[key] || 0) + 1;
    persist();
  }

  // ---------- Folders ----------

  function listFolders() {
    return data.folders.map(clone);
  }

  function saveFolder(input) {
    const existing = input && input.id ? findFolder(input.id) : null;
    const hasChildren = Boolean(existing && data.folders.some((f) => f.parentId === existing.id));
    const rootIds = hasChildren ? [] : data.folders.filter((f) => !f.parentId).map((f) => f.id);
    const result = sanitizeFolder(input, existing, rootIds);
    if (result.error) return result;
    if (existing) data.folders[data.folders.indexOf(existing)] = result.folder;
    else data.folders.push(result.folder);
    persist();
    return { folder: clone(result.folder) };
  }

  /**
   * Deletes a folder but never its cards: those of a subfolder move up to
   * its parent; those of a top-level folder (and its subfolders, which are
   * deleted with it) are kept without a folder.
   */
  function deleteFolder(id) {
    const folder = findFolder(id);
    if (!folder) return false;
    const removed = data.folders.filter((f) => f.id === id || f.parentId === id).map((f) => f.id);
    data.folders = data.folders.filter((f) => !removed.includes(f.id));
    for (const n of data.notes) if (removed.includes(n.folderId)) n.folderId = folder.parentId;
    persist();
    return true;
  }

  /**
   * Sets a top-level folder (or the "unfiled" group) active or paused.
   * Subfolders only organise cards; they follow their parent.
   */
  function setFolderActive(id, active) {
    if (id === UNFILED) {
      data.settings.unfiledActive = Boolean(active);
    } else {
      const f = findFolder(id);
      if (!f || f.parentId) return false;
      f.active = Boolean(active);
    }
    persist();
    return true;
  }

  /** Makes only this folder (or only "unfiled") active. */
  function soloFolder(id) {
    const target = findFolder(id);
    if (id !== UNFILED && (!target || target.parentId)) return false;
    for (const f of data.folders) if (!f.parentId) f.active = f.id === id;
    data.settings.unfiledActive = id === UNFILED;
    persist();
    return true;
  }

  // ---------- Pop-up eligibility ----------

  function isGroupActive(folderId) {
    if (!folderId) return data.settings.unfiledActive;
    const f = findRoot(folderId);
    return f ? f.active : data.settings.unfiledActive;
  }

  function isEligible(note) {
    return Boolean(note && note.active !== false && isGroupActive(note.folderId));
  }

  function eligibleNotes() {
    return data.notes.filter(isEligible).map(clone);
  }

  // ---------- Settings ----------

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
    setNotesActive,
    moveNote,
    recordStat,
    listFolders,
    getRootFolder: (id) => (findRoot(id) ? clone(findRoot(id)) : null),
    saveFolder,
    deleteFolder,
    setFolderActive,
    soloFolder,
    isEligible,
    eligibleNotes,
    getSettings,
    saveSettings
  };
}

module.exports = {
  createStore,
  sanitizeNote,
  sanitizeFolder,
  sanitizeSettings,
  COLORS,
  APPEARANCES,
  DEFAULT_SETTINGS,
  UNFILED
};
