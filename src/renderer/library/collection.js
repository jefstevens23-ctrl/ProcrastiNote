// The cards of the current scope, as a grid of cards or as a sortable list.

import { el, icon, iconButton, toggle } from '../shared/dom.js';
import { openMenu } from '../shared/menu.js';
import { plainSnippet, plainTitle, renderBody, renderHeading, splitCard } from '../shared/card-text.js';
import { accuracy, countFilters, groupBySubfolder, SCOPES, statusOf } from './query.js';
import { CARD_DRAG_TYPE } from './sidebar.js';
import { labelName } from './toolbar.js';

/** Long cards only render the part that can be visible in the grid. */
const PREVIEW_LENGTH = 700;
const DOUBLE_CLICK_WAIT = 240;

/** Menu with every action for one card, shared by all views. */
export function cardMenu(app, card, anchor) {
  const { t, state } = app;
  const active = card.active !== false;
  const chooseFolder = () => openMenu(anchor, [
    { heading: t('moveTo') },
    { id: 'move-none', label: t('noFolder'), checked: !card.folderId, onSelect: () => app.moveCard(card.id, null) },
    ...state.folders.roots.flatMap((root) => [root, ...state.folders.children(root.id)]).map((folder) => ({
      id: `move-${folder.id}`,
      label: state.folders.path(folder.id),
      checked: card.folderId === folder.id,
      onSelect: () => app.moveCard(card.id, folder.id)
    }))
  ]);
  return [
    { id: 'show', label: t('showNow'), icon: 'recall', onSelect: () => app.showCard(card.id) },
    { id: 'edit', label: t('edit'), icon: 'edit', onSelect: () => app.editCard(card.id) },
    { id: 'toggle', label: t(active ? 'pause' : 'activate'), icon: active ? 'pause' : 'play', onSelect: () => app.setCardsActive([card.id], !active) },
    { id: 'move', label: t('move'), icon: 'folder-move', disabled: !state.folders.roots.length, onSelect: chooseFolder },
    'separator',
    { id: 'delete', label: t('delete'), icon: 'trash', danger: true, onSelect: () => app.deleteCard(card.id) }
  ];
}

export function statusBadge(t, card) {
  const status = statusOf(card);
  const [name, label] = {
    active: ['play', 'statusActive'], paused: ['pause', 'statusPausedCard'], 'folder-paused': ['pause', 'statusFolderPaused']
  }[status];
  return el('span', { className: `status is-${status}`, dataset: { status } }, [
    status === 'active' ? el('span', { className: 'status-light is-running' }) : icon(name, 12),
    el('span', { textContent: t(label) })
  ]);
}

export const typeName = (t, card) => t(card.type === 'question' ? 'typeQuestion' : 'typeReminder');

export function resultText(t, card) {
  const share = accuracy(card.stats);
  return share === null ? '' : t('resultShort', { correct: card.stats.correct, total: card.stats.correct + card.stats.wrong });
}

