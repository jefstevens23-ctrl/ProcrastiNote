'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler, randomDelayMs, pickNote } = require('../../src/main/scheduler');

test('randomDelayMs stays within the interval', () => {
  const settings = { minMinutes: 15, maxMinutes: 45 };
  assert.equal(randomDelayMs(settings, () => 0), 15 * 60000);
  assert.equal(randomDelayMs(settings, () => 0.999999), Math.round((15 + 30 * 0.999999) * 60000));
});

test('pickNote skips open notes and avoids repeating the last one', () => {
  const notes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(pickNote(notes, { excludeIds: ['a', 'b'] }).id, 'c');
  assert.equal(pickNote(notes, { lastId: 'a', random: () => 0 }).id, 'b');
  assert.equal(pickNote([{ id: 'a' }], { lastId: 'a' }).id, 'a');
  assert.equal(pickNote([], {}), null);
});

test('scheduler fires and plans the next pop-up, and respects pause', () => {
  const timers = [];
  const fake = {
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {}
  };
  let paused = false;
  let fired = 0;
  const scheduler = createScheduler({
    getSettings: () => ({ minMinutes: 1, maxMinutes: 2, paused }),
    onFire: () => { fired += 1; },
    random: () => 0.5,
    timers: fake,
    now: () => 0
  });
  scheduler.start();
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 90000);
  assert.equal(scheduler.getNextAt(), 90000);

  timers[0].fn();
  assert.equal(fired, 1);
  assert.equal(timers.length, 2);

  paused = true;
  scheduler.reschedule();
  assert.equal(scheduler.getNextAt(), null);
  assert.equal(timers.length, 2);
});
