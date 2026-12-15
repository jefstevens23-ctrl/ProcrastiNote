'use strict';

// Random pop-up timing. Each pop-up is planned at a random moment between
// the minimum and maximum interval from the settings.

function randomDelayMs(settings, random = Math.random) {
  const min = settings.minMinutes * 60 * 1000;
  const max = Math.max(min, settings.maxMinutes * 60 * 1000);
  return Math.round(min + random() * (max - min));
}

/**
 * Picks a random note, skipping notes that are on screen already and, when
 * there is a choice, the note that was shown last.
 */
function pickNote(notes, { excludeIds = [], lastId = null, random = Math.random } = {}) {
  let candidates = notes.filter((n) => !excludeIds.includes(n.id));
  if (candidates.length > 1 && lastId) {
    candidates = candidates.filter((n) => n.id !== lastId);
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(random() * candidates.length)];
}

function createScheduler({
  getSettings,
  onFire,
  onChange = () => {},
  random = Math.random,
  timers = { setTimeout, clearTimeout },
  now = Date.now
}) {
  let timer = null;
  let nextAt = null;

  function clear() {
    if (timer) timers.clearTimeout(timer);
    timer = null;
    nextAt = null;
  }

  function schedule() {
    clear();
    const settings = getSettings();
    if (!settings.paused) {
      const delay = randomDelayMs(settings, random);
      nextAt = now() + delay;
      timer = timers.setTimeout(fire, delay);
    }
    onChange(nextAt);
  }

  function fire() {
    timer = null;
    nextAt = null;
    try {
      onFire();
    } finally {
      schedule();
    }
  }

  function stop() {
    clear();
    onChange(null);
  }

  return {
    start: schedule,
    reschedule: schedule,
    stop,
    getNextAt: () => nextAt
  };
}

module.exports = { createScheduler, randomDelayMs, pickNote };
