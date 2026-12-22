'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, until } = require('../support/app');
const { sampleLibrary, card } = require('../support/library');

test('pop-ups: scheduling, window behaviour and reminders', { timeout: 60000 }, async () => {
  const app = await startApp({ data: sampleLibrary({ reminderSeconds: 5 }), library: false });
  try {
    // ---------- The scheduler shows an active card by itself ----------
    const scheduled = await app.popup(() => app.main(() => {
      global.procrastinote.actions.showCard = () => { throw new Error('not used'); };
      const { store, scheduler } = global.procrastinote;
      store.saveSettings({ minMinutes: 0.01, maxMinutes: 0.02 });
      scheduler.reschedule();
    }));
    await app.main(() => {
      const { store, scheduler } = global.procrastinote;
      store.saveSettings({ minMinutes: 15, maxMinutes: 45 });
      scheduler.reschedule();
    });
    assert.ok(scheduled);
    const shown = app.read().notes.filter((n) => n.stats.shown > sampleLibrary().notes.find((o) => o.id === n.id).stats.shown);
    assert.ok(shown.length >= 1);
    for (const note of shown) assert.ok(!['market', 'ser'].includes(note.id), 'paused cards stay away');

    // ---------- Window behaviour ----------
    const win = await app.popupWindow();
    assert.equal(win.alwaysOnTop, true);
    assert.equal(win.allWorkspaces, true);
    assert.equal(win.visible, true);
    assert.equal(win.focused, false, 'a pop-up never takes the focus');
    assert.ok(win.bounds.width <= 640 && win.bounds.height <= 700);
    assert.ok(win.bounds.x >= win.workArea.x && win.bounds.x + win.bounds.width <= win.workArea.x + win.workArea.width);
    assert.ok(win.bounds.y >= win.workArea.y && win.bounds.y + win.bounds.height <= win.workArea.y + win.workArea.height);

    // At most three at once.
    await app.main(() => { for (let i = 0; i < 6; i++) global.procrastinote.actions.recallNow(); });
    await until(() => app.popups().length === 3, 'three pop-ups');
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(app.popups().length, 3);
    await app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
    await until(() => app.popups().length === 0, 'all closed');
  } finally {
    await app.stop();
  }
});

test('pop-ups: reminders close by themselves, wait for the pointer, or stay', { timeout: 60000 }, async () => {
  const app = await startApp({ data: sampleLibrary({ reminderSeconds: 5 }), library: false });
  try {
    const [timed, hovered, kept] = [await app.showCard('osmosis'), await app.showCard('elasticity'), await app.showCard('opportunity')];
    const started = Date.now();
    await hovered.mouse.move(150, 100);
    await kept.click('[data-action="keep"]');
    assert.equal(await kept.locator('.popup-timer').count(), 0);
    assert.match(await kept.textContent('[data-action="keep"]'), /Stays on screen/);
    assert.equal(await hovered.textContent('.popup-title'), 'Price elasticity of demand');
    assert.equal(await hovered.locator('.rt-hl-yellow').count(), 1);
    assert.equal(await kept.textContent('.popup-title'), 'Opportunity cost');

    await until(() => timed.isClosed(), 'reminder closed by itself', 9000);
    assert.ok(Date.now() - started > 3500, 'not too early');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(hovered.isClosed(), false, 'waits while the pointer is on it');
    assert.equal(kept.isClosed(), false, 'stays when asked to');

    // Reduce Motion: a fade without movement.
    const motion = () => kept.evaluate(() => getComputedStyle(document.querySelector('.popup')).animationName);
    assert.equal(await motion(), 'popup-in');
    await kept.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await motion(), 'fade-in');

    // The same card again: attention instead of a second window.
    await app.main(() => { global.procrastinote.actions.showCard('opportunity'); });
    await kept.waitForSelector('.popup.is-calling');
    assert.equal(app.popups().length, 2);

    await app.closed(kept, () => kept.click('[data-action="dismiss"]'));
    await app.closed(hovered, () => hovered.keyboard.press('Escape'));
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});

