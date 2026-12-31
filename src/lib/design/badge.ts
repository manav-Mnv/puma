// Badges: every event gets one, worked out from its title. No images to upload or
// store, and the same badge appears in the list, on the ticket, in the pile and on
// the printed certificate. Certificates outlive the app version that printed them,
// so badgeFor() must keep giving the same answer: badge.test.ts freezes it.
//
// Everything is drawn on a 200 by 200 square with 0,0 in the middle.

const INK = '#101010';
const YELLOW = '#FFD60A';
const WHITE = '#FFFFFF';
const RED = '#FF3B1F';
const BLUE = '#2340FF';
const PINK = '#FF8AD4';
const GREEN = '#00A35C';

export type Shape = 'dot' | 'star' | 'flower' | 'clover' | 'burst' | 'block';
export type Glyph = keyof typeof GLYPHS;
export type Badge = {
  shape: Shape;
  fill: string;
  /** Colour of the drawing on the badge. */
  ink: string;
  glyph?: Glyph;
  /** One letter instead of a drawing. */
  letter?: string;
};

const WAVES = { star: [10, 0.1], flower: [7, 0.13], clover: [4, 0.17], burst: [18, 0.06] } as const;

function outline(shape: Shape): string {
  if (shape === 'dot') return 'M-100 0a100 100 0 1 0 200 0a100 100 0 1 0 -200 0z';
  if (shape === 'block') return 'M-44 -86H44A42 42 0 0 1 86 -44V44A42 42 0 0 1 44 86H-44A42 42 0 0 1 -86 44V-44A42 42 0 0 1 -44 -86z';
  const [count, depth] = WAVES[shape];
  const points: string[] = [];
  const steps = count * 20;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = 100 * (1 - depth + depth * Math.cos(a * count));
    points.push(`${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`);
  }
  return `M${points.join('L')}z`;
}

export const OUTLINES = Object.fromEntries(
  (['dot', 'star', 'flower', 'clover', 'burst', 'block'] as const).map((s) => [s, outline(s)])
) as Record<Shape, string>;

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const rays = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const at = (r: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  return `M${at(42)}L${at(56)}`;
}).join('');
const orbits = [0, 60, 120]
  .map((deg) => {
    const [x, y] = [Math.cos((deg * Math.PI) / 180) * 60, Math.sin((deg * Math.PI) / 180) * 60].map((n) => n.toFixed(1));
    return `M${x} ${y}A60 23 ${deg} 1 0 ${-Number(x)} ${-Number(y)}A60 23 ${deg} 1 0 ${x} ${y}`;
  })
  .join('');
const MOUTH = 'M40.7 12.4A42 42 0 0 1 -40.8 12.4';

/** `line` is stroked (17 thick unless `width` says otherwise), `solid` is filled. */
export const GLYPHS = {
  smile: { line: MOUTH, solid: dot(-20, -24, 10) + dot(20, -24, 10) },
  wink: { line: `${MOUTH}M10 -22L34 -26`, solid: dot(-22, -24, 10) },
  sad: { line: 'M-28.8 34A34 34 0 0 1 28.8 34', solid: dot(-20, -16, 10) + dot(20, -16, 10) },
  eye: { line: 'M-54 0A54 34 0 1 0 54 0A54 34 0 1 0 -54 0z', solid: dot(0, 0, 16) },
  bolt: { line: 'M14 -52L-22 8L22 -4L-12 52' },
  moon: { solid: 'M45.4 21A50 50 0 1 1 7.4 -49.4A40 40 0 1 0 45.4 21z' },
  sun: { line: rays, solid: dot(0, 0, 24) },
  tick: { line: 'M-38 0L-8 30L42 -30' },
  cross: { line: 'M-30 -30L30 30M30 -30L-30 30' },
  lines: { line: 'M-36 -30H36M-36 0H36M-36 30H8' },
  code: { line: 'M-20 -34L-52 0L-20 34M20 -34L52 0L20 34' },
  atom: { line: orbits, solid: dot(0, 0, 12), width: 10 },
  chip: {
    line: 'M-24 -32H24A8 8 0 0 1 32 -24V24A8 8 0 0 1 24 32H-24A8 8 0 0 1 -32 24V-24A8 8 0 0 1 -24 -32zM-16 -34V-54M16 -34V-54M-16 34V54M16 34V54M-34 -16H-54M-34 16H-54M34 -16H54M34 16H54',
    width: 12,
  },
  robot: {
    line: 'M-28 -24H28A16 16 0 0 1 44 -8V24A16 16 0 0 1 28 40H-28A16 16 0 0 1 -44 24V-8A16 16 0 0 1 -28 -24zM0 -26V-46',
    solid: dot(-18, 6, 9) + dot(18, 6, 9) + dot(0, -50, 9),
    width: 13,
  },
  flask: { line: 'M-16 -48H16M-10 -46V-12L-40 42H40L10 -12V-46', solid: dot(2, 20, 9), width: 13 },
} satisfies Record<string, { line?: string; solid?: string; width?: number }>;

