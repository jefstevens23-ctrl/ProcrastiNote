'use strict';

// Manager window: create, edit and delete post-its, and change settings.

(async function main() {
  const api = window.procrastinote;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['yellow', 'pink', 'blue', 'green', 'orange'];
  const MAX_OPTIONS = 6;

  const strings = await api.getStrings();
  const t = (key, values = {}) =>
    String(strings[key] || key).replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));

  document.documentElement.lang = strings.lang;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });

  let notes = [];
  let editing = null; // note being edited, or null for a new one
  let draft = null;

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child != null) node.append(child);
    return node;
  }

  function hashRotation(id) {
    let h = 0;
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return ((Math.abs(h) % 50) / 10 - 2.5).toFixed(1);
  }

  let toastTimer = null;
  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 2200);
  }

  // ---------- Tabs ----------

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => showView(tab.dataset.view));
  });

  function showView(view) {
    document.querySelectorAll('.tab').forEach((tab) => {
      const active = tab.dataset.view === view;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    $('view-notes').hidden = view !== 'notes';
    $('view-settings').hidden = view !== 'settings';
    $('new-note').hidden = view !== 'notes';
    if (view === 'settings') loadSettings();
  }

  // ---------- Board ----------

  function statsLine(note) {
    const s = note.stats || { shown: 0, correct: 0, wrong: 0 };
    const parts = [t('statsShown', { n: s.shown })];
    const attempts = s.correct + s.wrong;
    if (note.type === 'question' && attempts > 0) {
      parts.push(t('statsCorrect', { c: s.correct, t: attempts }));
    }
    return parts.join(' · ');
  }

  function renderBoard() {
    const board = $('board');
    board.replaceChildren();
    $('empty').hidden = notes.length > 0;

    const sorted = [...notes].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    for (const note of sorted) {
      const editBtn = el('button', { type: 'button', textContent: t('edit') });
      const showBtn = el('button', { type: 'button', textContent: t('showNow') });
      const delBtn = el('button', { type: 'button', className: 'danger', textContent: t('delete') });

      const card = el('div', {
        className: `postit card color-${note.color}`,
        tabIndex: 0,
        role: 'button',
        dataset: { id: note.id }
      }, [
        el('div', { className: 'paper' }, [
          el('span', { className: 'paper-badge', textContent: note.type === 'question' ? t('typeQuestion') : t('typeReminder') }),
          el('div', { className: 'paper-text', textContent: note.text }),
          el('div', { className: 'card-meta', textContent: statsLine(note) })
        ]),
        el('div', { className: 'paper-curl' }),
        el('div', { className: 'card-tools' }, [showBtn, editBtn, delBtn])
      ]);
      card.style.setProperty('--rot', `${hashRotation(note.id)}deg`);
      card.setAttribute('aria-label', note.text.slice(0, 80));

      card.addEventListener('click', () => openEditor(note));
      card.addEventListener('keydown', (e) => {
        if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          openEditor(note);
        }
      });
      editBtn.addEventListener('click', (e) => { e.stopPropagation(); openEditor(note); });
      showBtn.addEventListener('click', (e) => { e.stopPropagation(); api.showNote(note.id); });
      delBtn.addEventListener('click', (e) => { e.stopPropagation(); removeNote(note); });

      board.append(card);
    }
  }

  async function refreshNotes() {
    notes = await api.listNotes();
    renderBoard();
  }

  async function removeNote(note) {
    if (!window.confirm(t('confirmDelete'))) return false;
    await api.deleteNote(note.id);
    await refreshNotes();
    return true;
  }

  // ---------- Editor ----------

  const editor = $('editor');
  const form = $('editor-form');

  function newDraft() {
    return {
      text: '',
      color: 'yellow',
      type: 'reminder',
      mode: 'choice',
      options: ['', '', ''],
      correctIndex: 0,
      answers: ''
    };
  }

  function draftFromNote(note) {
    const d = newDraft();
    d.id = note.id;
    d.text = note.text;
    d.color = note.color;
    d.type = note.type;
    if (note.type === 'question' && note.question) {
      d.mode = note.question.mode;
      if (note.question.mode === 'choice') {
        d.options = [...note.question.options];
        d.correctIndex = note.question.correctIndex;
      } else {
        d.answers = note.question.answers.join('\n');
      }
    }
    return d;
  }

  function buildSwatches() {
    const wrap = $('f-colors');
    wrap.replaceChildren();
    for (const color of COLORS) {
      const name = t(`color${color[0].toUpperCase()}${color.slice(1)}`);
      const swatch = el('button', {
        type: 'button',
        className: `swatch color-${color}`,
        role: 'radio',
        title: name,
        dataset: { color }
      });
      swatch.setAttribute('aria-label', name);
      swatch.addEventListener('click', () => {
        draft.color = color;
        syncForm();
      });
      wrap.append(swatch);
    }
  }

  function renderOptions() {
    const wrap = $('f-options');
    wrap.replaceChildren();
    draft.options.forEach((value, index) => {
      const radio = el('input', { type: 'radio', name: 'correct', checked: index === draft.correctIndex });
      radio.setAttribute('aria-label', `${t('optionPlaceholder', { n: index + 1 })} ✓`);
      radio.addEventListener('change', () => {
        draft.correctIndex = index;
        updatePreview();
      });
      const input = el('input', {
        type: 'text',
        value,
        maxLength: 300,
        placeholder: t('optionPlaceholder', { n: index + 1 })
      });
      input.addEventListener('input', () => {
        draft.options[index] = input.value;
        updatePreview();
      });
      const remove = el('button', { type: 'button', className: 'remove', textContent: '×', title: t('delete') });
      remove.hidden = draft.options.length <= 2;
      remove.addEventListener('click', () => {
        draft.options.splice(index, 1);
        if (draft.correctIndex >= index && draft.correctIndex > 0) draft.correctIndex -= 1;
        renderOptions();
        updatePreview();
      });
      wrap.append(el('div', { className: 'option-row' }, [radio, input, remove]));
    });
    $('add-option').hidden = draft.options.length >= MAX_OPTIONS;
  }

  function syncForm() {
    $('f-text').value = draft.text;
    document.querySelectorAll('#f-colors .swatch').forEach((s) => {
      s.setAttribute('aria-checked', String(s.dataset.color === draft.color));
    });
    form.elements.type.value = draft.type;
    form.elements.mode.value = draft.mode;
    $('f-answers').value = draft.answers;

    const isQuestion = draft.type === 'question';
    $('question-fields').hidden = !isQuestion;
    $('choice-fields').hidden = draft.mode !== 'choice';
    $('input-fields').hidden = draft.mode !== 'input';
    $('text-label').textContent = isQuestion ? t('fieldQuestion') : t('fieldText');
    $('type-hint').textContent = isQuestion ? t('typeQuestionHint') : t('typeReminderHint');
    renderOptions();
    updatePreview();
  }

  function updatePreview() {
    const preview = $('preview');
    COLORS.forEach((c) => preview.classList.remove(`color-${c}`));
    preview.classList.add(`color-${draft.color}`);
    $('preview-badge').textContent = draft.type === 'question' ? t('typeQuestion') : t('typeReminder');
    $('preview-text').textContent = draft.text || (draft.type === 'question' ? t('fieldQuestion') : t('fieldText')) + '…';
    $('preview-text').style.opacity = draft.text ? '1' : '0.45';

    const extra = $('preview-extra');
    extra.replaceChildren();
    if (draft.type === 'reminder') {
      extra.append(el('div', { className: 'p-actions' }, [
        el('span', { className: 'ink-button primary', textContent: t('dismiss') }),
        el('span', { className: 'ink-button', textContent: t('keepShowing') })
      ]));
    } else if (draft.mode === 'choice') {
      draft.options.filter((o) => o.trim()).forEach((o) => {
        extra.append(el('div', { className: 'p-option' }, [el('span', { className: 'p-box' }), el('span', { textContent: o })]));
      });
    } else {
      extra.append(el('div', { className: 'p-input', textContent: t('answerPlaceholder') }));
    }
  }

  function openEditor(note) {
    editing = note || null;
    draft = note ? draftFromNote(note) : newDraft();
    $('editor-title').textContent = note ? t('editNote') : t('createNote');
    $('editor-delete').hidden = !note;
    $('editor-error').textContent = '';
    syncForm();
    editor.showModal();
    $('f-text').focus();
  }

  function closeEditor() {
    editor.close();
    editing = null;
    draft = null;
  }

  $('f-text').addEventListener('input', (e) => {
    draft.text = e.target.value;
    updatePreview();
  });
  $('f-answers').addEventListener('input', (e) => {
    draft.answers = e.target.value;
  });
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => {
    draft.type = r.value;
    syncForm();
  }));
  form.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => {
    draft.mode = r.value;
    syncForm();
  }));
  $('add-option').addEventListener('click', () => {
    if (draft.options.length >= MAX_OPTIONS) return;
    draft.options.push('');
    renderOptions();
    const inputs = $('f-options').querySelectorAll('input[type="text"]');
    inputs[inputs.length - 1].focus();
  });
  $('editor-cancel').addEventListener('click', closeEditor);
  $('editor-delete').addEventListener('click', async () => {
    if (editing && (await removeNote(editing))) closeEditor();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      id: draft.id,
      text: draft.text,
      color: draft.color,
      type: draft.type
    };
    if (draft.type === 'question') {
      payload.question = draft.mode === 'choice'
        ? { mode: 'choice', options: draft.options, correctIndex: draft.correctIndex }
        : { mode: 'input', answers: draft.answers };
    }
    const result = await api.saveNote(payload);
    if (result.error) {
      $('editor-error').textContent = t(result.error);
      return;
    }
    closeEditor();
    await refreshNotes();
  });

  editor.addEventListener('cancel', () => {
    editing = null;
    draft = null;
  });

  $('new-note').addEventListener('click', () => openEditor(null));
  $('empty-new').addEventListener('click', () => openEditor(null));

  // ---------- Settings ----------

  async function loadSettings() {
    const s = await api.getSettings();
    $('s-min').value = Math.max(1, Math.round(s.minMinutes));
    $('s-max').value = Math.max(1, Math.round(s.maxMinutes));
    $('s-reminder').value = s.reminderSeconds;
    $('s-login').checked = s.openAtLogin;
    $('data-path').textContent = s.dataPath;
    $('settings-error').textContent = '';
  }

  $('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const min = Number($('s-min').value);
    const max = Number($('s-max').value);
    const reminder = Number($('s-reminder').value);
    if (!(min >= 1) || !(max >= min) || max > 1440) {
      $('settings-error').textContent = t('settingsInvalid');
      return;
    }
    $('settings-error').textContent = '';
    await api.saveSettings({
      minMinutes: Math.round(min),
      maxMinutes: Math.round(max),
      reminderSeconds: Math.min(600, Math.max(5, Math.round(reminder) || 30)),
      openAtLogin: $('s-login').checked
    });
    await loadSettings();
    toast(t('settingsSaved'));
  });

  api.onNotesChanged(refreshNotes);
  api.onSettingsChanged(() => {
    if (!$('view-settings').hidden) loadSettings();
  });

  buildSwatches();
  await refreshNotes();
})();
