/*
 * Formatted card text.
 *
 * Text is stored as a list of runs: { t: 'text', b?: true, hl?: 'yellow', s?: 1 }
 *   b  — bold
 *   hl — highlighter colour (yellow, green, pink, blue)
 *   s  — size step: -1 small, 1 large, 2 extra large
 * Runs are plain data, never HTML, and are rendered with DOM methods only.
 *
 * Used by the main process (validation) and by the renderers (display and
 * editing), so it has no dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RichText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HIGHLIGHTS = ['yellow', 'green', 'pink', 'blue'];
  const SIZES = [-1, 0, 1, 2];
  const MAX_LENGTH = 5000;

  // ---------- Data ----------

  function cleanStyle(src) {
    const style = {};
    if (src && src.b === true) style.b = true;
    if (src && HIGHLIGHTS.includes(src.hl)) style.hl = src.hl;
    const s = Number(src && src.s);
    if (SIZES.includes(s) && s !== 0) style.s = s;
    return style;
  }

  function sameStyle(a, b) {
    return Boolean(a.b) === Boolean(b.b) && (a.hl || null) === (b.hl || null) && (a.s || 0) === (b.s || 0);
  }

  /** Validates and normalises runs: drops bad data, merges equal neighbours. */
  function sanitizeRuns(input, maxLength = MAX_LENGTH) {
    const out = [];
    let length = 0;
    if (!Array.isArray(input)) return out;
    for (const run of input) {
      if (!run || typeof run.t !== 'string' || length >= maxLength) continue;
      let t = run.t.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
      t = t.slice(0, maxLength - length);
      if (!t) continue;
      length += t.length;
      const style = cleanStyle(run);
      const last = out[out.length - 1];
      if (last && sameStyle(last, style)) last.t += t;
      else out.push({ t, ...style });
    }
    return out;
  }

  function runsFromText(text) {
    return text ? [{ t: String(text) }] : [];
  }

  function runsToText(runs) {
    return (runs || []).map((r) => r.t).join('');
  }

  /** Removes leading and trailing blank space while keeping formatting. */
  function trimRuns(runs) {
    const chars = toChars(runs);
    let start = 0;
    let end = chars.length;
    while (start < end && /\s/.test(chars[start].c)) start++;
    while (end > start && /\s/.test(chars[end - 1].c)) end--;
    return fromChars(chars.slice(start, end));
  }

  /**
   * One entry per UTF-16 unit, the same unit as DOM selections, so positions
   * stay right in text with emoji.
   */
  function toChars(runs) {
    const chars = [];
    for (const run of runs || []) {
      const style = cleanStyle(run);
      for (const c of run.t.split('')) chars.push({ c, ...style });
    }
    return chars;
  }

  function fromChars(chars) {
    return sanitizeRuns(chars.map((ch) => ({ ...ch, t: ch.c })), Infinity);
  }

  /**
   * Applies a formatting action to characters [start, end).
   * action: { type: 'bold' } | { type: 'highlight', color } | { type: 'size', delta } | { type: 'clear' }
   * Bold and highlight toggle: when the whole selection already has them, they are removed.
   */
  function applyFormat(runs, start, end, action) {
    const chars = toChars(runs);
    const from = Math.max(0, Math.min(start, end));
    const to = Math.min(chars.length, Math.max(start, end));
    if (to <= from) return sanitizeRuns(runs, Infinity);
    const range = chars.slice(from, to).filter((ch) => ch.c !== '\n');
    const selected = range.length ? range : chars.slice(from, to);

    if (action.type === 'bold') {
      const all = selected.every((ch) => ch.b);
      for (let i = from; i < to; i++) {
        if (all) delete chars[i].b;
        else chars[i].b = true;
      }
    } else if (action.type === 'highlight') {
      const color = HIGHLIGHTS.includes(action.color) ? action.color : 'yellow';
      const all = selected.every((ch) => ch.hl === color);
      for (let i = from; i < to; i++) {
        if (all) delete chars[i].hl;
        else chars[i].hl = color;
      }
    } else if (action.type === 'size') {
      const delta = action.delta > 0 ? 1 : -1;
      for (let i = from; i < to; i++) {
        const next = Math.max(-1, Math.min(2, (chars[i].s || 0) + delta));
        if (next === 0) delete chars[i].s;
        else chars[i].s = next;
      }
    } else if (action.type === 'clear') {
      for (let i = from; i < to; i++) chars[i] = { c: chars[i].c };
    }
    return fromChars(chars);
  }

  /**
   * Replaces characters [start, end) with plain text. New text takes the
   * formatting of the character before it, as in any text editor.
   */
  function replaceRange(runs, start, end, text) {
    const chars = toChars(runs);
    const from = Math.max(0, Math.min(start, end, chars.length));
    const to = Math.min(chars.length, Math.max(start, end));
    const before = from > 0 ? chars[from - 1] : null;
    const style = before && before.c !== '\n' ? cleanStyle(before) : {};
    const inserted = String(text).split('').map((c) => ({ c, ...style }));
    chars.splice(from, to - from, ...inserted);
    return fromChars(chars);
  }

  /** Style of the selection, used to show which toolbar buttons are active. */
  function styleAt(runs, start, end) {
    const chars = toChars(runs).slice(Math.min(start, end), Math.max(start, end)).filter((ch) => ch.c !== '\n');
    if (!chars.length) return {};
    const first = chars[0];
    return {
      b: chars.every((ch) => ch.b),
      hl: chars.every((ch) => ch.hl === first.hl) ? first.hl || null : null
    };
  }

  // ---------- Rendering (browser only) ----------

  function runElement(doc, run, editable) {
    const style = cleanStyle(run);
    if (!style.b && !style.hl && !style.s) return doc.createTextNode(run.t);
    const span = doc.createElement('span');
    const classes = [];
    if (style.b) classes.push('rt-b');
    if (style.hl) classes.push('rt-hl', `rt-hl-${style.hl}`);
    if (style.s) classes.push(`rt-s${style.s < 0 ? 'm' : style.s}`);
    span.className = classes.join(' ');
    if (editable) {
      span.dataset.rt = '1';
      if (style.b) span.dataset.b = '1';
      if (style.hl) span.dataset.hl = style.hl;
      if (style.s) span.dataset.s = String(style.s);
    }
    span.textContent = run.t;
    return span;
  }

  /** Splits runs into lines (arrays of runs). */
  function splitLines(runs) {
    const lines = [[]];
    for (const run of runs || []) {
      const parts = run.t.split('\n');
      parts.forEach((part, i) => {
        if (i > 0) lines.push([]);
        if (part) lines[lines.length - 1].push({ ...run, t: part });
      });
    }
    return lines;
  }

  const LIST_PATTERN = /^([ \t]*)([*\-•–]|\d{1,3}[.)])[ \t]+/;

  /**
   * Renders runs for display. Lines starting with "* ", "- " or "1. " become
   * list items with a hanging indent; blank lines become small gaps.
   */
  function render(runs, container) {
    const doc = container.ownerDocument;
    container.replaceChildren();
    for (const line of splitLines(runs)) {
      const text = line.map((r) => r.t).join('');
      const row = doc.createElement('div');
      row.className = 'rt-line';
      if (!text.trim()) {
        row.className = 'rt-gap';
        container.append(row);
        continue;
      }
      let content = line;
      const match = text.match(LIST_PATTERN);
      if (match) {
        const indent = match[1].replace(/\t/g, '  ').length;
        const marker = /\d/.test(match[2]) ? match[2] : '•';
        row.className = 'rt-line rt-item';
        row.style.setProperty('--indent', String(Math.min(4, Math.floor(indent / 2))));
        const markerEl = doc.createElement('span');
        markerEl.className = marker === '•' ? 'rt-marker rt-bullet' : 'rt-marker';
        markerEl.textContent = marker;
        row.append(markerEl);
        content = toCharsSlice(line, match[0].length);
      }
      const body = doc.createElement('span');
      body.className = 'rt-body';
      for (const run of content) body.append(runElement(doc, run, false));
      row.append(body);
      container.append(row);
    }
  }

  function toCharsSlice(line, skip) {
    return fromChars(toChars(line).slice(skip));
  }

  /** Renders runs into the editor: plain text with formatted spans. */
  function renderEditable(runs, container) {
    const doc = container.ownerDocument;
    container.replaceChildren();
    for (const run of runs || []) container.append(runElement(doc, run, true));
    // A trailing line break keeps an empty last line visible and editable.
    const sentinel = doc.createElement('br');
    sentinel.dataset.sentinel = '1';
    container.append(sentinel);
  }

  /** Reads runs back from the editor DOM. */
  function readEditable(container) {
    const runs = [];
    const walk = (node, style) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          runs.push({ t: child.data, ...style });
        } else if (child.nodeType === 1) {
          if (child.tagName === 'BR') {
            if (!child.dataset.sentinel) runs.push({ t: '\n', ...style });
            continue;
          }
          const isBlock = child.tagName === 'DIV' || child.tagName === 'P';
          if (isBlock && runs.length && !runs[runs.length - 1].t.endsWith('\n')) runs.push({ t: '\n' });
          const next = { ...style };
          if (child.dataset.b) next.b = true;
          if (child.dataset.hl) next.hl = child.dataset.hl;
          if (child.dataset.s) next.s = Number(child.dataset.s);
          walk(child, next);
        }
      }
    };
    walk(container, {});
    return sanitizeRuns(runs, Infinity);
  }

  /** Character offset of a DOM position inside the editor. */
  function offsetOf(container, node, offset) {
    let count = 0;
    let found = null;
    const visit = (current) => {
      if (found !== null) return;
      if (current === node && current.nodeType === 3) {
        found = count + offset;
        return;
      }
      if (current.nodeType === 3) {
        count += current.data.length;
        return;
      }
      if (current.nodeType === 1 && current.tagName === 'BR') {
        if (!current.dataset.sentinel) count += 1;
        return;
      }
      const children = current.childNodes;
      for (let i = 0; i < children.length; i++) {
        if (current === node && i === offset) {
          found = count;
          return;
        }
        visit(children[i]);
        if (found !== null) return;
      }
      if (current === node) found = count;
    };
    visit(container);
    return found === null ? count : found;
  }

  /** DOM position for a character offset inside the editor. */
  function positionAt(container, target) {
    let remaining = target;
    let result = null;
    const visit = (current) => {
      if (result) return;
      for (const child of current.childNodes) {
        if (result) return;
        if (child.nodeType === 3) {
          if (remaining <= child.data.length) {
            result = { node: child, offset: remaining };
            return;
          }
          remaining -= child.data.length;
        } else if (child.nodeType === 1) {
          if (child.tagName === 'BR') {
            if (child.dataset.sentinel) continue;
            if (remaining === 0) {
              const idx = Array.prototype.indexOf.call(current.childNodes, child);
              result = { node: current, offset: idx };
              return;
            }
            remaining -= 1;
          } else {
            visit(child);
          }
        }
      }
    };
    visit(container);
    if (result) return result;
    const sentinel = container.lastChild;
    const idx = sentinel ? Array.prototype.indexOf.call(container.childNodes, sentinel) : container.childNodes.length;
    return { node: container, offset: Math.max(0, idx) };
  }

  return {
    HIGHLIGHTS,
    MAX_LENGTH,
    sanitizeRuns,
    runsFromText,
    runsToText,
    trimRuns,
    applyFormat,
    replaceRange,
    styleAt,
    splitLines,
    render,
    renderEditable,
    readEditable,
    offsetOf,
    positionAt
  };
});