/** What an event is about decides the drawing. First match wins. */
const TOPICS: [RegExp, Glyph][] = [
  [/robo|drone|automation/i, 'robot'],
  [/\b(ai|ml|iot|vlsi|gpu)\b|machine learning|neural|model|arduino|raspberry|embedded|electronic|chip|circuit/i, 'chip'],
  [/hack|cod(e|ing)|program|python|java|web|app\b|git|swift|flutter|linux|developer|software|data/i, 'code'],
  [/cyber|security|vision|camera|photo/i, 'eye'],
  [/astro|space|moon|night|star|satellite|rocket/i, 'moon'],
  [/chem|bio|pharma|lab\b|science|medic/i, 'flask'],
  [/physics|quantum|nuclear|maths?\b|engineering/i, 'atom'],
  [/solar|energy|climate|environment/i, 'sun'],
  [/electric|power|sprint|race|challenge/i, 'bolt'],
  [/talk|seminar|lecture|paper|writing|session|meet/i, 'lines'],
];
const FACES: Glyph[] = ['smile', 'wink', 'bolt', 'eye', 'sun'];
const SHAPES: Shape[] = ['dot', 'star', 'flower', 'clover', 'burst', 'block'];
const FILLS = [RED, BLUE, PINK, GREEN, WHITE, INK];
/** Panel colours that make each badge stand out. */
const PANELS: Record<string, string[]> = {
  [RED]: [PINK, WHITE, INK],
  [BLUE]: [PINK, WHITE],
  [PINK]: [BLUE, INK, GREEN],
  [GREEN]: [INK, PINK, WHITE],
  [WHITE]: [BLUE, RED, GREEN],
  [INK]: [PINK, WHITE, GREEN],
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Mix once more: short titles that differ in one letter should look different.
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
const clean = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase();
export const inkOn = (fill: string) => (fill === WHITE || fill === PINK ? INK : fill === INK ? PINK : WHITE);

/** The badge for an event, a club or a person. Same text, same badge. */
export function badgeFor(title: string, kind: 'topic' | 'person' = 'topic'): Badge {
  const text = clean(title);
  const h = hash(text);
  const fill = FILLS[(h >>> 4) % FILLS.length];
  const topic = kind === 'topic' ? TOPICS.find(([words]) => words.test(text))?.[1] : undefined;
  const faces: Glyph[] = kind === 'person' ? ['smile', 'wink'] : FACES;
  return {
    shape: SHAPES[h % SHAPES.length],
    fill,
    ink: inkOn(fill),
    glyph: topic ?? faces[(h >>> 9) % faces.length],
  };
}

/** Colour of the panel behind an event's badge. Never yellow: that is the page. */
export function panelFor(title: string): string {
  const options = PANELS[badgeFor(title).fill];
  return options[(hash(clean(title)) >>> 14) % options.length];
}

/** E, D, G, E: the app's name as four badges. In falling order, bottom row first. */
export const WORDMARK: Badge[] = [
  { shape: 'flower', fill: PINK, ink: INK, letter: 'G' },
  { shape: 'burst', fill: INK, ink: YELLOW, letter: 'E' },
  { shape: 'dot', fill: RED, ink: WHITE, letter: 'E' },
  { shape: 'clover', fill: BLUE, ink: WHITE, letter: 'D' },
];

/** The badge as plain SVG text, for the printed certificate and the app icons. */
export function badgeSvg({ shape, fill, ink, glyph, letter }: Badge, attributes = ''): string {
  const g: { line?: string; solid?: string; width?: number } = glyph ? GLYPHS[glyph] : {};
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-102 -102 204 204" ${attributes}>` +
    `<path d="${OUTLINES[shape]}" fill="${fill}"${fill === WHITE ? ` stroke="${INK}" stroke-width="4"` : ''}/>` +
    (g.line
      ? `<path d="${g.line}" fill="none" stroke="${ink}" stroke-width="${g.width ?? 17}" stroke-linecap="round" stroke-linejoin="round"/>`
      : '') +
    (g.solid ? `<path d="${g.solid}" fill="${ink}"/>` : '') +
    (letter
      ? `<text y="45" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="125" fill="${ink}">${letter}</text>`
      : '') +
    '</svg>'
  );
}
