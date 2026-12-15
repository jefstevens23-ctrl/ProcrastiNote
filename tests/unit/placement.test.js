'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomPosition, clampToArea, overlaps } = require('../../src/main/placement');

const area = { x: 0, y: 25, width: 1440, height: 875 };
const size = { width: 340, height: 340 };

test('randomPosition stays inside the work area', () => {
  for (const r of [0, 0.5, 0.9999]) {
    const p = randomPosition(area, size, [], () => r);
    assert.ok(p.x >= area.x && p.x + size.width <= area.x + area.width);
    assert.ok(p.y >= area.y && p.y + size.height <= area.y + area.height);
  }
});

test('randomPosition avoids notes already on screen', () => {
  const values = [0, 0, 0.9, 0.9];
  let i = 0;
  const occupied = [{ x: 24, y: 49, width: 340, height: 340 }];
  const p = randomPosition(area, size, occupied, () => values[i++ % values.length]);
  assert.equal(overlaps({ ...p, ...size }, occupied[0]), false);
});

test('clampToArea pulls a window back on screen', () => {
  const b = clampToArea({ x: 1300, y: 800, width: 340, height: 400 }, area);
  assert.equal(b.x, 1100);
  assert.equal(b.y, 500);
});
