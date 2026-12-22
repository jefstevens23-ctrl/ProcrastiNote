'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomPosition, clampToArea, overlaps, libraryBounds } = require('../../src/main/placement');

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

test('randomPosition works on screens left of and above the main one', () => {
  const left = { x: -3440, y: -300, width: 3440, height: 1415 };
  for (const r of [0, 0.5, 0.9999]) {
    const p = randomPosition(left, size, [], () => r);
    assert.ok(p.x >= left.x && p.x + size.width <= left.x + left.width);
    assert.ok(p.y >= left.y && p.y + size.height <= left.y + left.height);
  }
});

test('the library window returns to its place, unless that screen is gone', () => {
  const minimum = { width: 780, height: 560 };
  const second = { x: 1440, y: 0, width: 1920, height: 1055 };
  const saved = { x: 1600, y: 100, width: 1200, height: 800 };
  assert.deepEqual(libraryBounds(saved, [area, second], area, minimum), saved);

  const moved = libraryBounds(saved, [area], area, minimum);
  assert.ok(moved.x >= area.x && moved.x + moved.width <= area.x + area.width);
  assert.ok(moved.y >= area.y && moved.y + moved.height <= area.y + area.height);

  const small = libraryBounds(null, [area], { x: 0, y: 25, width: 1024, height: 640 }, minimum);
  assert.ok(small.width <= 1024 && small.height <= 640);
  assert.ok(libraryBounds(null, [area], { x: 0, y: 0, width: 5120, height: 2880 }, minimum).width <= 1720);
});