export function createCollection(app, root) {
  const { t, state, preferences } = app;

  // ---------- Behaviour shared by cards and rows ----------

  function makeCardElement(node, card) {
    node.dataset.id = card.id;
    node.draggable = true;
    node.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(CARD_DRAG_TYPE, card.id);
      e.dataTransfer.effectAllowed = 'move';
      node.classList.add('is-dragging');
    });
    node.addEventListener('dragend', () => node.classList.remove('is-dragging'));
    node.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      app.select(card.id, { reveal: false });
      openMenu({ x: e.clientX, y: e.clientY }, cardMenu(app, card, { x: e.clientX, y: e.clientY }));
    });
    return node;
  }

  function moreButton(card) {
    const more = iconButton('more', t('moreActions'), { className: 'small card-more', tabIndex: -1 });
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenu(more, cardMenu(app, card, more));
    });
    return more;
  }

  const cardElement = (id) => root.querySelector(`[data-id="${CSS.escape(id)}"]`);

  // A click selects, a double click edits. Opening the detail panel moves the
  // cards, so it waits a moment for a possible second click.
  let revealTimer = null;
  root.addEventListener('click', (e) => {
    const node = e.target.closest('[data-id]');
    if (!node || e.target.closest('.card-more')) return;
    clearTimeout(revealTimer);
    if (e.detail === 2) {
      app.editCard(node.dataset.id);
      return;
    }
    if (e.detail > 2) return;
    app.select(node.dataset.id, { reveal: false });
    if (!preferences.detail) revealTimer = setTimeout(() => app.toggleDetail(true), DOUBLE_CLICK_WAIT);
  });

  root.addEventListener('keydown', (e) => {
    const node = e.target.closest('[data-id]');
    if (!node || e.target !== node || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      app.editCard(node.dataset.id);
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (state.selectedId === node.dataset.id) app.toggleDetail();
      else app.select(node.dataset.id);
      return;
    }
    const target = neighbour(node, e.key);
    if (!target) return;
    e.preventDefault();
    app.select(target.dataset.id, { reveal: false });
    target.focus();
    target.scrollIntoView({ block: 'nearest' });
  });

  /** The card to move to with an arrow key, based on where cards are drawn. */
  function neighbour(node, key) {
    const all = [...root.querySelectorAll('[data-id]')];
    const index = all.indexOf(node);
    if (key === 'Home') return all[0];
    if (key === 'End') return all.at(-1);
    if (preferences.view === 'list') return { ArrowDown: all[index + 1], ArrowUp: all[index - 1] }[key];
    if (key === 'ArrowRight') return all[index + 1];
    if (key === 'ArrowLeft') return all[index - 1];
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return null;
    const from = node.getBoundingClientRect();
    const down = key === 'ArrowDown';
    const candidates = all.map((other) => ({ other, box: other.getBoundingClientRect() }))
      .filter(({ box }) => (down ? box.top > from.top + 4 : box.top < from.top - 4));
    candidates.sort((a, b) => Math.abs(a.box.top - from.top) - Math.abs(b.box.top - from.top)
      || Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left));
    return candidates[0] && candidates[0].other;
  }

  // ---------- Summary line ----------

  function summary() {
    const { visible, scope } = state;
    const folder = state.folders.get(scope);
    const isRoot = Boolean(folder && !folder.parentId);
    const isGroup = isRoot || scope === SCOPES.UNFILED;
    const groupActive = isRoot ? folder.active : state.unfiledActive;
    const eligible = visible.filter((card) => card.eligible).length;

    const text = [t('cardCount', { n: visible.length })];
    if (visible.length && ![SCOPES.ACTIVE, SCOPES.PAUSED].includes(scope)) text.push(t('activeCount', { n: eligible }));

    const action = (id, iconName, label, onClick) => el('button', {
      type: 'button', className: 'btn quiet', id, on: { click: onClick }
    }, [icon(iconName, 14), el('span', { textContent: label })]);
    const ids = (active) => visible.filter((card) => (card.active !== false) !== active).map((card) => card.id);
    const canActivate = ids(true);
    const canPause = ids(false);

    return el('div', { className: 'summary' }, [
      el('p', { className: 'summary-text', textContent: text.join(' · ') }),
      isGroup && state.folders.roots.length ? el('label', { className: 'summary-switch' }, [
        toggle(groupActive, t('groupPopups'), (active) => app.setFolderActive(scope, active), { id: 'group-active' }),
        el('span', { textContent: t('groupPopups') })
      ]) : null,
      el('div', { className: 'summary-actions' }, [
        isRoot ? action('add-subfolder', 'folder-plus', t('addSubfolder'), () => app.addFolder(folder.id)) : null,
        canActivate.length > 1 || (canActivate.length && !canPause.length) ? action('activate-all', 'play', t('activateAll'), () => app.setCardsActive(canActivate, true)) : null,
        canPause.length > 1 ? action('pause-all', 'pause', t('pauseAll'), () => app.setCardsActive(canPause, false)) : null
      ])
    ]);
  }

  function filterChips() {
    const { filters } = state;
    if (!countFilters(filters)) return null;
    const names = {
      type: { reminder: t('reminders'), question: t('questions') },
      status: { active: t('statusActive'), paused: t('statusPausedCard') }
    };
    const chips = Object.entries(filters).filter(([, value]) => value !== 'all').map(([key, value]) => {
      const label = key === 'label' ? labelName(t, value) : names[key][value];
      return el('button', {
        type: 'button',
        className: 'chip',
        'aria-label': t('removeFilter', { name: label }),
        on: { click: () => app.setFilters({ [key]: 'all' }) }
      }, [key === 'label' && value !== 'none' ? el('span', { className: `label-dot label-${value}` }) : null, el('span', { textContent: label }), icon('close', 12)]);
    });
    return el('div', { className: 'chips' }, chips);
  }

  // ---------- Card view ----------

  function renderCard(card, { showFolder }) {
    const { heading, body } = splitCard(card);
    const paused = !card.eligible;
    const folderName = showFolder ? state.folders.path(card.folderId) : '';
    const result = resultText(t, card);

    const node = el('article', {
      className: `card${paused ? ' is-paused' : ''}`,
      role: 'button',
      'aria-label': `${typeName(t, card)}: ${plainTitle(card)}`
    }, [
      el('header', { className: 'card-top' }, [
        el('span', { className: 'card-type' }, [
          icon(card.type === 'question' ? 'question' : 'reminder', 14),
          el('span', { textContent: typeName(t, card) }),
          card.color && card.color !== 'none' ? el('span', { className: `label-dot label-${card.color}`, title: labelName(t, card.color) }) : null
        ]),
        paused ? statusBadge(t, card) : null,
        moreButton(card)
      ]),
      heading ? renderHeading(heading, el('h3', { className: 'card-title' })) : null,
      renderBody(body, el('div', { className: `card-body rich${heading ? '' : ' lead'}` }), PREVIEW_LENGTH),
      el('footer', { className: 'card-bottom' }, [
        folderName ? el('span', { className: 'card-folder', title: folderName }, [icon('folder', 13), el('span', { textContent: folderName })]) : null,
        el('span', { className: 'card-stats' }, [
          result ? el('span', { title: t('result') }, [icon('check', 13), el('span', { textContent: result })]) : null,
          el('span', { title: t('shownCount', { n: card.stats.shown }) }, [icon('eye', 13), el('span', { textContent: String(card.stats.shown) })])
        ])
      ])
    ]);
    return makeCardElement(node, card);
  }

  function renderCards() {
    const inFolder = Boolean(state.folders.get(state.scope));
    return groupBySubfolder(state.visible, state.scope, state.folders).map(({ folder, cards }) => el('section', { className: 'card-group' }, [
      folder ? el('h2', { className: 'group-title' }, [
        el('button', { type: 'button', textContent: folder.name, on: { click: () => app.openScope(folder.id) } }),
        el('span', { className: 'nav-count', textContent: String(cards.length) })
      ]) : null,
      el('div', { className: 'card-grid' }, cards.map((card) => renderCard(card, { showFolder: !inFolder && state.scope !== SCOPES.UNFILED })))
    ]));
  }

  // ---------- List view ----------

  const COLUMNS = [
    { key: 'title', label: 'topic' },
    { key: 'type', label: 'type' },
    { key: 'folder', label: 'folder' },
    { key: 'shown', label: 'shown', numeric: true },
    { key: 'result', label: 'result', numeric: true },
    { key: 'status', label: 'status' }
  ];

  function renderHeader({ key, label, numeric }) {
    const { sort } = preferences;
    const sorted = sort.key === key;
    return el('th', {
      scope: 'col',
      className: `col-${key}${numeric ? ' is-numeric' : ''}`,
      'aria-sort': sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'
    }, el('button', { type: 'button', on: { click: () => app.setSort(key) } }, [
      el('span', { textContent: t(label) }),
      sorted ? icon(sort.dir === 'asc' ? 'up' : 'down', 12) : null
    ]));
  }

  function renderRow(card) {
    const cell = (key, children, props = {}) => el('td', { className: `col-${key}`, ...props }, children);
    const row = el('tr', { className: card.eligible ? '' : 'is-paused' }, [
      cell('title', el('div', { className: 'row-title' }, [
        el('span', { className: `label-dot label-${card.color}` }),
        el('span', { className: 'row-name', textContent: plainTitle(card) }),
        el('span', { className: 'row-snippet', textContent: plainSnippet(card) })
      ])),
      cell('type', el('span', { className: 'row-type' }, [icon(card.type === 'question' ? 'question' : 'reminder', 14), el('span', { textContent: typeName(t, card) })])),
      cell('folder', state.folders.path(card.folderId) || '–'),
      cell('shown', String(card.stats.shown), { className: 'col-shown is-numeric' }),
      cell('result', resultText(t, card) || '–', { className: 'col-result is-numeric' }),
      cell('status', statusBadge(t, card)),
      cell('more', moreButton(card))
    ]);
    return makeCardElement(row, card);
  }

  function renderList() {
    return el('table', { className: 'list', role: 'grid' }, [
      el('thead', {}, el('tr', {}, [...COLUMNS.map(renderHeader), el('th', { className: 'col-more', 'aria-label': t('moreActions') })])),
      el('tbody', {}, state.visible.map(renderRow))
    ]);
  }

  // ---------- Empty states ----------

  function renderEmpty() {
    const { cards, scope, search, filters } = state;
    const newCard = () => el('button', { type: 'button', className: 'btn primary', id: 'empty-new', on: { click: () => app.newCard() } }, [icon('plus', 15), el('span', { textContent: t('newCard') })]);
    const state_ = (iconName, title, text, action) => el('div', { className: 'empty' }, [
      el('span', { className: 'empty-icon' }, icon(iconName, 26)),
      el('h2', { textContent: title }),
      text ? el('p', { textContent: text }) : null,
      action
    ]);
    if (!cards.length) return state_('all', t('emptyLibrary'), t('emptyLibraryText'), newCard());
    if (search.trim() || countFilters(filters)) {
      return state_('search', t('emptySearch'), t('emptySearchText'), el('div', { className: 'empty-actions' }, [
        scope !== SCOPES.ALL ? el('button', { type: 'button', className: 'btn', id: 'search-all', textContent: t('searchAll'), on: { click: () => app.openScope(SCOPES.ALL) } }) : null,
        el('button', { type: 'button', className: 'btn', id: 'clear-search', textContent: t('clearSearchAndFilters'), on: { click: () => app.clearSearchAndFilters() } })
      ]));
    }
    if (scope === SCOPES.ACTIVE) return state_('active', t('emptyActive'), t('emptyActiveText'));
    if (scope === SCOPES.PAUSED) return state_('paused', t('emptyPaused'), t('emptyPausedText'));
    return state_('folder', t('emptyFolder'), t('emptyFolderText'), newCard());
  }

  // ---------- Rendering ----------

  /** Exactly one card is in the tab order; arrow keys move from there. */
  function updateSelection() {
    const nodes = [...root.querySelectorAll('[data-id]')];
    const selected = nodes.find((node) => node.dataset.id === state.selectedId);
    for (const node of nodes) {
      const isSelected = node === selected;
      node.classList.toggle('is-selected', isSelected);
      if (node.tagName === 'TR') node.setAttribute('aria-selected', String(isSelected));
      else node.setAttribute('aria-pressed', String(isSelected));
      node.tabIndex = isSelected || (!selected && node === nodes[0]) ? 0 : -1;
    }
  }

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement.closest('[data-id]') : null;
    const { visible } = state;
    const content = visible.length
      ? (preferences.view === 'list' ? [renderList()] : renderCards())
      : [renderEmpty()];
    const showSummary = state.cards.length > 0;
    root.classList.toggle('is-list', preferences.view === 'list' && visible.length > 0);
    root.replaceChildren(...[showSummary ? summary() : null, filterChips(), ...content].filter(Boolean));
    updateSelection();
    if (focused) cardElement(focused.dataset.id)?.focus({ preventScroll: true });
  }

  return { render, updateSelection, scrollToTop: () => { root.scrollTop = 0; } };
}
