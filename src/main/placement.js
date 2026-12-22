'use strict';

// Window placement: a random spot for pop-ups inside the visible screen area,
// avoiding cards that are already on screen where possible, and safe bounds
// for the library window when screens have changed.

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

/**
 * Bounds for the library window: the remembered ones when they still fall on
 * a connected screen, otherwise large and centred on the current screen.
 */
function libraryBounds(saved, workAreas, currentArea, minimum) {
  const area = saved && workAreas.find((candidate) => overlaps(saved, candidate));
  if (area) {
    const width = Math.min(area.width, Math.max(minimum.width, Math.round(saved.width)));
    const height = Math.min(area.height, Math.max(minimum.height, Math.round(saved.height)));
    return clampToArea({ x: saved.x, y: saved.y, width, height }, area);
  }
  const width = Math.min(currentArea.width, Math.min(1720, Math.max(1060, Math.round(currentArea.width * 0.86))));
  const height = Math.min(currentArea.height, Math.min(1120, Math.max(740, Math.round(currentArea.height * 0.9))));
  return {
    x: Math.round(currentArea.x + (currentArea.width - width) / 2),
    y: Math.round(currentArea.y + (currentArea.height - height) / 2),
    width,
    height
  };
}

module.exports = { randomPosition, clampToArea, overlaps, libraryBounds };
