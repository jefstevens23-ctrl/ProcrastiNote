'use strict';

// Shared rendering of a post-it's face (topic + formatted text) and the
// sizing rule: the note stays square and grows step by step with its content.

(function () {
  const SIZES = [280, 340, 400, 460, 520];

  /** Renders topic and text into `textEl`. */
  function fill(textEl, note) {
    textEl.replaceChildren();
    if (note.title) {
      const title = document.createElement('div');
      title.className = 'paper-title';
      title.textContent = note.title;
      textEl.append(title);
    }
    const content = document.createElement('div');
    content.className = 'paper-content';
    window.RichText.render(note.content || [], content);
    textEl.append(content);
  }

  /**
   * Picks the smallest square size, and the largest font, at which everything
   * fits. Long notes that fit no square get the largest size, grow in height
   * up to `maxHeight` and scroll beyond that.
   */
  function fit(postitEl, paperEl, textEl, { maxFont = 24, minFont = 18, maxHeight = Infinity, sizes = SIZES } = {}) {
    paperEl.style.maxHeight = '';
    for (const size of sizes) {
      postitEl.style.width = `${size}px`;
      paperEl.style.minHeight = `${size}px`;
      for (let font = maxFont; font >= minFont; font -= 1) {
        textEl.style.fontSize = `${font}px`;
        if (paperEl.offsetHeight <= size + 1) return { size, font, scroll: false };
      }
    }
    const size = sizes[sizes.length - 1];
    if (Number.isFinite(maxHeight)) paperEl.style.maxHeight = `${Math.max(size, maxHeight)}px`;
    return { size, font: minFont, scroll: true };
  }

  window.PostitFace = { fill, fit, SIZES };
})();
