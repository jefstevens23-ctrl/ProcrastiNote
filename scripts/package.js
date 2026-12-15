'use strict';

// Builds ProcrastiNote.app into ./out with @electron/packager and signs it
// ad hoc so it runs on Apple silicon. Run with: npm run package

const path = require('path');
const { execFileSync } = require('child_process');
const { packager } = require('@electron/packager');

const ROOT = path.join(__dirname, '..');

async function main() {
  if (process.platform !== 'darwin') {
    throw new Error('Packaging the macOS app must run on macOS.');
  }
  const [appDir] = await packager({
    dir: ROOT,
    out: path.join(ROOT, 'out'),
    overwrite: true,
    platform: 'darwin',
    arch: process.arch,
    name: 'ProcrastiNote',
    executableName: 'ProcrastiNote',
    appBundleId: 'app.procrastinote.desktop',
    appCategoryType: 'public.app-category.education',
    appCopyright: 'MIT License',
    icon: path.join(ROOT, 'assets', 'icon.icns'),
    asar: true,
    prune: true,
    // Menu bar app: no Dock icon.
    extendInfo: { LSUIElement: true },
    ignore: [/^\/out($|\/)/, /^\/tests($|\/)/, /^\/docs($|\/)/, /^\/scripts($|\/)/, /^\/\.[^/]+/, /^\/CLAUDE\.md$/]
  });
  const appPath = path.join(appDir, 'ProcrastiNote.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' });
  console.log(`\nBuilt ${path.relative(ROOT, appPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
