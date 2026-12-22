// Confirmation dialogs and short status messages.

import { el } from './dom.js';

/** Asks for confirmation; resolves to true or false. */
export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false }) {
  return new Promise((resolve) => {
    const confirm = el('button', {
      type: 'submit',
      className: `btn ${danger ? 'danger-solid' : 'primary'}`,
      value: 'confirm',
      textContent: confirmLabel
    });
    const cancel = el('button', { type: 'submit', className: 'btn', value: 'cancel', textContent: cancelLabel });
    const dialog = el('dialog', { className: 'confirm', 'aria-labelledby': 'confirm-title' }, [
      el('form', { method: 'dialog' }, [
        el('h2', { id: 'confirm-title', textContent: title }),
        message ? el('p', { textContent: message }) : null,
        el('div', { className: 'confirm-actions' }, [cancel, confirm])
      ])
    ]);
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'confirm');
    });
    document.body.append(dialog);
    dialog.showModal();
    (danger ? cancel : confirm).focus();
  });
}

let toastTimer = null;

/** Shows a short message at the bottom of the window. */
export function toast(message) {
  let node = document.getElementById('toast');
  if (!node) {
    node = el('div', { id: 'toast', className: 'toast', role: 'status' });
    document.body.append(node);
  }
  node.textContent = message;
  node.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('visible'), 2400);
}