test('pop-ups: questions, number keys, feedback and revealing the answer', { timeout: 60000 }, async () => {
  const app = await startApp({ data: sampleLibrary(), library: false });
  try {
    // ---------- Multiple choice, answered with the number keys ----------
    let popup = await app.showCard('mitosis');
    assert.equal(await popup.evaluate(() => document.activeElement.classList.contains('popup')), true, 'no button is focused');
    const options = await popup.$$eval('.answer-text', (n) => n.map((x) => x.textContent));
    assert.deepEqual([...options].sort(), ['Anaphase', 'Metaphase', 'Prophase', 'Telophase']);
    assert.deepEqual(await popup.$$eval('.answer-key', (n) => n.map((x) => x.textContent)), ['1', '2', '3', '4']);
    const correct = options.indexOf('Metaphase');
    const [wrong, second] = [0, 1, 2, 3].filter((i) => i !== correct);

    const press = (i) => popup.keyboard.press(String(i + 1));
    await press(wrong);
    await popup.waitForSelector('.popup-feedback.wrong');
    assert.equal(await popup.locator('.answer-option').nth(wrong).isDisabled(), true);
    assert.equal(await popup.locator('[data-action="reveal"]').count(), 0);
    await press(wrong); // already tried: ignored
    await popup.keyboard.press('Escape'); // a question stays until it is answered
    await press(second);
    await popup.click('[data-action="reveal"]');
    assert.match(await popup.textContent('.popup-reveal'), /Answer: Metaphase/);
    assert.equal(popup.isClosed(), false);
    await app.closed(popup, async () => {
      await press(correct);
      await popup.waitForSelector('.answer-option.is-correct');
      assert.match(await popup.textContent('.popup-feedback'), /Correct/);
    });
    assert.deepEqual(app.note('mitosis').stats, { shown: 19, correct: 15, wrong: 6 });

    // Clicking and arrow keys work too.
    popup = await app.showCard('mitosis');
    await popup.keyboard.press('ArrowDown');
    assert.equal(await popup.evaluate(() => document.activeElement.classList.contains('answer-option')), true);
    await app.closed(popup, () => popup.click('.answer-option[data-index="1"]'));

    // ---------- Typed answer ----------
    popup = await app.showCard('derivative');
    await popup.click('.input');
    await popup.keyboard.press('Enter'); // empty: not counted
    await popup.keyboard.type('1');
    await popup.keyboard.press('Enter');
    await popup.waitForSelector('.popup-feedback.wrong');
    await popup.keyboard.type('tan(x)'); // replaces the selected answer
    await popup.keyboard.press('Enter');
    await popup.waitForSelector('[data-action="reveal"]');
    assert.equal(await popup.inputValue('.input'), 'tan(x)');
    await app.closed(popup, async () => {
      await popup.fill('.input', ' COS ( x ) ');
      await popup.keyboard.press('Enter');
      await popup.waitForSelector('.popup-input.is-correct');
    });
    assert.deepEqual(app.note('derivative').stats, { shown: 13, correct: 8, wrong: 7 });

    // The right answer is not in the pop-up before it is revealed.
    const payload = await app.showCard('mitosis').then((p) => p.evaluate(() => window.popup.load()));
    assert.equal('correctIndex' in payload.card.question, false);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});

test('pop-ups: long cards grow, scroll and never cover their buttons; every screen works', { timeout: 60000 }, async () => {
  const data = sampleLibrary();
  data.notes.push(
    card('long', 20, { title: 'Een heel lange titel die over meerdere regels loopt en toch volledig leesbaar moet blijven in het venster', content: 'Lange uitleg met veel woorden. '.repeat(150) }),
    card('word', 20, { title: 'W'.repeat(110), content: 'x'.repeat(300), color: 'pink' }),
    card('options', 20, { type: 'question', content: 'Welke?', question: { mode: 'choice', correctIndex: 5, options: Array.from({ length: 6 }, (_, i) => `${i} ${'antwoord '.repeat(25)}`) } })
  );
  const app = await startApp({ data, lang: 'nl', library: false });
  try {
    for (const id of ['long', 'word', 'options', 'elasticity']) {
      const popup = await app.showCard(id);
      const layout = await popup.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        const content = document.querySelector('.popup-content');
        return {
          card: box('.popup'), content: box('.popup-content'), footer: box('.popup-footer'), input: box('.popup-input'),
          window: [window.innerWidth, window.innerHeight],
          overflowX: content.scrollWidth > content.clientWidth + 1,
          scrolls: content.classList.contains('scrolls'),
          fontSize: parseFloat(getComputedStyle(document.querySelector('.popup-body')).fontSize)
        };
      });
      assert.ok(layout.card.right <= layout.window[0] && layout.card.bottom <= layout.window[1], `${id} fits its window`);
      assert.ok(layout.content.bottom <= (layout.input || layout.footer).top + 1, `${id} content stays above the controls`);
      assert.ok(layout.footer.bottom <= layout.card.bottom + 1, `${id} footer inside the card`);
      assert.equal(layout.overflowX, false, `${id} has no sideways scrolling`);
      assert.ok(layout.fontSize >= 15, `${id} text keeps its size`);
      assert.equal(layout.scrolls, ['long', 'options'].includes(id), id);
      if (id === 'long') {
        await popup.mouse.move(200, 200);
        await popup.mouse.wheel(0, 300);
        await until(() => popup.evaluate(() => document.querySelector('.popup-content').scrollTop > 100), 'scrolling');
      }
      await app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
      await until(() => app.popups().length === 0, 'closed');
    }

    // Place a pop-up on every connected screen by pretending the pointer is there.
    const screens = await app.main(({ screen }) => screen.getAllDisplays().map((d) => d.workArea));
    for (const area of screens) {
      await app.main(({ screen }, a) => {
        screen.getCursorScreenPoint = () => ({ x: Math.round(a.x + a.width / 2), y: Math.round(a.y + a.height / 2) });
      }, area);
      await app.showCard('elasticity');
      const { bounds } = await app.popupWindow();
      assert.ok(bounds.x >= area.x && bounds.x + bounds.width <= area.x + area.width
        && bounds.y >= area.y && bounds.y + bounds.height <= area.y + area.height, `${JSON.stringify(bounds)} in ${JSON.stringify(area)}`);
      await app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
      await until(() => app.popups().length === 0, 'closed');
    }
    console.log(`Checked on ${screens.length} connected screen(s)`);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.stop();
  }
});
