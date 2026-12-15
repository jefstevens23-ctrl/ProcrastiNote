'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAnswer, checkAnswer, correctAnswerText } = require('../../src/main/answers');

const input = { type: 'question', question: { mode: 'input', answers: ['E = mc^2', 'energie'] } };
const choice = { type: 'question', question: { mode: 'choice', options: ['a', 'b', 'c'], correctIndex: 1 } };

test('normalizeAnswer ignores case, spaces, decimal commas and a final full stop', () => {
  assert.equal(normalizeAnswer('  E = MC^2. '), 'e=mc^2');
  assert.equal(normalizeAnswer('3,14'), normalizeAnswer('3.14'));
  assert.equal(normalizeAnswer('2 × 3'), '2*3');
});

test('checkAnswer accepts any listed typed answer', () => {
  assert.equal(checkAnswer(input, 'e=mc^2'), true);
  assert.equal(checkAnswer(input, 'Energie'), true);
  assert.equal(checkAnswer(input, 'E = mc'), false);
  assert.equal(checkAnswer(input, '   '), false);
});

test('checkAnswer compares the multiple-choice index', () => {
  assert.equal(checkAnswer(choice, 1), true);
  assert.equal(checkAnswer(choice, '1'), true);
  assert.equal(checkAnswer(choice, 0), false);
});

test('checkAnswer rejects reminders', () => {
  assert.equal(checkAnswer({ type: 'reminder' }, 'x'), false);
});

test('correctAnswerText returns the answer to reveal', () => {
  assert.equal(correctAnswerText(choice), 'b');
  assert.equal(correctAnswerText(input), 'E = mc^2');
});
