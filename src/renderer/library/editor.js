// Card editor: a sheet with the text on the left and properties plus a live
// preview of the pop-up on the right. Fields follow the chosen card type.

import { el, icon, iconButton, segmented, toggle } from '../shared/dom.js';
import { buildPopupCard, fitPopup } from '../shared/popup-card.js';
import { RichText } from '../shared/card-text.js';
import { confirmDialog, toast } from '../shared/feedback.js';
import { folderSelect } from './detail.js';
import { createRichEditor } from './rich-editor.js';
import { LABELS, labelName } from './toolbar.js';
import { SCOPES } from './query.js';

const MAX_OPTIONS = 6;
const MIN_OPTIONS = 2;

export function createEditor(app) {
  const { api, t, state } = app;
  let draft = null;
  let original = '';

  // ---------- Form ----------

  const heading = el('h1', { id: 'editor-title' });
  const type = segmented([
    { value: 'reminder', label: t('typeReminder'), icon: 'reminder' },
    { value: 'question', label: t('typeQuestion'), icon: 'question' }
  ], 'reminder', (value) => { draft.type = value; sync(); }, { label: t('type') });
  type.id = 'editor-type';
  const cancel = el('button', { type: 'button', className: 'btn', id: 'editor-cancel', textContent: t('cancel') });
  const save = el('button', { type: 'submit', className: 'btn primary', id: 'editor-save', title: `${t('save')} (⌘↩)`, textContent: t('save') });

  const title = el('input', { type: 'text', id: 'editor-topic', className: 'editor-topic', maxLength: 120, autocomplete: 'off', placeholder: t('topicPlaceholder'), 'aria-label': t('topic') });
  const text = el('div', { className: 'editor-text rich', id: 'editor-text', 'aria-label': t('content') });
  const formatting = el('div', { className: 'formatting', role: 'toolbar', 'aria-label': t('formatting') });

  const mode = segmented([
    { value: 'choice', label: t('modeChoice') },
    { value: 'input', label: t('modeInput') }
  ], 'choice', (value) => { draft.mode = value; sync(); }, { label: t('answerForm') });
  mode.id = 'editor-mode';
  const options = el('div', { className: 'editor-options', id: 'editor-options' });
  const addOption = el('button', { type: 'button', className: 'btn quiet', id: 'add-option' }, [icon('plus', 14), el('span', { textContent: t('addOption') })]);
  const choiceFields = el('div', { className: 'editor-choice' }, [options, addOption]);
  const accepted = el('textarea', { id: 'editor-answers', className: 'textarea', rows: 3, maxLength: 2000, placeholder: t('acceptedPlaceholder'), 'aria-label': t('acceptedAnswers') });
  const inputFields = el('div', { className: 'editor-accepted' }, [accepted, el('p', { className: 'hint', textContent: t('acceptedHint') })]);
  const answerFields = el('section', { className: 'editor-answer' }, [
    el('div', { className: 'editor-answer-head' }, [el('h2', { textContent: t('answer') }), mode]),
    choiceFields,
    inputFields
  ]);

  const folderSlot = el('div');
  const active = toggle(true, t('activeCard'), (value) => { draft.active = value; }, { id: 'editor-active' });
  const labels = el('div', { className: 'editor-labels', role: 'radiogroup', 'aria-label': t('label'), id: 'editor-labels' }, LABELS.map((label) => el('button', {
    type: 'button',
    role: 'radio',
    className: `label-choice label-choice-${label}`,
    title: labelName(t, label),
    'aria-label': labelName(t, label),
    dataset: { label },
    on: { click: () => { draft.color = label; sync(); } }
  }, el('span', { className: `label-dot label-${label}` }))));

  const preview = el('div', { className: 'preview-canvas', id: 'preview', inert: true });
  const error = el('p', { className: 'editor-error', role: 'alert', id: 'editor-error' });

  const property = (label, control) => el('div', { className: 'property' }, [el('span', { className: 'property-label', textContent: label }), control]);
  const form = el('form', { method: 'dialog', noValidate: true }, [
    el('header', { className: 'editor-header' }, [heading, type, el('div', { className: 'editor-buttons' }, [cancel, save])]),
    el('div', { className: 'editor-columns' }, [
      el('div', { className: 'editor-main' }, [
        title,
        formatting,
        text,
        answerFields,
        error
      ]),
      el('aside', { className: 'editor-side' }, [
        el('section', { className: 'properties' }, [
          property(t('folder'), folderSlot),
          property(t('label'), labels),
          property(t('activeCard'), active)
        ]),
        el('section', { className: 'editor-preview' }, [
          el('h2', { textContent: t('preview') }),
          preview
        ])
      ])
    ])
  ]);
  const dialog = el('dialog', { className: 'editor', id: 'editor', 'aria-labelledby': 'editor-title' }, form);
  document.body.append(dialog);

  // ---------- Formatting ----------

  const rich = createRichEditor(text, {
    onChange: (runs) => {
      if (!draft) return;
      draft.content = runs;
      schedulePreview();
    },
    onSelectionStyle: (style) => {
      for (const tool of formatting.querySelectorAll('[data-format="bold"], [data-format="highlight"]')) {
        const on = tool.dataset.format === 'bold' ? Boolean(style && style.b) : Boolean(style && style.hl === tool.dataset.color);
        tool.setAttribute('aria-pressed', String(on));
      }
    }
  });
  text.dataset.placeholder = t('contentPlaceholder');

  function tool(content, label, format, color) {
    return el('button', {
      type: 'button',
      className: 'icon-btn',
      title: label,
      'aria-label': label,
      dataset: { format: format.id || format.type, color: color || '' },
      on: {
        mousedown: (e) => e.preventDefault(), // keeps the text selection
        click: () => rich.format(format)
      }
    }, content);
  }
  const separator = () => el('span', { className: 'formatting-separator' });
  formatting.append(
    tool(icon('bold', 16), `${t('bold')} (⌘B)`, { type: 'bold' }),
    separator(),
    ...RichText.HIGHLIGHTS.map((color) => tool(
      el('span', { className: `marker rt-hl-${color}`, textContent: 'A' }),
      `${t('highlight', { color: labelName(t, color).toLowerCase() })} (⌘⇧H)`,
      { type: 'highlight', color },
      color
    )),
    separator(),
    tool(icon('smaller', 17), `${t('smaller')} (⌘−)`, { type: 'size', delta: -1, id: 'smaller' }),
    tool(icon('bigger', 17), `${t('bigger')} (⌘=)`, { type: 'size', delta: 1, id: 'bigger' }),
    separator(),
    tool(icon('clear', 16), t('clearFormatting'), { type: 'clear' }),
    el('span', { className: 'formatting-hint', textContent: t('listHint') })
  );

  // ---------- Draft ----------

  function newDraft() {
    const scope = state.folders.get(state.scope);
    return {
      title: '',
      content: [],
      color: 'none',
      type: 'reminder',
      folderId: scope && state.scope !== SCOPES.UNFILED ? scope.id : null,
      active: true,
      mode: 'choice',
      options: ['', '', ''],
      correctIndex: 0,
      answers: ''
    };
  }

  function draftFrom(card) {
    const next = {
      ...newDraft(),
      id: card.id,
      title: card.title || '',
      content: structuredClone(card.content),
      color: card.color,
      type: card.type,
      folderId: card.folderId || null,
      active: card.active !== false
    };
    if (card.question) {
      next.mode = card.question.mode;
      if (next.mode === 'choice') Object.assign(next, { options: [...card.question.options], correctIndex: card.question.correctIndex });
      else next.answers = card.question.answers.join('\n');
    }
    return next;
  }

  function payload() {
    const { mode: form_, options: list, correctIndex, answers, ...card } = draft;
    if (card.type === 'question') {
      card.question = form_ === 'choice' ? { mode: form_, options: list, correctIndex } : { mode: form_, answers };
    }
    return card;
  }

  const isChanged = () => JSON.stringify(payload()) !== original;

  // ---------- Keeping the form in step with the draft ----------

  function renderOptions() {
    options.replaceChildren(...draft.options.map((value, index) => {
      const correct = el('input', {
        type: 'radio',
        name: 'correct',
        className: 'radio',
        checked: index === draft.correctIndex,
        title: t('markCorrect'),
        'aria-label': `${t('markCorrect')}: ${t('option', { n: index + 1 })}`,
        on: { change: () => { draft.correctIndex = index; markCorrect(); schedulePreview(); } }
      });
      const input = el('input', {
        type: 'text',
        className: 'input',
        value,
        maxLength: 300,
        placeholder: t('option', { n: index + 1 }),
        on: {
          input: () => { draft.options[index] = input.value; schedulePreview(); },
          keydown: (e) => {
            // Return moves on to the next option instead of saving.
            if (e.key !== 'Enter' || e.metaKey) return;
            e.preventDefault();
            const fields = [...options.querySelectorAll('.input')];
            if (fields[index + 1]) fields[index + 1].focus();
            else if (input.value.trim()) addOption.click();
          }
        }
      });
      const remove = iconButton('close', t('removeOption'), {
        className: 'small',
        disabled: draft.options.length <= MIN_OPTIONS,
        on: {
          click: () => {
            draft.options.splice(index, 1);
            if (draft.correctIndex >= index && draft.correctIndex > 0) draft.correctIndex -= 1;
            renderOptions();
            schedulePreview();
            // Keep the focus in the list, so shortcuts keep working.
            const fields = options.querySelectorAll('.input');
            fields[Math.min(index, fields.length - 1)].focus();
          }
        }
      });
      return el('div', { className: 'option-row' }, [correct, input, remove]);
    }));
    markCorrect();
    addOption.hidden = draft.options.length >= MAX_OPTIONS;
  }

  function markCorrect() {
    [...options.children].forEach((row, index) => row.classList.toggle('is-correct', index === draft.correctIndex));
  }

  function sync() {
    type.setValue(draft.type);
    mode.setValue(draft.mode);
    const isQuestion = draft.type === 'question';
    answerFields.hidden = !isQuestion;
    choiceFields.hidden = draft.mode !== 'choice';
    inputFields.hidden = draft.mode !== 'input';
    text.dataset.placeholder = t(isQuestion ? 'questionPlaceholder' : 'contentPlaceholder');
    for (const choice of labels.children) {
      const checked = choice.dataset.label === draft.color;
      choice.setAttribute('aria-checked', String(checked));
    }
    renderOptions();
    schedulePreview();
  }

  // ---------- Preview ----------

  let frame = 0;
  function schedulePreview() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(renderPreview);
  }

  function renderPreview() {
    if (!draft) return;
    const hasText = RichText.runsToText(draft.content).trim().length > 0;
    const root = state.folders.root(draft.folderId); // pop-ups show the top-level folder
    const filled = draft.options.filter((option) => option.trim());
    const popup = buildPopupCard({
      type: draft.type,
      title: draft.title,
      content: hasText ? draft.content : RichText.runsFromText(t(draft.type === 'question' ? 'questionPlaceholder' : 'contentPlaceholder')),
      color: draft.color,
      folderName: root ? root.name : '',
      question: {
        mode: draft.mode,
        options: (filled.length ? filled : [t('option', { n: 1 }), t('option', { n: 2 })]).map((option, index) => ({ text: option, index }))
      }
    }, t);
    popup.root.classList.toggle('is-placeholder', !hasText);
    const frame_ = el('div', { className: 'preview-frame' }, popup.root);
    preview.replaceChildren(frame_);
    // The same sizing as the real pop-up, scaled down only when it has to be.
    const { width, height } = fitPopup(popup);
    const scale = Math.min(1, (preview.clientWidth - 32) / width);
    frame_.style.width = `${width}px`;
    frame_.style.setProperty('--scale', scale);
    preview.style.height = `${Math.ceil(height * scale) + 40}px`;
  }

  new ResizeObserver(() => { if (draft) schedulePreview(); }).observe(dialog);

  // ---------- Opening, saving and closing ----------

  function open(card) {
    draft = card ? draftFrom(card) : newDraft();
    original = JSON.stringify(payload());
    heading.textContent = t(card ? 'editCard' : 'newCard');
    title.value = draft.title;
    accepted.value = draft.answers;
    active.checked = draft.active;
    error.textContent = '';
    folderSlot.replaceChildren(folderSelect(app, draft.folderId, (id) => { draft.folderId = id; schedulePreview(); }, { id: 'editor-folder', 'aria-label': t('folder') }));
    dialog.showModal();
    rich.setRuns(draft.content);
    sync();
    form.querySelector('.editor-main').scrollTop = 0;
    if (card) rich.focus();
    else title.focus();
  }

  function close() {
    draft = null;
    dialog.close();
  }

  /** Closes the editor, after asking when there are unsaved changes. */
  async function requestClose() {
    if (!draft) return true;
    if (isChanged()) {
      const discard = await confirmDialog({
        title: t('discardTitle'),
        message: t('discardText'),
        confirmLabel: t('discard'),
        cancelLabel: t('keepEditing'),
        danger: true
      });
      if (!discard) return false;
    }
    close();
    return true;
  }

  async function submit() {
    const isNew = !draft.id;
    const result = await api.saveCard(payload());
    if (result.error) {
      error.textContent = t(result.error);
      const field = { errTextRequired: text, errOptions: options.querySelector('.input'), errAnswer: accepted }[result.error];
      if (field) field.focus();
      error.scrollIntoView({ block: 'nearest' });
      return;
    }
    close();
    state.selectedId = result.card.id;
    await app.reload();
    toast(t(isNew ? 'toastCreated' : 'toastSaved'));
  }

  title.addEventListener('input', () => { draft.title = title.value; schedulePreview(); });
  title.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.metaKey) return;
    e.preventDefault();
    rich.focus();
  });
  accepted.addEventListener('input', () => { draft.answers = accepted.value; });
  addOption.addEventListener('click', () => {
    if (draft.options.length >= MAX_OPTIONS) return;
    draft.options.push('');
    renderOptions();
    [...options.querySelectorAll('.input')].at(-1).focus();
  });
  cancel.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', (e) => { // Escape
    e.preventDefault();
    requestClose();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.metaKey || !draft || document.querySelector('.confirm[open]')) return;
    e.preventDefault();
    submit();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });

  return { open, requestClose, isOpen: () => dialog.open, hasChanges: () => Boolean(draft) && isChanged() };
}
