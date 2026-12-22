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

/** Signed distance to a rounded rectangle; negative inside. */
function roundedRect(x, y, [x0, y0, x1, y1], r) {
  const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r;
  const qy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function circle(x, y, [cx, cy], r) {
  return Math.hypot(x - cx, y - cy) - r;
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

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

// ---------- App icon ----------
// Two stacked knowledge cards with a spark: the moment a card comes back.
// The tile follows the macOS icon grid (824 of 1024 px).

function appIconShader() {
  const u = (v) => v / 1024;
  const tile = [u(100), u(100), u(924), u(924)];
  const back = [u(364), u(292), u(764), u(618)];
  const front = [u(260), u(404), u(672), u(740)];
  const spark = [u(764), u(292)];

  return (x, y) => {
    let px = [0, 0, 0, 0];
    const shadow = roundedRect(x, y - u(12), tile, u(186));
    px = over(px, [20, 20, 45, 0.3 * clamp01((u(26) - shadow) / u(44))]);
    if (roundedRect(x, y, tile, u(186)) > 0) return px;

    px = over(px, [...mix([126, 130, 199], [77, 81, 146], clamp01((y - u(100)) / u(824))), 1]);

    const inFront = roundedRect(x, y, front, u(60));
    const inSpark = circle(x, y, spark, u(62));
    if (roundedRect(x, y, back, u(60)) < 0 && inFront > u(24) && inSpark > u(24)) {
      px = over(px, [255, 255, 255, 0.46]);
    }
    if (inFront < 0) px = over(px, [255, 255, 255, 1]);
    if (roundedRect(x, y, [u(328), u(510), u(604), u(548)], u(19)) < 0) px = over(px, [101, 105, 173, 1]);
    if (roundedRect(x, y, [u(328), u(596), u(516), u(634)], u(19)) < 0) px = over(px, [101, 105, 173, 0.45]);
    if (inSpark < 0) px = over(px, [240, 188, 101, 1]);
    return px;
  };
}

// ---------- Menu bar icon: template image (black + alpha) ----------

function trayShader() {
  const u = (v) => v / 18;
  const back = [u(5), u(3), u(15.2), u(11.4)];
  const front = [u(1.8), u(6.6), u(12.2), u(15.4)];
  const spark = [u(15), u(3.4)];
  const black = [0, 0, 0, 1];
  const clear = [0, 0, 0, 0];

  return (x, y) => {
    const inSpark = circle(x, y, spark, u(2.1));
    if (inSpark < 0) return black;
    if (inSpark < u(1.1)) return clear;
    const inFront = roundedRect(x, y, front, u(2.2));
    if (inFront < 0) {
      const line1 = roundedRect(x, y, [u(4.1), u(9.3), u(9.9), u(10.5)], u(0.6));
      const line2 = roundedRect(x, y, [u(4.1), u(11.8), u(8), u(13)], u(0.6));
      return line1 < 0 || line2 < 0 ? clear : black;
    }
    if (inFront < u(1.1)) return clear;
    const inBack = roundedRect(x, y, back, u(2.2));
    return inBack < 0 && inBack > -u(1.4) ? black : clear;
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
  fs.writeFileSync(path.join(ROOT, 'docs', 'icon.png'), encodePng(256, 256, render(256, icon, 5)));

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
