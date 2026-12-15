'use strict';

// Answer checking for question post-its.

/**
 * Normalises a typed answer so that harmless differences do not count as
 * mistakes: letter case, whitespace, a decimal comma vs. a decimal point,
 * typographic multiplication signs and a trailing full stop.
 */
function normalizeAnswer(value) {
  return String(value == null ? '' : value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[×·∙]/g, '*')
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, '')
    .replace(/\.$/, '');
}

/**
 * Checks an answer against a question note.
 * For multiple choice `value` is the chosen option index;
 * for typed answers it is the typed text.
 */
function checkAnswer(note, value) {
  if (!note || note.type !== 'question' || !note.question) return false;
  const q = note.question;
  if (q.mode === 'choice') {
    return Number(value) === q.correctIndex;
  }
  const given = normalizeAnswer(value);
  if (!given) return false;
  return q.answers.some((a) => normalizeAnswer(a) === given);
}

/** Human-readable correct answer, used for the "show answer" hint. */
function correctAnswerText(note) {
  if (!note || !note.question) return '';
  const q = note.question;
  return q.mode === 'choice' ? q.options[q.correctIndex] : q.answers[0];
}

module.exports = { normalizeAnswer, checkAnswer, correctAnswerText };
