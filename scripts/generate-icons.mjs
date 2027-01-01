import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function createIconPng(size) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc(height * (1 + width * 4));

  const cx = width / 2;
  const cy = height / 2;
  const angle = (-14 * Math.PI) / 180; // inverse rotation for sampling
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  const cardHalfW = size * 0.176;
  const cardHalfH = size * 0.278;
  const cardR = size * 0.042;

  const roundRectDist = (px, py, hw, hh, r) => {
    const dx = Math.abs(px) - (hw - r);
    const dy = Math.abs(py) - (hh - r);
    const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    const inside = Math.min(Math.max(dx, dy), 0);
    return outside + inside - r;
  };

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const nx = x - cx;
      const ny = y - cy;
      const distCenter = Math.hypot(nx, ny);
      const tBg = Math.min(1, distCenter / (size * 0.65));

      // Radial slate-teal background (#588890 -> #31545B)
      let r = 88 + (49 - 88) * tBg;
      let g = 136 + (84 - 136) * tBg;
      let b = 144 + (91 - 144) * tBg;

      // Inner dark teal medallion circle
      const innerR = size * 0.34;
      if (distCenter < innerR) {
        r = 43;
        g = 75;
        b = 82;
      }

      // Cream ring
      if (Math.abs(distCenter - innerR) < size * 0.008) {
        r = 247;
        g = 240;
        b = 225;
      }

      // Vintage gold ring
      const outerGoldR = size * 0.375;
      if (Math.abs(distCenter - outerGoldR) < size * 0.012) {
        const theta = Math.atan2(ny, nx);
        if (Math.sin(theta * 18) > -0.35) {
          r = 220;
          g = 160;
          b = 50;
        }
      }

      // Drop shadow under rotated card
      const sx = nx;
      const sy = ny - size * 0.025;
      const srx = sx * cosA - sy * sinA;
      const sry = sx * sinA + sy * cosA;
      const sd = roundRectDist(srx, sry, cardHalfW + size * 0.01, cardHalfH + size * 0.01, cardR);
      if (sd < size * 0.03) {
        const alpha = sd < 0 ? 0.38 : 0.38 * (1 - sd / (size * 0.03));
        r = r * (1 - alpha) + 18 * alpha;
        g = g * (1 - alpha) + 32 * alpha;
        b = b * (1 - alpha) + 36 * alpha;
      }

      // Rotated crimson card
      const rx = nx * cosA - ny * sinA;
      const ry = nx * sinA + ny * cosA;
      const cd = roundRectDist(rx, ry, cardHalfW, cardHalfH, cardR);

      if (cd <= 0) {
        const border = size * 0.018;
        const innerGoldLine = size * 0.036;
        if (cd > -border) {
          // Cream outer card border
          r = 247;
          g = 240;
          b = 225;
        } else {
          // Crimson gradient (#E64436 -> #B82419)
          const tCard = Math.min(1, Math.max(0, (rx + cardHalfW) / (2 * cardHalfW) * 0.5 + (ry + cardHalfH) / (2 * cardHalfH) * 0.5));
          r = 230 + (184 - 230) * tCard;
          g = 68 + (36 - 68) * tCard;
          b = 54 + (25 - 54) * tCard;

          // Subtle inner gold pinstripe
          const innerDist = roundRectDist(rx, ry, cardHalfW - innerGoldLine, cardHalfH - innerGoldLine, cardR * 0.45);
          if (Math.abs(innerDist) < size * 0.0055) {
            r = r * 0.35 + 240 * 0.65;
            g = g * 0.35 + 208 * 0.65;
            b = b * 0.35 + 123 * 0.65;
          }

          // Center cream emblem diamond
          const diamond = Math.abs(rx) + Math.abs(ry);
          if (diamond < size * 0.055) {
            r = 247;
            g = 240;
            b = 225;
          }
        }
      }

      raw[idx] = Math.max(0, Math.min(255, Math.round(r)));
      raw[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      raw[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  fs.writeFileSync(path.join(outDir, name), createIconPng(size));
}

console.log('Icons generated in public/icons/');
