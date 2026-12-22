// Recall pop-up: shows one card and handles dismissing and answering.

import { el, icon } from '../shared/dom.js';
import { buildPopupCard, fitPopup } from '../shared/popup-card.js';
import { createTranslator } from '../shared/translate.js';
import { createCountdown } from './countdown.js';

const STAGE_MARGIN = 28;
const MAX_CARD_HEIGHT = 640;
const ATTEMPTS_BEFORE_REVEAL = 2;

const api = window.popup;
const stage = document.getElementById('stage');

const [strings, data] = await Promise.all([api.getStrings(), api.load()]);
if (data) await run(data);
else api.close();

async function run({ card, reminderSeconds, availableHeight }) {
  const t = createTranslator(strings);
  document.documentElement.lang = strings.lang;

  // Options appear in a random order; answers are checked by original index.
  if (card.type === 'question' && card.question.mode === 'choice') {
    card.question.options = shuffle(card.question.options.map((text, index) => ({ text, index })));
  }

  const popup = buildPopupCard(card, t);
  const { root, feedback } = popup;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `ProcrastiNote: ${popup.header.textContent}`);
  root.tabIndex = -1;
  stage.append(root);
  // A new window moves focus to its first button. Keep it on the card until
  // someone really uses the pop-up, so a stray Return never presses a button.
  let used = false;
  for (const type of ['keydown', 'pointerdown']) document.addEventListener(type, () => { used = true; }, true);
  root.addEventListener('focusin', (e) => {
    if (!used && e.target !== root && e.target !== popup.input) root.focus();
  });
  root.focus();

  let leaving = false;
  let busy = false;
  let wrongAnswers = 0;
  let countdown = null;

  // ---------- Behaviour shared by both types ----------

  function leave() {
    if (leaving) return;
    leaving = true;
    if (countdown) countdown.stop();
    root.classList.remove('is-open');
    root.classList.add('is-leaving');
    setTimeout(() => api.close(), 170);
  }

  function replay(className) {
    root.classList.remove(className);
    void root.offsetWidth; // restarts the animation
    root.classList.add(className);
  }

  function setFeedback(state, message) {
    const names = { wrong: 'wrong', correct: 'correct' };
    feedback.className = `popup-feedback ${names[state] || ''}`.trim();
    feedback.replaceChildren(...(names[state] ? [icon(names[state], 15)] : []), el('span', { textContent: message }));
  }

  // ---------- Reminders ----------

  function setUpReminder() {
    const bar = popup.timer.firstElementChild;
    const duration = reminderSeconds * 1000;
    const progress = bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration, fill: 'forwards' });
    progress.pause();
    countdown = createCountdown(duration, leave);

    const pause = () => { countdown.pause(); progress.pause(); };
    const resume = () => {
      if (leaving || !popup.timer.isConnected) return;
      countdown.resume();
      progress.play();
    };
    root.addEventListener('mouseenter', pause);
    root.addEventListener('mouseleave', resume);

    function keep() {
      if (!popup.timer.isConnected) return;
      countdown.stop();
      popup.timer.remove();
      popup.keep.disabled = true;
      popup.keep.replaceChildren(icon('check', 14), el('span', { textContent: t('kept') }));
    }
    popup.keep.addEventListener('click', keep);
    popup.dismiss.addEventListener('click', leave);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') leave();
    });
    return resume;
  }

  // ---------- Questions ----------

  /** Checks an answer; `control` gets the matching visual state. */
  async function submit(value, { onCorrect, onWrong }) {
    if (busy || leaving) return;
    busy = true;
    const { correct } = await api.answer(value);
    if (correct) {
      onCorrect();
      popup.actions.replaceChildren();
      setFeedback('correct', t('correct'));
      setTimeout(leave, 1100);
      return; // stays busy: the question is done
    }
    busy = false;
    wrongAnswers += 1;
    setFeedback('wrong', t('wrong'));
    replay('is-shaking');
    onWrong();
    if (wrongAnswers >= ATTEMPTS_BEFORE_REVEAL) offerReveal();
  }

  function offerReveal() {
    if (popup.actions.childElementCount || root.querySelector('.popup-reveal')) return;
    popup.actions.append(el('button', {
      type: 'button',
      className: 'btn quiet',
      dataset: { action: 'reveal' },
      on: {
        click: async (e) => {
          const button = e.currentTarget;
          const answer = await api.reveal();
          button.remove();
          popup.footer.before(el('p', { className: 'popup-reveal' }, [`${t('answerLabel')} `, el('b', { textContent: answer })]));
          if (popup.input) popup.input.focus();
        }
      }
    }, [icon('eye', 14), el('span', { textContent: t('showAnswer') })]));
  }

  function setUpChoice() {
    const choose = (button) => submit(button.dataset.index, {
      onCorrect: () => {
        for (const other of popup.options) other.disabled = true;
        button.classList.add('is-correct');
        button.querySelector('.answer-mark').append(icon('check', 16));
      },
      onWrong: () => {
        button.disabled = true;
        button.classList.add('is-wrong');
        button.querySelector('.answer-mark').append(icon('close', 16));
      }
    });
    for (const button of popup.options) button.addEventListener('click', () => choose(button));

    // Number keys answer, arrow keys move between the options.
    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const byNumber = /^[1-9]$/.test(e.key) ? popup.options[Number(e.key) - 1] : null;
      if (byNumber && !byNumber.disabled) {
        e.preventDefault();
        choose(byNumber);
        return;
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      const open = popup.options.filter((option) => !option.disabled);
      if (!step || !open.length || document.activeElement === popup.content) return;
      e.preventDefault();
      const index = open.indexOf(document.activeElement);
      open[index < 0 ? (step > 0 ? 0 : open.length - 1) : (index + step + open.length) % open.length].focus();
    });
  }

  function setUpInput() {
    popup.answer.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!popup.input.value.trim()) {
        popup.input.focus();
        return;
      }
      submit(popup.input.value, {
        onCorrect: () => {
          popup.answer.classList.add('is-correct');
          popup.input.disabled = true;
          popup.check.disabled = true;
        },
        onWrong: () => popup.input.select()
      });
    });
    // Ready to type as soon as the pop-up gets focus.
    window.addEventListener('focus', () => popup.input.focus());
  }

  // ---------- Layout ----------

  let start = null;
  if (card.type !== 'question') start = setUpReminder();
  else if (card.question.mode === 'choice') setUpChoice();
  else setUpInput();

  fitPopup(popup, Math.min(MAX_CARD_HEIGHT, availableHeight - 2 * STAGE_MARGIN));
  const size = () => ({ width: stage.offsetWidth, height: stage.offsetHeight });
  let last = size();
  await api.ready(last);
  root.classList.add('is-open');
  if (start) start();

  new ResizeObserver(() => {
    const next = size();
    if (next.width === last.width && next.height === last.height) return;
    last = next;
    api.resize(next);
  }).observe(stage);

  api.onAttention(() => {
    if (!leaving) replay('is-calling');
  });
}

function shuffle(list) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
