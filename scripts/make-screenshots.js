'use strict';

// Takes the screenshots for the README from the real app, filled with a
// made-up library. Run: npm run screenshots

const fs = require('fs');
const path = require('path');
const { startApp, scope } = require('../tests/support/app');
const { sampleLibrary } = require('../tests/support/library');

const TARGET = path.join(__dirname, '..', 'docs', 'screenshots');

async function capture(theme) {
  const app = await startApp({
    data: sampleLibrary({ appearance: theme }),
    size: [1280, 800],
    args: ['--force-color-profile=srgb'] // the same colours on every screen
  });
  const { page } = app;
  const shot = (name, target = page, options = {}) => target.screenshot({ path: path.join(TARGET, `${name}-${theme}.png`), ...options });
  try {
    await page.evaluate(() => document.activeElement.blur());
    await shot('library');

    await page.keyboard.press('Meta+2');
    await page.click('tr[data-id="mitosis"]');
    await page.waitForSelector('#detail .detail-title');
    await page.mouse.move(700, 700);
    await shot('list');
    await page.click('#close-detail');
    await page.keyboard.press('Meta+1');

    await scope(page, 'economics');
    await page.dblclick('.card[data-id="elasticity"]');
    await page.waitForSelector('#preview .popup');
    await page.waitForTimeout(300);
    await page.evaluate(() => document.activeElement.blur());
    await shot('editor');
    await page.click('#editor-cancel');
    await page.keyboard.press('Meta+,');
    await shot('settings');

    const popup = async (id, act = async () => {}) => {
      const card = await app.showCard(id);
      await act(card);
      await card.waitForTimeout(1700); // the arrival ring has faded
      await shot(`popup-${id}`, card, { omitBackground: true });
    };
    await popup('opportunity', (card) => card.mouse.move(120, 90));
    await popup('mitosis', (card) => card.click('.answer-option[data-index="0"]'));
    await popup('derivative');
  } finally {
    await app.stop();
  }
}

fs.rmSync(TARGET, { recursive: true, force: true });
fs.mkdirSync(TARGET, { recursive: true });
Promise.all(['light', 'dark'].map(capture))
  .then(() => console.log(`Screenshots written to ${path.relative(process.cwd(), TARGET)}`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
