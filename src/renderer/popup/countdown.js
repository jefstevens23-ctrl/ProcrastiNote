// A countdown that can be paused, used for the display time of reminders.

export function createCountdown(durationMs, onDone, { now = () => performance.now(), timers = globalThis } = {}) {
  let remaining = durationMs;
  let startedAt = null;
  let timer = null;

  function pause() {
    if (startedAt === null) return;
    timers.clearTimeout(timer);
    remaining = Math.max(0, remaining - (now() - startedAt));
    startedAt = null;
  }

  function resume() {
    if (startedAt !== null || remaining === null) return;
    startedAt = now();
    timer = timers.setTimeout(() => {
      startedAt = null;
      remaining = null;
      onDone();
    }, remaining);
  }

  function stop() {
    pause();
    remaining = null;
  }

  return { pause, resume, stop, isRunning: () => startedAt !== null };
}
