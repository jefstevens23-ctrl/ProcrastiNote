'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const RT = require('../../src/shared/richtext');

test('sanitizeRuns drops invalid styles and merges equal neighbours', () => {
  const runs = RT.sanitizeRuns([
    { t: 'a', b: true },
    { t: 'b', b: true, hl: 'purple', s: 7 },
    { t: '' },
    { t: 'c\r\nd', hl: 'pink' },
    'nonsense',
    { t: 5 }
  ]);
  assert.deepEqual(runs, [{ t: 'ab', b: true }, { t: 'c\nd', hl: 'pink' }]);
});

test('sanitizeRuns caps the total length', () => {
  const runs = RT.sanitizeRuns([{ t: 'x'.repeat(4000) }, { t: 'y'.repeat(4000), b: true }]);
  assert.equal(RT.runsToText(runs).length, RT.MAX_LENGTH);
});

test('applyFormat toggles bold and highlight on a selection', () => {
  let runs = RT.runsFromText('VPM = waarde');
  runs = RT.applyFormat(runs, 0, 3, { type: 'bold' });
  assert.deepEqual(runs, [{ t: 'VPM', b: true }, { t: ' = waarde' }]);
  runs = RT.applyFormat(runs, 0, 3, { type: 'bold' });
  assert.deepEqual(runs, [{ t: 'VPM = waarde' }]);
  runs = RT.applyFormat(runs, 6, 12, { type: 'highlight', color: 'green' });
  assert.deepEqual(runs, [{ t: 'VPM = ' }, { t: 'waarde', hl: 'green' }]);
  runs = RT.applyFormat(runs, 0, 12, { type: 'highlight', color: 'green' });
  assert.equal(runs.every((r) => r.hl === 'green'), true);
});

test('applyFormat steps the size up and down within limits', () => {
  let runs = RT.runsFromText('Titel');
  for (let i = 0; i < 4; i++) runs = RT.applyFormat(runs, 0, 5, { type: 'size', delta: 1 });
  assert.equal(runs[0].s, 2);
  for (let i = 0; i < 5; i++) runs = RT.applyFormat(runs, 0, 5, { type: 'size', delta: -1 });
  assert.equal(runs[0].s, -1);
  runs = RT.applyFormat(runs, 0, 5, { type: 'clear' });
  assert.deepEqual(runs, [{ t: 'Titel' }]);
});

test('replaceRange inserts text with the formatting before it', () => {
  const runs = [{ t: 'ab', hl: 'pink' }, { t: 'cd' }];
  assert.deepEqual(RT.replaceRange(runs, 2, 2, 'X'), [{ t: 'abX', hl: 'pink' }, { t: 'cd' }]);
  assert.deepEqual(RT.replaceRange(runs, 1, 3, '\n'), [{ t: 'a\n', hl: 'pink' }, { t: 'd' }]);
  assert.deepEqual(RT.replaceRange(runs, 0, 0, 'Z'), [{ t: 'Z' }, { t: 'ab', hl: 'pink' }, { t: 'cd' }]);
});

test('trimRuns removes surrounding blank lines but keeps formatting', () => {
  const runs = [{ t: '\n\n  ' }, { t: 'x', b: true }, { t: ' \n' }];
  assert.deepEqual(RT.trimRuns(runs), [{ t: 'x', b: true }]);
});

test('styleAt reports shared styles of a selection', () => {
  const runs = [{ t: 'ab', b: true, hl: 'blue' }, { t: 'c', b: true }];
  assert.deepEqual(RT.styleAt(runs, 0, 2), { b: true, hl: 'blue' });
  assert.deepEqual(RT.styleAt(runs, 0, 3), { b: true, hl: null });
});

test('positions stay right in text with emoji', () => {
  // DOM selections count an emoji as two units.
  const text = '🧠 kennis';
  const runs = RT.applyFormat(RT.runsFromText(text), 3, text.length, { type: 'bold' });
  assert.deepEqual(runs, [{ t: '🧠 ' }, { t: 'kennis', b: true }]);
  assert.deepEqual(RT.replaceRange(runs, 0, 2, '💡'), [{ t: '💡 ' }, { t: 'kennis', b: true }]);
});
