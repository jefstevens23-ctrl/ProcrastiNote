'use strict';

// Post-it pop-up: renders one note and handles dismissing and answering.

(async function main() {
  const api = window.postit;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const postitEl = $('postit');
  const paper = $('paper');
  const textEl = $('text');
  const body = $('body');
  const feedback = $('feedback');

  const [strings, data] = await Promise.all([api.getStrings(), api.load()]);
  if (!data || !data.note) {
    api.close();
    return;
  }
  const { note, reminderSeconds, maxHeight } = data;
  const t = (key, values = {}) =>
    String(strings[key] || key).replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));

  document.documentElement.lang = strings.lang;
  document.title = t('appName');

  let leaving = false;
  let busy = false;
  let wrongCount = 0;

  // ---------- helpers ----------

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of children) node.append(child);
    return node;
  }

  function play(className) {
    postitEl.classList.remove('enter', 'attention', 'shake');
    void postitEl.offsetWidth; // restart the animation
    postitEl.classList.add(className);
  }

  postitEl.addEventListener('animationend', (e) => {
    if (e.target !== postitEl) return;
    if (postitEl.classList.contains('leave')) {
      api.close();
      return;
    }
    postitEl.classList.remove('enter', 'attention', 'shake');
  });

  function leave() {
    if (leaving) return;
    leaving = true;
    postitEl.classList.remove('enter', 'attention', 'shake');
    postitEl.classList.add('leave');
    setTimeout(() => api.close(), 800); // fallback if the animation is skipped
  }

  function setFeedback(message, ok = false) {
    feedback.textContent = message;
    feedback.classList.toggle('ok', ok);
  }

  function success() {
    const stamp = $('stamp');
    stamp.textContent = t('correct');
    stamp.classList.add('show');
    setFeedback('', true);
    setTimeout(leave, 1300);
  }

  function failure(message) {
    wrongCount += 1;
    setFeedback(message);
    play('shake');
    if (wrongCount >= 2 && !$('reveal')) {
      const reveal = el('button', { id: 'reveal', className: 'reveal', type: 'button', textContent: t('showAnswer') });
      reveal.addEventListener('click', async () => {
        const answer = await api.reveal();
        reveal.replaceWith(el('p', { className: 'hint', textContent: t('answerIs', { a: answer }) }));
      });
      body.append(reveal);
    }
  }

  // ---------- content ----------

  postitEl.classList.add(`color-${note.color}`);
  const typeLabel = note.type === 'question' ? t('typeQuestion') : t('typeReminder');
  $('badge').textContent = note.folderName ? `${typeLabel} · ${note.folderName}` : typeLabel;
  window.PostitFace.fill(textEl, note);

  function renderReminder() {
    const dismiss = el('button', { className: 'ink-button primary', type: 'button', textContent: t('dismiss') });
    const keep = el('button', { className: 'ink-button', type: 'button', textContent: t('keepShowing') });
    dismiss.addEventListener('click', leave);
    keep.addEventListener('click', () => {
      $('timer').hidden = true;
      keep.disabled = true;
      keep.textContent = `${t('pinned')} ✓`;
    });
    body.append(el('div', { className: 'actions' }, [dismiss, keep]));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') leave();
    });
  }

  function renderChoice(options) {
    // Show the options in a random order; answers are checked by original index.
    const order = options.map((_, i) => i).sort(() => Math.random() - 0.5);
    const list = el('div', { className: 'options' });
    for (const index of order) {
      const btn = el('button', { className: 'option', type: 'button' }, [
        el('span', { className: 'box' }),
        el('span', { textContent: options[index] })
      ]);
      btn.dataset.index = String(index);
      btn.addEventListener('click', async () => {
        if (busy || leaving || btn.disabled) return;
        busy = true;
        const { correct } = await api.answer(index);
        busy = false;
        if (correct) {
          btn.classList.add('right');
          list.querySelectorAll('.option').forEach((o) => { o.disabled = true; });
          success();
        } else {
          btn.classList.add('wrong');
          btn.disabled = true;
          failure(t('wrongChoice'));
        }
      });
      list.append(btn);
    }
    body.append(list);
  }

  function renderInput() {
    const input = el('input', {
      className: 'answer-input',
      type: 'text',
      placeholder: t('answerPlaceholder'),
      autocomplete: 'off',
      spellcheck: false
    });
    input.setAttribute('aria-label', t('answerPlaceholder'));
    const check = el('button', { className: 'ink-button primary', type: 'submit', textContent: t('check') });
    const form = el('form', { className: 'answer-row' }, [input, check]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy || leaving) return;
      if (!input.value.trim()) {
        play('shake');
        input.focus();
        return;
      }
      busy = true;
      const { correct } = await api.answer(input.value);
      busy = false;
      if (correct) {
        input.disabled = true;
        check.disabled = true;
        success();
      } else {
        failure(t('wrongInput'));
        input.select();
      }
    });
    body.append(form);
  }

  if (note.type === 'question' && note.question) {
    if (note.question.mode === 'choice') renderChoice(note.question.options || []);
    else renderInput();
  } else {
    renderReminder();
  }

  // ---------- layout ----------

  postitEl.hidden = false;
  await document.fonts.ready;

  // Square note that grows with the text; very long notes scroll.
  const { size } = window.PostitFace.fit(postitEl, paper, textEl, { maxHeight: maxHeight - 60 });
  const rot = ((Math.random() * 5 - 2.5) * (280 / size)).toFixed(2);
  postitEl.style.setProperty('--rot', `${rot}deg`);

  const stageSize = () => ({ width: stage.offsetWidth, height: stage.offsetHeight });
  await api.ready(stageSize());
  play('enter');

  if (note.type !== 'question') {
    const timer = $('timer');
    timer.style.setProperty('--duration', `${reminderSeconds}s`);
    timer.hidden = false;
    timer.firstElementChild.addEventListener('animationend', leave);
  }

  let last = stageSize();
  new ResizeObserver(() => {
    const next = stageSize();
    if (next.width !== last.width || next.height !== last.height) {
      last = next;
      api.resize(next);
    }
  }).observe(stage);

  api.onAttention(() => {
    if (!leaving) play('attention');
  });
})();
