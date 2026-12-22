// Toolbar: title, search, filters, order, view, details and new card.

import { el, icon, iconButton, segmented } from '../shared/dom.js';
import { openMenu } from '../shared/menu.js';
import { countFilters, SCOPES } from './query.js';

export const LABELS = ['none', 'yellow', 'orange', 'pink', 'blue', 'green'];
export const labelName = (t, label) => t(`label${label[0].toUpperCase()}${label.slice(1)}`);

export function createToolbar(app, root) {
  const { t, state, preferences } = app;

  const title = el('h1', { className: 'toolbar-title' });
  const search = el('input', { type: 'search', id: 'search', placeholder: t('search'), 'aria-label': t('search'), spellcheck: false });
  const clear = iconButton('close', t('clearSearch'), { className: 'small search-clear' });
  const searchBox = el('div', { className: 'search' }, [icon('search', 15), search, clear]);

  const filter = iconButton('filter', t('filter'), { id: 'filter' });
  const sort = iconButton('sort', t('sort'), { id: 'sort' });
  const view = segmented([
    { value: 'cards', label: t('viewCards'), icon: 'grid' },
    { value: 'list', label: t('viewList'), icon: 'list' }
  ], preferences.view, (value) => app.setView(value), { label: t('view'), iconsOnly: true });
  view.id = 'view';
  const detail = iconButton('panel', t('toggleDetail'), { id: 'toggle-detail' });
  const add = el('button', { type: 'button', className: 'btn primary', id: 'new-card', title: `${t('newCard')} (⌘N)` }, [
    icon('plus', 15), el('span', { className: 'btn-label', textContent: t('newCard') })
  ]);
  const tools = el('div', { className: 'toolbar-tools' }, [searchBox, filter, sort, view, detail, add]);
  root.append(title, tools);

  let searchTimer = null;
  const applySearch = () => {
    clearTimeout(searchTimer);
    if (state.search !== search.value) app.setSearch(search.value);
  };
  search.addEventListener('input', () => {
    clear.hidden = !search.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applySearch, 90);
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (search.value) {
        search.value = '';
        applySearch();
      } else {
        search.blur();
      }
      e.preventDefault();
    }
    if (e.key === 'Enter') applySearch();
  });
  clear.addEventListener('click', () => {
    search.value = '';
    applySearch();
    search.focus();
  });
  detail.addEventListener('click', () => app.toggleDetail());
  add.addEventListener('click', () => app.newCard());

  filter.addEventListener('click', () => {
    const { filters } = state;
    const choice = (key, value, label, extra = {}) => ({
      id: `${key}-${value}`,
      label,
      checked: filters[key] === value,
      onSelect: () => app.setFilters({ [key]: filters[key] === value ? 'all' : value }),
      ...extra
    });
    // The scopes "active" and "paused" already decide the status.
    const showStatus = ![SCOPES.ACTIVE, SCOPES.PAUSED].includes(state.scope);
    openMenu(filter, [
      { heading: t('type') },
      choice('type', 'reminder', t('reminders')),
      choice('type', 'question', t('questions')),
      ...(showStatus ? [{ heading: t('status') }, choice('status', 'active', t('statusActive')), choice('status', 'paused', t('statusPausedCard'))] : []),
      { heading: t('label') },
      ...LABELS.map((label) => choice('label', label, labelName(t, label), { dot: label })),
      'separator',
      { id: 'clear', label: t('clearFilters'), disabled: !countFilters(filters), onSelect: () => app.clearSearchAndFilters() }
    ]);
  });

  sort.addEventListener('click', () => {
    const { key, dir } = preferences.sort;
    const keys = [
      ['updated', 'sortUpdated'], ['created', 'sortCreated'], ['title', 'topic'], ['folder', 'folder'],
      ['shown', 'timesShown'], ['result', 'result']
    ];
    openMenu(sort, [
      { heading: t('sortBy') },
      ...keys.map(([value, label]) => ({ id: value, label: t(label), checked: key === value, onSelect: () => app.setSort(value, key === value ? dir : undefined) })),
      'separator',
      { id: 'asc', label: t('ascending'), checked: dir === 'asc', onSelect: () => app.setSort(key, 'asc') },
      { id: 'desc', label: t('descending'), checked: dir === 'desc', onSelect: () => app.setSort(key, 'desc') }
    ]);
  });

  function scopeTitle() {
    if (state.page === 'settings') return t('settings');
    const names = { all: 'allCards', active: 'activeCards', paused: 'pausedCards', unfiled: 'noFolder' };
    return names[state.scope] ? t(names[state.scope]) : state.folders.path(state.scope);
  }

  return {
    update() {
      const inLibrary = state.page === 'library';
      title.textContent = scopeTitle();
      title.title = title.textContent;
      tools.hidden = !inLibrary;
      if (search.value !== state.search && document.activeElement !== search) search.value = state.search;
      if (!state.search && document.activeElement !== search) search.value = '';
      clear.hidden = !search.value;
      const active = countFilters(state.filters);
      filter.setAttribute('aria-pressed', String(active > 0));
      view.setValue(preferences.view);
      detail.setAttribute('aria-pressed', String(preferences.detail));
    },
    focusSearch() {
      search.focus();
      search.select();
    }
  };
}
