// The knowledge library window: state, actions and keyboard shortcuts.
// Each part of the window is a view with a render() method; views read the
// shared `app` object and call its actions.

import { createTranslator } from '../shared/translate.js';
import { plainTitle } from '../shared/card-text.js';
import { confirmDialog, toast } from '../shared/feedback.js';
import { closeMenu } from '../shared/menu.js';
import { createFolderIndex, DEFAULT_SORT, FIRST_DIRECTION, NO_FILTERS, SCOPES, selectCards } from './query.js';
import { createSidebar } from './sidebar.js';
import { createToolbar } from './toolbar.js';
import { createCollection } from './collection.js';
import { createDetail } from './detail.js';
import { createEditor } from './editor.js';
import { createSettings } from './settings.js';

const api = window.procrastinote;
const strings = await api.getStrings();
const t = createTranslator(strings);
document.documentElement.lang = strings.lang;

// ---------- View preferences (remembered between sessions) ----------

const PREFERENCES_KEY = 'libraryPreferences';

function readStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch (_) {
    return fallback;
  }
}

const storedPreferences = readStored(PREFERENCES_KEY, {});
const preferences = {
  view: storedPreferences.view === 'list' ? 'list' : 'cards',
  sort: storedPreferences.sort && FIRST_DIRECTION[storedPreferences.sort.key] ? storedPreferences.sort : { ...DEFAULT_SORT },
  detail: storedPreferences.detail === true
};

function setPreference(key, value) {
  preferences[key] = value;
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}

// ---------- State ----------

const state = {
  cards: [],
  folders: createFolderIndex([], strings.lang),
  unfiledActive: true,
  status: { paused: false, nextAt: null, cardCount: 0, eligibleCount: 0, locale: strings.lang },
  page: 'library', // or 'settings'
  scope: SCOPES.ALL,
  search: '',
  filters: { ...NO_FILTERS },
  selectedId: null,
  visible: [] // result of the current scope, search, filters and order
};

function updateVisible() {
  state.visible = selectCards({
    cards: state.cards,
    folders: state.folders,
    scope: state.scope,
    search: state.search,
    filters: state.filters,
    sort: preferences.sort,
    lang: strings.lang
  });
}

const app = {
  api, t, strings, state, preferences,
  getCard: (id) => state.cards.find((card) => card.id === id) || null,
  get selected() { return app.getCard(state.selectedId); },

  /** Loads everything again after a change and updates every view. */
  async reload() {
    const data = await api.getData();
    state.cards = data.cards;
    state.folders = createFolderIndex(data.folders, strings.lang);
    state.unfiledActive = data.unfiledActive;
    state.status = data.status;
    const fixed = Object.values(SCOPES).includes(state.scope);
    if (!fixed && !state.folders.get(state.scope)) state.scope = SCOPES.ALL;
    if (!app.selected) state.selectedId = null;
    render();
  },

  // ---------- Navigation ----------

  openScope(scope) {
    const changed = state.scope !== scope;
    state.page = 'library';
    state.scope = scope;
    if (changed) state.filters = { ...NO_FILTERS };
    render();
    if (changed) views.collection.scrollToTop();
  },
  openSettings() {
    state.page = 'settings';
    render();
    views.settings.open();
  },
  setSearch(search) {
    state.search = search;
    updateVisible();
    views.toolbar.update();
    views.collection.render();
  },
  setFilters(filters) {
    state.filters = { ...state.filters, ...filters };
    updateVisible();
    views.toolbar.update();
    views.collection.render();
  },
  clearSearchAndFilters() {
    state.search = '';
    state.filters = { ...NO_FILTERS };
    render();
  },
  setView(view) {
    setPreference('view', view);
    views.toolbar.update();
    views.collection.render();
  },
  /** Choosing the current key again reverses the order. */
  setSort(key, dir) {
    const { sort } = preferences;
    const next = dir || (sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : FIRST_DIRECTION[key]);
    setPreference('sort', { key, dir: next });
    updateVisible();
    views.toolbar.update();
    views.collection.render();
  },

  // ---------- Selection and details ----------

  select(id, { reveal = true } = {}) {
    state.selectedId = id;
    if (reveal && id && !preferences.detail) setPreference('detail', true);
    views.collection.updateSelection();
    views.detail.render();
    views.toolbar.update();
  },
  toggleDetail(open = !preferences.detail) {
    setPreference('detail', open);
    views.detail.render();
    views.toolbar.update();
  },

  // ---------- Cards ----------

  newCard() {
    if (state.page !== 'library') app.openScope(state.scope);
    views.editor.open(null);
  },
  editCard(id) {
    const card = app.getCard(id);
    if (card) views.editor.open(card);
  },
  async showCard(id) {
    await api.showCard(id);
  },
  async recallNow() {
    if (!(await api.recallNow())) toast(t('recallNothing'));
  },
  async setCardsActive(ids, active) {
    await api.setCardsActive(ids, active);
    await app.reload();
    if (ids.length > 1) toast(t(active ? 'toastActivated' : 'toastPaused', { n: ids.length }));
  },
  async moveCard(id, folderId) {
    const card = app.getCard(id);
    if (!card || (card.folderId || null) === (folderId || null)) return;
    await api.moveCard(id, folderId);
    await app.reload();
    toast(t('toastMoved', { folder: folderId ? state.folders.path(folderId) : t('noFolder') }));
  },
  async deleteCard(id) {
    const card = app.getCard(id);
    if (!card) return false;
    const confirmed = await confirmDialog({
      title: t('confirmDeleteCard'),
      message: `“${plainTitle(card)}”`,
      confirmLabel: t('delete'),
      cancelLabel: t('cancel'),
      danger: true
    });
    if (!confirmed) return false;
    await api.deleteCard(id);
    await app.reload();
    toast(t('toastDeleted'));
    return true;
  },

  // ---------- Folders ----------

  async addFolder(parentId = null) {
    const result = await api.saveFolder({ name: t(parentId ? 'newSubfolder' : 'newFolder'), parentId });
    if (!result.folder) return;
    if (parentId) views.sidebar.expand(parentId);
    state.page = 'library';
    state.scope = result.folder.id;
    views.sidebar.rename(result.folder.id);
    await app.reload();
  },
  async renameFolder(folder, name) {
    if (name && name !== folder.name) await api.saveFolder({ ...folder, name });
    await app.reload();
  },
  async setFolderActive(id, active) {
    await api.setFolderActive(id, active);
    await app.reload();
  },
  async soloFolder(id) {
    await api.soloFolder(id);
    await app.reload();
    toast(t('toastSolo', { name: id === SCOPES.UNFILED ? t('noFolder') : state.folders.get(id).name }));
  },
  async deleteFolder(folder) {
    const parent = state.folders.get(folder.parentId);
    let message = t('confirmDeleteFolderText');
    if (parent) message = t('confirmDeleteSubfolderText', { parent: parent.name });
    else if (state.folders.children(folder.id).length) message = t('confirmDeleteFolderTreeText');
    const confirmed = await confirmDialog({
      title: t('confirmDeleteFolder', { name: folder.name }),
      message,
      confirmLabel: t('delete'),
      cancelLabel: t('cancel'),
      danger: true
    });
    if (!confirmed) return;
    await api.deleteFolder(folder.id);
    if (state.scope === folder.id) state.scope = parent ? parent.id : SCOPES.ALL;
    await app.reload();
  },

  async setPaused(paused) {
    await api.saveSettings({ paused });
  }
};

