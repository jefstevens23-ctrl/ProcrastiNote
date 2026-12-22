// The recall pop-up: one card, ready to read or answer. The pop-up window
// adds behaviour; the editor uses the same element as its preview.

import { brandMark, el, icon } from './dom.js';
import { renderBody, renderHeading, splitCard } from './card-text.js';

const WIDTHS = [360, 420, 480, 560];

function buildOptions(options) {
  return options.map((option, position) => el('button', {
    type: 'button',
    className: 'answer-option',
    dataset: { index: option.index }
  }, [
    el('span', { className: 'answer-key', textContent: String(position + 1), 'aria-hidden': 'true' }),
    el('span', { className: 'answer-text', textContent: option.text }),
    el('span', { className: 'answer-mark' })
  ]));
}

/**
 * Builds the pop-up for a card.
 * `card`: { type, title, content, color, folderName, question }, where
 * `question.options` may be a list of { text, index } in display order.
 */
export function buildPopupCard(card, t) {
  const isQuestion = card.type === 'question';
  const typeLabel = isQuestion ? t('typeQuestion') : t('typeReminder');
  const { heading, body } = splitCard(card);
  const parts = {};

  parts.header = el('header', { className: 'popup-header' }, [
    brandMark(18),
    el('span', { className: 'popup-context' }, [
      card.folderName ? el('span', { className: 'popup-category', textContent: card.folderName }) : null,
      el('span', { className: 'popup-type', textContent: typeLabel })
    ]),
    card.color && card.color !== 'none' ? el('span', { className: `label-dot label-${card.color}` }) : null
  ]);

  parts.content = el('div', { className: 'popup-content' }, [
    heading ? renderHeading(heading, el('h1', { className: 'popup-title' })) : null,
    renderBody(body, el('div', { className: `popup-body rich${heading ? '' : ' lead'}` }))
  ]);

  parts.feedback = el('p', { className: 'popup-feedback', role: 'status' });
  parts.actions = el('div', { className: 'popup-actions' });
  parts.footer = el('footer', { className: 'popup-footer' }, [parts.feedback, parts.actions]);

  if (!isQuestion) {
    parts.keep = el('button', { type: 'button', className: 'btn', dataset: { action: 'keep' } }, [
      icon('pin', 14), el('span', { textContent: t('keepShowing') })
    ]);
    parts.dismiss = el('button', { type: 'button', className: 'btn primary', dataset: { action: 'dismiss' }, textContent: t('dismiss') });
    parts.actions.append(parts.keep, parts.dismiss);
    parts.timer = el('div', { className: 'popup-timer', 'aria-hidden': 'true' }, el('span'));
  } else if (card.question.mode === 'choice') {
    parts.options = buildOptions(card.question.options);
    // The options scroll along with the question, so long answers always fit.
    parts.content.append(el('div', { className: 'popup-answers', role: 'group', 'aria-label': t('chooseAnswer') }, parts.options));
    parts.feedback.textContent = t('hintChoice', { n: parts.options.length });
  } else {
    parts.input = el('input', {
      type: 'text',
      className: 'input',
      placeholder: t('answerPlaceholder'),
      'aria-label': t('answerPlaceholder'),
      autocomplete: 'off',
      spellcheck: false
    });
    parts.check = el('button', { type: 'submit', className: 'btn primary', textContent: t('check') });
    parts.answer = el('form', { className: 'popup-input' }, [parts.input, parts.check]);
    parts.feedback.textContent = t('hintInput');
  }

  parts.root = el('article', { className: 'popup', dataset: { type: card.type } }, [
    parts.header, parts.content, parts.answer, parts.footer, parts.timer
  ]);
  return parts;
}

/**
 * Picks the narrowest width at which the pop-up stays wider than tall-ish,
 * so long cards grow in both directions. The text size never shrinks; what
 * does not fit in `maxHeight` scrolls. The element must be in the document.
 */
export function fitPopup({ root, content }, maxHeight = 640) {
  root.style.maxHeight = '';
  for (const width of WIDTHS) {
    root.style.width = `${width}px`;
    if (root.offsetHeight <= width * 0.95) break;
  }
  root.style.maxHeight = `${maxHeight}px`;
  const scrolls = content.scrollHeight > content.clientHeight + 1;
  content.classList.toggle('scrolls', scrolls);
  if (scrolls) content.tabIndex = 0;
  else content.removeAttribute('tabindex');
  return { width: root.offsetWidth, height: root.offsetHeight };
}
