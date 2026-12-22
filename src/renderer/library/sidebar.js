// Navigation: library, folders with subfolders, pop-up status and settings.

import { brandMark, el, icon, iconButton } from '../shared/dom.js';
import { openMenu } from '../shared/menu.js';
import { SCOPES } from './query.js';

export const CARD_DRAG_TYPE = 'application/x-procrastinote-card';
const COLLAPSED_KEY = 'collapsedFolders';

export function createSidebar(app, root) {
  const { t, state } = app;
  let renamingId = null;
  let collapsed = new Set();
  try {
    collapsed = new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY)) || []);
  } catch (_) { /* start with everything open */ }

  const list = el('div', { className: 'sidebar-scroll' });
  const status = el('div', { className: 'sidebar-status' });
  root.setAttribute('aria-label', t('library'));
  root.append(
    el('div', { className: 'sidebar-brand' }, [brandMark(20), el('span', { textContent: t('appName') })]),
    list,
    status
  );

  function setCollapsed(id, value) {
    if (value) collapsed.add(id);
    else collapsed.delete(id);
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsed]));
  }

  // ---------- Rows ----------

  function acceptCards(row, folderId) {
    row.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes(CARD_DRAG_TYPE)) return;
      e.preventDefault();
      row.classList.add('is-drop-target');
    });
    row.addEventListener('dragleave', () => row.classList.remove('is-drop-target'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('is-drop-target');
      app.moveCard(e.dataTransfer.getData(CARD_DRAG_TYPE), folderId);
    });
  }

  /** A row is a button; its extra controls sit next to it, not inside it. */
  function navRow({ scope, name, iconName, count, paused = false, className = '', before, controls = [], onClick }) {
    const current = state.page === 'library' && state.scope === scope;
    return el('div', { className: `nav-row ${className}${current ? ' is-current' : ''}${paused ? ' is-paused' : ''}`.trim(), dataset: { scope } }, [
      before,
      el('button', {
        type: 'button',
        className: 'nav-link',
        'aria-current': current ? 'page' : undefined,
        title: name,
        on: { click: onClick || (() => app.openScope(scope)) }
      }, [
        icon(iconName, 16),
        el('span', { className: 'nav-name', textContent: name })
      ]),
      el('span', { className: 'nav-end' }, [
        paused ? el('span', { className: 'nav-paused', title: t('folderPaused') }, icon('pause', 12)) : null,
        el('span', { className: 'nav-count', textContent: String(count) }),
        controls.length ? el('span', { className: 'nav-controls' }, controls) : null
      ])
    ]);
  }

  function pauseButton(id, active) {
    const button = iconButton(active ? 'pause' : 'play', t(active ? 'pauseFolder' : 'activateFolder'), { className: 'small' });
    button.dataset.action = 'toggle';
    button.addEventListener('click', () => app.setFolderActive(id, !active));
    return button;
  }

  function folderMenu(folder) {
    const isRoot = !folder.parentId;
    return [
      isRoot && { id: 'subfolder', label: t('addSubfolder'), icon: 'folder-plus', onSelect: () => app.addFolder(folder.id) },
      { id: 'rename', label: t('rename'), icon: 'edit', onSelect: () => startRename(folder.id) },
      isRoot && 'separator',
      isRoot && {
        id: 'toggle',
        label: t(folder.active ? 'pauseFolder' : 'activateFolder'),
        icon: folder.active ? 'pause' : 'play',
        onSelect: () => app.setFolderActive(folder.id, !folder.active)
      },
      isRoot && { id: 'solo', label: t('soloFolder'), icon: 'solo', onSelect: () => app.soloFolder(folder.id) },
      'separator',
      { id: 'delete', label: t(isRoot ? 'deleteFolder' : 'deleteSubfolder'), icon: 'trash', danger: true, onSelect: () => app.deleteFolder(folder) }
    ];
  }

  function chevron(folder, open) {
    const button = iconButton('chevron-right', t('toggleSubfolders'), { className: `chevron${open ? ' is-open' : ''}` });
    button.setAttribute('aria-expanded', String(open));
    button.addEventListener('click', () => {
      setCollapsed(folder.id, open);
      // Do not leave a hidden subfolder selected.
      const current = state.folders.get(state.scope);
      if (open && current && current.parentId === folder.id) app.openScope(folder.id);
      else render();
    });
    return button;
  }

  function folderRow(folder, { children = [], open = false } = {}) {
    const isRoot = !folder.parentId;
    const paused = !state.folders.root(folder.id).active;
    if (renamingId === folder.id) {
      return el('div', { className: `nav-row is-renaming${isRoot ? '' : ' is-sub'}`, dataset: { scope: folder.id } }, renameField(folder));
    }
    const more = iconButton('more', t('moreActions'), { className: 'small' });
    more.dataset.action = 'more';
    more.addEventListener('click', () => openMenu(more, folderMenu(folder)));

    const row = navRow({
      scope: folder.id,
      name: folder.name,
      iconName: 'folder',
      count: state.cards.filter((card) => card.folderId === folder.id || children.some((c) => c.id === card.folderId)).length,
      paused,
      className: isRoot ? '' : 'is-sub',
      before: children.length ? chevron(folder, open) : null,
      controls: [isRoot ? pauseButton(folder.id, folder.active) : null, more].filter(Boolean),
      // The list is redrawn on the first click, so a double click is read
      // from the click count instead of a dblclick event.
      onClick: (e) => (e.detail === 2 ? startRename(folder.id) : app.openScope(folder.id))
    });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openMenu({ x: e.clientX, y: e.clientY }, folderMenu(folder));
    });
    acceptCards(row, folder.id);
    return row;
  }

  function renameField(folder) {
    const input = el('input', { type: 'text', className: 'input rename', value: folder.name, maxLength: 60, 'aria-label': t('folderName') });
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      renamingId = null;
      app.renameFolder(folder, save ? input.value.trim() : '');
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
      e.stopPropagation();
    });
    input.addEventListener('blur', () => finish(true));
    requestAnimationFrame(() => {
      if (!input.isConnected) return;
      input.focus();
      input.select();
    });
    return input;
  }

  function startRename(id) {
    renamingId = id;
    render();
  }

  // ---------- Sections ----------

  function render() {
    // Never redraw while a name is being typed, for example when a pop-up
    // updates the statistics. Finishing the name redraws everything.
    if (renamingId && list.querySelector('.rename')) {
      updateStatus();
      return;
    }
    const focusedScope = root.contains(document.activeElement) && document.activeElement.classList.contains('nav-link')
      ? document.activeElement.parentElement.dataset.scope : null;
    const { cards, folders } = state;
    const eligible = cards.filter((card) => card.eligible).length;

    const add = iconButton('plus', t('newFolder'), { className: 'small', id: 'add-folder' });
    add.addEventListener('click', () => app.addFolder());

    const folderRows = [];
    for (const folder of folders.roots) {
      const children = folders.children(folder.id);
      const open = !collapsed.has(folder.id);
      folderRows.push(folderRow(folder, { children, open }));
      if (open) folderRows.push(...children.map((child) => folderRow(child)));
    }

    // "No folder" only makes sense once folders exist.
    if (folders.roots.length) {
      const unfiled = navRow({
        scope: SCOPES.UNFILED,
        name: t('noFolder'),
        iconName: 'unfiled',
        count: cards.filter((card) => !folders.get(card.folderId)).length,
        paused: !state.unfiledActive,
        controls: [pauseButton(SCOPES.UNFILED, state.unfiledActive)]
      });
      acceptCards(unfiled, null);
      folderRows.push(unfiled);
    }

    list.replaceChildren(
      el('h2', { className: 'nav-heading', textContent: t('library') }),
      navRow({ scope: SCOPES.ALL, name: t('allCards'), iconName: 'all', count: cards.length }),
      navRow({ scope: SCOPES.ACTIVE, name: t('activeCards'), iconName: 'active', count: eligible }),
      navRow({ scope: SCOPES.PAUSED, name: t('pausedCards'), iconName: 'paused', count: cards.length - eligible }),
      el('div', { className: 'nav-heading with-action' }, [el('h2', { textContent: t('folders') }), add]),
      ...(folderRows.length ? folderRows : [el('button', {
        type: 'button',
        className: 'nav-empty',
        textContent: t('foldersEmpty'),
        on: { click: () => app.addFolder() }
      })])
    );
    if (focusedScope) list.querySelector(`[data-scope="${CSS.escape(focusedScope)}"] .nav-link`)?.focus({ preventScroll: true });
    updateStatus();
  }

  // ---------- Pop-up status and settings ----------

  /** The same status as in the menu bar, in fewer words. */
  function statusText({ paused, nextAt, cardCount, eligibleCount, locale }) {
    if (cardCount === 0) return t('statusEmpty');
    if (paused) return t('pausedCards');
    if (eligibleCount === 0) return t('statusNoneActive');
    if (!nextAt) return '';
    return t('statusNextShort', { time: new Date(nextAt).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) });
  }

  function updateStatus() {
    const { paused, eligibleCount } = state.status;
    const running = !paused && eligibleCount > 0;
    const recall = iconButton('recall', t('recallNow'), { id: 'recall-now', disabled: eligibleCount === 0 });
    recall.addEventListener('click', () => app.recallNow());
    const pause = iconButton(paused ? 'play' : 'pause', t(paused ? 'resumePopups' : 'pausePopups'), { id: 'toggle-popups' });
    pause.addEventListener('click', () => app.setPaused(!paused));
    const current = state.page === 'settings';

    status.replaceChildren(
      el('div', { className: 'status-line' }, [
        el('span', { className: `status-light${running ? ' is-running' : ''}` }),
        el('span', { className: 'status-text', textContent: statusText(state.status) }),
        recall,
        pause
      ]),
      el('div', { className: `nav-row${current ? ' is-current' : ''}`, dataset: { scope: 'settings' } }, el('button', {
        type: 'button',
        className: 'nav-link',
        'aria-current': current ? 'page' : undefined,
        on: { click: () => app.openSettings() }
      }, [icon('settings', 16), el('span', { className: 'nav-name', textContent: t('settings') })]))
    );
  }

  return {
    render,
    updateStatus,
    rename: (id) => { renamingId = id; },
    expand: (id) => setCollapsed(id, false)
  };
}
