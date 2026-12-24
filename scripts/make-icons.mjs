// Draws every app icon from the woven E in src/lib/design/weave.ts, so the icon,
// the loading screen and the website can never drift apart. No image editor needed.
//   node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

import { MARK, MARK_COLORS } from '../src/lib/design/weave.ts';

const rgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255);
const CLEAR = [0, 0, 0, 0];

function png(file, size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) raw.set(pixel(x, y), y * (size * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ])
  );
}

/** The mark centred at `scale` of the canvas; colours by cell, `outside` around it. */
function mark(size, scale, colors, outside) {
  const cell = Math.floor((size * scale) / MARK.length);
  const from = Math.floor((size - cell * MARK.length) / 2);
  return (x, y) => {
    const c = MARK[Math.floor((y - from) / cell)]?.[Math.floor((x - from) / cell)];
    return c === undefined ? outside : colors[c];
  };
}

const ground = rgba(MARK_COLORS.ground);
const full = { 0: ground, 1: rgba(MARK_COLORS.border), 2: rgba(MARK_COLORS.letter) };
const onClear = { ...full, 0: CLEAR };
const white = [255, 255, 255, 255];

png('assets/images/icon.png', 1024, mark(1024, 0.8, full, ground));
png('assets/images/splash-icon.png', 576, mark(576, 1, full, CLEAR));
png('assets/images/favicon.png', 72, mark(72, 1, full, ground));
png('public/icon-512.png', 512, mark(512, 0.72, full, ground));
// Android crops adaptive icons to the middle 66%.
png('assets/images/android-icon-foreground.png', 432, mark(432, 0.5, onClear, CLEAR));
png('assets/images/android-icon-background.png', 432, () => ground);
png('assets/images/android-icon-monochrome.png', 432, mark(432, 0.5, { 0: CLEAR, 1: CLEAR, 2: white }, CLEAR));
console.log('Icons written.');
