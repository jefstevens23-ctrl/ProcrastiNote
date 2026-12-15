'use strict';

// Generates the menu bar icon (template PNGs) and the app icon (.icns)
// without external dependencies. Run with: npm run icons

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');

// ---------- Minimal PNG encoder ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------- Geometry helpers (coordinates in a 0..1 square) ----------

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function signedDistance(x, y, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    d = Math.min(d, distToSegment(x, y, poly[j], poly[i]));
  }
  return inPolygon(x, y, poly) ? -d : d;
}

function rotate(points, angleDeg, cx = 0.5, cy = 0.5) {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return points.map(([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]);
}

function over(dst, [r, g, b, a]) {
  // Source-over compositing on straight (non-premultiplied) colours.
  const outA = a + dst[3] * (1 - a);
  if (outA <= 0) return [0, 0, 0, 0];
  return [
    (r * a + dst[0] * dst[3] * (1 - a)) / outA,
    (g * a + dst[1] * dst[3] * (1 - a)) / outA,
    (b * a + dst[2] * dst[3] * (1 - a)) / outA,
    outA
  ];
}

function render(size, shade, samples = 4) {
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = (px + (sx + 0.5) / samples) / size;
          const y = (py + (sy + 0.5) / samples) / size;
          const [r, g, b, a] = shade(x, y);
          acc[0] += r * a;
          acc[1] += g * a;
          acc[2] += b * a;
          acc[3] += a;
        }
      }
      const n = samples * samples;
      const a = acc[3] / n;
      const i = (py * size + px) * 4;
      out[i] = a > 0 ? Math.round(acc[0] / acc[3]) : 0;
      out[i + 1] = a > 0 ? Math.round(acc[1] / acc[3]) : 0;
      out[i + 2] = a > 0 ? Math.round(acc[2] / acc[3]) : 0;
      out[i + 3] = Math.round(a * 255);
    }
  }
  return out;
}

// ---------- App icon: a tilted post-it with a curled corner ----------

function appIconShader() {
  const angle = -7;
  const s = 0.12; // margin
  const e = 0.88;
  const fold = 0.17;
  const note = rotate([[s, s], [e, s], [e, e - fold], [e - fold, e], [s, e]], angle);
  const flap = rotate([[e, e - fold], [e - fold, e], [e - fold - 0.02, e - fold - 0.02]], angle);
  const strip = rotate([[s, s], [e, s], [e, s + 0.11], [s, s + 0.11]], angle);
  const lines = [
    [[0.24, 0.42], [0.72, 0.4]],
    [[0.24, 0.55], [0.66, 0.54]],
    [[0.24, 0.68], [0.52, 0.675]]
  ].map((seg) => rotate(seg, angle));
  const shadowPoly = note.map(([x, y]) => [x + 0.004, y + 0.028]);

  return (x, y) => {
    let px = [0, 0, 0, 0];
    // soft shadow
    const sd = signedDistance(x, y, shadowPoly);
    const blur = 0.045;
    const shadowA = 0.38 * Math.min(1, Math.max(0, (blur - sd) / (2 * blur)));
    if (shadowA > 0) px = over(px, [40, 30, 10, shadowA]);

    if (inPolygon(x, y, note)) {
      // paper with a darker adhesive strip
      px = over(px, inPolygon(x, y, strip) ? [250, 222, 92, 1] : [255, 238, 120, 1]);
      // ink lines
      for (const seg of lines) {
        if (distToSegment(x, y, seg[0], seg[1]) < 0.022) px = over(px, [52, 62, 92, 0.92]);
      }
      // subtle shading near the fold
      const dFold = distToSegment(x, y, note[2], note[3]);
      if (dFold < 0.05) px = over(px, [150, 120, 20, 0.18 * (1 - dFold / 0.05)]);
    }
    if (inPolygon(x, y, flap)) {
      // underside of the curled corner, lighter towards the crease
      const d = distToSegment(x, y, flap[0], flap[1]);
      const tShade = Math.min(1, d / 0.12);
      px = over(px, [255 - 14 * tShade, 250 - 20 * tShade, 214 - 60 * tShade, 1]);
    }
    return px;
  };
}

// ---------- Menu bar icon: template image (black + alpha) ----------

function trayShader() {
  // Outlined note with a folded corner and two lines of "text".
  const s = 0.13;
  const e = 0.87;
  const fold = 0.27;
  const w = 0.085; // stroke width
  const outer = [[s, s], [e, s], [e, e - fold], [e - fold, e], [s, e]];
  const flap = [[e, e - fold], [e - fold, e], [e - fold, e - fold]];
  const strokes = [
    [[0.32, 0.36], [0.68, 0.36]],
    [[0.32, 0.53], [0.56, 0.53]],
    [flap[0], flap[2]],
    [flap[2], flap[1]]
  ];
  return (x, y) => {
    const sd = signedDistance(x, y, outer);
    if (Math.abs(sd + w / 2) <= w / 2) return [0, 0, 0, 1];
    if (sd > 0) return [0, 0, 0, 0];
    for (const [a, b] of strokes) if (distToSegment(x, y, a, b) <= w / 2) return [0, 0, 0, 1];
    if (inPolygon(x, y, flap)) return [0, 0, 0, 0.35];
    return [0, 0, 0, 0];
  };
}

function main() {
  fs.mkdirSync(ASSETS, { recursive: true });

  const tray = trayShader();
  fs.writeFileSync(path.join(ASSETS, 'trayTemplate.png'), encodePng(18, 18, render(18, tray, 8)));
  fs.writeFileSync(path.join(ASSETS, 'trayTemplate@2x.png'), encodePng(36, 36, render(36, tray, 8)));

  const icon = appIconShader();
  const big = render(1024, icon, 3);
  fs.writeFileSync(path.join(ASSETS, 'icon.png'), encodePng(1024, 1024, big));

  // Build the .icns with macOS tools (sips + iconutil).
  if (process.platform === 'darwin') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'procrastinote-icon-'));
    const iconset = path.join(tmp, 'icon.iconset');
    fs.mkdirSync(iconset);
    const sizes = [16, 32, 128, 256, 512];
    for (const size of sizes) {
      for (const scale of [1, 2]) {
        const px = size * scale;
        const name = scale === 1 ? `icon_${size}x${size}.png` : `icon_${size}x${size}@2x.png`;
        execFileSync('sips', ['-z', String(px), String(px), path.join(ASSETS, 'icon.png'), '--out', path.join(iconset, name)], { stdio: 'ignore' });
      }
    }
    execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(ASSETS, 'icon.icns')]);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('Icons written to', ASSETS);
}

main();
