// Which cards are shown, and in what order. Pure functions without any
// interface code: the card view, the list view and the sidebar counts all use
// the same result.

import { plainTitle } from '../shared/card-text.js';

export const SCOPES = { ALL: 'all', ACTIVE: 'active', PAUSED: 'paused', UNFILED: 'unfiled' };

export const NO_FILTERS = Object.freeze({ type: 'all', status: 'all', label: 'all' });

export const DEFAULT_SORT = Object.freeze({ key: 'updated', dir: 'desc' });

/** The most useful direction when a sort key is chosen for the first time. */
export const FIRST_DIRECTION = {
  updated: 'desc', created: 'desc', title: 'asc', type: 'asc', folder: 'asc', shown: 'desc', result: 'asc', status: 'asc'
};

/** Look-ups for folders: top level, subfolders, parents and paths. */
export function createFolderIndex(folders, lang = 'en') {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const get = (id) => byId.get(id) || null;
  const root = (id) => {
    const folder = get(id);
    return folder && folder.parentId ? get(folder.parentId) || folder : folder;
  };
  return {
    get,
    root,
    roots: folders.filter((folder) => !folder.parentId),
    // Sorted by name with numbers in order, so "hc2" comes before "hc10".
    children: (id) => folders
      .filter((folder) => folder.parentId === id)
      .sort((a, b) => a.name.localeCompare(b.name, lang, { numeric: true, sensitivity: 'base' })),
    path: (id) => {
      const folder = get(id);
      if (!folder) return '';
      return folder.parentId ? `${root(id).name} › ${folder.name}` : folder.name;
    }
  };
}

/** Share of right answers, or null when a card was never answered. */
export function accuracy({ correct = 0, wrong = 0 } = {}) {
  const attempts = correct + wrong;
  return attempts ? correct / attempts : null;
}

/** 'active', 'paused' (the card itself) or 'folder-paused'. */
export function statusOf(card) {
  if (card.active === false) return 'paused';
  return card.eligible ? 'active' : 'folder-paused';
}

export function inScope(card, scope, folders) {
  switch (scope) {
    case SCOPES.ALL: return true;
    case SCOPES.ACTIVE: return card.eligible;
    case SCOPES.PAUSED: return !card.eligible;
    case SCOPES.UNFILED: return !folders.get(card.folderId);
    default: {
      const folder = folders.get(card.folderId);
      return Boolean(folder && (folder.id === scope || folder.parentId === scope));
    }
  }
}

const normalise = (text) => String(text).normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Every word of the search has to appear somewhere on the card. */
export function matchesSearch(card, search, folders) {
  const words = normalise(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const question = card.question || {};
  const haystack = normalise([
    card.title, card.text, folders.path(card.folderId), ...(question.options || []), ...(question.answers || [])
  ].join('\n'));
  return words.every((word) => haystack.includes(word));
}

export function matchesFilters(card, filters) {
  return (filters.type === 'all' || card.type === filters.type)
    && (filters.label === 'all' || (card.color || 'none') === filters.label)
    && (filters.status === 'all' || (filters.status === 'active') === card.eligible);
}

export function countFilters(filters) {
  return Object.values(filters).filter((value) => value !== 'all').length;
}

export function sortCards(cards, { key, dir }, folders, lang = 'en') {
  const text = (a, b) => a.localeCompare(b, lang, { numeric: true, sensitivity: 'base' });
  const statusOrder = { active: 0, 'folder-paused': 1, paused: 2 };
  const values = new Map(cards.map((card) => [card.id, {
    updated: card.updatedAt || '',
    created: card.createdAt || '',
    title: plainTitle(card),
    type: card.type,
    folder: folders.path(card.folderId),
    shown: card.stats.shown,
    result: accuracy(card.stats),
    status: statusOrder[statusOf(card)]
  }]));
  const sign = dir === 'desc' ? -1 : 1;
  return [...cards].sort((a, b) => {
    const x = values.get(a.id)[key];
    const y = values.get(b.id)[key];
    // Cards without a folder or without answers always come last.
    const emptyX = x === null || x === '';
    const emptyY = y === null || y === '';
    if (emptyX !== emptyY) return emptyX ? 1 : -1;
    const order = typeof x === 'string' ? text(x, y) : x - y;
    return order * sign || text(values.get(a.id).title, values.get(b.id).title);
  });
}

/** The cards to show for the current scope, search, filters and order. */
export function selectCards({ cards, folders, scope, search, filters, sort, lang }) {
  const visible = cards.filter((card) => inScope(card, scope, folders)
    && matchesFilters(card, filters)
    && matchesSearch(card, search, folders));
  return sortCards(visible, sort, folders, lang);
}

/** In a folder with subfolders: its own cards first, then one group each. */
export function groupBySubfolder(cards, scope, folders) {
  const children = folders.get(scope) ? folders.children(scope) : [];
  const own = cards.filter((card) => !children.some((child) => child.id === card.folderId));
  return [
    { folder: null, cards: own },
    ...children.map((folder) => ({ folder, cards: cards.filter((card) => card.folderId === folder.id) }))
  ].filter((group) => group.cards.length);
}
