'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../../src/renderer/library/query.js');

const folders = [
  { id: 'eco', name: 'Economie', parentId: null, active: true },
  { id: 'hc10', name: 'hc10', parentId: 'eco' },
  { id: 'hc2', name: 'hc2', parentId: 'eco' },
  { id: 'bio', name: 'Biologie', parentId: null, active: false }
];
const card = (id, props = {}) => ({
  id,
  title: id,
  text: props.text || 'inhoud',
  content: [{ t: props.text || 'inhoud' }],
  color: 'none',
  type: 'reminder',
  folderId: null,
  active: true,
  eligible: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  stats: { shown: 0, correct: 0, wrong: 0 },
  ...props
});

async function select(cards, options = {}) {
  const query = await load();
  return query.selectCards({
    cards,
    folders: query.createFolderIndex(folders, 'nl'),
    scope: 'all',
    search: '',
    filters: query.NO_FILTERS,
    sort: { key: 'title', dir: 'asc' },
    lang: 'nl',
    ...options
  }).map((c) => c.id);
}

test('folder index knows parents, paths and natural order', async () => {
  const { createFolderIndex } = await load();
  const index = createFolderIndex(folders, 'nl');
  assert.deepEqual(index.roots.map((f) => f.id), ['eco', 'bio']);
  assert.deepEqual(index.children('eco').map((f) => f.id), ['hc2', 'hc10']);
  assert.equal(index.path('hc2'), 'Economie › hc2');
  assert.equal(index.path(null), '');
  assert.equal(index.root('hc10').id, 'eco');
});

test('scopes: all, active, paused, unfiled, folders with their subfolders', async () => {
  const cards = [
    card('a', { folderId: 'eco' }),
    card('b', { folderId: 'hc2' }),
    card('c', { folderId: 'bio', eligible: false }),
    card('d', { active: false, eligible: false }),
    card('e')
  ];
  assert.deepEqual(await select(cards), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(await select(cards, { scope: 'active' }), ['a', 'b', 'e']);
  assert.deepEqual(await select(cards, { scope: 'paused' }), ['c', 'd']);
  assert.deepEqual(await select(cards, { scope: 'unfiled' }), ['d', 'e']);
  assert.deepEqual(await select(cards, { scope: 'eco' }), ['a', 'b']);
  assert.deepEqual(await select(cards, { scope: 'hc2' }), ['b']);
});

test('search ignores accents and case, and looks at folders and answers too', async () => {
  const cards = [
    card('a', { text: 'Creëren van waarde' }),
    card('b', { folderId: 'hc2' }),
    card('c', { type: 'question', question: { mode: 'choice', options: ['mitose', 'meiose'], correctIndex: 0 } })
  ];
  assert.deepEqual(await select(cards, { search: 'CREEREN' }), ['a']);
  assert.deepEqual(await select(cards, { search: 'waarde creëren' }), ['a']);
  assert.deepEqual(await select(cards, { search: 'economie' }), ['b']);
  assert.deepEqual(await select(cards, { search: 'meiose' }), ['c']);
  assert.deepEqual(await select(cards, { search: 'bestaat niet' }), []);
});

test('filters combine', async () => {
  const { NO_FILTERS, countFilters } = await load();
  const cards = [
    card('a', { type: 'question', color: 'blue', question: { mode: 'input', answers: ['x'] } }),
    card('b', { color: 'blue', eligible: false }),
    card('c')
  ];
  assert.deepEqual(await select(cards, { filters: { ...NO_FILTERS, label: 'blue' } }), ['a', 'b']);
  assert.deepEqual(await select(cards, { filters: { ...NO_FILTERS, label: 'blue', type: 'question' } }), ['a']);
  assert.deepEqual(await select(cards, { filters: { ...NO_FILTERS, status: 'paused' } }), ['b']);
  assert.equal(countFilters({ ...NO_FILTERS, label: 'blue', type: 'question' }), 2);
});

test('sorting by every column, with empty values last in both directions', async () => {
  const cards = [
    card('hc10', { stats: { shown: 1, correct: 1, wrong: 3 }, folderId: 'hc2', updatedAt: '2026-03-01' }),
    card('hc2', { stats: { shown: 9, correct: 0, wrong: 0 }, updatedAt: '2026-01-01' }),
    card('hc1', { stats: { shown: 5, correct: 3, wrong: 1 }, folderId: 'bio', updatedAt: '2026-02-01', active: false, eligible: false })
  ];
  const by = (key, dir) => select(cards, { sort: { key, dir } });
  assert.deepEqual(await by('title', 'asc'), ['hc1', 'hc2', 'hc10']);
  assert.deepEqual(await by('title', 'desc'), ['hc10', 'hc2', 'hc1']);
  assert.deepEqual(await by('updated', 'desc'), ['hc10', 'hc1', 'hc2']);
  assert.deepEqual(await by('shown', 'desc'), ['hc2', 'hc1', 'hc10']);
  assert.deepEqual(await by('result', 'asc'), ['hc10', 'hc1', 'hc2']);
  assert.deepEqual(await by('result', 'desc'), ['hc1', 'hc10', 'hc2']);
  assert.deepEqual(await by('folder', 'asc'), ['hc1', 'hc10', 'hc2']);
  assert.deepEqual(await by('folder', 'desc'), ['hc10', 'hc1', 'hc2']);
  assert.equal((await by('status', 'asc')).at(-1), 'hc1');
});

test('cards of a folder are grouped per subfolder', async () => {
  const { groupBySubfolder, createFolderIndex } = await load();
  const index = createFolderIndex(folders, 'nl');
  const cards = [card('a', { folderId: 'hc10' }), card('b', { folderId: 'eco' }), card('c', { folderId: 'hc2' })];
  const groups = groupBySubfolder(cards, 'eco', index).map((g) => [g.folder && g.folder.id, g.cards.map((c) => c.id)]);
  assert.deepEqual(groups, [[null, ['b']], ['hc2', ['c']], ['hc10', ['a']]]);
  assert.equal(groupBySubfolder(cards, 'all', index).length, 1);
});
