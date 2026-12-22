'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, scope, until } = require('../support/app');
const { sampleLibrary, card } = require('../support/library');

const LIGHT = 'rgb(245, 246, 249)';
const DARK = 'rgb(24, 24, 27)';

test('settings: themes in every window, timing, pop-ups and login', { timeout: 60000 }, async () => {
  const app = await startApp({ data: sampleLibrary({ appearance: 'system' }) });
  const { page } = app;
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  try {
    const systemDark = await app.main(({ nativeTheme }) => nativeTheme.shouldUseDarkColors);
    assert.equal(await background(), systemDark ? DARK : LIGHT, 'System follows macOS');

    await page.keyboard.press('Meta+,');
    await page.waitForSelector('#set-appearance');
    const popup = await app.showCard('mitosis');
    const surface = () => popup.evaluate(() => getComputedStyle(document.querySelector('.popup')).backgroundColor);
    for (const [theme, expected, card_] of [['dark', DARK, 'rgb(35, 35, 39)'], ['light', LIGHT, 'rgb(255, 255, 255)']]) {
      await page.click(`#set-appearance [data-value="${theme}"]`);
      await until(async () => (await background()) === expected, `${theme} library`);
      await until(async () => (await surface()) === card_, `${theme} pop-up follows while open`);
      assert.equal(app.read().settings.appearance, theme);
    }
    await page.click('#set-appearance [data-value="system"]');
    await until(async () => (await background()) === (systemDark ? DARK : LIGHT), 'back to system');
    assert.equal(await app.main(({ nativeTheme }) => nativeTheme.themeSource), 'system');

    // ---------- Timing: valid values only ----------
    const next = () => app.main(() => global.procrastinote.scheduler.getNextAt());
    const before = await next();
    await page.fill('#set-minMinutes', '50');
    await page.press('#set-minMinutes', 'Enter');
    assert.match(await page.locator('.setting-error').nth(1).textContent(), /cannot be longer/);
    assert.equal(await page.getAttribute('#set-minMinutes', 'aria-invalid'), 'true');
    assert.equal(app.read().settings.minMinutes, 15);
    await page.fill('#set-maxMinutes', '60');
    await page.press('#set-maxMinutes', 'Enter');
    await until(() => app.read().settings.maxMinutes === 60, 'interval saved');
    assert.equal(app.read().settings.minMinutes, 50);
    const after = await next();
    assert.notEqual(after, before);
    assert.ok(after - Date.now() > 49 * 60000 && after - Date.now() <= 60 * 60000);
    await page.fill('#set-reminderSeconds', '2');
    await page.press('#set-reminderSeconds', 'Enter');
    assert.match(await page.locator('.setting-error').first().textContent(), /from 5 to 600/);
    await page.fill('#set-reminderSeconds', '20');
    await page.press('#set-reminderSeconds', 'Enter');
    await until(() => app.read().settings.reminderSeconds === 20, 'display time saved');
    assert.equal(await next(), after, 'other settings do not restart the countdown');

    // ---------- Pausing everything, from three places ----------
    await page.click('label[for="set-popups"]');
    await until(() => app.read().settings.paused === true, 'paused');
    assert.equal(await next(), null);
    assert.equal(await page.textContent('.status-text'), 'Paused');
    const menu = () => app.main(() => global.procrastinote.tray.getMenu().items.map((i) => [i.label, i.checked]));
    assert.deepEqual((await menu()).find(([label]) => label === 'Pause Pop-ups'), ['Pause Pop-ups', true]);
    await page.click('#toggle-popups');
    await until(() => app.read().settings.paused === false, 'resumed');
    assert.equal(await page.isChecked('#set-popups'), true);
    await app.main(() => global.procrastinote.tray.getMenu().items.find((i) => i.label === 'Pause Pop-ups').click());
    await until(async () => !(await page.isChecked('#set-popups')), 'settings follow the menu bar');
    await page.click('#toggle-popups');

    await page.click('label[for="set-login"]');
    await until(async () => (await menu()).some(([label, checked]) => label === 'Start at Login' && checked), 'login item');

    // ---------- Quick Recall ----------
    await scope(page, 'all');
    const recalled = await app.popup(() => page.click('#recall-now'));
    assert.ok(recalled);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});

/** Finds controls that overlap, leave the window or cut off their label. */
function findLayoutProblems() {
  const problems = [];
  const visible = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && node.getClientRects().length;
  const name = (node) => `${node.tagName.toLowerCase()}#${node.id || node.className}`;
  const top = document.querySelector('dialog[open]') || document;
  for (const group of ['.toolbar', '.editor-header', '.detail-actions', '.detail-header', '.summary', '.status-line', '.formatting', '.editor-answer-head', '.setting', '.option-row', '.property', '.card-top', '.card-bottom']) {
    for (const box of top.querySelectorAll(group)) {
      if (!visible(box)) continue;
      const frame = box.getBoundingClientRect();
      const parts = [...box.querySelectorAll('button, input, select, h1, h2, p, .segmented, .setting-text, .property-label, .card-type, .status, .card-folder, .card-stats')]
        .filter((n) => visible(n) && !n.parentElement.closest('.segmented, button, .setting-text'));
      for (const part of parts) {
        const a = part.getBoundingClientRect();
        if (a.left < frame.left - 14 || a.right > frame.right + 14) problems.push(`${name(part)} leaves ${group}`);
        if (part.matches('button, .status') && part.scrollWidth > part.clientWidth + 2) problems.push(`${name(part)} is cut off in ${group}`);
        for (const other of parts) {
          if (other === part || part.contains(other) || other.contains(part) || !(part.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
          if (other.matches('.search-clear') || part.closest('.search') === other.closest('.search') && part.closest('.search')) continue;
          const b = other.getBoundingClientRect();
          const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (width > 1 && height > 1) problems.push(`${name(part)} overlaps ${name(other)} in ${group}`);
        }
      }
    }
  }
  if (document.documentElement.scrollWidth > window.innerWidth) problems.push('the window scrolls sideways');
  for (const node of document.querySelectorAll('.collection, .settings, .detail-scroll, .editor-main, .editor-side')) {
    if (visible(node) && node.scrollWidth > node.clientWidth + 1) problems.push(`${name(node)} scrolls sideways`);
  }
  return [...new Set(problems)];
}

for (const lang of ['en', 'nl']) {
  test(`layout: nothing overlaps or is cut off at any window size (${lang})`, { timeout: 60000 }, async () => {
    const data = sampleLibrary({ paused: true });
    data.folders.push({ id: 'longname', name: 'Een mapnaam die echt veel te lang is om te tonen', parentId: null, active: false, createdAt: '2026-01-01' });
    data.notes.push(card('longtitle', 25, {
      type: 'question', title: 'Een uitzonderlijk lange titel zonder einde '.repeat(3).slice(0, 118), folderId: 'longname', color: 'pink',
      content: 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft '.repeat(6),
      question: { mode: 'choice', options: ['x'.repeat(280), 'kort'], correctIndex: 0 }, stats: { shown: 1234, correct: 999, wrong: 200 }
    }));
    const app = await startApp({ data, lang });
    const { page } = app;
    const found = [];
    const check = async (where) => {
      for (const problem of await page.evaluate(findLayoutProblems)) found.push(`${where}: ${problem}`);
    };
    try {
      for (const [width, height] of [[780, 560], [900, 640], [1100, 700], [1440, 900], [2560, 1300]]) {
        await app.resize(width, height);
        for (const view of ['cards', 'list']) {
          await page.click(`#view [data-value="${view}"]`);
          for (const place of ['all', 'economics', 'longname', 'paused']) {
            await scope(page, place);
            await check(`${width} ${view} ${place}`);
          }
          await page.click('[data-id="longtitle"]', { position: { x: 60, y: 14 } });
          await page.waitForSelector('#detail');
          await check(`${width} ${view} detail`);
          await page.click('#close-detail');
        }
        await scope(page, 'longname');
        await page.focus('[data-id="longtitle"]');
        await page.keyboard.press('Enter');
        await page.waitForSelector('#preview .popup');
        await page.waitForTimeout(280);
        await check(`${width} editor`);
        await page.click('#editor-cancel');
        await page.keyboard.press('Meta+,');
        await check(`${width} settings`);
        await scope(page, 'all');
      }
      assert.deepEqual(found, []);

      // No untranslated keys on screen, and the right language in the menu.
      const text = await page.evaluate(() => document.body.innerText);
      assert.match(text, lang === 'nl' ? /Kennisbibliotheek/ : /Knowledge Library/);
      const labels = await app.main(() => global.procrastinote.tray.getMenu().items.map((i) => i.label).filter(Boolean));
      assert.deepEqual(labels, lang === 'nl'
        ? ['Pop-ups zijn gepauzeerd', 'Nu herhalen', 'Pop-ups pauzeren', 'Actieve mappen', 'Kennisbibliotheek openen…', 'Nieuwe kaart…', 'Instellingen…', 'Start bij inloggen', 'ProcrastiNote afsluiten']
        : ['Pop-ups are paused', 'Quick Recall Now', 'Pause Pop-ups', 'Active Folders', 'Open Knowledge Library…', 'New Card…', 'Settings…', 'Start at Login', 'Quit ProcrastiNote']);
      assert.equal(/post-?it/i.test(text + labels.join()), false);
      assert.deepEqual(app.errors, []);
    } finally {
      await app.stop();
    }
  });
}

test('data from earlier versions opens unchanged', { timeout: 30000 }, async () => {
  // Written by version 1.0 before themes existed: no appearance, old default colour.
  const data = sampleLibrary();
  delete data.settings.appearance;
  data.notes[0].color = 'yellow';
  const app = await startApp({ data });
  try {
    await app.page.waitForSelector('.card[data-id="elasticity"] .label-yellow');
    await app.main(() => { global.procrastinote.store.saveSettings({}); });
    const after = app.read();
    assert.deepEqual(after.notes, data.notes);
    assert.deepEqual(after.folders, data.folders);
    assert.deepEqual(after.settings, { ...data.settings, appearance: 'system' });
  } finally {
    await app.stop();
  }
});