// ---------- Views ----------

const byId = (id) => document.getElementById(id);
const views = {
  sidebar: createSidebar(app, byId('sidebar')),
  toolbar: createToolbar(app, byId('toolbar')),
  collection: createCollection(app, byId('collection')),
  detail: createDetail(app, byId('detail')),
  editor: createEditor(app),
  settings: createSettings(app, byId('settings'))
};

function render() {
  updateVisible();
  const inLibrary = state.page === 'library';
  byId('workspace').hidden = !inLibrary;
  byId('settings').hidden = inLibrary;
  views.sidebar.render();
  views.toolbar.update();
  if (inLibrary) {
    views.collection.render();
    views.detail.render();
  }
}

// ---------- Keyboard shortcuts ----------

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.closest('input:not([type="checkbox"]), textarea, select, [contenteditable]');

  if (e.metaKey && !e.ctrlKey && !e.altKey) {
    const shortcuts = {
      n: () => app.newCard(),
      f: () => {
        if (state.page !== 'library') app.openScope(state.scope);
        views.toolbar.focusSearch();
      },
      1: () => app.setView('cards'),
      2: () => app.setView('list'),
      i: () => app.toggleDetail(),
      ',': () => app.openSettings()
    };
    const action = shortcuts[e.key.toLowerCase()];
    if (action && !e.shiftKey) {
      e.preventDefault();
      action();
    } else if (e.key === 'Backspace' && !typing && state.selectedId && state.page === 'library') {
      e.preventDefault();
      app.deleteCard(state.selectedId);
    }
    return;
  }
  if (e.key === 'Escape' && !typing) {
    if (state.page === 'settings') app.openScope(state.scope);
    else if (preferences.detail) app.toggleDetail(false);
  }
});

// Closing the window or quitting with an unsaved card asks first.
window.addEventListener('beforeunload', async (e) => {
  if (!views.editor.hasChanges()) return;
  e.preventDefault();
  if (document.querySelector('.confirm[open]')) return;
  if (await views.editor.requestClose()) window.close();
});

// ---------- Updates from the main process ----------

function navigate(route) {
  closeMenu({ restoreFocus: false });
  if (views.editor.isOpen()) return; // never interrupt unsaved work
  if (route === 'new') app.newCard();
  if (route === 'settings') app.openSettings();
}

api.onDataChanged(() => app.reload());
api.onStatusChanged((status) => {
  state.status = status;
  views.sidebar.updateStatus();
});
api.onSettingsChanged(() => views.settings.refresh());
api.onNavigate(navigate);

await app.reload();
navigate(window.location.hash.slice(1));
