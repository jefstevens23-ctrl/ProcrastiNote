'use strict';

// Chooses a random spot for a pop-up inside the visible screen area,
// avoiding post-its that are already on screen where possible.

const EDGE_MARGIN = 24;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function randomPosition(workArea, size, occupied = [], random = Math.random) {
  const minX = workArea.x + EDGE_MARGIN;
  const minY = workArea.y + EDGE_MARGIN;
  const maxX = Math.max(minX, workArea.x + workArea.width - size.width - EDGE_MARGIN);
  const maxY = Math.max(minY, workArea.y + workArea.height - size.height - EDGE_MARGIN);

  let best = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = {
      x: Math.round(minX + random() * (maxX - minX)),
      y: Math.round(minY + random() * (maxY - minY)),
      width: size.width,
      height: size.height
    };
    if (!occupied.some((o) => overlaps(candidate, o))) return { x: candidate.x, y: candidate.y };
    if (!best) best = candidate;
  }
  return { x: best.x, y: best.y };
}

/** Keeps a window of the given bounds inside the work area. */
function clampToArea(bounds, workArea) {
  const x = Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - bounds.width);
  const y = Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - bounds.height);
  return { ...bounds, x: Math.round(x), y: Math.round(y) };
}

module.exports = { randomPosition, clampToArea, overlaps };
