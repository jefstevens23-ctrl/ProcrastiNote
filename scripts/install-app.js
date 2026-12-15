'use strict';

// Copies the packaged app to /Applications (or ~/Applications when
// /Applications is not writable). Run `npm run package` first.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const source = path.join(ROOT, 'out', `ProcrastiNote-darwin-${process.arch}`, 'ProcrastiNote.app');

function writable(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (_) {
    return false;
  }
}

if (!fs.existsSync(source)) {
  console.error('No packaged app found. Run `npm run package` first.');
  process.exit(1);
}

let running = false;
try {
  execFileSync('pgrep', ['-x', 'ProcrastiNote'], { stdio: 'ignore' });
  running = true;
} catch (_) { /* not running */ }
if (running) {
  console.error('ProcrastiNote is running. Quit it from the menu bar icon first, then run this again.');
  process.exit(1);
}

const targetDir = writable('/Applications') ? '/Applications' : path.join(os.homedir(), 'Applications');
fs.mkdirSync(targetDir, { recursive: true });
const target = path.join(targetDir, 'ProcrastiNote.app');
fs.rmSync(target, { recursive: true, force: true });
execFileSync('ditto', [source, target]);
console.log(`Installed ${target}`);
console.log('Start it from Finder, Launchpad or Spotlight; the icon appears in the menu bar.');
