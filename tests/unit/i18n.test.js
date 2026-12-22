'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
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

test('every text used in the interface exists, and none is left over', () => {
  const root = path.join(__dirname, '..', '..', 'src');
  const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.endsWith('i18n.js'));
  const source = files.map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  const used = [...source.matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]).concat([...source.matchAll(/\bstrings\.(\w+)/g)].map((m) => m[1]));
  const missing = [...new Set(used)].filter((key) => !(key in strings.en));
  assert.deepEqual(missing, []);

  const dynamic = /^label[A-Z]/; // built from the label name
  const unused = Object.keys(strings.en).filter((key) => !dynamic.test(key) && !new RegExp(`['.]${key.replace(/_one$/, '')}\\b`).test(source));
  assert.deepEqual(unused, []);
});

test('translations use the same placeholders', () => {
  const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of Object.keys(strings.en)) {
    if (key.endsWith('_one')) continue;
    assert.deepEqual(holes(strings.nl[key]), holes(strings.en[key]), key);
  }
});
