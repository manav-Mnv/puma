// EDGE's visual identity: Patan patola, Gujarat's double-ikat silk, is designed
// cell by cell on a grid, exactly like a QR code. Every event (and certificate)
// gets its own cloth, woven from its ID: same ID, same cloth, on every device.
// No images to upload, moderate or store.

export type Cloth = { ground: string; threads: { color: string; d: string }[] };

type Palette = readonly [ground: string, ...threads: string[]];

export const PALETTES: readonly Palette[] = [
  ['#A8102F', '#F5B301', '#FFF7EA', '#1B1446', '#0F7B55'], // madder
  ['#2A1F8F', '#F5B301', '#FFFFFF', '#E0315B', '#17A286'], // indigo
  ['#0B5D45', '#F5B301', '#FFF7EA', '#C4123F', '#1B1446'], // leaf
  ['#F0A800', '#A8102F', '#FFF7EA', '#1B1446', '#0B5D45'], // turmeric
  ['#4A1259', '#F5B301', '#FFFFFF', '#E0315B', '#2BB3A3'], // aubergine
  ['#125FB5', '#F5B301', '#FFFFFF', '#1B1446', '#E0315B'], // sky
];

/** Deterministic 32-bit string hash (FNV-1a). */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Small seeded random generator (mulberry32). */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOTIF = 16;
const HALF = MOTIF / 2;

export function paletteFor(seed: string): Palette {
  return PALETTES[hash(seed) % PALETTES.length];
}

/** Weaves a cols × rows cloth. One SVG path per thread colour, in cell units. */
export function weave(seed: string, cols: number, rows: number): Cloth {
  const rand = random(hash(`${seed}:cloth`));
  const palette = paletteFor(seed);
  const shape = Math.floor(rand() * 3);

  // Bands from the centre of each motif outwards; -1 leaves the ground showing.
  const bands: number[] = [];
  let last = -1;
  while (bands.length < MOTIF) {
    let color = Math.floor(rand() * palette.length) - 1;
    if (color === last) color = ((color + 2) % palette.length) - 1;
    const width = 1 + Math.floor(rand() * 2.4);
    for (let i = 0; i < width; i++) bands.push(color);
    last = color;
  }

  const cellColor = (x: number, y: number) => {
    const tx = x % MOTIF;
    const ty = y % MOTIF;
    const cx = tx < HALF ? HALF - 1 - tx : tx - HALF;
    const cy = ty < HALF ? HALF - 1 - ty : ty - HALF;
    if (shape === 0) return bands[cx + cy]; // stepped diamond
    if (shape === 1) return bands[Math.max(cx, cy) + (Math.min(cx, cy) >> 1)]; // jewel
    return bands[Math.abs(cx - cy) + (Math.min(cx, cy) >> 1)]; // lattice
  };

  const paths = palette.map(() => '');
  for (let y = 0; y < rows; y++) {
    let start = 0;
    for (let x = 1; x <= cols; x++) {
      const color = cellColor(start, y);
      if (x < cols && cellColor(x, y) === color) continue;
      if (color >= 0) {
        // Ikat's soft edge: dyed threads never line up perfectly.
        const bleed = start === 0 ? 0 : Math.round((rand() - 0.5) * 50) / 100;
        paths[color + 1] += `M${start + bleed} ${y}h${x - start}v1.02h${start - x}z`;
      }
      start = x;
    }
  }
  return {
    ground: palette[0],
    threads: paths.flatMap((d, i) => (d ? [{ color: palette[i], d }] : [])),
  };
}

/** The EDGE mark: a 9 × 9 woven E. 0 ground, 1 border thread, 2 the letter. */
export const MARK: readonly string[] = [
  '101010101',
  '022222220',
  '122000001',
  '022011100',
  '122222201',
  '022011100',
  '122000001',
  '022222220',
  '101010101',
];
export const MARK_COLORS = { ground: '#1B1446', border: '#E0315B', letter: '#F5B301' } as const;

/** The same cloth as an SVG string, for the printable certificate. */
export function weaveSvg(seed: string, cols: number, rows: number): string {
  const cloth = weave(seed, cols, rows);
  const threads = cloth.threads.map((t) => `<path d="${t.d}" fill="${t.color}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="xMidYMid slice"><rect width="${cols}" height="${rows}" fill="${cloth.ground}"/>${threads}</svg>`;
}
