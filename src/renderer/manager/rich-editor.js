'use strict';

// Text editor with highlighting, bold and text size.
// The editable element only ever contains plain text and formatted spans;
// every change is read back into runs (see shared/richtext.js).

(function () {
  const RT = window.RichText;

  function create(root, { onChange = () => {}, onSelectionStyle = () => {} } = {}) {
    root.contentEditable = 'plaintext-only';
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');

    let runs = [];
    let lastSelection = null;
    let lastHighlight = 'yellow';
    let typingTimer = null;
    const undoStack = [];
    const redoStack = [];

    // ---------- selection ----------

    function getSelectionOffsets() {
      const sel = window.getSelection();
      if (!sel.rangeCount) return null;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
      const start = RT.offsetOf(root, range.startContainer, range.startOffset);
      const end = RT.offsetOf(root, range.endContainer, range.endOffset);
      return { start: Math.min(start, end), end: Math.max(start, end) };
    }

    function setSelectionOffsets(offsets) {
      if (!offsets) return;
      const a = RT.positionAt(root, offsets.start);
      const b = RT.positionAt(root, offsets.end);
      const range = document.createRange();
      range.setStart(a.node, a.offset);
      range.setEnd(b.node, b.offset);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    // ---------- state ----------

    function updateEmpty() {
      root.toggleAttribute('data-empty', !RT.runsToText(runs));
    }

    function render(selection) {
      RT.renderEditable(runs, root);
      updateEmpty();
      if (selection) {
        root.focus();
        setSelectionOffsets(selection);
      }
    }

    function snapshot() {
      return { runs: structuredClone(runs), selection: getSelectionOffsets() || lastSelection };
    }

    function pushUndo() {
      undoStack.push(snapshot());
      if (undoStack.length > 200) undoStack.shift();
      redoStack.length = 0;
    }

    function commit(nextRuns, selection) {
      runs = nextRuns;
      render(selection);
      lastSelection = selection;
      onChange(runs);
      reportStyle();
    }

    function restore(state) {
      runs = state.runs;
      render(state.selection || { start: 0, end: 0 });
      onChange(runs);
    }

    function undo() {
      if (!undoStack.length) return;
      redoStack.push(snapshot());
      restore(undoStack.pop());
    }

    function redo() {
      if (!redoStack.length) return;
      undoStack.push(snapshot());
      restore(redoStack.pop());
    }

    function insertText(text) {
      const sel = getSelectionOffsets() || lastSelection || { start: RT.runsToText(runs).length, end: RT.runsToText(runs).length };
      pushUndo();
      const caret = sel.start + Array.from(text).length;
      commit(RT.replaceRange(runs, sel.start, sel.end, text), { start: caret, end: caret });
    }

    function reportStyle() {
      const sel = getSelectionOffsets();
      onSelectionStyle(sel && sel.end > sel.start ? RT.styleAt(runs, sel.start, sel.end) : null);
    }

    // ---------- public actions ----------

    /** Applies a formatting action to the selected text. */
    function format(action) {
      const sel = getSelectionOffsets() || lastSelection;
      if (!sel || sel.end <= sel.start) {
        root.focus();
        return false;
      }
      if (action.type === 'highlight') lastHighlight = action.color;
      pushUndo();
      commit(RT.applyFormat(runs, sel.start, sel.end, action), sel);
      return true;
    }

    function setRuns(next) {
      runs = RT.sanitizeRuns(next || []);
      undoStack.length = 0;
      redoStack.length = 0;
      lastSelection = null;
      render(null);
    }

    // ---------- events ----------

    root.addEventListener('beforeinput', (e) => {
      switch (e.inputType) {
        case 'insertParagraph':
        case 'insertLineBreak':
          e.preventDefault();
          insertText('\n');
          break;
        case 'historyUndo':
          e.preventDefault();
          undo();
          break;
        case 'historyRedo':
          e.preventDefault();
          redo();
          break;
        case 'insertFromDrop':
        case 'deleteByDrag':
          e.preventDefault();
          break;
        default:
          if (e.inputType.startsWith('format')) {
            e.preventDefault();
            break;
          }
          // Group a burst of typing into one undo step.
          if (!typingTimer) pushUndo();
          clearTimeout(typingTimer);
          typingTimer = setTimeout(() => { typingTimer = null; }, 800);
      }
    });

    root.addEventListener('input', () => {
      runs = RT.readEditable(root);
      updateEmpty();
      onChange(runs);
    });

    root.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g, '\n');
      if (text) insertText(text);
    });

    root.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      let handled = true;
      if (key === 'b' && !e.shiftKey) format({ type: 'bold' });
      else if (key === 'h' && e.shiftKey) format({ type: 'highlight', color: lastHighlight });
      else if (key === '=' || key === '+') format({ type: 'size', delta: 1 });
      else if (key === '-' || key === '_') format({ type: 'size', delta: -1 });
      else if (key === 'z') (e.shiftKey ? redo : undo)();
      else handled = false;
      if (handled) e.preventDefault();
    });

    document.addEventListener('selectionchange', () => {
      const sel = getSelectionOffsets();
      if (sel) lastSelection = sel;
      if (document.activeElement === root) reportStyle();
    });

    return {
      element: root,
      getRuns: () => runs,
      setRuns,
      format,
      focus: () => root.focus()
    };
  }

  window.RichEditor = { create };
})();
