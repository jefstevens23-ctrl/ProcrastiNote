'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { strings, getStrings, format } = require('../../src/shared/i18n');

test('Dutch and English contain the same keys', () => {
  assert.deepEqual(Object.keys(strings.nl).sort(), Object.keys(strings.en).sort());
});

test('language follows the system locale', () => {
  assert.equal(getStrings('nl-BE').lang, 'nl');
  assert.equal(getStrings('en-US').lang, 'en');
  assert.equal(getStrings('fr').lang, 'en');
});

test('format fills placeholders', () => {
  assert.equal(format('{a} and {b}', { a: 1 }), '1 and {b}');
});
