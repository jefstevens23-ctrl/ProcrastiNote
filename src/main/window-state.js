'use strict';

// Remembers the size and position of the library window between sessions.

const fs = require('fs');

function readWindowState(filePath) {
  try {
    const state = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(state[key])) ? state : null;
  } catch (_) {
    return null;
  }
}

function writeWindowState(filePath, { x, y, width, height }) {
  try {
    fs.writeFileSync(filePath, JSON.stringify({ x, y, width, height }), 'utf8');
  } catch (_) { /* not worth interrupting anyone for */ }
}

module.exports = { readWindowState, writeWindowState };
