'use strict';

// Manager window: folders, post-its (create, edit, pause, delete) and settings.

(async function main() {
  const api = window.procrastinote;
  const RT = window.RichText;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['yellow', 'pink', 'blue', 'green', 'orange'];
  const MAX_OPTIONS = 6;
  const ALL = 'all';
  const UNFILED = 'unfiled';

  const strings = await api.getStrings();
  const t = (key, values = {}) =>
    String(strings[key] || key).replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));

  document.documentElement.lang = strings.lang;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });

  let notes = [];
  let folders = [];
  let unfiledActive = true;
  let group = ALL; // selected sidebar entry: 'all', 'unfiled' or a folder id
  let renamingId = null;
  let editing = null;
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

  const folderById = (id) => folders.find((f) => f.id === id) || null;
  const groupActive = (folderId) => {
    const f = folderId ? folderById(folderId) : null;
    return f ? f.active : unfiledActive;
  };
  const isEligible = (note) => note.active !== false && groupActive(note.folderId);

  function notesInGroup(g = group) {
    if (g === ALL) return notes;
    if (g === UNFILED) return notes.filter((n) => !n.folderId || !folderById(n.folderId));
    return notes.filter((n) => n.folderId === g);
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

  // ---------- Sidebar ----------

  function makeDropTarget(node, folderId) {
    node.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes('application/x-procrastinote-note')) return;
      e.preventDefault();
      node.classList.add('drop-target');
    });
    node.addEventListener('dragleave', () => node.classList.remove('drop-target'));
    node.addEventListener('drop', async (e) => {
      e.preventDefault();
      node.classList.remove('drop-target');
      const id = e.dataTransfer.getData('application/x-procrastinote-note');
      if (id) {
        await api.moveNote(id, folderId);
        await refresh();
      }
    });
  }

  function groupSwitch(id, active) {
    const sw = el('input', { type: 'checkbox', className: 'switch mini', checked: active });
    sw.title = active ? t('groupActive') : t('groupPaused');
    sw.setAttribute('aria-label', t('groupActive'));
    sw.addEventListener('click', (e) => e.stopPropagation());
    sw.addEventListener('change', async () => {
      await api.setFolderActive(id, sw.checked);
      await refresh();
    });
    return sw;
  }

  /** Sidebar row: a focusable element that can also hold a switch. */
  function navRow(props, children) {
    const row = el('div', { ...props, tabIndex: 0 }, children);
    row.setAttribute('role', 'button');
    row.addEventListener('keydown', (e) => {
      if (e.target === row && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        row.click();
      }
    });
    return row;
  }

  function renderSidebar() {
    const allBtn = document.querySelector('.nav-item[data-group="all"]');
    allBtn.classList.toggle('selected', group === ALL);
    $('count-all').textContent = String(notes.length);

    const list = $('folder-list');
    list.replaceChildren();

    for (const folder of folders) {
      const count = notes.filter((n) => n.folderId === folder.id).length;
      let main;
      if (renamingId === folder.id) {
        main = el('input', { type: 'text', className: 'rename-input', value: folder.name, maxLength: 60 });
        let done = false;
        const finish = async (save) => {
          if (done) return;
          done = true;
          renamingId = null;
          const name = main.value.trim();
          if (save && name && name !== folder.name) await api.saveFolder({ ...folder, name });
          await refresh();
        };
        main.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        main.addEventListener('blur', () => finish(true));
        requestAnimationFrame(() => { main.focus(); main.select(); });
      } else {
        main = navRow({
          className: `nav-item${group === folder.id ? ' selected' : ''}${folder.active ? '' : ' paused'}`,
          dataset: { group: folder.id }
        }, [
          el('span', { className: 'nav-name', textContent: folder.name, title: folder.name }),
          el('span', { className: 'nav-count', textContent: String(count) }),
          groupSwitch(folder.id, folder.active)
        ]);
        main.addEventListener('click', () => selectGroup(folder.id));
        main.addEventListener('dblclick', () => startRename(folder.id));
        makeDropTarget(main, folder.id);
      }
      const more = el('button', { type: 'button', className: 'icon-btn more', textContent: '⋯', title: t('renameFolder') });
      more.setAttribute('aria-haspopup', 'menu');
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        openFolderMenu(folder, more);
      });
      list.append(el('div', { className: 'folder-row' }, [main, more]));
    }

    // "No folder" only makes sense once folders exist.
    if (folders.length) {
      const count = notesInGroup(UNFILED).length;
      const unfiled = navRow({
        className: `nav-item${group === UNFILED ? ' selected' : ''}${unfiledActive ? '' : ' paused'}`,
        dataset: { group: UNFILED }
      }, [
        el('span', { className: 'nav-name', textContent: t('noFolder') }),
        el('span', { className: 'nav-count', textContent: String(count) }),
        groupSwitch(UNFILED, unfiledActive)
      ]);
      unfiled.addEventListener('click', () => selectGroup(UNFILED));
      makeDropTarget(unfiled, null);
      list.append(el('div', { className: 'folder-row' }, [unfiled, el('span', { className: 'icon-btn more', ariaHidden: 'true' })]));
    }
  }

  function selectGroup(next) {
    group = next;
    renderSidebar();
    renderBoard();
  }

  function startRename(id) {
    renamingId = id;
    renderSidebar();
  }

  document.querySelector('.nav-item[data-group="all"]').addEventListener('click', () => selectGroup(ALL));

  $('add-folder').title = t('newFolder');
  $('add-folder').addEventListener('click', async () => {
    const result = await api.saveFolder({ name: t('newFolderName') });
    if (result.folder) {
      group = result.folder.id;
      renamingId = result.folder.id;
      await refresh();
    }
  });

  // Folder context menu
  const menu = $('folder-menu');
  let menuFolder = null;
  let menuButton = null;

  function openFolderMenu(folder, button) {
    menuFolder = folder;
    menuButton = button;
    button.setAttribute('aria-expanded', 'true');
    const rect = button.getBoundingClientRect();
    menu.hidden = false;
    menu.style.left = `${Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)}px`;
    menu.style.top = `${rect.bottom + 4}px`;
    menu.querySelector('button').focus();
  }

  function closeMenu() {
    menu.hidden = true;
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    menuButton = null;
  }

  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) closeMenu();
  });

  menu.addEventListener('click', async (e) => {
    const action = e.target.closest('button') && e.target.closest('button').dataset.menu;
    const folder = menuFolder;
    closeMenu();
    if (!folder || !action) return;
    if (action === 'rename') startRename(folder.id);
    if (action === 'solo') {
      await api.soloFolder(folder.id);
      await refresh();
    }
    if (action === 'delete') {
      if (!window.confirm(t('confirmDeleteFolder', { name: folder.name }))) return;
      await api.deleteFolder(folder.id);
      if (group === folder.id) group = ALL;
      await refresh();
    }
  });

  // ---------- Board ----------

  function statsLine(note) {
    const s = note.stats || { shown: 0, correct: 0, wrong: 0 };
    const parts = [t('statsShown', { n: s.shown })];
    const attempts = s.correct + s.wrong;
    if (note.type === 'question' && attempts > 0) parts.push(t('statsCorrect', { c: s.correct, t: attempts }));
    return parts.join(' · ');
  }

  function groupTitle(g) {
    if (g === ALL) return t('allNotes');
    if (g === UNFILED) return t('noFolder');
    const f = folderById(g);
    return f ? f.name : t('allNotes');
  }

  function renderBoard() {
    const board = $('board');
    board.replaceChildren();
    const visible = notesInGroup();
    const activeCount = visible.filter(isEligible).length;

    $('board-title').textContent = groupTitle(group);
    $('board-sub').textContent = visible.length ? t('boardCount', { active: activeCount, total: visible.length }) : '';
    $('board-head').hidden = notes.length === 0;
    $('activate-all').hidden = visible.length === 0 || visible.every((n) => n.active !== false);
    $('pause-all').hidden = visible.length === 0 || visible.every((n) => n.active === false);

    $('empty').hidden = visible.length > 0;
    $('empty-title').textContent = notes.length === 0 ? t('emptyTitle') : groupTitle(group);
    $('empty-text').textContent = notes.length === 0 ? t('emptyText') : t('emptyFolder');
    $('empty').querySelector('.empty-note').hidden = notes.length > 0;

    const sorted = [...visible].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    for (const note of sorted) board.append(renderCard(note));
  }

  function renderCard(note) {
    const paused = note.active === false;
    const folderPaused = !paused && !groupActive(note.folderId);
    const showBtn = el('button', { type: 'button', textContent: t('showNow') });
    const toggleBtn = el('button', { type: 'button', textContent: paused ? t('activateNote') : t('pauseNote') });
    const editBtn = el('button', { type: 'button', textContent: t('edit') });
    const delBtn = el('button', { type: 'button', className: 'danger', textContent: t('delete') });

    const text = el('div', { className: 'paper-text' });
    window.PostitFace.fill(text, note);
    const folder = note.folderId ? folderById(note.folderId) : null;
    const typeLabel = note.type === 'question' ? t('typeQuestion') : t('typeReminder');

    const card = el('div', {
      className: `postit card color-${note.color}${paused || folderPaused ? ' is-paused' : ''}`,
      tabIndex: 0,
      role: 'button',
      draggable: true,
      dataset: { id: note.id }
    }, [
      el('div', { className: 'paper' }, [
        el('span', { className: 'paper-badge', textContent: group === ALL && folder ? `${typeLabel} · ${folder.name}` : typeLabel }),
        text,
        el('div', { className: 'card-meta', textContent: statsLine(note) })
      ]),
      el('div', { className: 'paper-curl' }),
      paused || folderPaused ? el('span', { className: 'state-badge', textContent: paused ? t('pausedBadge') : t('folderPausedBadge') }) : null,
      el('div', { className: 'card-tools' }, [showBtn, toggleBtn, editBtn, delBtn])
    ]);
    card.style.setProperty('--rot', `${hashRotation(note.id)}deg`);
    card.setAttribute('aria-label', (note.title || note.text).slice(0, 80));

    card.addEventListener('click', () => openEditor(note));
    card.addEventListener('keydown', (e) => {
      if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openEditor(note);
      }
    });
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/x-procrastinote-note', note.id);
      e.dataTransfer.effectAllowed = 'move';
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    showBtn.addEventListener('click', (e) => { e.stopPropagation(); api.showNote(note.id); });
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await api.setNotesActive([note.id], paused);
      await refresh();
    });
    editBtn.addEventListener('click', (e) => { e.stopPropagation(); openEditor(note); });
    delBtn.addEventListener('click', (e) => { e.stopPropagation(); removeNote(note); });
    return card;
  }

  $('activate-all').addEventListener('click', async () => {
    await api.setNotesActive(notesInGroup().map((n) => n.id), true);
    await refresh();
  });
  $('pause-all').addEventListener('click', async () => {
    await api.setNotesActive(notesInGroup().map((n) => n.id), false);
    await refresh();
  });

  async function refresh() {
    const data = await api.getData();
    notes = data.notes;
    folders = data.folders;
    unfiledActive = data.unfiledActive;
    if (group !== ALL && group !== UNFILED && !folderById(group)) group = ALL;
    renderSidebar();
    renderBoard();
  }

  async function removeNote(note) {
    if (!window.confirm(t('confirmDelete'))) return false;
    await api.deleteNote(note.id);
    await refresh();
    return true;
  }

  // ---------- Editor ----------

  const editor = $('editor');
  const form = $('editor-form');
  const richText = $('f-text');
  richText.dataset.placeholder = t('textPlaceholder');
  $('f-title').placeholder = t('fieldTitlePlaceholder');

  const toolbar = $('toolbar');
  const hlNames = { yellow: t('hlYellow'), green: t('hlGreen'), pink: t('hlPink'), blue: t('hlBlue') };
  toolbar.querySelectorAll('.tool').forEach((btn) => {
    const action = btn.dataset.action;
    const title = {
      bold: t('fmtBold'),
      highlight: t('fmtHighlight', { color: hlNames[btn.dataset.color] }),
      bigger: t('fmtBigger'),
      smaller: t('fmtSmaller'),
      clear: t('fmtClear')
    }[action];
    btn.title = title;
    btn.setAttribute('aria-label', title);
    // Keep the text selection when a toolbar button is pressed.
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      if (action === 'bold') richEditor.format({ type: 'bold' });
      if (action === 'highlight') richEditor.format({ type: 'highlight', color: btn.dataset.color });
      if (action === 'bigger') richEditor.format({ type: 'size', delta: 1 });
      if (action === 'smaller') richEditor.format({ type: 'size', delta: -1 });
      if (action === 'clear') richEditor.format({ type: 'clear' });
    });
  });

  const richEditor = window.RichEditor.create(richText, {
    onChange: (runs) => {
      if (!draft) return;
      draft.content = runs;
      schedulePreview();
    },
    onSelectionStyle: (style) => {
      toolbar.querySelector('[data-action="bold"]').classList.toggle('active', Boolean(style && style.b));
      toolbar.querySelectorAll('[data-action="highlight"]').forEach((b) => {
        b.classList.toggle('active', Boolean(style && style.hl === b.dataset.color));
      });
    }
  });

  function newDraft() {
    return {
      title: '',
      content: [],
      color: 'yellow',
      type: 'reminder',
      folderId: group !== ALL && group !== UNFILED ? group : null,
      active: true,
      mode: 'choice',
      options: ['', '', ''],
      correctIndex: 0,
      answers: ''
    };
  }

  function draftFromNote(note) {
    const d = newDraft();
    d.id = note.id;
    d.title = note.title || '';
    d.content = structuredClone(note.content || RT.runsFromText(note.text));
    d.color = note.color;
    d.type = note.type;
    d.folderId = note.folderId || null;
    d.active = note.active !== false;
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

  function buildFolderSelect() {
    const select = $('f-folder');
    select.replaceChildren(el('option', { value: '', textContent: t('noFolder') }));
    for (const f of folders) select.append(el('option', { value: f.id, textContent: f.name }));
    select.value = draft && draft.folderId ? draft.folderId : '';
  }

  function renderOptions() {
    const wrap = $('f-options');
    wrap.replaceChildren();
    draft.options.forEach((value, index) => {
      const radio = el('input', { type: 'radio', name: 'correct', checked: index === draft.correctIndex });
      radio.setAttribute('aria-label', `${t('optionPlaceholder', { n: index + 1 })} ✓`);
      radio.addEventListener('change', () => {
        draft.correctIndex = index;
        schedulePreview();
      });
      const input = el('input', {
        type: 'text',
        value,
        maxLength: 300,
        placeholder: t('optionPlaceholder', { n: index + 1 })
      });
      input.addEventListener('input', () => {
        draft.options[index] = input.value;
        schedulePreview();
      });
      const remove = el('button', { type: 'button', className: 'remove', textContent: '×', title: t('delete') });
      remove.hidden = draft.options.length <= 2;
      remove.addEventListener('click', () => {
        draft.options.splice(index, 1);
        if (draft.correctIndex >= index && draft.correctIndex > 0) draft.correctIndex -= 1;
        renderOptions();
        schedulePreview();
      });
      wrap.append(el('div', { className: 'option-row' }, [radio, input, remove]));
    });
    $('add-option').hidden = draft.options.length >= MAX_OPTIONS;
  }

  function syncForm() {
    document.querySelectorAll('#f-colors .swatch').forEach((s) => {
      s.setAttribute('aria-checked', String(s.dataset.color === draft.color));
    });
    form.elements.type.value = draft.type;
    form.elements.mode.value = draft.mode;
    $('f-answers').value = draft.answers;
    $('f-active').checked = draft.active;

    const isQuestion = draft.type === 'question';
    $('question-fields').hidden = !isQuestion;
    $('choice-fields').hidden = draft.mode !== 'choice';
    $('input-fields').hidden = draft.mode !== 'input';
    $('text-label').textContent = isQuestion ? t('fieldQuestion') : t('fieldText');
    $('type-hint').textContent = isQuestion ? t('typeQuestionHint') : t('typeReminderHint');
    renderOptions();
    schedulePreview();
  }

  let previewFrame = 0;
  function schedulePreview() {
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(updatePreview);
  }

  function updatePreview() {
    if (!draft) return;
    const preview = $('preview');
    COLORS.forEach((c) => preview.classList.remove(`color-${c}`));
    preview.classList.add(`color-${draft.color}`);
    const folder = draft.folderId ? folderById(draft.folderId) : null;
    const typeLabel = draft.type === 'question' ? t('typeQuestion') : t('typeReminder');
    $('preview-badge').textContent = folder ? `${typeLabel} · ${folder.name}` : typeLabel;

    const text = $('preview-text');
    const hasText = RT.runsToText(draft.content).trim().length > 0;
    window.PostitFace.fill(text, {
      title: draft.title.trim(),
      content: hasText ? draft.content : RT.runsFromText(`${draft.type === 'question' ? t('fieldQuestion') : t('fieldText')}…`)
    });
    text.style.opacity = hasText || draft.title.trim() ? '1' : '0.45';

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

    // Same sizing as the real pop-up, scaled down to fit the preview pane.
    const scaleBox = $('preview-scale');
    scaleBox.style.transform = '';
    const { size } = window.PostitFace.fit(preview, $('preview-paper'), text, { maxHeight: Math.max(window.screen.availHeight - 160, 400) });
    const available = $('preview-frame').clientWidth - 24;
    const scale = Math.min(1, available / size);
    scaleBox.style.transform = `scale(${scale})`;
    scaleBox.style.height = `${preview.offsetHeight * scale + 20}px`;
    scaleBox.style.width = `${size}px`;
  }

  new ResizeObserver(() => { if (draft) schedulePreview(); }).observe($('preview-frame'));

  function openEditor(note) {
    editing = note || null;
    draft = note ? draftFromNote(note) : newDraft();
    $('editor-title').textContent = note ? t('editNote') : t('createNote');
    $('editor-delete').hidden = !note;
    $('editor-error').textContent = '';
    $('f-title').value = draft.title;
    buildFolderSelect();
    richEditor.setRuns(draft.content);
    syncForm();
    editor.showModal();
    richEditor.focus();
  }

  function closeEditor() {
    editor.close();
    editing = null;
    draft = null;
  }

  $('f-title').addEventListener('input', (e) => {
    draft.title = e.target.value;
    schedulePreview();
  });
  $('f-folder').addEventListener('change', (e) => {
    draft.folderId = e.target.value || null;
    schedulePreview();
  });
  $('f-active').addEventListener('change', (e) => {
    draft.active = e.target.checked;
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
      title: draft.title,
      content: draft.content,
      color: draft.color,
      type: draft.type,
      folderId: draft.folderId,
      active: draft.active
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
    await refresh();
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

  api.onDataChanged(refresh);
  api.onSettingsChanged(() => {
    if (!$('view-settings').hidden) loadSettings();
  });

  buildSwatches();
  await refresh();
})();
