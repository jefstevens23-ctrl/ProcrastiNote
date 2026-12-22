// Context menus with full keyboard control.

import { el, icon } from './dom.js';

let current = null;

export function closeMenu({ restoreFocus = true } = {}) {
  if (!current) return;
  const { menu, opener, previous, cleanup } = current;
  current = null;
  cleanup();
  menu.remove();
  if (opener) opener.setAttribute('aria-expanded', 'false');
  if (restoreFocus && previous && previous.isConnected) previous.focus({ preventScroll: true });
}

/**
 * Opens a menu. `anchor` is an element or { x, y }.
 * Items: { label, icon, checked, danger, disabled, onSelect } or 'separator'
 * or { heading }. Falsy items are skipped.
 */
export function openMenu(anchor, items) {
  const reopening = current && current.opener === anchor;
  closeMenu({ restoreFocus: false });
  if (reopening) return;

  const opener = anchor instanceof Element ? anchor : null;
  const previous = opener || document.activeElement;
  const hasChecks = items.some((item) => item && item.checked !== undefined);

  const menu = el('div', { className: 'menu', role: 'menu' }, items.filter(Boolean).map((item) => {
    if (item === 'separator') return el('div', { className: 'menu-separator', role: 'separator' });
    if (item.heading) return el('div', { className: 'menu-heading', textContent: item.heading });
    return el('button', {
      type: 'button',
      role: item.checked === undefined ? 'menuitem' : 'menuitemcheckbox',
      'aria-checked': item.checked === undefined ? undefined : item.checked,
      className: item.danger ? 'danger' : '',
      disabled: Boolean(item.disabled),
      tabIndex: -1,
      dataset: { id: item.id || '' },
      on: {
        click: () => {
          closeMenu();
          item.onSelect();
        }
      }
    }, [
      hasChecks ? el('span', { className: 'menu-check' }, item.checked ? icon('check', 14) : null) : null,
      item.dot ? el('span', { className: `label-dot label-${item.dot}` }) : null,
      item.icon ? icon(item.icon, 15) : null,
      el('span', { className: 'menu-label', textContent: item.label })
    ]);
  }));

  document.body.append(menu);
  const rect = opener ? opener.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const gap = opener ? 4 : 0;
  const { offsetWidth: width, offsetHeight: height } = menu;
  let left = rect.left;
  if (left + width > window.innerWidth - 8) left = Math.max(8, rect.right - width);
  let top = rect.bottom + gap;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - gap - height);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  const buttons = () => [...menu.querySelectorAll('button:not(:disabled)')];
  const move = (step) => {
    const list = buttons();
    const index = list.indexOf(document.activeElement);
    const next = index < 0 ? (step > 0 ? 0 : list.length - 1) : (index + step + list.length) % list.length;
    if (list[next]) list[next].focus();
  };
  const onKey = (e) => {
    const actions = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      Home: () => buttons()[0]?.focus(),
      End: () => buttons().at(-1)?.focus(),
      Escape: () => closeMenu(),
      Tab: () => closeMenu()
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
    e.stopPropagation(); // shortcuts of the window behind stay quiet
  };
  const onPointer = (e) => {
    if (menu.contains(e.target) || (opener && opener.contains(e.target))) return;
    closeMenu({ restoreFocus: false });
  };
  const onLeave = () => closeMenu({ restoreFocus: false });
  menu.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('resize', onLeave);
  window.addEventListener('blur', onLeave);

  if (opener) {
    opener.setAttribute('aria-haspopup', 'menu');
    opener.setAttribute('aria-expanded', 'true');
  }
  current = {
    menu,
    opener,
    previous,
    cleanup: () => {
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('resize', onLeave);
      window.removeEventListener('blur', onLeave);
    }
  };
  menu.tabIndex = -1;
  menu.focus({ preventScroll: true });
}
