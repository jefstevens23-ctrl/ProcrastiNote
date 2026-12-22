'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

function fakeClock() {
  let time = 0;
  let pending = null;
  return {
    now: () => time,
    timers: {
      setTimeout: (fn, ms) => { pending = { fn, at: time + ms }; return pending; },
      clearTimeout: (timer) => { if (pending === timer) pending = null; }
    },
    advance(ms) {
      time += ms;
      if (pending && pending.at <= time) {
        const { fn } = pending;
        pending = null;
        fn();
      }
    }
  };
}

test('a countdown only runs down while it is not paused', async () => {
  const { createCountdown } = await import('../../src/renderer/popup/countdown.js');
  const clock = fakeClock();
  let done = 0;
  const countdown = createCountdown(5000, () => { done += 1; }, clock);
  countdown.resume();
  clock.advance(3000);
  countdown.pause();
  clock.advance(60000);
  assert.equal(done, 0);
  countdown.resume();
  countdown.resume(); // a second call changes nothing
  clock.advance(1900);
  assert.equal(done, 0);
  clock.advance(200);
  assert.equal(done, 1);
  countdown.resume();
  clock.advance(60000);
  assert.equal(done, 1);
});

test('a stopped countdown never ends', async () => {
  const { createCountdown } = await import('../../src/renderer/popup/countdown.js');
  const clock = fakeClock();
  let done = 0;
  const countdown = createCountdown(1000, () => { done += 1; }, clock);
  countdown.resume();
  countdown.stop();
  countdown.resume();
  clock.advance(5000);
  assert.equal(done, 0);
  assert.equal(countdown.isRunning(), false);
});
