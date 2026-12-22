// Detail panel: everything about the selected card, with its actions.

import { el, icon, iconButton, toggle } from '../shared/dom.js';
import { renderBody, renderHeading, splitCard } from '../shared/card-text.js';
import { accuracy, statusOf } from './query.js';
import { typeName } from './collection.js';
import { labelName } from './toolbar.js';

/** Folder choice as a select, with subfolders under their parent. */
export function folderSelect(app, value, onChange, props = {}) {
  const { t, state } = app;
  const select = el('select', { className: 'select', ...props, on: { change: () => onChange(select.value || null) } }, [
    el('option', { value: '', textContent: t('noFolder') }),
    ...state.folders.roots.flatMap((root) => [root, ...state.folders.children(root.id)])
      .map((folder) => el('option', { value: folder.id, textContent: state.folders.path(folder.id) }))
  ]);
  select.value = state.folders.get(value) ? value : '';
  return select;
}

export function createDetail(app, root) {
  const { t, state, preferences } = app;
  let shownId = null;
  root.setAttribute('aria-label', t('details'));

  const property = (label, control) => el('div', { className: 'property' }, [
    el('span', { className: 'property-label', textContent: label }), control
  ]);
  const date = (value) => new Date(value).toLocaleDateString(state.status.locale, { day: 'numeric', month: 'short', year: 'numeric' });

  function answers(card) {
    const { mode, options, correctIndex, answers: accepted } = card.question;
    const rows = mode === 'choice'
      ? options.map((text, index) => ({ text, correct: index === correctIndex }))
      : accepted.map((text) => ({ text, correct: true }));
    return el('section', { className: 'detail-section' }, [
      el('h3', { textContent: t(mode === 'choice' ? 'options' : 'acceptedAnswers') }),
      el('ul', { className: 'detail-answers' }, rows.map(({ text, correct }) => el('li', { className: correct ? 'is-correct' : '' }, [
        el('span', { className: 'answer-state', title: correct ? t('correctAnswer') : undefined }, correct ? icon('check', 14) : null),
        el('span', { textContent: text })
      ])))
    ]);
  }

  function statistics(card) {
    const share = accuracy(card.stats);
    const figure = (value, label) => el('div', { className: 'figure' }, [
      el('strong', { textContent: value }), el('span', { textContent: label })
    ]);
    return el('section', { className: 'detail-section' }, [
      el('h3', { textContent: t('performance') }),
      el('div', { className: 'figures' }, [
        figure(String(card.stats.shown), t('timesShown')),
        ...(card.type === 'question' ? [
          figure(String(card.stats.correct), t('correctAnswers')),
          figure(String(card.stats.wrong), t('wrongAnswers'))
        ] : [])
      ]),
      share === null ? null : el('div', { className: 'accuracy' }, [
        el('div', { className: 'accuracy-bar', role: 'img', 'aria-label': t('accuracy', { p: Math.round(share * 100) }) },
          el('span', { style: { '--share': `${Math.round(share * 100)}%` } })),
        el('span', { textContent: t('accuracy', { p: Math.round(share * 100) }) })
      ])
    ]);
  }

  function renderCard(card) {
    const { heading, body } = splitCard(card);
    const active = card.active !== false;
    const button = (id, iconName, label, onClick, className = '') => el('button', {
      type: 'button', className: `btn ${className}`.trim(), dataset: { action: id }, on: { click: onClick }
    }, [icon(iconName, 14), el('span', { textContent: label })]);

    return [
      el('div', { className: 'detail-scroll' }, [
        heading ? renderHeading(heading, el('h2', { className: 'detail-title' })) : null,
        renderBody(body, el('div', { className: `detail-body rich${heading ? '' : ' lead'}`, id: 'detail-body' })),
        card.type === 'question' ? answers(card) : null,
        el('section', { className: 'detail-section properties' }, [
          property(t('folder'), folderSelect(app, card.folderId, (folderId) => app.moveCard(card.id, folderId), { id: 'detail-folder', 'aria-label': t('moveTo') })),
          property(t('popups'), el('label', { className: 'property-switch' }, [
            el('span', { textContent: t({ active: 'statusActive', paused: 'statusPausedCard', 'folder-paused': 'statusFolderPaused' }[statusOf(card)]) }),
            toggle(active, t('activeCard'), (next) => app.setCardsActive([card.id], next), { id: 'detail-active' })
          ])),
          property(t('label'), el('span', { className: 'property-value' }, [
            card.color !== 'none' ? el('span', { className: `label-dot label-${card.color}` }) : null,
            el('span', { textContent: labelName(t, card.color) })
          ])),
          property(t('sortCreated'), el('span', { className: 'property-value', textContent: date(card.createdAt) })),
          property(t('sortUpdated'), el('span', { className: 'property-value', textContent: date(card.updatedAt) }))
        ]),
        statistics(card)
      ]),
      el('footer', { className: 'detail-actions' }, [
        button('show', 'recall', t('showNow'), () => app.showCard(card.id)),
        button('edit', 'edit', t('edit'), () => app.editCard(card.id), 'primary'),
        iconButton('trash', t('delete'), { className: 'danger-icon', dataset: { action: 'delete' }, on: { click: () => app.deleteCard(card.id) } })
      ])
    ];
  }

  function render() {
    root.hidden = !preferences.detail || !state.cards.length;
    if (root.hidden) return;
    const card = app.selected;
    const scrolled = card && card.id === shownId ? root.querySelector('.detail-scroll')?.scrollTop : 0;
    const focusedId = root.contains(document.activeElement) ? document.activeElement.id : '';
    shownId = card ? card.id : null;

    const close = iconButton('close', t('closeDetail'), { id: 'close-detail', className: 'small' });
    close.addEventListener('click', () => app.toggleDetail(false));
    root.classList.toggle('is-empty', !card);
    root.replaceChildren(
      el('header', { className: 'detail-header' }, [
        el('span', { className: 'card-type' }, card ? [icon(card.type === 'question' ? 'question' : 'reminder', 14), el('span', { textContent: typeName(t, card) })] : []),
        close
      ]),
      ...(card ? renderCard(card) : [el('p', { className: 'detail-empty', textContent: t('detailEmpty') })])
    );
    const scroller = root.querySelector('.detail-scroll');
    if (scroller && scrolled) scroller.scrollTop = scrolled;
    if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
  }

  return { render };
}
