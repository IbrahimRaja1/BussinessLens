import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../apps/extension/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = size * 0.22;
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = Math.max(0, Math.abs(x + 0.5 - cx) - (size / 2 - r));
      const dy = Math.max(0, Math.abs(y + 0.5 - cy) - (size / 2 - r));
      if (dx * dx + dy * dy > r * r) {
        raw[idx] = raw[idx + 1] = raw[idx + 2] = raw[idx + 3] = 0;
        continue;
      }
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const dist = Math.hypot(nx - 0.5, ny - 0.48);
      const isGlyph =
        (dist >= 0.24 && dist <= 0.32) ||
        (nx >= 0.34 && nx <= 0.42 && ny >= 0.52 && ny <= 0.64) ||
        (nx >= 0.46 && nx <= 0.54 && ny >= 0.44 && ny <= 0.64) ||
        (nx >= 0.58 && nx <= 0.66 && ny >= 0.35 && ny <= 0.64);
      if (isGlyph) {
        raw[idx] = raw[idx + 1] = raw[idx + 2] = raw[idx + 3] = 255;
      } else {
        raw[idx] = 248;
        raw[idx + 1] = 86;
        raw[idx + 2] = 6;
        raw[idx + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(outDir, `icon${size}.png`), createIconPng(size));
}
console.log('Generated Chrome extension icons (16, 48, 128) in', outDir);
