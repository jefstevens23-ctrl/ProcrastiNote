'use strict';

// Checks the colour tokens for contrast (WCAG 2.2) in both themes.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'shared', 'tokens.css'), 'utf8');
const base = css.slice(0, css.indexOf('@media'));
const tokens = Object.fromEntries([...base.matchAll(/--([\w-]+): light-dark\((#\w{6}|rgba\([^)]*\)), (#\w{6}|rgba\([^)]*\))\);/g)]
  .map(([, name, light, dark]) => [name, { light, dark }]));

function parse(value) {
  if (value.startsWith('#')) return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)).concat(1);
  return value.match(/[\d.]+/g).map(Number);
}
/** Flattens a colour, which may be transparent, onto an opaque background. */
function flatten(value, background) {
  const [r, g, b, a] = parse(value);
  return [r, g, b].map((v, i) => v * a + background[i] * (1 - a));
}
function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(front, back, theme, under = 'surface') {
  const base_ = parse(tokens[under][theme]).slice(0, 3);
  const background = flatten(tokens[back][theme], base_);
  const [a, b] = [luminance(flatten(tokens[front][theme], background)), luminance(background)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const TEXT = [
  ...['text', 'text-secondary', 'text-tertiary'].flatMap((text) => ['bg', 'surface', 'sidebar', 'surface-raised'].map((back) => [text, back])),
  ['accent-text', 'bg'], ['accent-text', 'surface'], ['accent-text', 'accent-soft'], ['accent-text', 'accent-soft', 'sidebar'],
  ['text', 'accent-soft'], ['text', 'accent-soft', 'sidebar'], ['text-tertiary', 'accent-soft', 'bg'], ['text-tertiary', 'accent-soft', 'sidebar'],
  ['on-accent', 'accent'], ['on-accent', 'accent-hover'],
  ['success', 'surface'], ['success', 'bg'], ['success', 'success-soft'], ['danger', 'surface'], ['danger', 'danger-soft'], ['surface', 'danger'],
  ['text', 'success-soft'], ['text-secondary', 'danger-soft'], ['text-secondary', 'control'],
  ...['yellow', 'green', 'pink', 'blue'].map((mark) => ['text', `mark-${mark}`])
];

for (const theme of ['light', 'dark']) {
  test(`text is readable in the ${theme} theme (at least 4.5:1)`, () => {
    const low = TEXT.map(([front, back, under]) => [front, back, under || 'surface', contrast(front, back, theme, under)])
      .filter(([, , , ratio]) => ratio < 4.5)
      .map(([front, back, under, ratio]) => `${front} on ${back} (${under}): ${ratio.toFixed(2)}`);
    assert.deepEqual(low, []);
  });

  test(`controls and labels stand out in the ${theme} theme`, () => {
    assert.ok(contrast('accent', 'surface', theme) >= 3);
    for (const label of ['yellow', 'pink', 'blue', 'green', 'orange']) {
      assert.ok(contrast(`label-${label}`, 'surface', theme) >= 2.2, label);
    }
  });
}

test('the brand colours are the ones from the design', () => {
  assert.equal(tokens.bg.light, '#f5f6f9');
  assert.equal(tokens.accent.light, '#6569ad');
  assert.equal(tokens.text.light, '#242427');
  assert.equal(tokens.bg.dark, '#18181b');
  assert.equal(tokens.accent.dark, '#f0bc65');
});
